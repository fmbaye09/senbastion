import { useEffect, useState } from "react";
import type { CountdownInfo } from "../types";
import { formatUtc } from "./format";

export function formatRemainingSeconds(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  const abs = Math.abs(Math.floor(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${neg ? "-" : ""}${pad(h)}:${pad(m)}:${pad(s)}`;
}

/** Durée d'un retard : heures exactes le premier jour, puis jours et heures. */
function formatLate(seconds: number): string {
  const late = Math.abs(seconds);
  if (late < 172800) return formatRemainingSeconds(late);
  return `${Math.floor(late / 86400)} j ${Math.floor((late % 86400) / 3600)} h`;
}

export function formatDeadline(seconds: number): string {
  return seconds > 0 ? formatRemainingSeconds(seconds) : `Dépassé de ${formatLate(seconds)}`;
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

  const detectedMs = Date.parse(countdown.detected_at);
  const deadline24Ms = Date.parse(countdown.deadline_24h_iso);
  const remaining24 = Math.floor((deadline24Ms - tickNow) / 1000);
  const elapsedSec = Math.max(0, Math.floor((tickNow - detectedMs) / 1000));
  const elapsedHours = elapsedSec / 3600;
  const ratio = Math.min(1, Math.max(0, elapsedSec / 86400));

  let tone: "normal" | "warning" | "critical" = "normal";
  let status = "Temps restant";
  if (remaining24 <= 0) status = art35Required ? "Échéance 24 h dépassée depuis" : "24 h écoulées depuis";
  else if (elapsedHours >= 20) status = "Moins de 4 h restantes";
  else if (elapsedHours >= 12) status = "Plus de 12 h écoulées";
  if (art35Required && elapsedHours >= 20) tone = "critical";
  else if (art35Required && elapsedHours >= 12) tone = "warning";

  const remaining72 =
    countdown.cdp_72h_required && countdown.deadline_72h_iso
      ? Math.floor((Date.parse(countdown.deadline_72h_iso) - tickNow) / 1000)
      : null;

  if (compact) {
    if (!art35Required) return <span className="field-hint">Régime ordinaire</span>;
    const textColor =
      tone === "critical"
        ? "var(--danger)"
        : tone === "warning"
        ? "var(--warn)"
        : "var(--text)";
    return (
      <span className="mono" style={{ color: textColor, fontWeight: 700, fontSize: 13 }}>
        {formatDeadline(remaining24)}
      </span>
    );
  }

  return (
    <section className="panel deadline" aria-label="Délai de 24 heures">
      <div className="deadline-main">
        <div>
          <h2 className="panel-title">
            {art35Required ? "Délai de 24 h (art. 35)" : "Notification sous 24 h non requise"}
          </h2>
          <div className="field-hint" style={{ marginTop: 4 }}>
            Constat {formatUtc(countdown.detected_at)}, échéance {formatUtc(countdown.deadline_24h_iso)} (UTC)
          </div>
        </div>

        <div>
          <div className="tl-track">
            <span className={`tl-fill ${!art35Required ? "idle" : tone === "critical" ? "danger" : tone === "warning" ? "warn" : ""}`} style={{ width: `${ratio * 100}%` }} />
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
              Déclaration à la CDP sous 72 h (art. 13)
            </span>
            <span className="mono">{formatDeadline(remaining72)}</span>
          </div>
        )}
      </div>

      <div className={`deadline-state ${tone === "critical" ? "fill-danger" : tone === "warning" ? "fill-warn" : ""}`}>
        <span>{status}</span>
        <strong>{remaining24 <= 0 ? formatLate(remaining24) : formatRemainingSeconds(remaining24)}</strong>
      </div>
    </section>
  );
}
