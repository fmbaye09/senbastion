import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { MaturityAssessment, MaturityQuestion } from "../types";

export function MaturityView({ onUpdated }: { onUpdated?: () => void }) {
  const [questions, setQuestions] = useState<MaturityQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, "oui" | "partiel" | "non">>({});
  const [assessor, setAssessor] = useState("Équipe RSSI et Conformité");
  const [latest, setLatest] = useState<MaturityAssessment | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([api.getMaturityQuestions(), api.getLatestMaturity()]).then(([qRes, lRes]) => {
      setQuestions(qRes.questions);
      if (lRes.assessment) {
        setLatest(lRes.assessment);
        setAnswers(lRes.assessment.answers);
      } else {
        const init: Record<string, "oui" | "partiel" | "non"> = {};
        qRes.questions.forEach((q) => {
          init[q.id] = "partiel";
        });
        setAnswers(init);
      }
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.evaluateMaturity({ answers, assessor_name: assessor });
      setLatest(res);
      onUpdated?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">
            Maturité · Loi n° 2026-20
          </h1>
          <p className="page-sub">
            Auto-évaluation en 10 points de conformité pour un exploitant d'infrastructure critique
          </p>
        </div>
      </div>

      {latest && (
        <section className="flat-block flat-mint" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, opacity: 0.92 }}>Dernière évaluation · {latest.assessor_name}</div>
            <div className="kpi-flat-val" style={{ marginTop: 6 }}>
              {latest.score} / 100
            </div>
          </div>
          <span className="tag" style={{ backgroundColor: "#ffffff", color: "var(--ink-petrol)" }}>
            Niveau {latest.level} · {latest.recommendations.length} écart(s)
          </span>
        </section>
      )}

      <form className="flat-block flat-outlined" onSubmit={handleSubmit}>
        <div className="field" style={{ maxWidth: 360 }}>
          <label htmlFor="mat-assessor">Évaluateur</label>
          <input
            id="mat-assessor"
            className="input"
            value={assessor}
            onChange={(e) => setAssessor(e.target.value)}
            required
          />
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Article</th>
                <th>Exigence</th>
                <th>Statut</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q) => (
                <tr key={q.id}>
                  <td className="mono" style={{ whiteSpace: "nowrap", color: "var(--ink-secondary)" }}>
                    {q.article}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{q.title}</div>
                    <div className="field-hint" style={{ marginTop: 2 }}>{q.question}</div>
                  </td>
                  <td style={{ minWidth: 168 }}>
                    <select
                      aria-label={q.title}
                      className="select"
                      value={answers[q.id] ?? "partiel"}
                      onChange={(e) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: e.target.value as "oui" | "partiel" | "non",
                        }))
                      }
                    >
                      <option value="oui">Conforme (10 pts)</option>
                      <option value="partiel">Partiel (5 pts)</option>
                      <option value="non">Non conforme (0 pt)</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Calcul en cours" : "Enregistrer l'évaluation"}
          </button>
        </div>
      </form>

      {latest && latest.recommendations.length > 0 && (
        <section className="flat-block flat-outlined">
          <h2 className="flat-card-title" style={{ color: "var(--ink-petrol)" }}>Actions prioritaires</h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8, color: "var(--ink-secondary)" }}>
            {latest.recommendations.map((r) => (
              <li key={r.id}>
                <span className="mono" style={{ color: "var(--ink-primary)" }}>{r.article}</span> — {r.action} ({r.status})
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
