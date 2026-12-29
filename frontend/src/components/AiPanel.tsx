import { useEffect, useState } from "react";
import { api } from "../api";
import type { Incident, OllamaStatus } from "../types";
import { Fold } from "./Fold";

const autoStartedIds = new Set<string>();

interface AiPanelProps {
  incident: Incident;
  ollama: OllamaStatus | null;
  onUpdated: (inc: Incident) => void;
}

export function AiPanel({ incident, ollama, onUpdated }: AiPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmRerun, setConfirmRerun] = useState(false);
  const ai = incident.ai_analysis;

  const run = async () => {
    setConfirmRerun(false);
    setBusy(true);
    setError("");
    try {
      onUpdated(await api.analyzeWithAi(incident.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Analyse impossible.");
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!ai && !incident.human_validated && ollama?.available && !autoStartedIds.has(incident.id)) {
      autoStartedIds.add(incident.id);
      void run();
    }
  }, [incident.id, incident.human_validated, ollama?.available, ai]);

  const list = (title: string, items: string[]) =>
    items.length > 0 && (
      <Fold title={title} aside={items.length}>
        <ul>
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </Fold>
    );

  const handleActionClick = () => {
    if (incident.human_validated && !confirmRerun) {
      setConfirmRerun(true);
      return;
    }
    void run();
  };

  return (
    <section className="panel">
      <h2 className="panel-title">Propositions de l'IA</h2>
      {busy && <p className="field-hint">Analyse en cours, une à deux minutes…</p>}
      {error && <p role="alert">{error}</p>}
      {!ai && !busy && !error && incident.human_validated && (
        <p className="field-hint">
          Dossier validé : lancer l'analyse annulera le visa.
        </p>
      )}
      {!ai && !busy && !error && !incident.human_validated && ollama && !ollama.available && (
        <p className="field-hint">
          Ollama n'est pas démarré.
        </p>
      )}
      {ai && (
        <>
          <p>{ai.analysis}</p>
          <div>
            {list("Actions proposées", ai.proposed_actions)}
            {list("Causes possibles", ai.probable_causes)}
            {list("À vérifier", ai.missing_info)}
          </div>
        </>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        {confirmRerun ? (
          <>
            <button type="button" className="btn btn-danger" onClick={() => void run()} disabled={busy}>
              Confirmer (invalide le visa)
            </button>
            <button type="button" className="btn" onClick={() => setConfirmRerun(false)} disabled={busy}>
              Annuler
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={handleActionClick} disabled={busy}>
            {ai ? "Relancer l'analyse" : "Analyser avec l'IA"}
          </button>
        )}
        {ai && <span className="field-hint">Généré par {ai.model}, à vérifier avant d'agir</span>}
      </div>
    </section>
  );
}
