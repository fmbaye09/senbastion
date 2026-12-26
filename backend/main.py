from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.countdown import compute_countdown, parse_utc, sync_milestone_alerts
from backend.decision import build_decision
from backend.database import (
    ROOT_DIR,
    add_action_log,
    get_action_logs,
    get_connection,
    init_db,
    serialize_incident_row,
)
from backend.models import (
    ActionLogCreate,
    ConfinementUpdate,
    IncidentAnalyzeRequest,
    IncidentCreate,
    IncidentUpdate,
    MaturityEvaluateRequest,
    SummarizeRequest,
    ValidateIncidentRequest,
)
from backend.ollama_client import check_ollama_status, analyze_incident, classify_incident, generate_executive_summary
from backend.pdf_export import build_incident_pdf
from backend.rules_engine import evaluate_incident, get_rules_bundle

SAMPLES_PATH = ROOT_DIR / "data" / "sample_incidents.json"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"


_REVOKE_VISA: dict[str, Any] = {
    "human_validated": 0,
    "validated_at": "",
    "content_sha256": "",
    "status": "EN_COURS",
}


def _revoke_visa(conn, incident_id: str) -> None:
    cols = ", ".join(f"{k} = ?" for k in _REVOKE_VISA)
    conn.execute(
        f"UPDATE incidents SET {cols} WHERE id = ? AND human_validated = 1",
        [*_REVOKE_VISA.values(), incident_id],
    )


