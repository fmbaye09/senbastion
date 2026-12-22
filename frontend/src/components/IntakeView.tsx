import { useState, type ChangeEvent, type FormEvent } from "react";
import { FileUp } from "lucide-react";
import type { Art24Context, Art24Level, MetaBundle, SampleIncident } from "../types";

interface IntakeViewProps {
  meta: MetaBundle;
  onSubmit: (payload: {
    title?: string;
    raw_alert: string;
    source_format: string;
    sector: string;
    operator_label: string;
    designated_officer: string;
    detected_at?: string;
    personal_data_suspected: boolean;
    transborder_suspected: boolean;
    art24_context: Art24Context;
  }) => Promise<void>;
  onCancel: () => void;
}

const DEFAULT_ART24: Art24Context = {
  art24_a: "modere",
  art24_b: "aucun",
  art24_c: "modere",
  art24_d: "modere",
  art24_e: "aucun",
  art24_f: "aucun",
};

function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours()
  )}:${pad(date.getMinutes())}`;
}

export function IntakeView({ meta, onSubmit, onCancel }: IntakeViewProps) {
  const [title, setTitle] = useState("");
  const [rawAlert, setRawAlert] = useState("");
  const [sourceFormat, setSourceFormat] = useState("auto");
  const [sector, setSector] = useState(meta.sectors[0]?.id ?? "energie");
  const [operatorLabel, setOperatorLabel] = useState(
    meta.sectors[0]?.label ?? "Opérateur désigné comme critique"
  );
  const [designatedOfficer, setDesignatedOfficer] = useState("");
  const [detectedLocal, setDetectedLocal] = useState(() => toLocalInputValue(new Date()));
  const [personalData, setPersonalData] = useState(false);
  const [transborder, setTransborder] = useState(false);
  const [art24, setArt24] = useState<Art24Context>(DEFAULT_ART24);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(0);

  const applySample = (s: SampleIncident) => {
    setTitle(s.title);
    setRawAlert(s.raw_alert);
    setSourceFormat(s.format);
    setSector(s.sector);
    setOperatorLabel(s.operator_label);
    setPersonalData(s.personal_data_suspected);
    setTransborder(s.transborder_suspected);
    setArt24(s.art24_context);
    const dt = new Date(Date.now() - s.detected_hours_ago * 3600 * 1000);
    setDetectedLocal(toLocalInputValue(dt));
    setError("");
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawAlert(text);
    if (file.name.endsWith(".json")) setSourceFormat("json");
    else if (file.name.endsWith(".log")) setSourceFormat("syslog");
    else setSourceFormat("auto");
    if (!title) setTitle(`Import : ${file.name}`);
  };

  const handleSectorChange = (newSector: string) => {
    setSector(newSector);
    const found = meta.sectors.find((s) => s.id === newSector);
    if (found) setOperatorLabel(found.label);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (step === 0 && rawAlert.trim().length >= 5) {
      setError("");
      setStep(1);
      return;
    }
    if (step === 1) {
      setStep(2);
      return;
    }
    if (rawAlert.trim().length < 5) {
      setError("Collez ou importez une alerte brute avant de lancer l'analyse.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const isoDetected = detectedLocal ? new Date(detectedLocal).toISOString() : undefined;
      await onSubmit({
        title: title.trim() || undefined,
        raw_alert: rawAlert,
        source_format: sourceFormat,
        sector,
        operator_label: operatorLabel.trim() || "Opérateur désigné comme critique",
        designated_officer: designatedOfficer.trim(),
        detected_at: isoDetected,
        personal_data_suspected: personalData,
        transborder_suspected: transborder,
        art24_context: art24,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de la création");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="wizard">
      <div className="page-head">
        <div>
          <h1 className="page-title">Nouvelle alerte</h1>
          <p className="page-sub">Le délai de 24 h court à partir de la date de constat.</p>
        </div>
        <button type="button" className="btn" onClick={onCancel}>
          Annuler
        </button>
      </div>

      <ol className="steps">
        {["L'alerte", "Le contexte", "L'impact"].map((name, i) => (
          <li key={name} className={i === step ? "current" : i < step ? "done" : ""}>
            <span>{i + 1}</span>
            {name}
          </li>
        ))}
      </ol>

      <form className="panel" onSubmit={handleSubmit}>
        {error && <div className="notice">{error}</div>}

        {step === 0 && (
          <div className="form-grid">
            <div className="field full">
              <select
                aria-label="Partir d'un exemple fictif"
                className="select"
                value=""
                onChange={(e) => {
                  const found = meta.samples.find((x) => x.id === e.target.value);
                  if (found) applySample(found);
                }}
              >
                <option value="">Partir d'un exemple fictif (facultatif)</option>
                {meta.samples.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title.replace(/^\[Fictif\]\s*/i, "")}
                  </option>
                ))}
              </select>
            </div>
          <div className="field full">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <label htmlFor="inc-raw">Alerte reçue (texte, JSON ou syslog)</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <select
                  aria-label="Format de l'alerte"
                  className="select"
                  style={{ width: "auto" }}
                  value={sourceFormat}
                  onChange={(e) => setSourceFormat(e.target.value)}
                >
                  <option value="auto">Détection auto</option>
                  <option value="json">JSON</option>
                  <option value="syslog">Syslog</option>
                  <option value="text">Texte</option>
                </select>
                <label className="btn btn-sm" style={{ cursor: "pointer" }}>
                  <FileUp size={16} strokeWidth={1.5} />
                  <span>Importer fichier</span>
                  <input
                    type="file"
                    accept=".txt,.json,.log"
                    onChange={handleFileImport}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
            </div>
            <textarea
              id="inc-raw"
              rows={6}
              className="textarea mono"
              value={rawAlert}
              onChange={(e) => setRawAlert(e.target.value)}
              placeholder="Collez l'alerte ou décrivez l'incident"
              required
            />
          </div>
          </div>
        )}

        {step === 1 && (
          <>
            <div className="form-grid">
          <div className="field">
            <label htmlFor="inc-title">Intitulé du dossier</label>
            <input
              id="inc-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Généré automatiquement si vide"
            />
          </div>
          <div className="field">
            <label htmlFor="inc-detected">Date et heure de constat</label>
            <input
              id="inc-detected"
              type="datetime-local"
              className="input mono"
              value={detectedLocal}
              onChange={(e) => setDetectedLocal(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="inc-sector">Secteur et autorité sectorielle</label>
            <select
              id="inc-sector"
              className="select"
              value={sector}
              onChange={(e) => handleSectorChange(e.target.value)}
            >
              {meta.sectors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="inc-officer">Responsable désigné</label>
            <input
              id="inc-officer"
              className="input"
              value={designatedOfficer}
              onChange={(e) => setDesignatedOfficer(e.target.value)}
              placeholder="Nom ou fonction du RSSI"
            />
          </div>
            </div>
        <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={personalData}
              onChange={(e) => setPersonalData(e.target.checked)}
            />
            Des données personnelles sont peut-être touchées (CDP, 72 h, art. 13)
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: 13 }}>
            <input
              type="checkbox"
              checked={transborder}
              onChange={(e) => setTransborder(e.target.checked)}
            />
            L'incident touche peut-être un autre pays (art. 35)
          </label>
        </div>

          </>
        )}

        {step === 2 && (
        <div>
          <h3 className="panel-title" style={{ marginBottom: 12, color: "var(--text)" }}>
            Impact de l'incident (art. 24)
          </h3>
          <div className="art24-grid">
            {meta.article_24_criteria.map((c) => (
              <div key={c.id} className="art24-item">
                <label htmlFor={`crit-${c.id}`} style={{ fontSize: 13, fontWeight: 500 }}>
                  {c.label}
                </label>
                <span className="field-hint">{c.description}</span>
                <select
                  id={`crit-${c.id}`}
                  className="select"
                  value={art24[c.id]}
                  onChange={(e) =>
                    setArt24((prev) => ({ ...prev, [c.id]: e.target.value as Art24Level }))
                  }
                >
                  <option value="aucun">Aucun (0 pt)</option>
                  <option value="modere">Modéré (+{c.levels.modere} pts)</option>
                  <option value="eleve">Élevé (+{c.levels.eleve} pts)</option>
                  <option value="majeur">Majeur (+{c.levels.majeur} pts)</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        )}

        <div className="wizard-foot">
          {step > 0 && (
            <button key="back" type="button" className="btn" onClick={() => setStep(step - 1)}>
              Précédent
            </button>
          )}
          <button key={step === 2 ? "send" : "next"} type="submit" className="btn btn-primary" disabled={submitting}>
            {step < 2 ? "Continuer" : submitting ? "Analyse en cours…" : "Analyser et ouvrir le dossier"}
          </button>
        </div>
      </form>
    </div>
  );
}
