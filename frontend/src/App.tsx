import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "./api";
import { DashboardView } from "./components/DashboardView";
import { IncidentWorkspace } from "./components/IncidentWorkspace";
import { IntakeView } from "./components/IntakeView";
import { MaturityView } from "./components/MaturityView";
import { Sidebar, type ActiveRoute } from "./components/Sidebar";
import type {
  Art24Context,
  Incident,
  IncidentStats,
  MaturityAssessment,
  MetaBundle,
  OllamaStatus,
} from "./types";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const EMPTY_STATS: IncidentStats = {
  total: 0,
  art35_active: 0,
  cdp_active: 0,
  alerts_h12: 0,
  alerts_h20: 0,
  overdue_h24: 0,
  validated: 0,
};

function getInitialTheme(): "light" | "dark" {
  try {
    const param = new URLSearchParams(window.location.search).get("theme");
    if (param === "dark" || param === "light") return param;
    const saved = window.localStorage.getItem("senbastion-flat-theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // ignore
  }
  return "light";
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(getInitialTheme);
  const [route, setRoute] = useState<ActiveRoute>({ view: "dashboard" });
  const [meta, setMeta] = useState<MetaBundle | null>(null);
  const [ollama, setOllama] = useState<OllamaStatus | null>(null);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [stats, setStats] = useState<IncidentStats>(EMPTY_STATS);
  const [maturity, setMaturity] = useState<MaturityAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      window.localStorage.setItem("senbastion-flat-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const refreshAll = useCallback(async () => {
    const [incRes, matRes] = await Promise.all([
      api.listIncidents(),
      api.getLatestMaturity(),
    ]);
    setIncidents(incRes.incidents);
    setStats(incRes.stats);
    setMaturity(matRes.assessment);
  }, []);

  useEffect(() => {
    api.getOllamaStatus().then(setOllama).catch(() => {});
    Promise.all([api.getMeta(), api.listIncidents(), api.getLatestMaturity()])
      .then(([m, incRes, matRes]) => {
        setMeta(m);
        setIncidents(incRes.incidents);
        setStats(incRes.stats);
        setMaturity(matRes.assessment);
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de contacter l'API SENbastion"
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const handleCreateIncident = async (payload: {
    title?: string;
    raw_alert: string;
    source_format: string;
    sector: string;
    operator_label: string;
    designated_officer: string;
    detected_at?: string;
    personal_data_suspected: boolean;
    transborder_suspected: boolean;
    art24_context: Art24Context;
  }) => {
    const created = await api.createIncident(payload);
    await refreshAll();
    setRoute({ view: "incident", id: created.id });
  };

  const handleLoadDemoBatch = async (count: number) => {
    if (!meta) return;
    const existingTitles = new Set(incidents.map((i) => i.title));
    for (const s of meta.samples.slice(0, count)) {
      if (existingTitles.has(s.title)) continue;
      const detected = new Date(
        Date.now() - s.detected_hours_ago * 3600 * 1000
      ).toISOString();
      await api.createIncident({
        title: s.title,
        raw_alert: s.raw_alert,
        source_format: s.format,
        sector: s.sector,
        operator_label: s.operator_label,
        designated_officer: "RSSI Démonstration",
        detected_at: detected,
        personal_data_suspected: s.personal_data_suspected,
        transborder_suspected: s.transborder_suspected,
        art24_context: s.art24_context,
      });
    }
    await refreshAll();
  };

  const urgentIncident =
    incidents.find((i) => i.art35_required && i.status !== "CLÔTURÉ") ??
    incidents[0] ??
    null;

  const selectedIncident =
    route.view === "incident"
      ? incidents.find((i) => i.id === route.id) ?? null
      : null;

  const viewKey = route.view === "incident" ? `incident-${route.id}` : route.view;

  return (
    <div className="flat-stage">
      <div className="flat-window">
        <Sidebar
          route={route}
          onNavigate={setRoute}
          urgentIncident={urgentIncident}
          activeIncident={selectedIncident}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
          onRefresh={() => refreshAll().catch(() => {})}
        />

        <main className="flat-canvas">
          {error && <div className="notice-strip">{error}</div>}

          <AnimatePresence mode="wait">
            <motion.div
              key={viewKey}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE }}
              style={{ display: "flex", flexDirection: "column", gap: 20 }}
            >
              {route.view === "dashboard" && (
                <DashboardView
                  incidents={incidents}
                  stats={stats}
                  maturity={maturity}
                  samples={meta?.samples ?? []}
                  loading={loading}
                  onOpenIncident={(id) => setRoute({ view: "incident", id })}
                  onNewAlert={() => setRoute({ view: "intake" })}
                  onOpenMaturity={() => setRoute({ view: "maturity" })}
                  onLoadDemoBatch={handleLoadDemoBatch}
                />
              )}

              {route.view === "intake" && meta && (
                <IntakeView
                  meta={meta}
                  onSubmit={handleCreateIncident}
                  onCancel={() => setRoute({ view: "dashboard" })}
                />
              )}

              {route.view === "incident" && selectedIncident && meta && (
                <IncidentWorkspace
                  key={selectedIncident.id}
                  incident={selectedIncident}
                  meta={meta}
                  ollama={ollama}
                  onUpdated={(updated) => {
                    setIncidents((prev) =>
                      prev.map((i) => (i.id === updated.id ? updated : i))
                    );
                    refreshAll().catch(() => {});
                  }}
                  onDeleted={async () => {
                    await refreshAll();
                    setRoute({ view: "dashboard" });
                  }}
                  onBack={() => setRoute({ view: "dashboard" })}
                />
              )}

              {route.view === "maturity" && (
                <MaturityView onUpdated={() => refreshAll().catch(() => {})} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

export default App;
