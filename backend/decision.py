"""Décision proposée et rapport explicatif, construits uniquement à partir des faits du dossier."""
from __future__ import annotations

from typing import Any

from backend.rules_engine import get_rules_bundle


def build_decision(incident: dict[str, Any]) -> dict[str, Any]:
    rules = incident.get("triggered_rules", [])
    ai_rule = next((r for r in rules if r.get("ai")), None)
    score = incident["severity_score"]
    level = incident["severity_level"]
    notify = bool(incident["art35_required"])

    rules_score = score - (ai_rule["points"] if ai_rule else 0)
    thresholds = get_rules_bundle()["severity"]["severity_thresholds"]
    rules_level = next((t["level"] for t in thresholds if rules_score >= t["min_score"]), "FAIBLE")

    reasons = [f"Gravité retenue : {level} ({score}/100)."]
    factors = sorted((r for r in rules if not r.get("ai") and r["points"] > 0), key=lambda r: -r["points"])
    if factors:
        reasons.append(
            "Principaux facteurs des règles : "
            + " ; ".join(f"{r['label']} (+{r['points']})" for r in factors[:3])
            + "."
        )
    if ai_rule and not ai_rule["points"]:
        # Un avis qui ne relève pas la gravité ne sert pas d'argument dans le rapport
        reasons.append("Avis de l'IA : sans effet sur la décision, fondée sur les règles.")
    elif ai_rule:
        effect = f"il relève le score de {rules_score} ({rules_level}) à {score} ({level})"
        reasons.append(f"Avis de l'IA : {ai_rule['ai']['severity_level']}, {effect}. {ai_rule['evidence']}")
    else:
        reasons.append("Aucun avis d'IA sur ce dossier : décision fondée sur les règles seules.")

    next_actions = [a["title"] for a in incident["confinement_checklist"] if not a["done"]][:3]
    if any(r["id"] == "BASE" for r in rules):
        next_actions = ["Confirmer la cause (panne ou attaque) avant toute mesure technique"] + next_actions[:2]

    return {
        "notify": notify,
        "verdict": "Notifier sous 24 h" if notify else "Pas de notification sous 24 h à ce stade",
        "basis": incident["art35_reason"],
        "reasons": reasons,
        "recipients": (
            ["Autorité nationale de Cybersécurité (CERT national)", incident["sector_authority"]]
            if notify
            else []
        )
        + (["CDP (données personnelles, 72 h)"] if incident["cdp_72h_required"] else []),
        "next_actions": next_actions,
        "notice": "Proposition de la plateforme, à confirmer par le responsable désigné.",
    }