def create_app(db_path: Path | None = None) -> FastAPI:
    init_db(db_path)

    app = FastAPI(
        title="SENbastion API",
        version="0.1.0",
        description="Copilote de conformité et de notification d'incidents 24 h (Loi n° 2026-20)",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://127.0.0.1:8000"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _load_samples() -> list[dict[str, Any]]:
        if not SAMPLES_PATH.exists():
            return []
        with open(SAMPLES_PATH, "r", encoding="utf-8") as f:
            return json.load(f)

    def _enrich_incident(conn, row_dict: dict[str, Any]) -> dict[str, Any]:
        countdown = compute_countdown(
            row_dict["detected_at"],
            cdp_72h_required=bool(row_dict["cdp_72h_required"]),
        )
        sync_milestone_alerts(
            conn,
            row_dict["id"],
            countdown,
            art35_required=bool(row_dict["art35_required"]),
        )
        logs = get_action_logs(conn, row_dict["id"])
        return {
            **row_dict,
            "countdown": countdown,
            "decision": build_decision(row_dict),
            "action_logs": logs,
        }

    def _get_incident_or_404(conn, incident_id: str) -> dict[str, Any]:
        cur = conn.execute("SELECT * FROM incidents WHERE id = ?", (incident_id,))
        row = cur.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Dossier d'incident introuvable.")
        return serialize_incident_row(row)

    @app.get("/api/health")
    async def health() -> dict[str, Any]:
        ollama = await check_ollama_status()
        return {
            "status": "ok",
            "product": "SENbastion",
            "local_only": True,
            "ollama_available": ollama["available"],
        }

    @app.get("/api/meta")
    def get_meta() -> dict[str, Any]:
        bundle = get_rules_bundle()
        return {
            "legal_framework": bundle["severity"]["legal_framework"],
            "sectors": bundle["severity"]["sectors"],
            "article_24_criteria": bundle["severity"]["article_24_criteria"],
            "severity_thresholds": bundle["severity"]["severity_thresholds"],
            "sanctions_reference": bundle["severity"]["sanctions_reference"],
            "categories": [
                {
                    "id": c["id"],
                    "label": c["label"],
                    "mitre_attack": c["mitre_attack"],
                    "nist_sp_800_61": c["nist_sp_800_61"],
                }
                for c in bundle["categories"].values()
            ],
            "samples": _load_samples(),
        }

    @app.get("/api/ollama/status")
    async def ollama_status() -> dict[str, Any]:
        return await check_ollama_status()

    @app.get("/api/incidents")
    def list_incidents() -> dict[str, Any]:
        with get_connection(db_path) as conn:
            rows = conn.execute("SELECT * FROM incidents ORDER BY created_at DESC").fetchall()
            items = []
            alerts_h12 = 0
            alerts_h20 = 0
            overdue = 0
            for r in rows:
                item = _enrich_incident(conn, serialize_incident_row(r))
                ms = item["countdown"]["milestone"]
                if item["art35_required"] and item["status"] != "CLÔTURÉ":
                    if ms == "WARNING_H12":
                        alerts_h12 += 1
                    elif ms == "CRITICAL_H20":
                        alerts_h20 += 1
                    elif ms == "OVERDUE_H24":
                        overdue += 1
                items.append(item)

            # Trier par urgence : d'abord les Art. 35 non clôturés par temps restant croissant
            items.sort(
                key=lambda x: (
                    1 if x["status"] == "CLÔTURÉ" else 0,
                    0 if x["art35_required"] else 1,
                    x["countdown"]["remaining_seconds_24h"],
                )
            )
            return {
                "incidents": items,
                "stats": {
                    "total": len(items),
                    "art35_active": sum(1 for i in items if i["art35_required"] and i["status"] != "CLÔTURÉ"),
                    "cdp_active": sum(1 for i in items if i["cdp_72h_required"] and i["status"] != "CLÔTURÉ"),
                    "alerts_h12": alerts_h12,
                    "alerts_h20": alerts_h20,
                    "overdue_h24": overdue,
                    "validated": sum(1 for i in items if i["human_validated"]),
                },
            }

    @app.post("/api/incidents/analyze")
    def analyze_only(payload: IncidentAnalyzeRequest) -> dict[str, Any]:
        return evaluate_incident(
            raw_alert=payload.raw_alert,
            source_format=payload.source_format,
            sector=payload.sector,
            personal_data_suspected=payload.personal_data_suspected,
            transborder_suspected=payload.transborder_suspected,
            art24_context=payload.art24_context.model_dump(),
        )

    @app.post("/api/incidents")
    async def create_incident(payload: IncidentCreate) -> dict[str, Any]:
        now_dt = datetime.now(timezone.utc)
        now_iso = now_dt.isoformat()
        detected_iso = parse_utc(payload.detected_at).isoformat() if payload.detected_at else now_iso

        ai_opinion = await classify_incident(payload.raw_alert, get_rules_bundle()["categories"])
        evaluation = evaluate_incident(
            ai_opinion=ai_opinion,
            raw_alert=payload.raw_alert,
            source_format=payload.source_format,
            sector=payload.sector,
            personal_data_suspected=payload.personal_data_suspected,
            transborder_suspected=payload.transborder_suspected,
            art24_context=payload.art24_context.model_dump(),
        )

        inc_id = str(uuid.uuid4())
        with get_connection(db_path) as conn:
            count = conn.execute("SELECT COUNT(*) FROM incidents").fetchone()[0]
            ref = f"SEN-{now_dt.strftime('%Y%m%d')}-{count + 1:03d}"
            title = (payload.title or "").strip() or f"{evaluation['category_label']} — {ref}"

            conn.execute(
                """
                INSERT INTO incidents (
                    id, reference, title, raw_alert, source_format, parsed_summary, extracted_iocs,
                    sector, sector_authority, operator_label, designated_officer, detected_at, created_at, updated_at,
                    category_id, category_label, mitre_attack, nist_sp_800_61, category_scores,
                    severity_level, severity_score, triggered_rules, art24_context,
                    art35_required, art35_reason, cdp_72h_required, cdp_reason, transborder_impact,
                    confinement_checklist, report_description, report_root_cause, report_mitigation, report_transborder
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    inc_id,
                    ref,
                    title,
                    payload.raw_alert,
                    evaluation["source_format"],
                    evaluation["parsed_summary"],
                    json.dumps(evaluation["extracted_iocs"], ensure_ascii=False),
                    evaluation["sector"],
                    evaluation["sector_authority"],
                    payload.operator_label,
                    payload.designated_officer,
                    detected_iso,
                    now_iso,
                    now_iso,
                    evaluation["category_id"],
                    evaluation["category_label"],
                    evaluation["mitre_attack"],
                    evaluation["nist_sp_800_61"],
                    json.dumps(evaluation["category_scores"], ensure_ascii=False),
                    evaluation["severity_level"],
                    evaluation["severity_score"],
                    json.dumps(evaluation["triggered_rules"], ensure_ascii=False),
                    json.dumps(evaluation["art24_context"], ensure_ascii=False),
                    int(evaluation["art35_required"]),
                    evaluation["art35_reason"],
                    int(evaluation["cdp_72h_required"]),
                    evaluation["cdp_reason"],
                    int(evaluation["transborder_impact"]),
                    json.dumps(evaluation["confinement_checklist"], ensure_ascii=False),
                    evaluation["report_description"],
                    evaluation["report_root_cause"],
                    evaluation["report_mitigation"],
                    evaluation["report_transborder"],
                ),
            )

            add_action_log(
                conn,
                inc_id,
                now_iso,
                "CREATED",
                payload.designated_officer or "Opérateur SOC",
                f"Dossier {ref} créé. Qualification initiale : {evaluation['severity_level']} ({evaluation['severity_score']}/100) — {evaluation['category_label']}.",
            )
            created = _get_incident_or_404(conn, inc_id)
            return _enrich_incident(conn, created)

    @app.get("/api/incidents/{incident_id}")
    def get_incident(incident_id: str) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
            return _enrich_incident(conn, inc)

    @app.patch("/api/incidents/{incident_id}")
    def update_incident(incident_id: str, payload: IncidentUpdate) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
            now_iso = datetime.now(timezone.utc).isoformat()

            new_sector = payload.sector if payload.sector is not None else inc["sector"]
            new_pii = (
                payload.personal_data_suspected
                if payload.personal_data_suspected is not None
                else inc["cdp_72h_required"]
            )
            new_trans = (
                payload.transborder_suspected
                if payload.transborder_suspected is not None
                else inc["transborder_impact"]
            )
            new_art24 = (
                payload.art24_context.model_dump()
                if payload.art24_context is not None
                else inc["art24_context"]
            )

            re_eval_needed = any(
                v is not None
                for v in (
                    payload.sector,
                    payload.personal_data_suspected,
                    payload.transborder_suspected,
                    payload.art24_context,
                )
            )

            updates: dict[str, Any] = {"updated_at": now_iso}
            if payload.title is not None:
                updates["title"] = payload.title
            if payload.operator_label is not None:
                updates["operator_label"] = payload.operator_label
            if payload.designated_officer is not None:
                updates["designated_officer"] = payload.designated_officer
            if payload.detected_at is not None:
                updates["detected_at"] = parse_utc(payload.detected_at).isoformat()
            if payload.report_description is not None:
                updates["report_description"] = payload.report_description
            if payload.report_root_cause is not None:
                updates["report_root_cause"] = payload.report_root_cause
            if payload.report_mitigation is not None:
                updates["report_mitigation"] = payload.report_mitigation
            if payload.report_transborder is not None:
                updates["report_transborder"] = payload.report_transborder
            if payload.executive_summary is not None:
                updates["executive_summary"] = payload.executive_summary
            if payload.status is not None:
                updates["status"] = payload.status

            if re_eval_needed:
                previous_ai = next((r["ai"] for r in inc["triggered_rules"] if r.get("ai")), None)
                ev = evaluate_incident(
                    ai_opinion=previous_ai,
                    raw_alert=inc["raw_alert"],
                    source_format=inc["source_format"],
                    sector=new_sector,
                    personal_data_suspected=new_pii,
                    transborder_suspected=new_trans,
                    art24_context=new_art24,
                )
                updates.update(
                    {
                        "sector": ev["sector"],
                        "sector_authority": ev["sector_authority"],
                        "severity_level": ev["severity_level"],
                        "severity_score": ev["severity_score"],
                        "triggered_rules": json.dumps(ev["triggered_rules"], ensure_ascii=False),
                        "art24_context": json.dumps(ev["art24_context"], ensure_ascii=False),
                        "art35_required": int(ev["art35_required"]),
                        "art35_reason": ev["art35_reason"],
                        "cdp_72h_required": int(ev["cdp_72h_required"]),
                        "cdp_reason": ev["cdp_reason"],
                        "transborder_impact": int(ev["transborder_impact"]),
                    }
                )
                add_action_log(
                    conn,
                    incident_id,
                    now_iso,
                    "REQUALIFIED",
                    inc.get("designated_officer") or "Opérateur SOC",
                    f"Contexte juridique mis à jour : {ev['severity_level']} ({ev['severity_score']}/100).",
                )

            # Toute modification du contenu invalide un éventuel visa précédent
            signed = (
                "title", "operator_label", "designated_officer", "detected_at", "sector",
                "report_description", "report_root_cause", "report_mitigation",
                "report_transborder", "executive_summary", "severity_score",
                "art24_context", "cdp_72h_required", "transborder_impact",
            )

            def _changed(key: str) -> bool:
                old, new = inc[key], updates[key]
                if isinstance(old, dict):
                    new = json.loads(new)
                return old != new

            if any(k in updates and _changed(k) for k in signed):
                updates.update(_REVOKE_VISA)

            cols = ", ".join(f"{k} = ?" for k in updates)
            vals = list(updates.values()) + [incident_id]
            conn.execute(f"UPDATE incidents SET {cols} WHERE id = ?", vals)

            updated = _get_incident_or_404(conn, incident_id)
            return _enrich_incident(conn, updated)

    @app.patch("/api/incidents/{incident_id}/confinement/{action_id}")
    def update_confinement(
        incident_id: str, action_id: str, payload: ConfinementUpdate
    ) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
            now_iso = datetime.now(timezone.utc).isoformat()
            checklist = inc["confinement_checklist"]
            found = None
            for item in checklist:
                if item["id"] == action_id:
                    item["done"] = payload.done
                    item["done_at"] = now_iso[:19].replace("T", " ") + " UTC" if payload.done else ""
                    item["note"] = payload.note
                    found = item
                    break
            if not found:
                raise HTTPException(status_code=404, detail="Action de confinement introuvable.")

            conn.execute(
                "UPDATE incidents SET confinement_checklist = ?, updated_at = ? WHERE id = ?",
                (json.dumps(checklist, ensure_ascii=False), now_iso, incident_id),
            )
            _revoke_visa(conn, incident_id)
            state_txt = "exécutée" if payload.done else "rouverte"
            add_action_log(
                conn,
                incident_id,
                now_iso,
                "CONFINEMENT",
                payload.actor,
                f"Mesure « {found['title']} » marquée {state_txt}."
                + (f" Note : {payload.note}" if payload.note else ""),
            )
            updated = _get_incident_or_404(conn, incident_id)
            return _enrich_incident(conn, updated)

    @app.post("/api/incidents/{incident_id}/logs")
    def create_log(incident_id: str, payload: ActionLogCreate) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            _get_incident_or_404(conn, incident_id)
            now_iso = datetime.now(timezone.utc).isoformat()
            add_action_log(
                conn, incident_id, now_iso, payload.action_type, payload.actor, payload.message
            )
            updated = _get_incident_or_404(conn, incident_id)
            return _enrich_incident(conn, updated)

    @app.post("/api/incidents/{incident_id}/summarize")
    async def summarize_incident(
        incident_id: str, payload: SummarizeRequest | None = None
    ) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
        model = payload.model if payload else None
        res = await generate_executive_summary(inc, preferred_model=model)
        now_iso = datetime.now(timezone.utc).isoformat()
        with get_connection(db_path) as conn:
            conn.execute(
                "UPDATE incidents SET executive_summary = ?, summary_provider = ?, updated_at = ? WHERE id = ?",
                (res["summary"], res["provider"], now_iso, incident_id),
            )
            _revoke_visa(conn, incident_id)
            add_action_log(
                conn,
                incident_id,
                now_iso,
                "SUMMARY",
                "Assistant local",
                f"Synthèse exécutive générée via {res['provider']}.",
            )
            updated = _get_incident_or_404(conn, incident_id)
            return {
                "incident": _enrich_incident(conn, updated),
                "provider": res["provider"],
                "ollama_available": res["ollama_available"],
            }

    @app.post("/api/incidents/{incident_id}/ai-analysis")
    async def ai_analysis(incident_id: str) -> dict[str, Any]:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
        result = await analyze_incident(inc)
        if result is None:
            raise HTTPException(
                status_code=503,
                detail="IA indisponible ou réponse invalide. Vérifiez qu'Ollama est lancé, puis relancez.",
            )
        now_iso = datetime.now(timezone.utc).isoformat()
        with get_connection(db_path) as conn:
            conn.execute(
                "UPDATE incidents SET ai_analysis = ?, updated_at = ? WHERE id = ?",
                (json.dumps(result, ensure_ascii=False), now_iso, incident_id),
            )
            _revoke_visa(conn, incident_id)
            add_action_log(conn, incident_id, now_iso, "AI_ANALYSIS", "Assistant local",
                           f"Propositions de l'IA générées ({result['model']}).")
            return _enrich_incident(conn, _get_incident_or_404(conn, incident_id))

    @app.post("/api/incidents/{incident_id}/validate")
    def validate_incident(
        incident_id: str, payload: ValidateIncidentRequest
    ) -> dict[str, Any]:
        if not payload.attested:
            raise HTTPException(
                status_code=400,
                detail="L'attestation de relecture humaine est obligatoire avant validation.",
            )
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
            now_iso = datetime.now(timezone.utc).isoformat()
            digest_payload = json.dumps(
                {
                    "reference": inc["reference"],
                    "severity_level": inc["severity_level"],
                    "report_description": inc["report_description"],
                    "report_root_cause": inc["report_root_cause"],
                    "report_mitigation": inc["report_mitigation"],
                    "report_transborder": inc["report_transborder"],
                },
                sort_keys=True,
                ensure_ascii=False,
            )
            sha = hashlib.sha256(digest_payload.encode("utf-8")).hexdigest()[:16]
            conn.execute(
                """
                UPDATE incidents
                SET human_validated = 1, validator_name = ?, validator_role = ?, validated_at = ?,
                    content_sha256 = ?, status = 'PRÊT_TRANSMISSION', updated_at = ?
                WHERE id = ?
                """,
                (
                    payload.validator_name,
                    payload.validator_role,
                    now_iso,
                    sha,
                    now_iso,
                    incident_id,
                ),
            )
            add_action_log(
                conn,
                incident_id,
                now_iso,
                "VALIDATED",
                f"{payload.validator_name} ({payload.validator_role})",
                f"Dossier relu et validé pour transmission (empreinte {sha}).",
            )
            updated = _get_incident_or_404(conn, incident_id)
            return _enrich_incident(conn, updated)

    @app.get("/api/incidents/{incident_id}/pdf")
    def export_pdf(incident_id: str) -> Response:
        with get_connection(db_path) as conn:
            inc = _get_incident_or_404(conn, incident_id)
            enriched = _enrich_incident(conn, inc)
            pdf_bytes = build_incident_pdf(
                enriched, enriched["countdown"], enriched["action_logs"]
            )
            now_iso = datetime.now(timezone.utc).isoformat()
            add_action_log(
                conn,
                incident_id,
                now_iso,
                "PDF_EXPORT",
                inc.get("validator_name") or inc.get("designated_officer") or "Opérateur",
                f"Export PDF généré ({'Validé' if inc['human_validated'] else 'Brouillon non validé'}).",
            )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="SENbastion_{inc["reference"]}.pdf"'
            },
        )

    @app.delete("/api/incidents/{incident_id}")
    def delete_incident(incident_id: str) -> dict[str, str]:
        with get_connection(db_path) as conn:
            _get_incident_or_404(conn, incident_id)
            conn.execute("DELETE FROM incidents WHERE id = ?", (incident_id,))
        return {"status": "deleted"}

    @app.get("/api/maturity/questions")
    def maturity_questions() -> dict[str, Any]:
        bundle = get_rules_bundle()
        return bundle["maturity"]

    @app.get("/api/maturity/latest")
    def maturity_latest() -> dict[str, Any]:
        with get_connection(db_path) as conn:
            row = conn.execute(
                "SELECT * FROM maturity_assessments ORDER BY id DESC LIMIT 1"
            ).fetchone()
            if not row:
                return {"assessment": None}
            data = dict(row)
            data["answers"] = json.loads(data["answers"])
            data["recommendations"] = json.loads(data["recommendations"])
            return {"assessment": data}

    @app.post("/api/maturity/evaluate")
    def maturity_evaluate(payload: MaturityEvaluateRequest) -> dict[str, Any]:
        bundle = get_rules_bundle()
        questions = bundle["maturity"]["questions"]
        points_map = {"oui": 10, "partiel": 5, "non": 0}
        total = 0
        recommendations = []

        for q in questions:
            ans = payload.answers.get(q["id"], "non")
            total += points_map.get(ans, 0)
            if ans != "oui":
                recommendations.append(
                    {
                        "id": q["id"],
                        "article": q["article"],
                        "title": q["title"],
                        "status": ans,
                        "action": f"Mettre en conformité ({q['article']}) : {q['title']}.",
                    }
                )

        if total >= 80:
            level = "AVANCÉE"
        elif total >= 55:
            level = "INTERMÉDIAIRE"
        elif total >= 30:
            level = "ÉMERGENTE"
        else:
            level = "INSUFFISANTE"

        now_iso = datetime.now(timezone.utc).isoformat()
        with get_connection(db_path) as conn:
            cur = conn.execute(
                """
                INSERT INTO maturity_assessments (created_at, assessor_name, score, level, answers, recommendations)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    now_iso,
                    payload.assessor_name,
                    total,
                    level,
                    json.dumps(payload.answers, ensure_ascii=False),
                    json.dumps(recommendations, ensure_ascii=False),
                ),
            )
            assessment_id = cur.lastrowid

        return {
            "id": assessment_id,
            "created_at": now_iso,
            "assessor_name": payload.assessor_name,
            "score": total,
            "level": level,
            "answers": payload.answers,
            "recommendations": recommendations,
        }

    # Montage du frontend compilé s'il existe
    if FRONTEND_DIST.exists():
        assets_dir = FRONTEND_DIST / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}")
        def serve_spa(full_path: str):
            if full_path.startswith("api"):
                raise HTTPException(status_code=404, detail="Route API introuvable.")
            candidate = FRONTEND_DIST / full_path
            if full_path and candidate.exists() and candidate.is_file():
                return FileResponse(str(candidate))
            return FileResponse(str(FRONTEND_DIST / "index.html"))

    return app


app = create_app()
