from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import create_app

ROOT_DIR = Path(__file__).resolve().parent.parent
SAMPLES_PATH = ROOT_DIR / "data" / "sample_incidents.json"


def _load_samples() -> list[dict]:
    with open(SAMPLES_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def test_health_and_meta(tmp_path: Path):
    app = create_app(db_path=tmp_path / "test.db")
    client = TestClient(app)

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["product"] == "SENbastion"

    meta = client.get("/api/meta")
    assert meta.status_code == 200
    data = meta.json()
    assert len(data["categories"]) == 5
    assert len(data["article_24_criteria"]) == 6
    assert len(data["samples"]) == 10


def test_ten_sample_incidents_e2e(tmp_path: Path):
    app = create_app(db_path=tmp_path / "e2e.db")
    client = TestClient(app)
    samples = _load_samples()
    assert len(samples) == 10

    results_rows = []

    for sample in samples:
        detected = (
            datetime.now(timezone.utc) - timedelta(hours=sample["detected_hours_ago"])
        ).isoformat()

        create_res = client.post(
            "/api/incidents",
            json={
                "title": sample["title"],
                "raw_alert": sample["raw_alert"],
                "source_format": sample["format"],
                "sector": sample["sector"],
                "operator_label": sample["operator_label"],
                "designated_officer": "RSSI Test",
                "detected_at": detected,
                "personal_data_suspected": sample["personal_data_suspected"],
                "transborder_suspected": sample["transborder_suspected"],
                "art24_context": sample["art24_context"],
            },
        )
        assert create_res.status_code == 200, create_res.text
        inc = create_res.json()

        assert inc["category_id"] == sample["expected_category"], sample["id"]
        assert inc["severity_level"] == sample["expected_severity"], sample["id"]
        assert inc["art35_required"] is sample["expected_art35"], sample["id"]
        assert inc["cdp_72h_required"] is sample["expected_cdp"], sample["id"]
        assert len(inc["triggered_rules"]) >= 1
        assert len(inc["confinement_checklist"]) >= 4

        # Vérification des paliers H+12 et H+20
        if sample["id"] == "SCEN-07":
            assert inc["countdown"]["milestone"] == "WARNING_H12"
            assert any(lg["action_type"] == "ALERT_H12" for lg in inc["action_logs"])
        if sample["id"] == "SCEN-08":
            assert inc["countdown"]["milestone"] == "CRITICAL_H20"
            assert any(lg["action_type"] == "ALERT_H20" for lg in inc["action_logs"])

        # Cocher la première action de confinement
        first_action = inc["confinement_checklist"][0]["id"]
        conf_res = client.patch(
            f"/api/incidents/{inc['id']}/confinement/{first_action}",
            json={"done": True, "note": "Exécuté lors du test E2E", "actor": "RSSI Test"},
        )
        assert conf_res.status_code == 200
        assert conf_res.json()["confinement_checklist"][0]["done"] is True

        # Synthèse locale (Ollama ou repli déterministe)
        sum_res = client.post(f"/api/incidents/{inc['id']}/summarize")
        assert sum_res.status_code == 200
        assert len(sum_res.json()["incident"]["executive_summary"]) > 40

        # Validation humaine
        val_res = client.post(
            f"/api/incidents/{inc['id']}/validate",
            json={
                "validator_name": "Responsable Désigné Test",
                "validator_role": "RSSI",
                "attested": True,
            },
        )
        assert val_res.status_code == 200
        assert val_res.json()["human_validated"] is True

        # Export PDF
        pdf_res = client.get(f"/api/incidents/{inc['id']}/pdf")
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF-")
        assert len(pdf_res.content) > 2500

        results_rows.append(
            {
                "id": sample["id"],
                "format": sample["format"],
                "category": inc["category_id"],
                "severity": inc["severity_level"],
                "score": inc["severity_score"],
                "art35": inc["art35_required"],
                "cdp": inc["cdp_72h_required"],
                "milestone": inc["countdown"]["milestone"],
                "pdf_bytes": len(pdf_res.content),
            }
        )

    assert len(results_rows) == 10


def test_maturity_evaluation(tmp_path: Path):
    app = create_app(db_path=tmp_path / "mat.db")
    client = TestClient(app)

    q_res = client.get("/api/maturity/questions")
    assert q_res.status_code == 200
    questions = q_res.json()["questions"]
    assert len(questions) == 10

    answers = {q["id"]: ("oui" if idx < 6 else "partiel") for idx, q in enumerate(questions)}
    eval_res = client.post(
        "/api/maturity/evaluate",
        json={"answers": answers, "assessor_name": "Audit interne"},
    )
    assert eval_res.status_code == 200
    body = eval_res.json()
    assert body["score"] == 80
    assert body["level"] == "AVANCÉE"
    assert len(body["recommendations"]) == 4
