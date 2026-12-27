export type SeverityLevel = "CRITIQUE" | "ÉLEVÉE" | "MODÉRÉE" | "FAIBLE";
export type Art24Level = "aucun" | "modere" | "eleve" | "majeur";

export interface Art24Context {
  art24_a: Art24Level;
  art24_b: Art24Level;
  art24_c: Art24Level;
  art24_d: Art24Level;
  art24_e: Art24Level;
  art24_f: Art24Level;
}

export interface TriggeredRule {
  id: string;
  label: string;
  category: string;
  points: number;
  source: string;
  evidence: string;
  legal_ref: string;
}

export interface ConfinementAction {
  id: string;
  phase: string;
  title: string;
  detail: string;
  done: boolean;
  done_at: string;
  note: string;
}

export interface ActionLog {
  id: number;
  incident_id: string;
  timestamp: string;
  action_type: string;
  actor: string;
  message: string;
}

export interface CountdownInfo {
  detected_at: string;
  now_utc: string;
  deadline_24h_iso: string;
  elapsed_seconds: number;
  elapsed_hours: number;
  remaining_seconds_24h: number;
  progress_pct_24h: number;
  milestone: "NORMAL" | "WARNING_H12" | "CRITICAL_H20" | "OVERDUE_H24";
  milestone_label: string;
  cdp_72h_required: boolean;
  deadline_72h_iso: string | null;
  remaining_seconds_72h: number | null;
}

export interface Decision {
  notify: boolean;
  verdict: string;
  basis: string;
  reasons: string[];
  recipients: string[];
  next_actions: string[];
  notice: string;
}

export interface AiAnalysis {
  analysis: string;
  probable_causes: string[];
  proposed_actions: string[];
  missing_info: string[];
  model: string;
}

export interface Incident {
  ai_analysis: AiAnalysis | null;
  decision: Decision;
  id: string;
  reference: string;
  title: string;
  raw_alert: string;
  source_format: string;
  parsed_summary: string;
  extracted_iocs: {
    ips: string[];
    hosts: string[];
    hashes: string[];
    accounts: string[];
  };
  sector: string;
  sector_authority: string;
  operator_label: string;
  designated_officer: string;
  detected_at: string;
  created_at: string;
  updated_at: string;
  category_id: string;
  category_label: string;
  mitre_attack: string;
  nist_sp_800_61: string;
  category_scores: Record<string, number>;
  severity_level: SeverityLevel;
  severity_score: number;
  triggered_rules: TriggeredRule[];
  art24_context: Art24Context;
  art35_required: boolean;
  art35_reason: string;
  cdp_72h_required: boolean;
  cdp_reason: string;
  transborder_impact: boolean;
  confinement_checklist: ConfinementAction[];
  report_description: string;
  report_root_cause: string;
  report_mitigation: string;
  report_transborder: string;
  executive_summary: string;
  summary_provider: string;
  status: string;
  human_validated: boolean;
  validator_name: string;
  validator_role: string;
  validated_at: string;
  content_sha256: string;
  countdown: CountdownInfo;
  action_logs: ActionLog[];
}

export interface IncidentStats {
  total: number;
  art35_active: number;
  cdp_active: number;
  alerts_h12: number;
  alerts_h20: number;
  overdue_h24: number;
  validated: number;
}

export interface SectorInfo {
  id: string;
  label: string;
  authority: string;
}

export interface Art24CriterionDef {
  id: keyof Art24Context;
  code: string;
  label: string;
  description: string;
  levels: Record<Art24Level, number>;
}

export interface SampleIncident {
  id: string;
  title: string;
  format: string;
  sector: string;
  operator_label: string;
  detected_hours_ago: number;
  personal_data_suspected: boolean;
  transborder_suspected: boolean;
  art24_context: Art24Context;
  raw_alert: string;
  expected_category: string;
  expected_severity: SeverityLevel;
  expected_art35: boolean;
  expected_cdp: boolean;
}

export interface MetaBundle {
  legal_framework: {
    law_name: string;
    journal_officiel: string;
    notification_deadline_hours: number;
    cdp_deadline_hours: number;
    log_retention_months: number;
    recipients_iic: string[];
    recipient_personal_data: string;
    ordinary_regime_note: string;
  };
  sectors: SectorInfo[];
  article_24_criteria: Art24CriterionDef[];
  sanctions_reference: {
    administrative: string[];
    penal_corporate: string[];
    penal_individual: string[];
  };
  categories: Array<{
    id: string;
    label: string;
    mitre_attack: string;
    nist_sp_800_61: string;
  }>;
  samples: SampleIncident[];
}

export interface OllamaStatus {
  available: boolean;
  endpoint: string;
  models: string[];
  default_model: string | null;
}

export interface MaturityQuestion {
  id: string;
  article: string;
  title: string;
  question: string;
}

export interface MaturityAssessment {
  id: number;
  created_at: string;
  assessor_name: string;
  score: number;
  level: string;
  answers: Record<string, "oui" | "partiel" | "non">;
  recommendations: Array<{
    id: string;
    article: string;
    title: string;
    status: string;
    action: string;
  }>;
}
