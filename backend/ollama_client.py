from __future__ import annotations

from typing import Any
import httpx

OLLAMA_BASE_URL = "http://127.0.0.1:11434"


async def check_ollama_status() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=2.0) as client:
            resp = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            if resp.status_code == 200:
                data = resp.json()
                models = [m.get("name") for m in data.get("models", []) if m.get("name")]
                return {
                    "available": True,
                    "endpoint": OLLAMA_BASE_URL,
                    "models": models,
                    "default_model": models[0] if models else None,
                }
    except Exception:
        pass
    return {
        "available": False,
        "endpoint": OLLAMA_BASE_URL,
        "models": [],
        "default_model": None,
    }


def deterministic_summary(incident: dict[str, Any]) -> str:
    checklist = incident.get("confinement_checklist", [])
    done_actions = [a["title"] for a in checklist if a.get("done")]
    pending_actions = [a["title"] for a in checklist if not a.get("done")]
    rules_count = len(incident.get("triggered_rules", []))

    mitigation_txt = (
        f"Confinement ({len(done_actions)}/{len(checklist)} mesures exécutées) : {'; '.join(done_actions)}."
        if done_actions
        else f"Confinement ({len(done_actions)}/{len(checklist)} mesures exécutées) en cours d'initialisation."
    )
    next_txt = (
        f"Priorités immédiates restantes : {'; '.join(pending_actions[:2])}."
        if pending_actions
        else "Toutes les actions de confinement initiales ont été cochées."
    )
    regime_txt = (
        "Notification obligatoire sous 24 h à l'ANC/CERT national et à l'Autorité sectorielle (Art. 35)."
        if incident.get("art35_required")
        else "Seuils critiques Art. 35 non atteints : régime de vigilance / Art. 9."
    )
    cdp_txt = (
        " Notification parallèle CDP sous 72 h requise (Art. 13)."
        if incident.get("cdp_72h_required")
        else ""
    )
    trans_txt = (
        " Impact transfrontière potentiel à signaler (Art. 35 al. 4)."
        if incident.get("transborder_impact")
        else ""
    )

    return (
        f"Dossier {incident['reference']} ({incident['severity_level']}, {incident['severity_score']}/100) — "
        f"{incident['category_label']} affectant un {incident['operator_label']}, appuyé sur {rules_count} règle(s) et critère(s) explicables. "
        f"{mitigation_txt} {next_txt} {regime_txt}{cdp_txt}{trans_txt} "
        "Synthèse générée localement pour relecture et visa humain avant transmission."
    )


async def generate_executive_summary(
    incident: dict[str, Any],
    preferred_model: str | None = None,
) -> dict[str, str | bool]:
    status = await check_ollama_status()
    model_name = preferred_model or status.get("default_model")

    if status["available"] and model_name:
        prompt = (
            "Tu es un assistant de conformité cybersécurité au Sénégal (Loi n° 2026-20, Art. 35). "
            "Rédige en français une synthèse exécutive concise (5 à 7 lignes maximum), factuelle et sobre, "
            "strictement basée sur les faits ci-dessous sans rien inventer :\n"
            f"- Référence : {incident['reference']}\n"
            f"- Entité : {incident['operator_label']}\n"
            f"- Catégorie : {incident['category_label']} ({incident['mitre_attack']})\n"
            f"- Gravité : {incident['severity_level']} ({incident['severity_score']}/100)\n"
            f"- Description : {incident['report_description']}\n"
            f"- Cause probable : {incident['report_root_cause']}\n"
            f"- Mesures : {incident['report_mitigation']}\n"
            f"- Transfrontière : {incident['report_transborder']}\n"
            f"- Données personnelles (CDP 72h) : {'Oui' if incident.get('cdp_72h_required') else 'Non'}\n"
        )
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                resp = await client.post(
                    f"{OLLAMA_BASE_URL}/api/generate",
                    json={"model": model_name, "prompt": prompt, "stream": False},
                )
                if resp.status_code == 200:
                    text = (resp.json().get("response") or "").strip()
                    if text:
                        return {
                            "summary": text,
                            "provider": f"ollama:{model_name}",
                            "ollama_available": True,
                        }
        except Exception:
            pass

    return {
        "summary": deterministic_summary(incident),
        "provider": "local_deterministic",
        "ollama_available": bool(status["available"]),
    }
