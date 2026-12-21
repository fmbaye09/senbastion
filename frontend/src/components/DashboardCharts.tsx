import { useState } from "react";
import { motion } from "framer-motion";
import type { Incident } from "../types";

export const CATEGORY_FLAT: Record<string, { label: string; color: string }> = {
  rancongiciel: { label: "Rançongiciel", color: "#F7846E" },
  compte_compromis: { label: "Compte priv.", color: "#FFCE71" },
  deni_de_service: { label: "Déni service", color: "#00A6B6" },
  fuite_donnees: { label: "Fuite données", color: "#FFFFFF" },
  systeme_industriel: { label: "OT / SCADA", color: "#2B5B6C" },
};

export function cleanIncidentTitle(title: string): string {
  return title.replace(/^\[Fictif\]\s*/i, "").trim();
}

export function formatSeverityLabel(level: string): string {
  if (level === "CRITIQUE") return "Critique";
  if (level === "ÉLEVÉE") return "Élevée";
  if (level === "MODÉRÉE") return "Modérée";
  return "Faible";
}

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/* ── Carte Centrale Rangée 1 : STATISTICS (Encadrée pétrole + courbe corail) ─ */
export function FlatStatisticsCard({
  incidents,
  onSelectIncident,
}: {
  incidents: Incident[];
  onSelectIncident: (id: string) => void;
}) {
  const [series, setSeries] = useState<"deadline" | "score">("deadline");
  const [hovered, setHovered] = useState<number | null>(null);

  // 7 points max comme Mar..Sep dans la maquette
  const subset = incidents.slice(0, 7).reverse();
  const w = 460;
  const h = 158;
  const padX = 24;
  const padTop = 22;
  const padBottom = 16;
  const plotW = w - padX * 2;
  const plotH = h - padTop - padBottom;

  const pts = subset.map((inc, idx) => {
    const x = subset.length <= 1 ? w / 2 : padX + (idx / (subset.length - 1)) * plotW;
    const rawVal =
      series === "deadline"
        ? Math.min(24, Number(inc.countdown.elapsed_hours.toFixed(1)))
        : inc.severity_score;
    const norm = series === "deadline" ? rawVal / 24 : rawVal / 100;
    const y = padTop + (1 - norm) * plotH;
    return {
      x,
      y,
      val: rawVal,
      short: `#${inc.reference.slice(-3)}`,
      ref: inc.reference,
      title: cleanIncidentTitle(inc.title),
      id: inc.id,
    };
  });

  const polylineStr = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const pathStr = pts.length > 0 ? `M ${pts.map((p) => `${p.x} ${p.y}`).join(" L ")}` : "";
  const activeIdx = hovered !== null ? hovered : pts.length > 0 ? pts.length - 1 : 0;
  const knobLeftPct =
    pts.length > 1 ? Math.round((activeIdx / (pts.length - 1)) * 84 + 8) : 50;

  return (
    <section className="flat-block flat-outlined">
      <div className="stats-card-head">
        <h2 className="flat-card-title" style={{ color: "var(--ink-petrol)" }}>
          Statistiques
        </h2>
        <button
          type="button"
          className="stats-legend-toggle"
          onClick={() => setSeries((s) => (s === "deadline" ? "score" : "deadline"))}
          title="Cliquer pour basculer entre Délai 24 h et Score Art. 24"
        >
          <span className="stats-legend-dash" />
          <span>{series === "deadline" ? "Délai 24 h" : "Score Art. 24"}</span>
        </button>
      </div>

      {pts.length === 0 ? (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-muted)" }}>
          Aucune donnée à afficher
        </div>
      ) : (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 8 }}>
          <svg viewBox={`0 0 ${w} ${h}`} width="100%" height="158" style={{ display: "block", overflow: "visible" }}>
            {polylineStr && (
              <motion.path
                key={`${series}-${pts.length}`}
                d={pathStr}
                fill="none"
                stroke="var(--coral)"
                strokeWidth="2.5"
                strokeLinejoin="round"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.55, ease: EASE }}
              />
            )}
            {pts.map((pt, i) => {
              const isAct = i === activeIdx;
              return (
                <g
                  key={pt.id}
                  style={{ cursor: "pointer" }}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  onClick={() => onSelectIncident(pt.id)}
                >
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={isAct ? 6 : 4.2}
                    fill="var(--coral)"
                    stroke={isAct ? "var(--card-white)" : "none"}
                    strokeWidth="2"
                  />
                  {isAct && (
                    <text
                      x={Math.min(Math.max(pt.x, 42), w - 42)}
                      y={Math.max(pt.y - 12, 12)}
                      textAnchor="middle"
                      fill="var(--ink-petrol)"
                      fontSize="12"
                      fontFamily="var(--font-display)"
                      fontWeight="700"
                    >
                      {pt.short} · {pt.val}
                      {series === "deadline" ? " h" : "/100"}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "0 12px 6px",
                fontFamily: "var(--font-display)",
                fontSize: 15,
                fontWeight: 700,
                color: "var(--ink-petrol)",
              }}
            >
              {pts.map((pt, i) => (
                <button
                  key={pt.id}
                  type="button"
                  onMouseEnter={() => setHovered(i)}
                  onClick={() => onSelectIncident(pt.id)}
                  style={{
                    background: "transparent",
                    border: "none",
                    padding: 0,
                    cursor: "pointer",
                    fontFamily: "inherit",
                    fontSize: "inherit",
                    fontWeight: "inherit",
                    color: i === activeIdx ? "var(--coral)" : "var(--ink-petrol)",
                  }}
                >
                  {pt.short}
                </button>
              ))}
            </div>
            <div className="flat-hslider">
              <div className="flat-hslider-knob" style={{ left: `${knobLeftPct}%` }} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ── Carte Droite Rangée 1 : VISITORS / MENACES (Menthe #00C997 + Donut plat) */
export function FlatVisitorsDonutCard({
  incidents,
  selectedCategory,
  onSelectCategory,
}: {
  incidents: Incident[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
}) {
  const counts: Record<string, number> = {};
  Object.keys(CATEGORY_FLAT).forEach((k) => {
    counts[k] = 0;
  });
  incidents.forEach((i) => {
    counts[i.category_id] = (counts[i.category_id] ?? 0) + 1;
  });

  const total = incidents.length;
  const r = 46;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  const segments = Object.entries(CATEGORY_FLAT).map(([id, cfg]) => {
    const count = counts[id] ?? 0;
    const len = total > 0 ? (count / total) * circ : 0;
    const dashOffset = -offset;
    offset += len;
    return { id, ...cfg, count, len, dashOffset };
  });

  return (
    <section className="flat-block flat-mint">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 className="flat-card-title">Menaces</h2>
        {selectedCategory !== "ALL" && (
          <button
            type="button"
            onClick={() => onSelectCategory("ALL")}
            style={{
              background: "rgba(255,255,255,0.22)",
              border: "none",
              borderRadius: 4,
              padding: "2px 7px",
              color: "#ffffff",
              fontFamily: "var(--font-display)",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            TOUS
          </button>
        )}
      </div>

      <div className="visitors-donut-wrap">
        <svg width="132" height="132" viewBox="0 0 132 132">
          <circle cx="66" cy="66" r={r} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="22" />
          {segments.map(
            (seg) =>
              seg.count > 0 && (
                <motion.circle
                  key={seg.id}
                  cx="66"
                  cy="66"
                  r={r}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={selectedCategory === seg.id ? "25" : "22"}
                  strokeDasharray={`${seg.len} ${circ}`}
                  strokeDashoffset={seg.dashOffset}
                  transform="rotate(-90 66 66)"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4, ease: EASE }}
                  style={{ cursor: "pointer" }}
                  onClick={() => onSelectCategory(selectedCategory === seg.id ? "ALL" : seg.id)}
                />
              )
          )}
        </svg>

        <div className="visitors-legend">
          {segments.slice(0, 4).map((seg) => (
            <button
              key={seg.id}
              type="button"
              className="visitors-legend-btn"
              onClick={() => onSelectCategory(selectedCategory === seg.id ? "ALL" : seg.id)}
              title={`${seg.label} (${seg.count})`}
            >
              <span className="visitors-legend-dot" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
