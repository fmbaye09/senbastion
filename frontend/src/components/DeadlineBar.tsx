import { useEffect, useState } from "react";
import type { CountdownInfo } from "../types";

export function formatRemainingSeconds(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  const abs = Math.abs(Math.floor(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${neg ? "-" : ""}${pad(h)}:${pad(m)}:${pad(s)}`;
}

interface DeadlineBarProps {
  countdown: CountdownInfo;
  art35Required: boolean;
  compact?: boolean;
}

export function DeadlineBar({ countdown, art35Required, compact = false }: DeadlineBarProps) {
  const [tickNow, setTickNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const serverSkewMs = Date.parse(countdown.now_utc) - Date.now();
  const effectiveNow = tickNow + (Number.isFinite(serverSkewMs) ? serverSkewMs : 0);
  const detectedMs = Date.parse(countdown.detected_at);
  const deadline24Ms = Date.parse(countdown.deadline_24h_iso);
  const remaining24 = Math.floor((deadline24Ms - effectiveNow) / 1000);
  const elapsedSec = Math.max(0, Math.floor((effectiveNow - detectedMs) / 1000));
  const elapsedHours = elapsedSec / 3600;
  const ratio = Math.min(1, Math.max(0, elapsedSec / 86400));

  let tone: "normal" | "warning" | "critical" = "normal";
  let statusText = "Dans les délais";
  if (remaining24 <= 0) {
    tone = "critical";
    statusText = "Échéance 24 h dépassée";
  } else if (elapsedHours >= 20) {
    tone = "critical";
    statusText = "Moins de 4 h restantes";
  } else if (elapsedHours >= 12) {
    tone = "warning";
    statusText = "Plus de 12 h écoulées";
  }

  const remaining72 =
    countdown.cdp_72h_required && countdown.deadline_72h_iso
      ? Math.floor((Date.parse(countdown.deadline_72h_iso) - effectiveNow) / 1000)
      : null;

  if (compact) {
    const textColor =
      tone === "critical"
        ? "var(--danger)"
        : tone === "warning"
        ? "var(--warn)"
        : "var(--text)";
    return (
      <span className="mono" style={{ color: textColor, fontWeight: 700, fontSize: 13 }}>
        {remaining24 <= 0
          ? `Retard ${formatRemainingSeconds(remaining24)}`
          : formatRemainingSeconds(remaining24)}
      </span>
    );
  }

  return (
    <section className="panel" aria-label="Délai de 24 heures">
      <div className="deadline-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 500 }}>
              {art35Required
                ? "Délai de notification de 24 h (art. 35)"
                : "Suivi du temps (notification 24 h non requise)"}
            </span>
            <span
              className={`tag ${
                tone === "critical" ? "tag-danger" : tone === "warning" ? "tag-warn" : "tag-ok"
              }`}
            >
              {statusText}
            </span>
          </div>
          <div className="field-hint mono" style={{ marginTop: 4 }}>
            Constat {countdown.detected_at.slice(0, 16).replace("T", " ")} UTC, échéance{" "}
            {countdown.deadline_24h_iso.slice(0, 16).replace("T", " ")} UTC
          </div>
        </div>

        <div
          className="deadline-clock"
          style={{
            color:
              tone === "critical" ? "var(--danger)" : tone === "warning" ? "var(--warn)" : "var(--text)",
          }}
        >
          {remaining24 <= 0
            ? `Dépassé ${formatRemainingSeconds(remaining24)}`
            : formatRemainingSeconds(remaining24)}
        </div>
      </div>

      <div>
        <div className="tl-track">
          <span className={`tl-fill ${tone === "critical" ? "danger" : tone === "warning" ? "warn" : ""}`} style={{ width: `${ratio * 100}%` }} />
        </div>
        <div className="tl-scale field-hint" style={{ marginTop: 10 }}>
          <span style={{ left: 0 }}>Constat</span>
          <span style={{ left: "50%" }}>12 h</span>
          <span style={{ left: "83.333%" }}>20 h</span>
          <span style={{ left: "100%" }}>24 h</span>
        </div>
      </div>

      {countdown.cdp_72h_required && remaining72 !== null && (
        <div className="deadline-cdp">
          <span>
            Données personnelles : déclaration à la CDP sous 72 h (art. 13)
          </span>
          <span className="mono tag tag-info">CDP {formatRemainingSeconds(remaining72)}</span>
        </div>
      )}
    </section>
  );
}
