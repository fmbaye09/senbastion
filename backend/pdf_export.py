from __future__ import annotations

import io
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# Palette institutionnelle sobre pour le PDF
COL_PRIMARY = colors.HexColor("#10231C")
COL_BORDER = colors.HexColor("#CBD5D0")
COL_SURFACE = colors.HexColor("#F4F6F4")
COL_TEXT = colors.HexColor("#141A17")
COL_MUTED = colors.HexColor("#4B5952")
COL_CRIT = colors.HexColor("#B42318")
COL_WARN = colors.HexColor("#B45309")
COL_OK = colors.HexColor("#0F6E4A")


def _register_fonts() -> tuple[str, str]:
    """Enregistre une police TTF Unicode (Windows Arial/Segoe UI) pour préserver tous les accents français."""
    candidates = [
        ("SenSans", "C:/Windows/Fonts/arial.ttf", "SenSans-Bold", "C:/Windows/Fonts/arialbd.ttf"),
        ("SenSans", "C:/Windows/Fonts/segoeui.ttf", "SenSans-Bold", "C:/Windows/Fonts/segoeuib.ttf"),
        ("SenSans", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "SenSans-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ]
    for reg_name, reg_path, bold_name, bold_path in candidates:
        if Path(reg_path).exists() and Path(bold_path).exists():
            try:
                if reg_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(reg_name, reg_path))
                if bold_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                return reg_name, bold_name
            except Exception:
                continue
    return "Helvetica", "Helvetica-Bold"


def _p(text: Any, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(str(text or "—")).replace("\n", "<br/>"), style)


def _fmt_utc(iso_str: Any) -> str:
    s = str(iso_str or "").strip()
    if not s:
        return "—"
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    except Exception:
        return s


def _format_seconds_fr(seconds: int) -> str:
    sign = "-" if seconds < 0 else ""
    s = abs(int(seconds))
    h = s // 3600
    m = (s % 3600) // 60
    return f"{sign}{h:02d} h {m:02d} min"


def build_incident_pdf(
    incident: dict[str, Any],
    countdown: dict[str, Any],
    action_logs: list[dict[str, Any]],
) -> bytes:
    font_reg, font_bold = _register_fonts()
    buf = io.BytesIO()

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title=f"SENbastion - {incident['reference']}",
        author="SENbastion",
    )

    styles = getSampleStyleSheet()
    s_title = ParagraphStyle(
        "SenTitle",
        parent=styles["Normal"],
        fontName=font_bold,
        fontSize=15,
        leading=19,
        textColor=colors.white,
    )
    s_subtitle = ParagraphStyle(
        "SenSubtitle",
        parent=styles["Normal"],
        fontName=font_reg,
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#D7E3DD"),
    )
    s_h2 = ParagraphStyle(
        "SenH2",
        parent=styles["Normal"],
        fontName=font_bold,
        fontSize=11,
        leading=14,
        textColor=COL_PRIMARY,
        spaceBefore=10,
        spaceAfter=4,
    )
    s_body = ParagraphStyle(
        "SenBody",
        parent=styles["Normal"],
        fontName=font_reg,
        fontSize=9.2,
        leading=13,
        textColor=COL_TEXT,
    )
    s_small = ParagraphStyle(
        "SenSmall",
        parent=styles["Normal"],
        fontName=font_reg,
        fontSize=8.2,
        leading=11,
        textColor=COL_MUTED,
    )
    s_label = ParagraphStyle(
        "SenLabel",
        parent=styles["Normal"],
        fontName=font_bold,
        fontSize=8.5,
        leading=11,
        textColor=COL_PRIMARY,
    )

    story: list[Any] = []

    # 1. Bandeau d'en-tête officiel
    validated = bool(incident.get("human_validated"))
    status_badge = "VALIDÉ POUR TRANSMISSION" if validated else "BROUILLON NON VALIDÉ — RELECTURE HUMAINE REQUISE"
    header_table = Table(
        [
            [
                _p("SENbastion — Dossier de notification d'incident (Loi n° 2026-20 · Art. 35)", s_title),
            ],
            [
                _p(
                    f"Référence : {incident['reference']}  |  Statut : {status_badge}  |  Confidentialité : Art. 43 (diffusion restreinte)",
                    s_subtitle,
                ),
            ],
        ],
        colWidths=[178 * mm],
    )
    header_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COL_PRIMARY),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, 0), 9),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 2),
                ("TOPPADDING", (0, 1), (-1, 1), 2),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 9),
            ]
        )
    )
    story.append(header_table)
    story.append(Spacer(1, 6 * mm))

    # 2. Cartouche de synthèse réglementaire
    recipients = (
        "1) Autorité nationale de Cybersécurité (CERT national — Art. 31 & 35)\n"
        f"2) {incident['sector_authority']} (Art. 35 & 37)"
    )
    if incident.get("cdp_72h_required"):
        recipients += "\n3) Commission des Données à caractère Personnel (CDP — Art. 13, délai 72 h)"

    gen_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    meta_rows = [
        [_p("Entité concernée", s_label), _p(incident["operator_label"], s_body)],
        [_p("Destinataires légaux", s_label), _p(recipients, s_body)],
        [
            _p("Chronologie & Délai 24 h", s_label),
            _p(
                f"Constat : {_fmt_utc(incident['detected_at'])} | Échéance 24 h : {_fmt_utc(countdown['deadline_24h_iso'])} | "
                f"Temps restant à l'édition : {_format_seconds_fr(countdown['remaining_seconds_24h'])} ({countdown['milestone_label']})",
                s_body,
            ),
        ],
        [
            _p("Qualification & Référentiel", s_label),
            _p(
                f"Gravité : {incident['severity_level']} (Score {incident['severity_score']}/100) — "
                f"{incident['category_label']}\n{incident['mitre_attack']} | {incident['nist_sp_800_61']}",
                s_body,
            ),
        ],
        [_p("Régime applicable", s_label), _p(incident["art35_reason"], s_body)],
        [_p("Date d'édition PDF", s_label), _p(gen_utc, s_body)],
    ]
    meta_table = Table(meta_rows, colWidths=[46 * mm, 132 * mm])
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), COL_SURFACE),
                ("GRID", (0, 0), (-1, -1), 0.5, COL_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 5 * mm))

    decision = incident.get("decision")
    if decision:
        story.append(_p(f"Décision proposée : {decision['verdict']}", s_h2))
        for reason in decision["reasons"]:
            story.append(_p(f"• {reason}", s_body))
        story.append(_p(decision["notice"], s_small))

    ai = incident.get("ai_analysis")
    if ai:
        story.append(_p("Propositions de l'IA (aide à la décision, à vérifier)", s_h2))
        story.append(_p(ai["analysis"], s_body))
        for title, key in (("Causes possibles", "probable_causes"), ("Actions proposées", "proposed_actions"), ("À vérifier", "missing_info")):
            story.append(_p(title, s_label))
            for item in ai[key]:
                story.append(_p(f"• {item}", s_body))

    # 3. Rubrique 1 — Description, gravité et impact (Art. 35 al. 4 §1 & Art. 24)
    story.append(_p("1. Description détaillée de l'incident, gravité et impact (Art. 35 al. 4 §1 & Art. 24)", s_h2))
    story.append(_p(incident["report_description"], s_body))
    if incident.get("executive_summary"):
        story.append(Spacer(1, 2 * mm))
        story.append(_p(f"Synthèse exécutive ({incident.get('summary_provider', 'local')}) :", s_label))
        story.append(_p(incident["executive_summary"], s_body))

    # Règles explicables (top 8)
    all_rules = incident.get("triggered_rules", [])
    rules = all_rules[:10] + [r for r in all_rules[10:] if r.get("ai")]
    if rules:
        story.append(Spacer(1, 3 * mm))
        rule_rows = [[_p("Règle / Critère", s_label), _p("Base légale / Référentiel", s_label), _p("Pts", s_label)]]
        for r in rules:
            pts = f"+{r['points']}" if int(r["points"]) >= 0 else str(r["points"])
            rule_rows.append([_p(r["label"], s_small), _p(r["legal_ref"], s_small), _p(pts, s_small)])
        rule_table = Table(rule_rows, colWidths=[96 * mm, 66 * mm, 16 * mm])
        rule_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), COL_SURFACE),
                    ("GRID", (0, 0), (-1, -1), 0.4, COL_BORDER),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 5),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                    ("TOPPADDING", (0, 0), (-1, -1), 3),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ]
            )
        )
        story.append(rule_table)

    # 4. Rubrique 2 — Type de menace et cause profonde (Art. 35 al. 4 §2)
    story.append(_p("2. Type de menace et cause profonde probable (Art. 35 al. 4 §2)", s_h2))
    story.append(_p(incident["report_root_cause"], s_body))

    # 5. Rubrique 3 — Mesures d'atténuation appliquées et en cours (Art. 35 al. 4 §3)
    story.append(_p("3. Mesures d'atténuation appliquées et en cours (Art. 35 al. 4 §3)", s_h2))
    story.append(_p(incident["report_mitigation"], s_body))
    story.append(Spacer(1, 2 * mm))
    conf_rows = [[_p("État", s_label), _p("Action de confinement", s_label), _p("Horodatage / Note", s_label)]]
    for act in incident.get("confinement_checklist", []):
        state_str = "Exécutée" if act.get("done") else "En cours"
        note_str = f"{act.get('done_at', '')} {act.get('note', '')}".strip() or act.get("phase", "")
        conf_rows.append([_p(state_str, s_small), _p(act["title"], s_small), _p(note_str, s_small)])
    conf_table = Table(conf_rows, colWidths=[24 * mm, 96 * mm, 58 * mm])
    conf_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COL_SURFACE),
                ("GRID", (0, 0), (-1, -1), 0.4, COL_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(conf_table)

    # 6. Rubrique 4 — Impact transfrontière & CDP (Art. 35 al. 4 §4 & Art. 13)
    story.append(_p("4. Impact transfrontière éventuel et obligations connexes (Art. 35 al. 4 §4 & Art. 13)", s_h2))
    story.append(_p(incident["report_transborder"], s_body))
    story.append(Spacer(1, 1.5 * mm))
    story.append(_p(f"Données personnelles (CDP 72 h) : {incident['cdp_reason']}", s_body))

    # 7. Journal horodaté et Visa humain
    story.append(_p("5. Journal horodaté des actions & Visa de validation humaine", s_h2))
    log_rows = [[_p("Horodatage UTC", s_label), _p("Acteur", s_label), _p("Événement", s_label)]]
    for lg in action_logs[-12:]:
        log_rows.append([_p(lg["timestamp"][:19].replace("T", " "), s_small), _p(lg["actor"], s_small), _p(lg["message"], s_small)])
    log_table = Table(log_rows, colWidths=[38 * mm, 36 * mm, 104 * mm])
    log_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), COL_SURFACE),
                ("GRID", (0, 0), (-1, -1), 0.4, COL_BORDER),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(log_table)
    story.append(Spacer(1, 4 * mm))

    visa_text = (
        f"VISA VALIDÉ par {incident.get('validator_name')} ({incident.get('validator_role')}) "
        f"le {_fmt_utc(incident.get('validated_at'))} — Empreinte SHA-256 : {incident.get('content_sha256')}"
        if validated
        else "NON VALIDÉ : ce document est un brouillon de travail et doit être relu et validé par le responsable désigné avant transmission officielle."
    )
    visa_table = Table([[_p(visa_text, s_body)]], colWidths=[178 * mm])
    visa_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), COL_SURFACE),
                ("BOX", (0, 0), (-1, -1), 0.8, COL_OK if validated else COL_WARN),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(visa_table)

    def _draw_footer(canvas, doc_obj):
        canvas.saveState()
        canvas.setFont(font_reg, 8)
        canvas.setFillColor(COL_MUTED)
        canvas.drawString(
            16 * mm,
            10 * mm,
            f"SENbastion · {incident['reference']} · Loi n° 2026-20 (Art. 35 & Art. 43 — Confidentialité)",
        )
        canvas.drawRightString(A4[0] - 16 * mm, 10 * mm, f"Page {doc_obj.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)
    return buf.getvalue()
