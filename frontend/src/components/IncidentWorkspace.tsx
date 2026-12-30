import { useState, type FormEvent } from "react";
import { Cpu, FileDown, PenLine, Plus, Save, ShieldCheck, Stamp, Trash2 } from "lucide-react";
import { api } from "../api";
import type { Art24Context, Art24Level, Incident, MetaBundle, OllamaStatus } from "../types";
import { ART24_SHORT, cleanIncidentTitle } from "./format";
import { SeverityLabel } from "./SeverityLabel";
import { DeadlineBar } from "./DeadlineBar";
import { AiPanel } from "./AiPanel";
import { Fold } from "./Fold";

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

  // Les 3 règles les plus lourdes ; un avis de l'IA qui relève le score est toujours affiché.
  const scored = incident.triggered_rules.filter((r) => r.points > 0).sort((a, b) => b.points - a.points);
  const mainFactors = [
    ...scored.filter((r) => r.id !== "AI-OPINION").slice(0, 3),
    ...scored.filter((r) => r.id === "AI-OPINION"),
  ];
  const doneCount = incident.confinement_checklist.filter((c) => c.done).length;

  return (
    <>
      <div className="page-head">
        <div>
          <div className="file-label">
            <SeverityLabel level={incident.severity_level} score={incident.severity_score} />
            <span className={incident.human_validated ? "tone-ok" : undefined}>
              {incident.human_validated ? (
                <Stamp size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PenLine size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
              {incident.human_validated ? "Validé" : "Brouillon"}
            </span>
            <span className="mono">{incident.reference}</span>
          </div>
          <h1 className="page-title">{cleanIncidentTitle(incident.title)}</h1>
          <p className="page-sub">{incident.operator_label}</p>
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
              className="btn btn-icon"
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
            { id: "qualification", label: "Décision" },
            { id: "confinement", label: `Actions ${doneCount}/${incident.confinement_checklist.length}` },
            { id: "rapport", label: "Rapport" },
            { id: "journal", label: "Journal" },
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
            <h2 className="verdict">{incident.decision.verdict}</h2>
            {!incident.decision.notify && <p className="field-hint">{incident.decision.basis}</p>}
            <dl className="facts">
              {incident.decision.recipients.length > 0 && (
                <>
                  <dt>Destinataires</dt>
                  <dd>
                    {incident.decision.recipients.map((r) => (
                      <div key={r}>{r}</div>
                    ))}
                  </dd>
                </>
              )}
              {incident.decision.next_actions.length > 0 && (
                <>
                  <dt>À faire maintenant</dt>
                  <dd>
                    {incident.decision.next_actions.map((a) => (
                      <div key={a}>{a}</div>
                    ))}
                  </dd>
                </>
              )}
              {mainFactors.length > 0 && (
                <>
                  <dt>Pourquoi</dt>
                  <dd>
                    {mainFactors.map((r, i) => (
                      <div key={`${r.id}-${i}`}>
                        {r.label.replace("Catégorie identifiée : ", "")} <span className="mono field-hint">+{r.points}</span>
                      </div>
                    ))}
                  </dd>
                </>
              )}
            </dl>
            <p className="field-hint">{incident.decision.notice}</p>
          </section>

          <AiPanel key={incident.id} incident={incident} ollama={ollama} onUpdated={onUpdated} />
          <section className="panel">
            <h2 className="panel-title">Impact (art. 24)</h2>
            <div className="art24-grid">
              {meta.article_24_criteria.map((c) => (
                <div key={c.id} className="art24-item">
                  <label htmlFor={`ws-${c.id}`} style={{ fontSize: 13, fontWeight: 500 }}>
                    {ART24_SHORT[c.id]}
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

          <section className="panel folds">
            <Fold title="Calcul du score" aside={`${incident.severity_score}/100`}>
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
            </Fold>
            <Fold title="Base légale">
              <p>{incident.art35_reason}</p>
              <p>{incident.cdp_reason}</p>
              <p className="field-hint">
                {incident.category_label}. {incident.mitre_attack}. {incident.nist_sp_800_61}
              </p>
            </Fold>
            <Fold title="Alerte d'origine" aside={incident.source_format}>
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
            </Fold>
            <Fold title="Sanctions encourues">
              <ul>
                {meta.sanctions_reference.administrative.map((s, i) => (
                  <li key={`adm-${i}`}>{s}</li>
                ))}
                {meta.sanctions_reference.penal_individual.map((s, i) => (
                  <li key={`pen-${i}`}>{s}</li>
                ))}
              </ul>
            </Fold>
          </section>
        </div>
      )}

      {tab === "confinement" && (
        <section className="panel">
          <h2 className="panel-title">Actions de confinement</h2>

          {incident.category_id === "rancongiciel" && (
            <div className="notice warn">
              Rançon non couverte par l'assurance cyber. Toute indemnisation exige une plainte (art. 14 et 29).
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
                      {act.detail}
                    </div>
                    {act.done_at && (
                      <div className="mono" style={{ fontSize: 12, color: "var(--ok)", marginTop: 4 }}>
                        Exécutée le {act.done_at}
                      </div>
                    )}
                  </div>
                  <span className="field-hint confinement-phase">{act.phase.split(" · ")[0]}</span>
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
              <h2 className="panel-title">Rapport (art. 35)</h2>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" className="btn" onClick={handleSummarize} disabled={busy}>
                  <Cpu size={16} strokeWidth={1.5} />
                  <span>
                    {summarizing ? "Rédaction en cours…" : "Rédiger un résumé"}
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
              <h2 className="panel-title">Validation</h2>
              {incident.human_validated && (
                <span className="tone-ok">
                  Validé, empreinte <span className="mono">{incident.content_sha256}</span>
                </span>
              )}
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
                <span>Exporter PDF</span>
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
                  <th>Heure UTC</th>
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
