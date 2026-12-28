from __future__ import annotations

import io
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas as pdfcanvas
from reportlab.platypus import (
    Image as RLImage,
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ASSETS_DIR = Path(__file__).resolve().parent / "assets"
LOGO_PATH = ASSETS_DIR / "senbastion_emblem.png"

# Palette éditoriale institutionnelle
COL_INK = colors.HexColor("#111827")
COL_BODY = colors.HexColor("#1F2937")
COL_MUTED = colors.HexColor("#6B7280")
COL_SURFACE = colors.HexColor("#F4F6F4")
COL_RULE_LIGHT = colors.HexColor("#E5E7EB")
COL_DANGER = colors.HexColor("#B91C1C")
COL_WARN = colors.HexColor("#B45309")
COL_OK = colors.HexColor("#00853F")
COL_SN_GREEN = colors.HexColor("#00853F")
COL_SN_YELLOW = colors.HexColor("#F5C700")
COL_SN_RED = colors.HexColor("#E31B23")

MARGIN_X = 16 * mm
MARGIN_TOP = 19 * mm
MARGIN_BOTTOM = 20 * mm
PAGE_W, PAGE_H = A4
# SimpleDocTemplate réserve 6 pt de padding gauche/droite dans le Frame interne
FRAME_PAD = 6
CONTENT_W = PAGE_W - 2 * MARGIN_X - 2 * FRAME_PAD
COL_LEFT_W = 54 * mm
COL_RIGHT_W = CONTENT_W - COL_LEFT_W  # ~119.8 mm

SEVERITY_FR = {
    "CRITIQUE": "critique",
    "ÉLEVÉE": "élevée",
    "MODÉRÉE": "modérée",
    "FAIBLE": "faible",
}


def _register_fonts() -> tuple[str, str, str]:
    """Enregistre des polices TTF Unicode (sans + gras + monospace) pour préserver les accents français."""
    sans_candidates = [
        ("SenSans", "C:/Windows/Fonts/segoeui.ttf", "SenSans-Bold", "C:/Windows/Fonts/segoeuib.ttf"),
        ("SenSans", "C:/Windows/Fonts/arial.ttf", "SenSans-Bold", "C:/Windows/Fonts/arialbd.ttf"),
        ("SenSans", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "SenSans-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
    ]
    mono_candidates = [
        ("SenMono", "C:/Windows/Fonts/consola.ttf"),
        ("SenMono", "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"),
    ]

    reg_out, bold_out = "Helvetica", "Helvetica-Bold"
    for reg_name, reg_path, bold_name, bold_path in sans_candidates:
        if Path(reg_path).exists() and Path(bold_path).exists():
            try:
                if reg_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(reg_name, reg_path))
                if bold_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                reg_out, bold_out = reg_name, bold_name
                break
            except Exception:
                continue

    mono_out = "Courier"
    for mono_name, mono_path in mono_candidates:
        if Path(mono_path).exists():
            try:
                if mono_name not in pdfmetrics.getRegisteredFontNames():
                    pdfmetrics.registerFont(TTFont(mono_name, mono_path))
                mono_out = mono_name
                break
            except Exception:
                continue

    return reg_out, bold_out, mono_out


def _p(text: Any, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape(str(text or "—")).replace("\n", "<br/>"), style)


def _parse_dt(iso_str: Any) -> datetime | None:
    s = str(iso_str or "").strip()
    if not s:
        return None
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _fmt_fr_utc(iso_str: Any) -> str:
    dt = _parse_dt(iso_str)
    return dt.strftime("%d/%m/%Y à %H:%M UTC") if dt else (str(iso_str or "—") or "—")


def _fmt_log_ts(iso_str: Any) -> str:
    dt = _parse_dt(iso_str)
    if dt:
        return dt.strftime("%d/%m/%Y\n%H:%M:%S")
    raw = str(iso_str or "—")
    return raw[:19].replace("T", "\n")


def _fmt_duration_fr(seconds: int) -> str:
    s = abs(int(seconds))
    h = s // 3600
    m = (s % 3600) // 60
    return f"{h} h {m:02d} min"


def _clean_rule_label(label: str, legal_ref: str = "", strip_cat_prefix: bool = True) -> str:
    txt = label.strip()
    if strip_cat_prefix and txt.startswith("Catégorie identifiée : "):
        txt = txt[len("Catégorie identifiée : "):]
    if legal_ref and txt.startswith(f"{legal_ref} — "):
        txt = txt[len(legal_ref) + 3:]
    txt = txt.replace("(modere)", "(modéré)").replace("(eleve)", "(élevé)")
    return txt


def _split_phase(phase: str) -> tuple[str, str]:
    """Sépare une phase '0–15 min · Isolation immédiate' ou 'Conformité & Juridique · Loi n° 2026-20'."""
    parts = [p.strip() for p in (phase or "").split("·") if p.strip()]
    if len(parts) == 2:
        left, right = parts
        if right.startswith(("Loi", "Art.", "CDP")):
            return right, left
        return left, right
    return (parts[0], "") if parts else ("—", "")


def _split_description(desc: str) -> tuple[str, str]:
    marker = "Résumé technique de l'alerte :"
    if marker in desc:
        head, tail = desc.split(marker, 1)
        return head.strip(), tail.strip()
    return desc.strip(), ""


def _clean_root_cause(root_cause: str) -> str:
    txt = root_cause.strip()
    for sep in ("Référentiel :", "Indicateurs identifiés :"):
        if sep in txt:
            txt = txt.split(sep, 1)[0].strip()
    return txt


def _make_canvas_cls(reference: str, font_reg: str, font_bold: str, font_mono: str):
    class _NumberedCanvas(pdfcanvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved_page_states: list[dict[str, Any]] = []

        def showPage(self):
            self._saved_page_states.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total = len(self._saved_page_states)
            for state in self._saved_page_states:
                self.__dict__.update(state)
                self._draw_chrome(total)
                super().showPage()
            super().save()

        def _draw_chrome(self, total_pages: int):
            self.saveState()
            page_no = self._pageNumber

            # En-tête discret à partir de la page 2
            x_left = MARGIN_X + FRAME_PAD
            x_right = PAGE_W - MARGIN_X - FRAME_PAD
            if page_no > 1:
                y_hdr = PAGE_H - 13 * mm
                self.setFont(font_bold, 9)
                self.setFillColor(COL_INK)
                self.drawString(x_left, y_hdr, "SENbastion")
                self.setFont(font_mono, 8.8)
                self.setFillColor(COL_MUTED)
                self.drawString(x_left + COL_LEFT_W, y_hdr, reference)

            # Barre tricolore Sénégal au-dessus du pied de page
            bar_y = 15.5 * mm
            seg_w = 6.2 * mm
            bar_h = 1.05 * mm
            for idx, col in enumerate((COL_SN_GREEN, COL_SN_YELLOW, COL_SN_RED)):
                self.setFillColor(col)
                self.rect(x_left + idx * seg_w, bar_y, seg_w, bar_h, stroke=0, fill=1)

            # Pied de page institutionnel + pagination X / N
            foot_y = 10.5 * mm
            self.setFont(font_reg, 8)
            self.setFillColor(COL_MUTED)
            self.drawString(x_left, foot_y, "Loi n° 2026-20 (Art. 35 & Art. 43 — Confidentialité)")
            self.setFont(font_mono, 8.3)
            self.drawRightString(x_right, foot_y, f"{page_no} / {total_pages}")
            self.restoreState()

    return _NumberedCanvas


def build_incident_pdf(
    incident: dict[str, Any],
    countdown: dict[str, Any],
    action_logs: list[dict[str, Any]],
) -> bytes:
    font_reg, font_bold, font_mono = _register_fonts()
    buf = io.BytesIO()

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=MARGIN_X,
        rightMargin=MARGIN_X,
        topMargin=MARGIN_TOP,
        bottomMargin=MARGIN_BOTTOM,
        title=f"SENbastion - {incident['reference']}",
        author="SENbastion",
    )

    base = getSampleStyleSheet()["Normal"]
    s_doc_title = ParagraphStyle("DocTitle", parent=base, fontName=font_bold, fontSize=20, leading=24, textColor=COL_INK)
    s_doc_ref = ParagraphStyle("DocRef", parent=base, fontName=font_mono, fontSize=10, leading=14, textColor=COL_BODY, spaceBefore=2)
    s_doc_meta = ParagraphStyle("DocMeta", parent=base, fontName=font_reg, fontSize=8.3, leading=11.5, textColor=COL_MUTED, spaceBefore=3)

    s_sec_title = ParagraphStyle("SecTitle", parent=base, fontName=font_bold, fontSize=9.5, leading=12.5, textColor=COL_INK)
    s_sec_sub = ParagraphStyle("SecSub", parent=base, fontName=font_reg, fontSize=8.2, leading=11, textColor=COL_MUTED, spaceBefore=2)

    s_kpi = ParagraphStyle("Kpi", parent=base, fontName=font_bold, fontSize=14.2, leading=18.5, textColor=COL_INK)
    s_kpi_danger = ParagraphStyle("KpiDanger", parent=s_kpi, textColor=COL_DANGER)
    s_kpi_warn = ParagraphStyle("KpiWarn", parent=s_kpi, textColor=COL_WARN)
    s_kpi_ok = ParagraphStyle("KpiOk", parent=s_kpi, textColor=COL_OK)

    s_body = ParagraphStyle("Body", parent=base, fontName=font_reg, fontSize=9.1, leading=13, textColor=COL_BODY)
    s_body_bold = ParagraphStyle("BodyBold", parent=s_body, fontName=font_bold, textColor=COL_INK)
    s_subhead = ParagraphStyle("Subhead", parent=base, fontName=font_bold, fontSize=8.8, leading=12, textColor=COL_INK, spaceBefore=6, spaceAfter=2)
    s_muted = ParagraphStyle("Muted", parent=base, fontName=font_reg, fontSize=8.2, leading=11.2, textColor=COL_MUTED)
    s_mono = ParagraphStyle("Mono", parent=base, fontName=font_mono, fontSize=8.2, leading=11.8, textColor=COL_BODY)
    s_mono_muted = ParagraphStyle("MonoMuted", parent=s_mono, fontSize=8.0, leading=11, textColor=COL_MUTED)
    s_pts = ParagraphStyle("Pts", parent=base, fontName=font_mono, fontSize=8.8, leading=12, textColor=COL_BODY, alignment=TA_RIGHT)
    s_status = ParagraphStyle("Status", parent=base, fontName=font_reg, fontSize=8.5, leading=11.5, textColor=COL_BODY, alignment=TA_RIGHT)
    s_status_ok = ParagraphStyle("StatusOk", parent=s_status, fontName=font_bold, textColor=COL_OK)
    s_bullet = ParagraphStyle("Bullet", parent=s_body, leftIndent=10, firstLineIndent=-10, spaceAfter=3)

    def _left_col(title: str, subtitle: str) -> list[Any]:
        items: list[Any] = [_p(title, s_sec_title)]
        if subtitle:
            items.append(_p(subtitle, s_sec_sub))
        return items

    def _section_rows(title: str, subtitle: str, right_blocks: list[Any], keep_together: bool = False) -> Any:
        """Construit une section 2 colonnes avec filet supérieur noir, splittable par défaut."""
        rows: list[list[Any]] = []
        for idx, block in enumerate(right_blocks):
            rows.append([_left_col(title, subtitle) if idx == 0 else "", block])
        tbl = Table(rows, colWidths=[COL_LEFT_W, COL_RIGHT_W])
        tbl.setStyle(
            TableStyle(
                [
                    ("LINEABOVE", (0, 0), (-1, 0), 0.85, COL_INK),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (0, -1), 7 * mm),
                    ("RIGHTPADDING", (1, 0), (1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, 0), 3.6 * mm),
                    ("TOPPADDING", (0, 1), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5 * mm),
                ]
            )
        )
        return KeepTogether([tbl]) if keep_together else tbl

    def _kv_table(pairs: list[tuple[str, Any]], label_w: float = 30 * mm) -> Table:
        rows = [[_p(k, s_body_bold), v if not isinstance(v, str) else _p(v, s_body)] for k, v in pairs]
        t = Table(rows, colWidths=[label_w, COL_RIGHT_W - label_w])
        style_cmds: list[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (0, -1), 3 * mm),
            ("RIGHTPADDING", (1, 0), (1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 2.3 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.3 * mm),
            ("TOPPADDING", (0, 0), (-1, 0), 0),
        ]
        if len(rows) > 1:
            style_cmds.append(("LINEBELOW", (0, 0), (-1, -2), 0.45, COL_RULE_LIGHT))
        t.setStyle(TableStyle(style_cmds))
        return t

    story: list[Any] = []
    validated = bool(incident.get("human_validated"))
    decision = incident.get("decision") or {}
    gen_fr = datetime.now(timezone.utc).strftime("%d/%m/%Y à %H:%M UTC")

    # =========================================================================
    # PAGE 1 — EN-TÊTE + SYNTHÈSE + DOSSIER + MOTIFS DE LA DÉCISION
    # =========================================================================
    logo_cell: Any = ""
    if LOGO_PATH.exists():
        logo_cell = RLImage(str(LOGO_PATH), width=30 * mm, height=28 * mm, kind="proportional")

    title_stack = [
        _p("Notification d’incident", s_doc_title),
        _p(incident["reference"], s_doc_ref),
        _p(f"SENbastion · Édité le {gen_fr} · Diffusion restreinte (Art. 43)", s_doc_meta),
    ]
    hdr_tbl = Table([[logo_cell, title_stack]], colWidths=[COL_LEFT_W, COL_RIGHT_W])
    hdr_tbl.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
            ]
        )
    )
    story.append(hdr_tbl)
    story.append(Spacer(1, 7 * mm))

    # --- Synthèse ---
    sev_txt = SEVERITY_FR.get(incident["severity_level"], str(incident["severity_level"]).lower())
    rem_sec = int(countdown.get("remaining_seconds_24h", 0))
    if incident.get("art35_required"):
        if rem_sec < 0:
            deadline_line = _p(f"Échéance dépassée de {_fmt_duration_fr(rem_sec)}", s_kpi_danger)
        elif rem_sec <= 4 * 3600:
            deadline_line = _p(f"Échéance dans {_fmt_duration_fr(rem_sec)} (urgence H+20)", s_kpi_danger)
        elif rem_sec <= 12 * 3600:
            deadline_line = _p(f"Échéance dans {_fmt_duration_fr(rem_sec)}", s_kpi_warn)
        else:
            deadline_line = _p(f"Échéance dans {_fmt_duration_fr(rem_sec)}", s_kpi_ok)
    else:
        deadline_line = _p("Régime ordinaire (seuils Art. 35 non atteints)", s_kpi_ok)

    verdict_raw = str(decision.get("verdict") or ("Notifier sous 24 h" if incident.get("art35_required") else "Pas de notification sous 24 h à ce stade"))
    verdict_lower = verdict_raw[0].lower() + verdict_raw[1:] if verdict_raw else verdict_raw
    notice_txt = decision.get("notice") or "Proposition de la plateforme, à confirmer par le responsable désigné."
    synth_sub = "Dossier validé pour transmission" if validated else "Brouillon non validé, relecture humaine requise"

    synth_right = [
        _p(f"Gravité {sev_txt}, {incident['severity_score']}/100", s_kpi),
        deadline_line,
        _p(f"Décision proposée : {verdict_lower}", s_kpi),
        Spacer(1, 1.5 * mm),
        _p(notice_txt, s_muted),
    ]
    story.append(_section_rows("Synthèse", synth_sub, [synth_right], keep_together=True))
    story.append(Spacer(1, 5.5 * mm))

    # --- Dossier ---
    dest_lines = [
        "1. Autorité nationale de Cybersécurité (CERT national — Art. 31 & 35)",
        f"2. {incident['sector_authority']} (Art. 35 & 37)",
    ]
    if incident.get("cdp_72h_required"):
        dest_lines.append("3. Commission des Données à caractère Personnel (CDP — Art. 13, délai 72 h)")

    qual_stack = [
        _p(incident["category_label"], s_body),
        _p(incident["mitre_attack"], s_muted),
        _p(incident["nist_sp_800_61"], s_muted),
    ]
    dossier_pairs = [
        ("Entité", incident["operator_label"]),
        ("Destinataires", "\n".join(dest_lines)),
        ("Constat", _fmt_fr_utc(incident["detected_at"])),
        ("Échéance 24 h", _fmt_fr_utc(countdown["deadline_24h_iso"])),
        ("Qualification", qual_stack),
        ("Régime", incident["art35_reason"]),
    ]
    story.append(_section_rows("Dossier", "Loi n° 2026-20, Art. 35", [_kv_table(dossier_pairs)], keep_together=True))
    story.append(Spacer(1, 5.5 * mm))

    # --- Motifs de la décision ---
    all_rules = incident.get("triggered_rules", [])
    top_factors = sorted((r for r in all_rules if not r.get("ai") and int(r["points"]) > 0), key=lambda r: -int(r["points"]))[:3]
    motif_rows = [
        [
            _p(_clean_rule_label(r["label"], r.get("legal_ref", "")), s_body),
            _p(f"+{r['points']}" if int(r["points"]) >= 0 else str(r["points"]), s_pts),
        ]
        for r in top_factors
    ]
    motif_blocks: list[Any] = []
    if motif_rows:
        mt = Table(motif_rows, colWidths=[COL_RIGHT_W - 16 * mm, 16 * mm])
        mt_style: list[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 2.1 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.1 * mm),
            ("TOPPADDING", (0, 0), (-1, 0), 0),
            ("LINEBELOW", (0, 0), (-1, -1), 0.45, COL_RULE_LIGHT),
        ]
        mt.setStyle(TableStyle(mt_style))
        motif_blocks.append(mt)

    ai_reason_line = next(
        (r for r in decision.get("reasons", []) if r.startswith(("Aucun avis", "Avis de l'IA"))),
        "Aucun avis d’IA sur ce dossier : décision fondée sur les règles seules.",
    )
    motif_blocks.append(Spacer(1, 2.5 * mm))
    motif_blocks.append(_p(ai_reason_line, s_muted))
    story.append(_section_rows("Motifs de la décision", "Principaux facteurs des règles", [motif_blocks], keep_together=True))

    story.append(PageBreak())

    # =========================================================================
    # PAGE 2 — 1. DESCRIPTION, GRAVITÉ ET IMPACT + 2. MENACE ET CAUSE PROBABLE
    # =========================================================================
    desc_lead, desc_alert = _split_description(incident.get("report_description", ""))
    sec1_intro: list[Any] = [_p(desc_lead, s_body)]
    if desc_alert:
        sec1_intro.append(_p("Résumé technique de l’alerte", s_subhead))
        sec1_intro.append(_p(desc_alert, s_mono))
    if incident.get("executive_summary"):
        sec1_intro.append(_p("Synthèse exécutive", s_subhead))
        sec1_intro.append(_p(incident["executive_summary"], s_body))
    sec1_intro.append(Spacer(1, 2.5 * mm))

    sec1_rows: list[Any] = [sec1_intro]
    rules_for_table = all_rules[:12] + [r for r in all_rules[12:] if r.get("ai")]
    for idx, r in enumerate(rules_for_table):
        pts_str = f"+{r['points']}" if int(r["points"]) >= 0 else str(r["points"])
        label_clean = _clean_rule_label(r["label"], r.get("legal_ref", ""), strip_cat_prefix=False)
        cell_left = [_p(label_clean, s_body), _p(r.get("legal_ref", ""), s_muted)]
        rt = Table([[cell_left, _p(pts_str, s_pts)]], colWidths=[COL_RIGHT_W - 16 * mm, 16 * mm])
        rt_cmds: list[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 2.2 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2 * mm),
            ("LINEABOVE", (0, 0), (-1, 0), 0.45, COL_RULE_LIGHT),
        ]
        rt.setStyle(TableStyle(rt_cmds))
        sec1_rows.append(rt)

    story.append(_section_rows("1. Description, gravité et impact", "Art. 35 al. 4 §1 et Art. 24", sec1_rows))
    story.append(Spacer(1, 6 * mm))

    # --- 2. Menace et cause probable ---
    cause_text = _clean_root_cause(incident.get("report_root_cause", ""))
    iocs = incident.get("extracted_iocs") or {}
    sec2_pairs: list[tuple[str, Any]] = [
        ("Référentiel", f"{incident['mitre_attack']} | {incident['nist_sp_800_61']}"),
    ]
    if iocs.get("hosts"):
        sec2_pairs.append(("Hôte" if len(iocs["hosts"]) == 1 else "Hôtes", _p(", ".join(iocs["hosts"]), s_mono)))
    if iocs.get("ips"):
        sec2_pairs.append(("IP", _p(", ".join(iocs["ips"]), s_mono)))
    if iocs.get("accounts"):
        sec2_pairs.append(("Compte" if len(iocs["accounts"]) == 1 else "Comptes", _p(", ".join(iocs["accounts"]), s_mono)))
    if iocs.get("hashes"):
        sec2_pairs.append(("Empreintes", _p(", ".join(iocs["hashes"]), s_mono)))

    sec2_right = [
        _p(cause_text, s_body),
        Spacer(1, 3 * mm),
        _kv_table(sec2_pairs, label_w=28 * mm),
    ]
    story.append(_section_rows("2. Menace et cause probable", "Art. 35 al. 4 §2", [sec2_right], keep_together=True))
    story.append(Spacer(1, 6 * mm))

    # =========================================================================
    # 3. MESURES D'ATTÉNUATION + 4. IMPACT TRANSFRONTIÈRE + 5. JOURNAL DES ACTIONS
    # =========================================================================
    sec3_rows: list[Any] = [[_p(incident.get("report_mitigation", ""), s_body), Spacer(1, 2.5 * mm)]]
    for idx, act in enumerate(incident.get("confinement_checklist", [])):
        tag_left, sub_phase = _split_phase(act.get("phase", ""))
        done = bool(act.get("done"))
        detail_bits = [b for b in (sub_phase, act.get("done_at", ""), act.get("note", "")) if b]
        mid_cell = [_p(act["title"], s_body)]
        if detail_bits:
            mid_cell.append(_p(" · ".join(detail_bits), s_muted))
        state_p = _p("Exécutée" if done else "En cours", s_status_ok if done else s_status)
        ct = Table([[_p(tag_left, s_mono), mid_cell, state_p]], colWidths=[27 * mm, COL_RIGHT_W - 45 * mm, 18 * mm])
        ct_cmds: list[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (0, -1), 2.5 * mm),
            ("RIGHTPADDING", (1, 0), (1, -1), 2 * mm),
            ("RIGHTPADDING", (2, 0), (2, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 2.3 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.3 * mm),
        ]
        if idx > 0:
            ct_cmds.append(("LINEABOVE", (0, 0), (-1, 0), 0.45, COL_RULE_LIGHT))
        ct.setStyle(TableStyle(ct_cmds))
        sec3_rows.append(ct)

    checklist_items = incident.get("confinement_checklist", [])
    story.append(
        _section_rows(
            "3. Mesures d’atténuation",
            "Art. 35 al. 4 §3",
            sec3_rows,
            keep_together=len(checklist_items) <= 6,
        )
    )
    story.append(Spacer(1, 6 * mm))

    # --- 4. Impact transfrontière et obligations ---
    sec4_right = [
        _p("Impact transfrontière", ParagraphStyle("Sub0", parent=s_subhead, spaceBefore=0)),
        _p(incident.get("report_transborder", ""), s_body),
        _p("Données personnelles (CDP 72 h)", s_subhead),
        _p(incident.get("cdp_reason", ""), s_body),
    ]
    story.append(_section_rows("4. Impact transfrontière et obligations", "Art. 35 al. 4 §4 et Art. 13", [sec4_right], keep_together=True))
    story.append(Spacer(1, 6 * mm))

    # --- 5. Journal des actions ---
    sec5_rows: list[Any] = []
    for idx, lg in enumerate(action_logs[-15:]):
        ts_p = _p(_fmt_log_ts(lg.get("timestamp")), s_mono_muted)
        ev_cell = [_p(lg.get("actor", "Système"), s_body_bold), _p(lg.get("message", ""), s_body)]
        lt = Table([[ts_p, ev_cell]], colWidths=[27 * mm, COL_RIGHT_W - 27 * mm])
        lt_cmds: list[Any] = [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (0, -1), 3 * mm),
            ("RIGHTPADDING", (1, 0), (1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 2.2 * mm),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.2 * mm),
        ]
        if idx == 0:
            lt_cmds.append(("TOPPADDING", (0, 0), (-1, 0), 0))
        else:
            lt_cmds.append(("LINEABOVE", (0, 0), (-1, 0), 0.45, COL_RULE_LIGHT))
        lt.setStyle(TableStyle(lt_cmds))
        sec5_rows.append(lt)

    if not sec5_rows:
        sec5_rows.append(_p("Aucune entrée consignée.", s_muted))

    # Encadré de visa d'origine SENbastion (identique à la version initiale)
    visa_text = (
        f"VISA VALIDÉ par {incident.get('validator_name')} ({incident.get('validator_role')}) "
        f"le {_fmt_fr_utc(incident.get('validated_at'))} — Empreinte SHA-256 : {incident.get('content_sha256')}"
        if validated
        else "NON VALIDÉ : ce document est un brouillon de travail et doit être relu et validé par le responsable désigné avant transmission officielle."
    )
    visa_box = Table([[_p(visa_text, s_body)]], colWidths=[COL_RIGHT_W])
    visa_box.setStyle(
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
    sec5_rows.append([Spacer(1, 3.5 * mm), visa_box])
    story.append(_section_rows("5. Journal des actions & Visa", "Horodatages en UTC", sec5_rows))

    # =========================================================================
    # ANNEXE — PROPOSITIONS DE L'IA (SI PRÉSENTE)
    # =========================================================================
    ai = incident.get("ai_analysis")
    if ai:
        story.append(Spacer(1, 7 * mm))
        ai_blocks: list[Any] = [_p(ai.get("analysis", ""), s_body)]
        for heading, key in (
            ("Causes possibles", "probable_causes"),
            ("Actions proposées", "proposed_actions"),
            ("À vérifier", "missing_info"),
        ):
            items = ai.get(key) or []
            if items:
                group = [_p(heading, s_subhead)] + [_p(f"–  {item}", s_bullet) for item in items]
                ai_blocks.append(group)
        story.append(_section_rows("Annexe. Propositions de l’IA", "Aide à la décision, à vérifier", ai_blocks))

    canvas_cls = _make_canvas_cls(incident["reference"], font_reg, font_bold, font_mono)
    doc.build(story, canvasmaker=canvas_cls)
    return buf.getvalue()
