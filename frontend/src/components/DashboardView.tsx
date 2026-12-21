import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { FileDown, FolderOpen } from "lucide-react";
import type { Incident, IncidentStats, MaturityAssessment, SampleIncident } from "../types";
import {
  CATEGORY_FLAT,
  FlatStatisticsCard,
  FlatVisitorsDonutCard,
  cleanIncidentTitle,
  formatSeverityLabel,
} from "./DashboardCharts";
import { DeadlineBar, formatRemainingSeconds } from "./DeadlineBar";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface DashboardViewProps {
  incidents: Incident[];
  stats: IncidentStats;
  maturity: MaturityAssessment | null;
  samples: SampleIncident[];
  loading: boolean;
  onOpenIncident: (id: string) => void;
  onNewAlert: () => void;
  onOpenMaturity: () => void;
  onLoadDemoBatch: (count: number) => Promise<void>;
}

export function DashboardView({
  incidents,
  stats,
  maturity,
  samples,
  loading,
  onOpenIncident,
  onNewAlert,
  onOpenMaturity,
  onLoadDemoBatch,
}: DashboardViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [regimeFilter, setRegimeFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [selectedHourSlot, setSelectedHourSlot] = useState<number>(20);
  const [seeding, setSeeding] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setTickNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const urgentIncident =
    incidents.find((i) => i.art35_required && i.status !== "CLÔTURÉ") ?? incidents[0] ?? null;

  const urgentRemaining = (() => {
    if (!urgentIncident) return null;
    const skew = Date.parse(urgentIncident.countdown.now_utc) - Date.now();
    const effNow = tickNow + (Number.isFinite(skew) ? skew : 0);
    return Math.floor((Date.parse(urgentIncident.countdown.deadline_24h_iso) - effNow) / 1000);
  })();

  const filtered = incidents.filter((inc) => {
    if (selectedCategory !== "ALL" && inc.category_id !== selectedCategory) return false;
    if (severityFilter !== "ALL" && inc.severity_level !== severityFilter) return false;
    if (regimeFilter === "ART35" && !inc.art35_required) return false;
    if (regimeFilter === "CDP" && !inc.cdp_72h_required) return false;
    if (regimeFilter === "VALIDATED" && !inc.human_validated) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!`${inc.reference} ${inc.title} ${inc.category_label}`.toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const validatedPct = stats.total > 0 ? Math.round((stats.validated / stats.total) * 100) : 0;
  const totalAlerts = stats.alerts_h12 + stats.alerts_h20 + stats.overdue_h24;

  // Grille 24 heures (4 rangées × 6 colonnes = 24 carrés ; colonnes 5-6 en corail = zone d'escalade critique)
  const hourSquares = Array.from({ length: 24 }, (_, idx) => {
    const hour = idx + 1;
    const col = idx % 6;
    const isCoralZone = col >= 4;
    return { hour, isCoralZone };
  });

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onLoadDemoBatch(samples.length);
    } finally {
      setSeeding(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE }}
      style={{ display: "flex", flexDirection: "column", gap: 20 }}
    >
      {/* ── RANGÉE 1 : PRIORITÉS (Corail) | STATISTIQUES (Encadrée) | MENACES (Menthe) */}
      <div className="flat-row-1">
        {/* Bloc gauche Corail (TASKS) */}
        <section className="flat-block flat-coral">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="flat-card-title">Priorités 24 h</h2>
            <button
              type="button"
              onClick={onNewAlert}
              style={{
                background: "rgba(255,255,255,0.22)",
                border: "none",
                borderRadius: 4,
                padding: "2px 8px",
                color: "#ffffff",
                fontFamily: "var(--font-display)",
                fontSize: 12.5,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              + ALERTE
            </button>
          </div>

          <div className="tasks-body">
            <div className="tasks-list">
              {loading ? (
                <div className="task-entry-desc">Chargement…</div>
              ) : incidents.length === 0 ? (
                <div className="task-entry-desc">
                  Aucun incident actif.
                  {samples.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <button type="button" className="btn btn-sm" onClick={handleSeed} disabled={seeding}>
                        Charger 10 cas
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                incidents.slice(0, 4).map((inc, idx) => (
                  <button
                    key={inc.id}
                    type="button"
                    className="task-entry"
                    onClick={() => onOpenIncident(inc.id)}
                  >
                    <div className="task-entry-head">
                      <span className="task-square" />
                      <span>
                        Dossier {idx + 1}. {inc.reference.slice(-3)}
                      </span>
                    </div>
                    <div className="task-entry-desc">
                      {cleanIncidentTitle(inc.title).slice(0, 62)}
                      {cleanIncidentTitle(inc.title).length > 62 ? "…" : ""} ·{" "}
                      <span className="mono">{formatRemainingSeconds(inc.countdown.remaining_seconds_24h)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>
            <div className="flat-vscroll-track" aria-hidden="true">
              <div className="flat-vscroll-thumb" />
            </div>
          </div>
        </section>

        {/* Bloc centre Encadré pétrole (STATISTICS) */}
        <FlatStatisticsCard incidents={incidents} onSelectIncident={onOpenIncident} />

        {/* Bloc droite Menthe (VISITORS / MENACES) */}
        <FlatVisitorsDonutCard
          incidents={incidents}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
        />
      </div>

      {/* ── RANGÉE 2 : 4 CARTES KPI PLATES (Corail | Cyan | Ambre | Menthe) */}
      <div className="flat-row-2">
        <button
          type="button"
          className="kpi-flat flat-coral"
          onClick={() => urgentIncident && onOpenIncident(urgentIncident.id)}
        >
          <span className="kpi-flat-label">Échéance 24 h</span>
          <div className="kpi-flat-row">
            <span className="kpi-flat-val mono">
              {urgentRemaining !== null ? formatRemainingSeconds(urgentRemaining) : "24:00:00"}
            </span>
          </div>
        </button>

        <button
          type="button"
          className="kpi-flat flat-teal"
          onClick={() => setRegimeFilter((r) => (r === "ART35" ? "ALL" : "ART35"))}
        >
          <span className="kpi-flat-label">Dossiers Art. 35</span>
          <div className="kpi-flat-row">
            <span className="kpi-flat-val">{stats.art35_active}</span>
            <span className="kpi-flat-delta">
              {totalAlerts > 0 ? `+${totalAlerts} alertes` : `${stats.cdp_active} CDP`}
            </span>
          </div>
        </button>

        <button
          type="button"
          className="kpi-flat flat-amber"
          onClick={onOpenMaturity}
        >
          <span className="kpi-flat-label" style={{ color: "#ffffff" }}>
            Maturité 2026-20
          </span>
          <div className="kpi-flat-row">
            <span className="kpi-flat-val" style={{ color: "#ffffff" }}>
              {maturity ? maturity.score : 0}
            </span>
            <span className="kpi-flat-delta" style={{ color: "#ffffff" }}>
              /100
            </span>
          </div>
        </button>

        <button
          type="button"
          className="kpi-flat flat-mint"
          onClick={() => setRegimeFilter((r) => (r === "VALIDATED" ? "ALL" : "VALIDATED"))}
        >
          <span className="kpi-flat-label">Visas validés</span>
          <div className="kpi-flat-row">
            <span className="kpi-flat-val">
              {stats.validated}/{stats.total}
            </span>
            <span className="kpi-flat-delta">+{validatedPct} %</span>
          </div>
        </button>
      </div>

      {/* ── RANGÉE 3 : EXPORTS & DOSSIERS (Ambre) | CALENDRIER 24 H (Encadrée pétrole) */}
      <div className="flat-row-3">
        {/* Bloc bas-gauche Ambre (DOWNLOADS) */}
        <section className="flat-block flat-amber">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="flat-card-title" style={{ color: "#ffffff" }}>
              Exports PDF Art. 35
            </h2>
            <span
              className="display"
              style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-on-amber)" }}
            >
              LOI N° 2026-20
            </span>
          </div>

          <div className="downloads-list">
            {incidents.slice(0, 3).map((inc) => (
              <div key={inc.id} className="download-row">
                <button
                  type="button"
                  className="download-pill"
                  onClick={() => onOpenIncident(inc.id)}
                >
                  {inc.reference.slice(-8)}
                </button>
                <span className="download-metric">{inc.severity_score}/100</span>
                <span className="download-desc" title={cleanIncidentTitle(inc.title)}>
                  {cleanIncidentTitle(inc.title)}
                </span>
                <a
                  className="download-pdf-link"
                  href={`/api/incidents/${inc.id}/pdf`}
                  title={`Télécharger PDF ${inc.reference}`}
                  aria-label={`Télécharger PDF ${inc.reference}`}
                >
                  <FileDown size={15} strokeWidth={2} />
                </a>
              </div>
            ))}
          </div>
        </section>

        {/* Bloc bas-droite Encadré pétrole (CALENDAR) */}
        <section className="flat-block flat-outlined">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="flat-card-title" style={{ color: "var(--ink-petrol)" }}>
              Calendrier 24 h
            </h2>
            <div className="cal-month-row">
              <span style={{ color: "var(--coral)", fontSize: 12 }}>▼</span>
              <span>DÉCEMBRE 2026</span>
            </div>
          </div>

          <div className="calendar-grid-layout">
            <div className="calendar-squares" role="group" aria-label="Heures du délai 24 h">
              {hourSquares.map((sq) => (
                <button
                  key={sq.hour}
                  type="button"
                  className={`cal-sq ${sq.isCoralZone ? "coral" : "mint"} ${
                    selectedHourSlot === sq.hour ? "active-sq" : ""
                  }`}
                  onClick={() => setSelectedHourSlot(sq.hour)}
                  title={`Heure H+${String(sq.hour).padStart(2, "0")} ${
                    sq.hour >= 20 ? "(Urgence critique Art. 35)" : sq.hour >= 12 ? "(Palier H+12)" : "(Dans les délais)"
                  }`}
                >
                  {sq.hour}
                </button>
              ))}
            </div>

            <div className="calendar-events">
              <div
                className="flat-card-title"
                style={{ fontSize: 14.5, color: "var(--ink-petrol)" }}
              >
                ÉVÉNEMENTS · H+{String(selectedHourSlot).padStart(2, "0")}
              </div>
              {incidents.slice(0, 2).map((inc) => (
                <div key={inc.id} className="cal-event-item">
                  <strong>{inc.reference.slice(-3)}.</strong> {cleanIncidentTitle(inc.title)}{" "}
                  — <span className="mono">{formatRemainingSeconds(inc.countdown.remaining_seconds_24h)}</span>
                </div>
              ))}
              {stats.cdp_active > 0 && (
                <div className="cal-event-item">
                  <strong>CDP 72 h.</strong> {stats.cdp_active} dossier(s) soumis à l'Art. 13.
                </div>
              )}
            </div>

            <div className="cal-scroll-bar" aria-hidden="true">
              <div className="cal-scroll-thumb" />
            </div>
          </div>
        </section>
      </div>

      {/* ── REGISTRE COMPLET FILTRABLE EN DESSOUS ──────────────────────────── */}
      <section id="registre-complet" className="flat-block flat-outlined">
        <div className="page-head">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h2 className="flat-card-title" style={{ color: "var(--ink-petrol)", fontSize: 18 }}>
              Registre complet ({filtered.length}/{incidents.length})
            </h2>
            {selectedCategory !== "ALL" && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setSelectedCategory("ALL")}
              >
                {CATEGORY_FLAT[selectedCategory]?.label ?? selectedCategory} ×
              </button>
            )}
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input
              type="search"
              className="input"
              style={{ width: 200 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un dossier"
              aria-label="Rechercher un dossier"
            />
            <select
              aria-label="Filtrer par gravité"
              className="select"
              style={{ width: "auto" }}
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
            >
              <option value="ALL">Toutes gravités</option>
              <option value="CRITIQUE">Critique</option>
              <option value="ÉLEVÉE">Élevée</option>
              <option value="MODÉRÉE">Modérée</option>
              <option value="FAIBLE">Faible</option>
            </select>
            <select
              aria-label="Filtrer par régime"
              className="select"
              style={{ width: "auto" }}
              value={regimeFilter}
              onChange={(e) => setRegimeFilter(e.target.value)}
            >
              <option value="ALL">Tous régimes</option>
              <option value="ART35">Art. 35 (24 h)</option>
              <option value="CDP">CDP (72 h)</option>
              <option value="VALIDATED">Validés</option>
            </select>
            <button type="button" className="btn btn-primary" onClick={onNewAlert}>
              + Nouvelle alerte
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Référence</th>
                <th>Incident</th>
                <th>Gravité</th>
                <th>Régime</th>
                <th className="num">Délai 24 h</th>
                <th>Visa</th>
                <th className="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inc) => (
                <tr key={inc.id}>
                  <td className="mono" style={{ whiteSpace: "nowrap", fontWeight: 700, color: "var(--ink-petrol)" }}>
                    {inc.reference}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700 }}>{cleanIncidentTitle(inc.title)}</div>
                    <div className="field-hint">{inc.category_label}</div>
                  </td>
                  <td>
                    <span
                      className={`tag ${
                        inc.severity_level === "CRITIQUE"
                          ? "tag-coral"
                          : inc.severity_level === "ÉLEVÉE"
                          ? "tag-amber"
                          : inc.severity_level === "MODÉRÉE"
                          ? "tag-teal"
                          : "tag-mint"
                      }`}
                    >
                      {formatSeverityLabel(inc.severity_level)} · {inc.severity_score}
                    </span>
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {inc.art35_required ? "Art. 35" : "Art. 9"}
                    {inc.cdp_72h_required ? " · CDP 72 h" : ""}
                    {inc.transborder_impact ? " · Transfrontière" : ""}
                  </td>
                  <td className="num">
                    <DeadlineBar countdown={inc.countdown} art35Required={inc.art35_required} compact />
                  </td>
                  <td>
                    <span className={`tag ${inc.human_validated ? "tag-mint" : ""}`}>
                      {inc.human_validated ? "Validé" : "Brouillon"}
                    </span>
                  </td>
                  <td className="num">
                    <div style={{ display: "inline-flex", gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onOpenIncident(inc.id)}
                      >
                        <FolderOpen size={14} strokeWidth={2} />
                        <span>Ouvrir</span>
                      </button>
                      <a
                        className="btn btn-sm btn-icon"
                        href={`/api/incidents/${inc.id}/pdf`}
                        title={`PDF ${inc.reference}`}
                        aria-label={`PDF ${inc.reference}`}
                      >
                        <FileDown size={14} strokeWidth={2} />
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </motion.div>
  );
}
