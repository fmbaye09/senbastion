import type { SeverityLevel } from "../types";
import { formatSeverityLabel } from "./format";

const LEVELS: Record<SeverityLevel, { rank: number; fill: string }> = {
  FAIBLE: { rank: 1, fill: "fill-ok" },
  MODÉRÉE: { rank: 2, fill: "fill-info" },
  ÉLEVÉE: { rank: 3, fill: "fill-warn" },
  CRITIQUE: { rank: 4, fill: "fill-danger" },
};

/** Gravité sur les créneaux du bastion : un créneau plein par niveau atteint, sur quatre. */
export function SeverityLabel({ level, score }: { level: SeverityLevel; score?: number }) {
  const { rank, fill } = LEVELS[level];
  return (
    <span className={`severity ${fill}`}>
      <svg width="26" height="14" viewBox="0 0 26 14" fill="currentColor" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <rect key={i} x={i * 7} width="5" height="7" opacity={i < rank ? 1 : 0.3} />
        ))}
        <rect y="7" width="26" height="7" />
      </svg>
      {score === undefined ? (
        formatSeverityLabel(level)
      ) : (
        <>
          Gravité {formatSeverityLabel(level).toLowerCase()}
          <span className="severity-score">{score}/100</span>
        </>
      )}
    </span>
  );
}
