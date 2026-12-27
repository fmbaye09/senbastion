from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator

ROOT_DIR = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = ROOT_DIR / "data" / "senbastion.db"


def get_db_path(custom_path: Path | None = None) -> Path:
    path = custom_path or DEFAULT_DB_PATH
    path.parent.mkdir(parents=True, exist_ok=True)
    return path


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    path = get_db_path(db_path)
    conn = sqlite3.connect(str(path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS incidents (
                id TEXT PRIMARY KEY,
                reference TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                raw_alert TEXT NOT NULL,
                source_format TEXT NOT NULL,
                parsed_summary TEXT NOT NULL,
                extracted_iocs TEXT NOT NULL,
                sector TEXT NOT NULL,
                sector_authority TEXT NOT NULL,
                operator_label TEXT NOT NULL,
                designated_officer TEXT NOT NULL DEFAULT '',
                detected_at TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                category_id TEXT NOT NULL,
                category_label TEXT NOT NULL,
                mitre_attack TEXT NOT NULL,
                nist_sp_800_61 TEXT NOT NULL,
                category_scores TEXT NOT NULL,
                severity_level TEXT NOT NULL,
                severity_score INTEGER NOT NULL,
                triggered_rules TEXT NOT NULL,
                art24_context TEXT NOT NULL,
                art35_required INTEGER NOT NULL,
                art35_reason TEXT NOT NULL,
                cdp_72h_required INTEGER NOT NULL,
                cdp_reason TEXT NOT NULL,
                transborder_impact INTEGER NOT NULL,
                confinement_checklist TEXT NOT NULL,
                report_description TEXT NOT NULL,
                report_root_cause TEXT NOT NULL,
                report_mitigation TEXT NOT NULL,
                report_transborder TEXT NOT NULL,
                executive_summary TEXT NOT NULL DEFAULT '',
                summary_provider TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'EN_COURS',
                human_validated INTEGER NOT NULL DEFAULT 0,
                validator_name TEXT NOT NULL DEFAULT '',
                validator_role TEXT NOT NULL DEFAULT '',
                validated_at TEXT NOT NULL DEFAULT '',
                content_sha256 TEXT NOT NULL DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS action_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                incident_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                action_type TEXT NOT NULL,
                actor TEXT NOT NULL,
                message TEXT NOT NULL,
                FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS maturity_assessments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                assessor_name TEXT NOT NULL,
                score INTEGER NOT NULL,
                level TEXT NOT NULL,
                answers TEXT NOT NULL,
                recommendations TEXT NOT NULL
            );
            """
        )
        columns = {r["name"] for r in conn.execute("PRAGMA table_info(incidents)")}
        if "ai_analysis" not in columns:
            conn.execute("ALTER TABLE incidents ADD COLUMN ai_analysis TEXT NOT NULL DEFAULT ''")


JSON_COLUMNS = {
    "extracted_iocs",
    "category_scores",
    "triggered_rules",
    "art24_context",
    "confinement_checklist",
}

BOOL_COLUMNS = {
    "art35_required",
    "cdp_72h_required",
    "transborder_impact",
    "human_validated",
}


def serialize_incident_row(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    data["ai_analysis"] = json.loads(data["ai_analysis"]) if data.get("ai_analysis") else None
    for col in JSON_COLUMNS:
        if col in data and isinstance(data[col], str):
            data[col] = json.loads(data[col])
    for col in BOOL_COLUMNS:
        if col in data:
            data[col] = bool(data[col])
    return data


def add_action_log(
    conn: sqlite3.Connection,
    incident_id: str,
    timestamp: str,
    action_type: str,
    actor: str,
    message: str,
) -> None:
    conn.execute(
        """
        INSERT INTO action_logs (incident_id, timestamp, action_type, actor, message)
        VALUES (?, ?, ?, ?, ?)
        """,
        (incident_id, timestamp, action_type, actor, message),
    )


def has_action_log(conn: sqlite3.Connection, incident_id: str, action_type: str) -> bool:
    cur = conn.execute(
        "SELECT 1 FROM action_logs WHERE incident_id = ? AND action_type = ? LIMIT 1",
        (incident_id, action_type),
    )
    return cur.fetchone() is not None


def get_action_logs(conn: sqlite3.Connection, incident_id: str) -> list[dict[str, Any]]:
    cur = conn.execute(
        "SELECT id, incident_id, timestamp, action_type, actor, message FROM action_logs WHERE incident_id = ? ORDER BY timestamp ASC, id ASC",
        (incident_id,),
    )
    return [dict(r) for r in cur.fetchall()]
