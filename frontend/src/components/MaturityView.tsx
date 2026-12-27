import { useEffect, useState, type FormEvent } from "react";
import { api } from "../api";
import type { MaturityAssessment, MaturityQuestion } from "../types";

export function MaturityView({ onUpdated }: { onUpdated?: () => void }) {
  const [questions, setQuestions] = useState<MaturityQuestion[]>([]);
  const [answers, setAnswers] = useState<Record<string, "oui" | "partiel" | "non">>({});
  const [assessor, setAssessor] = useState("Équipe RSSI et Conformité");
  const [latest, setLatest] = useState<MaturityAssessment | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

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
    setSavedNotice("");
    try {
      const res = await api.evaluateMaturity({ answers, assessor_name: assessor });
      setLatest(res);
      setSavedNotice(`Évaluation enregistrée : ${res.score}/100 (Niveau ${res.level}).`);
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
            Auto-évaluation
          </h1>
          <p className="page-sub">
            Dix questions pour voir où vous en êtes face à la loi n° 2026-20.
          </p>
        </div>
      </div>

      {savedNotice && <div className="notice info">{savedNotice}</div>}

      {latest && (
        <section className="panel" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 13, opacity: 1 }}>Dernière évaluation par {latest.assessor_name}</div>
            <div className="score" style={{ marginTop: 6 }}>
              {latest.score} / 100
            </div>
          </div>
          <span className="tag">
            Niveau {latest.level}, {latest.recommendations.length} écart(s)
          </span>
        </section>
      )}

      <form className="panel" onSubmit={handleSubmit}>
        <div className="field" style={{ maxWidth: 360 }}>
          <label htmlFor="mat-assessor">Évaluateur</label>
          <input
            id="mat-assessor"
            name="assessor"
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
                  <td className="mono" style={{ whiteSpace: "nowrap", color: "var(--muted)" }}>
                    {q.article}
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{q.title}</div>
                    <div className="field-hint" style={{ marginTop: 2 }}>{q.question}</div>
                  </td>
                  <td style={{ minWidth: 168 }}>
                    <select
                      id={`mat-${q.id}`}
                      name={q.id}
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
        <section className="panel">
          <h2 className="panel-title" style={{ color: "var(--text)" }}>Actions prioritaires</h2>
          <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8, color: "var(--muted)" }}>
            {latest.recommendations.map((r) => (
              <li key={r.id}>
                {r.action} <span className="field-hint">({r.article}, {r.status})</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
