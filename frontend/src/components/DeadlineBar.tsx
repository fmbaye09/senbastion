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
  let statusText = "Dans les délais (< H+12)";
  if (remaining24 <= 0) {
    tone = "critical";
    statusText = "Échéance 24 h dépassée";
  } else if (elapsedHours >= 20) {
    tone = "critical";
    statusText = "Palier H+20 atteint (< 4 h)";
  } else if (elapsedHours >= 12) {
    tone = "warning";
    statusText = "Palier H+12 atteint";
  }

  const remaining72 =
    countdown.cdp_72h_required && countdown.deadline_72h_iso
      ? Math.floor((Date.parse(countdown.deadline_72h_iso) - effectiveNow) / 1000)
      : null;

  if (compact) {
    const textColor =
      tone === "critical"
        ? "var(--coral)"
        : tone === "warning"
        ? "var(--ink-petrol)"
        : "var(--mint)";
    return (
      <span className="mono" style={{ color: textColor, fontWeight: 700, fontSize: 13 }}>
        {remaining24 <= 0
          ? `Retard ${formatRemainingSeconds(remaining24)}`
          : formatRemainingSeconds(remaining24)}
      </span>
    );
  }

  return (
    <section className="deadline-card" aria-label="Chronogramme réglementaire 24 heures">
      <div className="deadline-head">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              className={`live-dot ${
                tone === "critical" ? "crit" : tone === "warning" ? "warn" : ""
              }`}
            />
            <span style={{ fontWeight: 500 }}>
              {art35Required
                ? "Chronogramme réglementaire 24 h (Art. 35)"
                : "Suivi horaire de vigilance (hors seuil Art. 35)"}
            </span>
            <span
              className={`tag ${
                tone === "critical" ? "tag-coral" : tone === "warning" ? "tag-amber" : "tag-mint"
              }`}
            >
              {statusText}
            </span>
          </div>
          <div className="field-hint mono" style={{ marginTop: 4 }}>
            Constat {countdown.detected_at.slice(0, 16).replace("T", " ")} UTC · Échéance{" "}
            {countdown.deadline_24h_iso.slice(0, 16).replace("T", " ")} UTC
          </div>
        </div>

        <div
          className="deadline-clock"
          style={{
            color:
              tone === "critical"
                ? "var(--coral)"
                : tone === "warning"
                ? "var(--ink-petrol)"
                : "var(--mint)",
          }}
        >
          {remaining24 <= 0
            ? `Dépassé ${formatRemainingSeconds(remaining24)}`
            : formatRemainingSeconds(remaining24)}
        </div>
      </div>

      <div>
        <div className="deadline-ruler-track">
          <div className="deadline-ruler-zone-h12" />
          <div className="deadline-ruler-zone-h20" />
          <div
            className={`deadline-ruler-fill ${tone}`}
            style={{ transform: `scaleX(${ratio})` }}
          />
        </div>
        <div className="deadline-ticks">
          <span className="deadline-tick start">H+00</span>
          <span className="deadline-tick" style={{ left: "50%" }}>
            H+12
          </span>
          <span className="deadline-tick" style={{ left: "83.333%" }}>
            H+20
          </span>
          <span className="deadline-tick end">H+24 Art. 35</span>
        </div>
      </div>

      {countdown.cdp_72h_required && remaining72 !== null && (
        <div className="deadline-cdp">
          <span>
            Notification connexe CDP (Art. 13) : violation de données personnelles suspectée, délai 72 h
          </span>
          <span className="mono tag tag-teal">CDP {formatRemainingSeconds(remaining72)}</span>
        </div>
      )}
    </section>
  );
}
