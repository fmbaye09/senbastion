import { useState, type FormEvent } from "react";
import { Cpu, FileDown, Plus, Save, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Art24Context, Art24Level, Incident, MetaBundle, OllamaStatus } from "../types";
import { cleanIncidentTitle, formatSeverityLabel } from "./format";
import { DeadlineBar } from "./DeadlineBar";
import { AiPanel } from "./AiPanel";

interface IncidentWorkspaceProps {
  incident: Incident;
  meta: MetaBundle;
  ollama: OllamaStatus | null;
  onUpdated: (inc: Incident) => void;
  onDeleted: () => void;
  onBack: () => void;
}

type TabId = "qualification" | "confinement" | "rapport" | "journal";

export function IncidentWorkspace({
  incident,
  meta,
  ollama,
  onUpdated,
  onDeleted,
  onBack,
}: IncidentWorkspaceProps) {
  const [tab, setTab] = useState<TabId>("qualification");
  const [busy, setBusy] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [desc, setDesc] = useState(incident.report_description);
  const [rootCause, setRootCause] = useState(incident.report_root_cause);
  const [mitigation, setMitigation] = useState(incident.report_mitigation);
  const [transborderTxt, setTransborderTxt] = useState(incident.report_transborder);

  const [valName, setValName] = useState(incident.validator_name || incident.designated_officer || "");
  const [valRole, setValRole] = useState(incident.validator_role || "RSSI / Responsable désigné IIC");
  const [attested, setAttested] = useState(false);
  const [logMsg, setLogMsg] = useState("");

  const syncFieldsFromServer = (inc: Incident) => {
    setDesc(inc.report_description);
    setRootCause(inc.report_root_cause);
    setMitigation(inc.report_mitigation);
    setTransborderTxt(inc.report_transborder);
    onUpdated(inc);
  };

  const handleArt24Change = async (key: keyof Art24Context, value: Art24Level) => {
    setBusy(true);
    try {
      const updated = await api.updateIncident(incident.id, {
        art24_context: { ...incident.art24_context, [key]: value },
      });
      syncFieldsFromServer(updated);
      setFeedback("Qualification recalculée selon la grille Article 24");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleConfinement = async (actionId: string, done: boolean, note: string) => {
    setBusy(true);
    try {
      const updated = await api.updateConfinement(incident.id, actionId, {
        done,
        note,
        actor: incident.designated_officer || "Opérateur SOC",
      });
      syncFieldsFromServer(updated);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReport = async () => {
    setBusy(true);
    try {
      const updated = await api.updateIncident(incident.id, {
        report_description: desc,
        report_root_cause: rootCause,
        report_mitigation: mitigation,
        report_transborder: transborderTxt,
      });
      syncFieldsFromServer(updated);
      setFeedback("Brouillon Art. 35 enregistré");
    } finally {
      setBusy(false);
    }
  };

  const handleSummarize = async () => {
    setBusy(true);
    setSummarizing(true);
    setFeedback("");
    try {
      const res = await api.summarizeIncident(incident.id);
      syncFieldsFromServer(res.incident);
      setFeedback(
        res.provider === "local_deterministic"
          ? "Synthèse rédigée par le moteur local déterministe (Ollama hors-ligne)"
          : `Synthèse rédigée localement via ${res.provider}`
      );
    } finally {
      setSummarizing(false);
      setBusy(false);
    }
  };

  const handleValidate = async (e: FormEvent) => {
    e.preventDefault();
    if (!attested) return;
    setBusy(true);
    try {
      const updated = await api.validateIncident(incident.id, {
        validator_name: valName,
        validator_role: valRole,
        attested: true,
      });
      syncFieldsFromServer(updated);
      setFeedback("Dossier validé pour transmission");
    } finally {
      setBusy(false);
    }
  };

  const handleAddLog = async (e: FormEvent) => {
    e.preventDefault();
    if (!logMsg.trim()) return;
    setBusy(true);
    try {
      const updated = await api.addLog(incident.id, {
        action_type: "NOTE",
        actor: incident.designated_officer || "Opérateur SOC",
        message: logMsg.trim(),
      });
      syncFieldsFromServer(updated);
      setLogMsg("");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await api.deleteIncident(incident.id);
      onDeleted();
    } finally {
      setBusy(false);
    }
  };

  const doneCount = incident.confinement_checklist.filter((c) => c.done).length;

  return (
    <>
      <div className="page-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <span className="mono tag">{incident.reference}</span>
            <span
              className={`tag ${
                incident.severity_level === "CRITIQUE"
                  ? "tag-danger"
                  : incident.severity_level === "ÉLEVÉE"
                  ? "tag-warn"
                  : "tag-info"
              }`}
            >
              Gravité {formatSeverityLabel(incident.severity_level).toLowerCase()} ({incident.severity_score}/100)
            </span>
            <span className={`tag ${incident.human_validated ? "tag-ok" : ""}`}>
              {incident.human_validated ? "Validé" : "Brouillon"}
            </span>
          </div>
          <h1 className="page-title" >
            {cleanIncidentTitle(incident.title)}
          </h1>
          <p className="page-sub">
            {incident.operator_label}. À transmettre à l'ANC (CERT national) et à : {incident.sector_authority}
            {incident.cdp_72h_required ? ", ainsi qu'à la CDP sous 72 h" : ""}
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="btn" onClick={onBack}>
            Retour
          </button>
          <a className="btn btn-primary" href={`/api/incidents/${incident.id}/pdf`}>
            <FileDown size={16} strokeWidth={1.5} />
            <span>Exporter PDF</span>
          </a>
          {confirmDelete ? (
            <>
              <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={busy}>
                Confirmer la suppression
              </button>
              <button type="button" className="btn" onClick={() => setConfirmDelete(false)} disabled={busy}>
                Annuler
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn btn-danger btn-icon"
              onClick={() => setConfirmDelete(true)}
              disabled={busy}
              title="Supprimer ce dossier"
              aria-label="Supprimer ce dossier"
            >
              <Trash2 size={16} strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      <DeadlineBar countdown={incident.countdown} art35Required={incident.art35_required} />

      {feedback && <div className="notice info">{feedback}</div>}

      <div className="tabs" role="tablist">
        {(
          [
            { id: "qualification", label: "Décision et gravité" },
            { id: "confinement", label: `Actions (${doneCount}/${incident.confinement_checklist.length})` },
            { id: "rapport", label: "Rapport et validation" },
            { id: "journal", label: `Journal (${incident.action_logs.length})` },
          ] as Array<{ id: TabId; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tab-btn ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "qualification" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="panel">
            <h2 className="panel-title">Décision : {incident.decision.verdict}</h2>
            <p>{incident.decision.basis}</p>
            <h3>Pourquoi</h3>
            <ul>
              {incident.decision.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            {incident.decision.recipients.length > 0 && (
              <p>
                <strong>Destinataires :</strong> {incident.decision.recipients.join(" ; ")}
              </p>
            )}
            {incident.decision.next_actions.length > 0 && (
              <p>
                <strong>À faire maintenant :</strong> {incident.decision.next_actions.join(" ; ")}
              </p>
            )}
            <p>
              <em>{incident.decision.notice}</em>
            </p>
          </section>

          <AiPanel key={incident.id} incident={incident} ollama={ollama} onUpdated={onUpdated} />
          <section className="panel">
            <div className="page-head">
              <h2 className="panel-title">Ce que la loi demande</h2>
              <span className="tag">{incident.category_label}</span>
            </div>
            <p style={{ margin: 0, color: "var(--muted)" }}>
              <span style={{ color: "var(--text)", fontWeight: 500 }}>Art. 35 :</span>{" "}
              {incident.art35_reason}
            </p>
            <p style={{ margin: 0, color: "var(--muted)" }}>
              <span style={{ color: "var(--text)", fontWeight: 500 }}>Art. 13 (CDP) :</span>{" "}
              {incident.cdp_reason}
            </p>
            <div className="field-hint mono">
              {incident.mitre_attack}. {incident.nist_sp_800_61}
            </div>
          </section>

          <section className="panel">
            <div className="page-head">
              <h2 className="panel-title">Pourquoi ce niveau de gravité</h2>
              <span className="mono field-hint">Score {incident.severity_score}/100</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Règle ou critère</th>
                    <th>Élément observé</th>
                    <th>Référence</th>
                    <th className="num">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {incident.triggered_rules.map((r, idx) => (
                    <tr key={`${r.id}-${idx}`}>
                      <td style={{ fontWeight: 500 }}>{r.label}</td>
                      <td style={{ color: "var(--muted)" }}>{r.evidence}</td>
                      <td style={{ color: "var(--muted)" }}>{r.legal_ref}</td>
                      <td className="num mono">
                        {r.points >= 0 ? `+${r.points}` : r.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="page-head">
              <h2 className="panel-title">Impact (art. 24)</h2>
              <span className="field-hint">La gravité se met à jour à chaque changement</span>
            </div>
            <div className="art24-grid">
              {meta.article_24_criteria.map((c) => (
                <div key={c.id} className="art24-item">
                  <label htmlFor={`ws-${c.id}`} style={{ fontSize: 13, fontWeight: 500 }}>
                    {c.label}
                  </label>
                  <select
                    id={`ws-${c.id}`}
                    className="select"
                    disabled={busy}
                    value={incident.art24_context[c.id]}
                    onChange={(e) => handleArt24Change(c.id, e.target.value as Art24Level)}
                  >
                    <option value="aucun">Aucun (0 pt)</option>
                    <option value="modere">Modéré (+{c.levels.modere} pts)</option>
                    <option value="eleve">Élevé (+{c.levels.eleve} pts)</option>
                    <option value="majeur">Majeur (+{c.levels.majeur} pts)</option>
                  </select>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <div className="page-head">
              <h2 className="panel-title">Alerte d'origine et éléments repérés</h2>
              <span className="mono field-hint">Format {incident.source_format}</span>
            </div>
            <pre
              className="mono"
              style={{
                margin: 0,
                padding: 12,
                backgroundColor: "var(--bg)",
                border: "1px solid var(--line)",
                borderRadius: "var(--r)",
                overflowX: "auto",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                fontSize: 12,
                lineHeight: "18px",
              }}
            >
              {incident.raw_alert}
            </pre>
            <div style={{ display: "flex", gap: 20, flexWrap: "wrap", fontSize: 12, color: "var(--muted)" }}>
              <span>IP : <span className="mono">{incident.extracted_iocs.ips.join(", ") || "—"}</span></span>
              <span>Hôtes : <span className="mono">{incident.extracted_iocs.hosts.join(", ") || "—"}</span></span>
              <span>Comptes : <span className="mono">{incident.extracted_iocs.accounts.join(", ") || "—"}</span></span>
            </div>
          </section>

          <section className="panel">
            <h2 className="panel-title">Sanctions encourues (Loi n° 2026-20)</h2>
            <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4, color: "var(--muted)" }}>
              {meta.sanctions_reference.administrative.map((s, i) => (
                <li key={`adm-${i}`}>{s}</li>
              ))}
              {meta.sanctions_reference.penal_individual.map((s, i) => (
                <li key={`pen-${i}`}>{s}</li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {tab === "confinement" && (
        <section className="panel">
          <div className="page-head">
            <h2 className="panel-title">Actions de confinement : {incident.category_label}</h2>
            <span className="mono field-hint">
              {doneCount} sur {incident.confinement_checklist.length} exécutée(s)
            </span>
          </div>

          {incident.category_id === "rancongiciel" && (
            <div className="notice warn">
              Rappel Art. 14 et 29 : les paiements de rançon sont exclus des assurances cyber et toute indemnisation exige le dépôt d'une plainte judiciaire.
            </div>
          )}

          <div className="confinement-list">
            {incident.confinement_checklist.map((act) => (
              <div key={act.id} className={`confinement-item ${act.done ? "done" : ""}`}>
                <div className="confinement-row">
                  <input
                    id={`conf-${act.id}`}
                    type="checkbox"
                    checked={act.done}
                    disabled={busy}
                    onChange={(e) => handleToggleConfinement(act.id, e.target.checked, act.note)}
                  />
                  <div style={{ flex: 1 }}>
                    <label htmlFor={`conf-${act.id}`} style={{ fontWeight: 500, cursor: "pointer" }}>
                      {act.title}
                    </label>
                    <div className="field-hint" style={{ marginTop: 4 }}>
                      {act.phase} : {act.detail}
                    </div>
                    {act.done_at && (
                      <div className="mono" style={{ fontSize: 12, color: "var(--ok)", marginTop: 4 }}>
                        Exécutée le {act.done_at}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "rapport" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="panel">
            <div className="page-head">
              <div>
                <h2 className="panel-title">Brouillon du rapport (art. 35)</h2>
                <div className="field-hint" style={{ marginTop: 4 }}>
                  Relisez et corrigez les quatre rubriques exigées par la loi.
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn" onClick={handleSummarize} disabled={busy}>
                  <Cpu size={16} strokeWidth={1.5} />
                  <span>
                    {summarizing
                      ? "Rédaction en cours…"
                      : ollama?.available
                      ? "Rédiger un résumé (modèle local)"
                      : "Rédiger un résumé"}
                  </span>
                </button>
                <button type="button" className="btn btn-primary" onClick={handleSaveReport} disabled={busy}>
                  <Save size={16} strokeWidth={1.5} />
                  <span>Enregistrer</span>
                </button>
              </div>
            </div>

            {incident.executive_summary && (
              <div className="notice info">
                <span style={{ whiteSpace: "pre-line" }}>
                  <strong>Résumé :</strong> {incident.executive_summary}
                </span>
              </div>
            )}

            <div className="form-grid">
              <div className="field full">
                <label htmlFor="rep-desc">
                  1. Description, gravité et impact
                </label>
                <textarea
                  id="rep-desc"
                  rows={3}
                  className="textarea"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="rep-cause">
                  2. Type de menace ou cause probable
                </label>
                <textarea
                  id="rep-cause"
                  rows={3}
                  className="textarea"
                  value={rootCause}
                  onChange={(e) => setRootCause(e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="rep-mit">
                  3. Mesures prises et en cours
                </label>
                <textarea
                  id="rep-mit"
                  rows={3}
                  className="textarea"
                  value={mitigation}
                  onChange={(e) => setMitigation(e.target.value)}
                />
              </div>
              <div className="field full">
                <label htmlFor="rep-trans">
                  4. Impact dans d'autres pays
                </label>
                <textarea
                  id="rep-trans"
                  rows={2}
                  className="textarea"
                  value={transborderTxt}
                  onChange={(e) => setTransborderTxt(e.target.value)}
                />
              </div>
            </div>
          </section>

          <form className="panel" onSubmit={handleValidate}>
            <div className="page-head">
              <h2 className="panel-title">Validation par un responsable</h2>
              <span className={`tag ${incident.human_validated ? "tag-ok" : ""}`}>
                {incident.human_validated ? `Validé, empreinte ${incident.content_sha256}` : "En attente"}
              </span>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="val-name">Nom du responsable désigné</label>
                <input
                  id="val-name"
                  className="input"
                  value={valName}
                  onChange={(e) => setValName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label htmlFor="val-role">Fonction</label>
                <input
                  id="val-role"
                  className="input"
                  value={valRole}
                  onChange={(e) => setValRole(e.target.value)}
                  required
                />
              </div>
              <div className="field full">
                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontWeight: 400 }}>
                  <input
                    type="checkbox"
                    checked={attested}
                    onChange={(e) => setAttested(e.target.checked)}
                    required
                  />
                  J'ai relu le rapport et les actions de confinement
                </label>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="submit" className="btn btn-primary" disabled={busy || !attested}>
                <ShieldCheck size={16} strokeWidth={1.5} />
                <span>Valider le dossier</span>
              </button>
              <a className="btn" href={`/api/incidents/${incident.id}/pdf`}>
                <FileDown size={16} strokeWidth={1.5} />
                <span>Télécharger PDF</span>
              </a>
            </div>
          </form>
        </div>
      )}

      {tab === "journal" && (
        <section className="panel">
          <div className="page-head">
            <h2 className="panel-title">Journal des actions</h2>
            <span className="field-hint">À conserver au moins 6 mois (art. 7)</span>
          </div>

          <form onSubmit={handleAddLog} style={{ display: "flex", gap: 8 }}>
            <input
              id="log-msg"
              name="log_msg"
              className="input"
              value={logMsg}
              onChange={(e) => setLogMsg(e.target.value)}
              placeholder="Consigner une action ou un échange avec le CERT"
              aria-label="Consigner une action ou un échange avec le CERT"
            />
            <button type="submit" className="btn btn-primary" disabled={busy || !logMsg.trim()}>
              <Plus size={16} strokeWidth={1.5} />
              <span>Ajouter</span>
            </button>
          </form>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Horodatage UTC</th>
                  <th>Type</th>
                  <th>Acteur</th>
                  <th>Événement</th>
                </tr>
              </thead>
              <tbody>
                {incident.action_logs.map((lg) => (
                  <tr key={lg.id}>
                    <td className="mono" style={{ whiteSpace: "nowrap", color: "var(--muted)" }}>
                      {lg.timestamp.slice(0, 19).replace("T", " ")}
                    </td>
                    <td>
                      <span className="mono tag">{lg.action_type}</span>
                    </td>
                    <td style={{ color: "var(--muted)" }}>{lg.actor}</td>
                    <td>{lg.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
