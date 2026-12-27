import { useEffect, useState } from "react";
import { api } from "../api";
import type { Incident, OllamaStatus } from "../types";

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

  const list = (title: string, items: string[]) => (
    <>
      <h3>{title}</h3>
      <ul>
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </>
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
      {busy && <p>L'IA analyse le dossier, cela peut prendre une à deux minutes…</p>}
      {error && <p role="alert">{error}</p>}
      {!ai && !busy && !error && incident.human_validated && (
        <p className="field-hint">
          Dossier déjà validé : l'analyse IA n'est pas lancée automatiquement afin de préserver le visa.
        </p>
      )}
      {!ai && !busy && !error && !incident.human_validated && ollama && !ollama.available && (
        <p className="field-hint">
          Ollama local non détecté : démarrez Ollama pour générer des propositions IA.
        </p>
      )}
      {ai && (
        <>
          <p>{ai.analysis}</p>
          {list("Causes possibles", ai.probable_causes)}
          {list("Actions proposées", ai.proposed_actions)}
          {list("À vérifier", ai.missing_info)}
          <p>
            <em>Générées par {ai.model}. Aide à la décision : à vérifier avant d'agir.</em>
          </p>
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
      </div>
    </section>
  );
}
