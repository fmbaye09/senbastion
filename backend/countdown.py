from __future__ import annotations

import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any

from backend.database import add_action_log, has_action_log


def parse_utc(iso_str: str) -> datetime:
    cleaned = iso_str.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    dt = datetime.fromisoformat(cleaned)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_countdown(
    detected_at_iso: str,
    cdp_72h_required: bool = False,
    now: datetime | None = None,
) -> dict[str, Any]:
    now_utc = now or datetime.now(timezone.utc)
    detected = parse_utc(detected_at_iso)
    deadline_24h = detected + timedelta(hours=24)
    deadline_72h = detected + timedelta(hours=72)

    elapsed_seconds = max(0, int((now_utc - detected).total_seconds()))
    remaining_24h = int((deadline_24h - now_utc).total_seconds())
    progress_pct = min(100.0, max(0.0, round((elapsed_seconds / 86400.0) * 100.0, 2)))

    elapsed_hours = elapsed_seconds / 3600.0
    if remaining_24h <= 0:
        milestone = "OVERDUE_H24"
        milestone_label = "Échéance 24 h dépassée (Art. 35)"
    elif elapsed_hours >= 20.0:
        milestone = "CRITICAL_H20"
        milestone_label = "Alerte H+20 : transmission imminente requise"
    elif elapsed_hours >= 12.0:
        milestone = "WARNING_H12"
        milestone_label = "Alerte H+12 : mi-parcours du délai légal"
    else:
        milestone = "NORMAL"
        milestone_label = "Dans les délais (< H+12)"

    remaining_72h = int((deadline_72h - now_utc).total_seconds()) if cdp_72h_required else None

    return {
        "detected_at": detected.isoformat(),
        "now_utc": now_utc.isoformat(),
        "deadline_24h_iso": deadline_24h.isoformat(),
        "elapsed_seconds": elapsed_seconds,
        "elapsed_hours": round(elapsed_hours, 2),
        "remaining_seconds_24h": remaining_24h,
        "progress_pct_24h": progress_pct,
        "milestone": milestone,
        "milestone_label": milestone_label,
        "cdp_72h_required": cdp_72h_required,
        "deadline_72h_iso": deadline_72h.isoformat() if cdp_72h_required else None,
        "remaining_seconds_72h": remaining_72h,
    }


def sync_milestone_alerts(
    conn: sqlite3.Connection,
    incident_id: str,
    countdown: dict[str, Any],
    art35_required: bool,
) -> None:
    if not art35_required:
        return
    now_iso = datetime.now(timezone.utc).isoformat()
    elapsed_hours = countdown["elapsed_hours"]
    if elapsed_hours >= 12.0 and not has_action_log(conn, incident_id, "ALERT_H12"):
        add_action_log(
            conn,
            incident_id,
            now_iso,
            "ALERT_H12",
            "Système SENbastion",
            "Palier H+12 franchi : il reste moins de 12 heures pour transmettre la notification Art. 35.",
        )
    if elapsed_hours >= 20.0 and not has_action_log(conn, incident_id, "ALERT_H20"):
        add_action_log(
            conn,
            incident_id,
            now_iso,
            "ALERT_H20",
            "Système SENbastion",
            "Palier critique H+20 franchi : validation humaine et export PDF requis en urgence (< 4 h restantes).",
        )
    if elapsed_hours >= 24.0 and not has_action_log(conn, incident_id, "ALERT_H24"):
        add_action_log(
            conn,
            incident_id,
            now_iso,
            "ALERT_H24",
            "Système SENbastion",
            "Délai légal de 24 heures dépassé (Art. 35). Documenter le motif et transmettre sans délai.",
        )
