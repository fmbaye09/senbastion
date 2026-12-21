from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field


SeverityLevel = Literal["CRITIQUE", "ÉLEVÉE", "MODÉRÉE", "FAIBLE"]
Art24Level = Literal["aucun", "modere", "eleve", "majeur"]


class Art24Context(BaseModel):
    art24_a: Art24Level = "aucun"
    art24_b: Art24Level = "aucun"
    art24_c: Art24Level = "aucun"
    art24_d: Art24Level = "aucun"
    art24_e: Art24Level = "aucun"
    art24_f: Art24Level = "aucun"


class IncidentCreate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    raw_alert: str = Field(..., min_length=3)
    source_format: str = "auto"
    sector: str = "energie"
    operator_label: str = "Opérateur désigné comme critique"
    designated_officer: str = ""
    detected_at: str | None = None
    personal_data_suspected: bool = False
    transborder_suspected: bool = False
    art24_context: Art24Context = Field(default_factory=Art24Context)


class IncidentAnalyzeRequest(BaseModel):
    raw_alert: str = Field(..., min_length=3)
    source_format: str = "auto"
    sector: str = "energie"
    personal_data_suspected: bool = False
    transborder_suspected: bool = False
    art24_context: Art24Context = Field(default_factory=Art24Context)


class IncidentUpdate(BaseModel):
    title: str | None = None
    sector: str | None = None
    operator_label: str | None = None
    designated_officer: str | None = None
    detected_at: str | None = None
    personal_data_suspected: bool | None = None
    transborder_suspected: bool | None = None
    art24_context: Art24Context | None = None
    report_description: str | None = None
    report_root_cause: str | None = None
    report_mitigation: str | None = None
    report_transborder: str | None = None
    executive_summary: str | None = None
    status: str | None = None


class ConfinementUpdate(BaseModel):
    done: bool
    note: str = ""
    actor: str = "Opérateur SOC"


class ActionLogCreate(BaseModel):
    action_type: str = "NOTE"
    actor: str = "Opérateur SOC"
    message: str = Field(..., min_length=1, max_length=1000)


class ValidateIncidentRequest(BaseModel):
    validator_name: str = Field(..., min_length=2, max_length=150)
    validator_role: str = Field(..., min_length=2, max_length=150)
    attested: bool = True


class MaturityEvaluateRequest(BaseModel):
    answers: dict[str, Literal["oui", "partiel", "non"]]
    assessor_name: str = "Équipe conformité"


class SummarizeRequest(BaseModel):
    model: str | None = None
