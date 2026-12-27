from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import yaml

ROOT_DIR = Path(__file__).resolve().parent.parent
RULES_DIR = ROOT_DIR / "rules"


def load_yaml(name: str) -> dict[str, Any]:
    with open(RULES_DIR / name, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def get_rules_bundle() -> dict[str, Any]:
    return {
        "categories": load_yaml("categories.yaml")["categories"],
        "severity": load_yaml("severity_rules.yaml"),
        "maturity": load_yaml("maturity_checklist.yaml"),
    }


def has_pattern(pattern: str, haystack: str) -> bool:
    """Cherche un motif en début de mot ; les motifs courts doivent être un mot entier."""
    p = pattern.lower()
    regex = re.escape(p)
    if p[0].isalnum():
        regex = r"(?<!\w)" + regex
    if len(p) <= 5 and p[-1].isalnum():
        regex += r"s?(?!\w)"
    return re.search(regex, haystack) is not None


UNQUALIFIED = {
    "label": "Incident à qualifier",
    "mitre_attack": "Non déterminé",
    "nist_sp_800_61": "Non déterminé",
    "base_score": 15,
    "probable_cause": "Cause non déterminée à ce stade, analyse en cours.",
    "confinement_actions": [
        {"id": "gen_01", "phase": "Immédiat", "title": "Vérifier la réalité et l'étendue de l'incident", "detail": "Identifier les services, systèmes et utilisateurs touchés."},
        {"id": "gen_02", "phase": "Immédiat", "title": "Conserver les journaux et les éléments de preuve", "detail": "Ne rien effacer ni réinstaller avant analyse (Art. 7)."},
        {"id": "gen_03", "phase": "Qualification", "title": "Désigner un responsable de l'analyse", "detail": "Confirmer la catégorie et la gravité."},
        {"id": "gen_04", "phase": "Qualification", "title": "Évaluer l'obligation de notification", "detail": "Vérifier les critères des articles 24 et 35."},
    ],
}


def parse_raw_alert(raw_alert: str, source_format: str = "auto") -> dict[str, Any]:
    text = raw_alert.strip()
    detected_format = source_format
    parsed_fields: dict[str, Any] = {}

    if source_format in ("auto", "json"):
        try:
            obj = json.loads(text)
            if isinstance(obj, dict):
                detected_format = "json"
                parsed_fields = obj
        except json.JSONDecodeError:
            if source_format == "json":
                detected_format = "text"

    if detected_format == "auto":
        if re.search(r"^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}:\d{2}", text) or re.search(
            r"^[A-Z][a-z]{2}\s+\d+\s+\d{2}:\d{2}:\d{2}", text
        ):
            detected_format = "syslog"
        else:
            detected_format = "text"

    # Extraction d'indicateurs techniques (IOC)
    ips = sorted(set(re.findall(r"\b(?:\d{1,3}\.){3}\d{1,3}\b", text)))
    hosts = sorted(
        set(
            re.findall(
                r"\b(?:[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.(?:local|sn|prod|internal)|srv-[a-zA-Z0-9-]+|db-[a-zA-Z0-9-]+|dc\d+[a-zA-Z0-9.-]*|gw-[a-zA-Z0-9.-]+|vpn-[a-zA-Z0-9.-]+|ot-[a-zA-Z0-9.-]+)\b",
                text,
            )
        )
    )
    hashes = sorted(set(re.findall(r"\b[a-fA-F0-9]{32,64}\b", text)))
    accounts = sorted(
        set(re.findall(r"\b(?:svc-[a-zA-Z0-9_-]+|adm-[a-zA-Z0-9_-]+)\b", text))
    )

    if parsed_fields:
        summary_parts = []
        for k in ("host", "target", "service", "event_type", "alert", "message"):
            if k in parsed_fields and parsed_fields[k]:
                summary_parts.append(f"{k}: {parsed_fields[k]}")
        parsed_summary = " | ".join(summary_parts) if summary_parts else text[:240]
        searchable = f"{text} " + " ".join(str(v) for v in parsed_fields.values())
    else:
        parsed_summary = text[:260]
        searchable = text

    return {
        "detected_format": detected_format,
        "parsed_fields": parsed_fields,
        "parsed_summary": parsed_summary,
        "searchable_lower": searchable.lower(),
        "extracted_iocs": {
            "ips": ips,
            "hosts": hosts,
            "hashes": hashes,
            "accounts": accounts,
        },
    }


def evaluate_incident(
    raw_alert: str,
    source_format: str = "auto",
    sector: str = "energie",
    personal_data_suspected: bool = False,
    transborder_suspected: bool = False,
    art24_context: dict[str, str] | None = None,
    ai_opinion: dict[str, str] | None = None,
) -> dict[str, Any]:
    bundle = get_rules_bundle()
    categories = bundle["categories"]
    sev_cfg = bundle["severity"]

    parsed = parse_raw_alert(raw_alert, source_format)
    haystack = parsed["searchable_lower"]

    triggered_rules: list[dict[str, Any]] = []
    category_scores: dict[str, int] = {}

    # 1. Classification multi-catégories
    for cat_id, cat in categories.items():
        cat_points = 0
        for kw in cat.get("keywords", []):
            pat = kw["pattern"].lower()
            if has_pattern(pat, haystack):
                pts = int(kw["weight"])
                cat_points += pts
                triggered_rules.append(
                    {
                        "id": f"KW-{cat_id.upper()}-{pat}",
                        "label": kw["label"],
                        "category": cat_id,
                        "points": pts,
                        "source": "categories.yaml",
                        "evidence": f"Motif détecté : « {kw['pattern']} »",
                        "legal_ref": "Classification MITRE ATT&CK / NIST SP 800-61",
                    }
                )
        category_scores[cat_id] = cat_points

    best_cat_id = max(category_scores, key=lambda k: category_scores[k])
    if category_scores[best_cat_id] == 0:
        # Aucun mot-clé reconnu : la catégorie proposée par l'IA est retenue
        best_cat_id = ai_opinion["category_id"] if ai_opinion else "non_qualifie"

    chosen_cat = categories.get(best_cat_id, UNQUALIFIED)
    cat_matched_points = category_scores.get(best_cat_id, 0)
    # Score de base de la catégorie uniquement si au moins un signal correspond, sinon base minimale
    base_cat_score = int(chosen_cat["base_score"]) if cat_matched_points > 0 else 15

    # Filtrer les règles affichées pour mettre en avant la catégorie retenue et les signaux transverses
    category_rules = [r for r in triggered_rules if r["category"] == best_cat_id]
    if cat_matched_points > 0:
        category_rules.insert(
            0,
            {
                "id": f"CAT-{best_cat_id.upper()}",
                "label": f"Catégorie identifiée : {chosen_cat['label']}",
                "category": best_cat_id,
                "points": base_cat_score,
                "source": "categories.yaml",
                "evidence": f"Score d'affinité catégorie = {cat_matched_points} pts",
                "legal_ref": chosen_cat["mitre_attack"],
            },
        )

    else:
        category_rules.insert(
            0,
            {
                "id": "BASE",
                "label": "Score de base d'une alerte",
                "category": best_cat_id,
                "points": base_cat_score,
                "source": "moteur de règles",
                "evidence": "Aucun mot-clé de catégorie reconnu",
                "legal_ref": "Règle interne",
            },
        )

    total_score = base_cat_score + min(30, cat_matched_points)

    # 2. Signaux techniques transverses
    pii_detected = bool(personal_data_suspected)
    transborder_detected = bool(transborder_suspected)

    for sig in sev_cfg.get("technical_signals", []):
        matched_pat = next((p for p in sig["patterns"] if has_pattern(p, haystack)), None)
        if matched_pat:
            pts = int(sig["points"])
            total_score += pts
            if sig.get("flag") == "personal_data":
                pii_detected = True
            if sig.get("flag") == "transborder":
                transborder_detected = True
            category_rules.append(
                {
                    "id": sig["id"].upper(),
                    "label": sig["label"],
                    "category": "signal_technique",
                    "points": pts,
                    "source": "severity_rules.yaml",
                    "evidence": f"Signal détecté : « {matched_pat} »",
                    "legal_ref": sig["legal_ref"],
                }
            )

    # 3. Critères légaux non cumulatifs de l'Article 24
    ctx = art24_context or {}
    normalized_art24: dict[str, str] = {}
    has_majeur_art24 = False
    has_eleve_art24 = False

    for crit in sev_cfg.get("article_24_criteria", []):
        cid = crit["id"]
        lvl = ctx.get(cid, "aucun")
        if lvl not in crit["levels"]:
            lvl = "aucun"
        normalized_art24[cid] = lvl
        pts = int(crit["levels"][lvl])
        if lvl == "majeur":
            has_majeur_art24 = True
        if lvl == "eleve":
            has_eleve_art24 = True
        if pts > 0:
            total_score += pts
            category_rules.append(
                {
                    "id": cid.upper(),
                    "label": f"{crit['code']} — {crit['label']} ({lvl})",
                    "category": "article_24",
                    "points": pts,
                    "source": "severity_rules.yaml",
                    "evidence": f"Niveau évalué : {lvl}",
                    "legal_ref": crit["code"],
                }
            )

    # Clamp 0..100
    final_score = max(0, min(100, int(total_score)))

    # Détermination du niveau de gravité
    severity_level = "FAIBLE"
    for th in sev_cfg["severity_thresholds"]:
        if final_score >= int(th["min_score"]):
            severity_level = th["level"]
            break

    # Avis IA : peut relever la gravité, jamais l'abaisser
    if ai_opinion:
        floors = {th["level"]: int(th["min_score"]) for th in sev_cfg["severity_thresholds"]}
        points = max(0, floors[ai_opinion["severity_level"]] - final_score)
        final_score += points
        if points:
            severity_level = ai_opinion["severity_level"]
        opinion_label = (
            f"Avis IA : {ai_opinion['severity_level']}, {categories[ai_opinion['category_id']]['label']}"
        )
        evidence = ai_opinion["justification"]
        if not points:
            opinion_label = "Avis IA sans effet sur la gravité"
            evidence = "La qualification repose sur les règles."
        category_rules.append(
            {
                "id": "AI-OPINION",
                "label": opinion_label,
                "category": "avis_ia",
                "points": points,
                "source": f"ollama:{ai_opinion['model']}",
                "evidence": evidence,
                "legal_ref": "Aide à la décision, à confirmer par le responsable",
                "ai": ai_opinion,
            }
        )

    # 4. Déclenchement juridique Art. 35 (24 h) vs Art. 9 (régime ordinaire)
    art35_required = (
        severity_level in ("CRITIQUE", "ÉLEVÉE")
        or has_majeur_art24
        or (has_eleve_art24 and final_score >= 45)
    )
    if art35_required:
        art35_reason = (
            "Notification obligatoire sans délai et sous 24 h simultanément à l'Autorité nationale de Cybersécurité "
            "(CERT national) et à l'Autorité sectorielle (Loi n° 2026-20, Art. 35)."
        )
    else:
        art35_reason = (
            "Seuils critiques Art. 35 / Art. 24 non atteints à ce stade. Maintenir une vigilance documentée, "
            "notifier un prestataire agréé (Art. 9 / Art. 15) si perturbation significative, ou procéder à une déclaration volontaire à l'ANC."
        )

    cdp_72h_required = pii_detected
    if cdp_72h_required:
        cdp_reason = (
            "Violation de données à caractère personnel suspectée : notification requise auprès de la CDP et information "
            "des personnes concernées sous 72 h (Art. 13, sauf allongement écrit accordé par l'ANC)."
        )
    else:
        cdp_reason = "Aucune donnée à caractère personnel détectée à ce stade."

    # Secteur & autorité
    sectors_map = {s["id"]: s for s in sev_cfg.get("sectors", [])}
    sector_info = sectors_map.get(
        sector,
        {
            "id": sector,
            "label": "Opérateur désigné comme critique",
            "authority": "Autorité sectorielle compétente",
        },
    )

    # Checklist de confinement initialisée
    confinement_checklist = [
        {
            "id": act["id"],
            "phase": act["phase"],
            "title": act["title"],
            "detail": act["detail"],
            "done": False,
            "done_at": "",
            "note": "",
        }
        for act in chosen_cat.get("confinement_actions", [])
    ]

    # Brouillons des 4 rubriques Art. 35 al. 4
    iocs_flat = []
    if parsed["extracted_iocs"]["hosts"]:
        iocs_flat.append("Hôtes : " + ", ".join(parsed["extracted_iocs"]["hosts"]))
    if parsed["extracted_iocs"]["ips"]:
        iocs_flat.append("IP : " + ", ".join(parsed["extracted_iocs"]["ips"]))
    if parsed["extracted_iocs"]["accounts"]:
        iocs_flat.append("Comptes : " + ", ".join(parsed["extracted_iocs"]["accounts"]))
    iocs_str = " ; ".join(iocs_flat) if iocs_flat else "Aucun indicateur réseau extrait automatiquement."

    report_description = (
        f"Incident de type « {chosen_cat['label']} » qualifié au niveau de gravité {severity_level} "
        f"(score explicable {final_score}/100). Résumé technique de l'alerte : {parsed['parsed_summary']}"
    )
    report_root_cause = (
        f"{chosen_cat['probable_cause']} Référentiel : {chosen_cat['mitre_attack']} | {chosen_cat['nist_sp_800_61']}. "
        f"Indicateurs identifiés : {iocs_str}"
    )
    report_mitigation = (
        "Mesures d'endiguement à engager selon la fiche opérationnelle (état détaillé ci-dessous). "
        "Journaux système et réseau à conserver au moins 6 mois (Art. 7)."
    )
    if cat_matched_points == 0:
        # Aucun indice technique : ne pas déclarer une attaque qui n'est pas établie
        report_root_cause = (
            "Cause non confirmée à ce stade : panne technique ou acte malveillant, analyse en cours. "
            f"Indicateurs identifiés : {iocs_str}"
        )
    if best_cat_id == "rancongiciel":
        report_mitigation += " Rappel Art. 14 & 29 : paiement de rançon exclu des contrats d'assurance ; dépôt de plainte judiciaire requis."

    if transborder_detected:
        report_transborder = (
            "Impact transfrontière potentiel identifié (interconnexions ou flux sous-régionaux UEMOA/CEDEAO). "
            "Coordination internationale envisageable par l'ANC conformément aux accords applicables (Art. 35 al. 7 & Art. 45)."
        )
    else:
        report_transborder = "Aucun impact transfrontière identifié d'après les éléments disponibles à ce stade."

    return {
        "source_format": parsed["detected_format"],
        "parsed_summary": parsed["parsed_summary"],
        "extracted_iocs": parsed["extracted_iocs"],
        "sector": sector_info["id"],
        "sector_authority": sector_info["authority"],
        "category_id": best_cat_id,
        "category_label": chosen_cat["label"],
        "mitre_attack": chosen_cat["mitre_attack"],
        "nist_sp_800_61": chosen_cat["nist_sp_800_61"],
        "category_scores": category_scores,
        "severity_level": severity_level,
        "severity_score": final_score,
        "triggered_rules": category_rules,
        "art24_context": normalized_art24,
        "art35_required": art35_required,
        "art35_reason": art35_reason,
        "cdp_72h_required": cdp_72h_required,
        "cdp_reason": cdp_reason,
        "transborder_impact": transborder_detected,
        "confinement_checklist": confinement_checklist,
        "report_description": report_description,
        "report_root_cause": report_root_cause,
        "report_mitigation": report_mitigation,
        "report_transborder": report_transborder,
        "sanctions_reference": sev_cfg.get("sanctions_reference", {}),
    }
