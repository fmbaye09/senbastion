from __future__ import annotations

import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

os.environ["SENBASTION_DISABLE_AI"] = "1"

import pytest
from fastapi.testclient import TestClient

from backend import main
from backend.main import create_app
from backend.rules_engine import evaluate_incident, has_pattern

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
    assert body["level"] == "AVANCÉ"
    assert len(body["recommendations"]) == 4


def test_ai_opinion_raises_never_lowers_and_non_qualifie():
    assert has_pattern("dos", "dossier client") is False
    assert has_pattern("dos", "attaque dos détectée") is True

    # Alerte sans mot-clé technique -> non_qualifie, FAIBLE
    neutral = evaluate_incident(
        raw_alert="Ralentissement inhabituel du portail interne depuis la mise à jour nocturne.",
        sector="energie",
    )
    assert neutral["category_id"] == "non_qualifie"
    assert neutral["severity_level"] == "FAIBLE"

    # Avis IA peut relever la gravité et qualifier la catégorie sans mot-clé
    raised = evaluate_incident(
        raw_alert="Ralentissement inhabituel du portail interne depuis la mise à jour nocturne.",
        sector="energie",
        ai_opinion={
            "category_id": "deni_de_service",
            "severity_level": "ÉLEVÉE",
            "justification": "Dégradation majeure compatible avec une saturation.",
            "model": "qwen2.5:3b",
        },
    )
    assert raised["category_id"] == "deni_de_service"
    assert raised["severity_level"] == "ÉLEVÉE"
    ai_rule = next(r for r in raised["triggered_rules"] if r.get("ai"))
    assert ai_rule["points"] > 0

    # Avis IA ne peut jamais abaisser la gravité issue des règles
    ransomware = evaluate_incident(
        raw_alert="Ransomware LockBit détecté, fichiers .encrypted sur serveur critique et demande de rançon.",
        sector="finance",
        art24_context={
            "art24_a": "majeur",
            "art24_b": "eleve",
            "art24_c": "eleve",
            "art24_d": "eleve",
            "art24_e": "modere",
            "art24_f": "modere",
        },
        ai_opinion={
            "category_id": "rancongiciel",
            "severity_level": "FAIBLE",
            "justification": "Faux positif estimé.",
            "model": "qwen2.5:3b",
        },
    )
    assert ransomware["severity_level"] == "CRITIQUE"
    ai_rule_low = next(r for r in ransomware["triggered_rules"] if r.get("ai"))
    assert ai_rule_low["points"] == 0


def test_visa_revocation_on_confinement_update(tmp_path: Path):
    app = create_app(db_path=tmp_path / "visa.db")
    client = TestClient(app)

    create_res = client.post(
        "/api/incidents",
        json={
            "title": "Test révocation visa",
            "raw_alert": "Ransomware détecté sur poste comptable, fichiers chiffrés.",
            "source_format": "text",
            "sector": "finance",
            "operator_label": "Opérateur désigné comme critique — Secteur Finance",
            "designated_officer": "RSSI Test",
        },
    )
    assert create_res.status_code == 200
    inc = create_res.json()

    val_res = client.post(
        f"/api/incidents/{inc['id']}/validate",
        json={"validator_name": "RSSI Test", "validator_role": "RSSI", "attested": True},
    )
    assert val_res.status_code == 200
    assert val_res.json()["human_validated"] is True
    assert val_res.json()["content_sha256"] != ""

    action_id = inc["confinement_checklist"][0]["id"]
    conf_res = client.patch(
        f"/api/incidents/{inc['id']}/confinement/{action_id}",
        json={"done": True, "note": "Isolé", "actor": "RSSI Test"},
    )
    assert conf_res.status_code == 200
    assert conf_res.json()["human_validated"] is False
    assert conf_res.json()["content_sha256"] == ""


def test_frontend_never_serves_files_outside_dist(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    dist = tmp_path / "frontend" / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("page", encoding="utf-8")
    (dist / "assets" / "app.js").write_text("script", encoding="utf-8")
    secret = tmp_path / "secret.db"
    secret.write_text("confidentiel", encoding="utf-8")
    monkeypatch.setattr(main, "FRONTEND_DIST", dist)
    client = TestClient(create_app(db_path=tmp_path / "static.db"))

    assert client.get("/").text == "page"
    assert client.get("/assets/app.js").text == "script"
    assert client.get("/api/health").status_code == 200
    assert client.get("/api/inconnu").status_code == 404

    for path in (
        "/..%2f..%2fsecret.db",
        "/..%5c..%5csecret.db",
        "/%2e%2e/%2e%2e/secret.db",
        "/assets/..%2f..%2f..%2fsecret.db",
        "/" + quote(secret.as_posix(), safe=""),
        "/" + quote(str(secret), safe=""),
    ):
        res = client.get(path)
        assert res.status_code == 404, path
        assert "confidentiel" not in res.text, path
