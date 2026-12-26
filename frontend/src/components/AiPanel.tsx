import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import type { Incident } from "../types";

interface AiPanelProps {
  incident: Incident;
  onUpdated: (inc: Incident) => void;
}

export function AiPanel({ incident, onUpdated }: AiPanelProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const started = useRef("");
  const ai = incident.ai_analysis;

  const run = async () => {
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
    if (!ai && started.current !== incident.id) {
      started.current = incident.id;
      void run();
    }
  }, [incident.id]);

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

  return (
    <section className="panel">
      <h2 className="panel-title">Propositions de l'IA</h2>
      {busy && <p>L'IA analyse le dossier, cela peut prendre une à deux minutes…</p>}
      {error && <p role="alert">{error}</p>}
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
      <button type="button" className="btn" onClick={() => void run()} disabled={busy}>
        Relancer l'analyse
      </button>
    </section>
  );
}
