import { useEffect, useState } from "react";
import { Database, Factory, FileDown, KeyRound, Lock, ServerCrash, ShieldAlert } from "lucide-react";
import type { Incident, IncidentStats, MaturityAssessment, SampleIncident } from "../types";
import { cleanIncidentTitle, formatSeverityLabel, severityTag } from "./format";
import { DeadlineBar, formatRemainingSeconds } from "./DeadlineBar";

const CATEGORY: Record<string, { label: string; Icon: typeof Lock }> = {
  rancongiciel: { label: "Rançongiciel", Icon: Lock },
  compte_compromis: { label: "Compte compromis", Icon: KeyRound },
  deni_de_service: { label: "Déni de service", Icon: ServerCrash },
  fuite_donnees: { label: "Fuite de données", Icon: Database },
  systeme_industriel: { label: "Système industriel", Icon: Factory },
};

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

function Timeline({ incidents, onOpen }: { incidents: Incident[]; onOpen: (id: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const rows = incidents
    .filter((i) => i.art35_required && !i.human_validated)
    .map((i) => ({ inc: i, left: Math.floor((Date.parse(i.countdown.deadline_24h_iso) - now) / 1000) }))
    .sort((a, b) => a.left - b.left);

  return (
    <section className="panel" aria-labelledby="tl-title">
      <h2 id="tl-title" className="panel-title">
        Délais de 24 h en cours
      </h2>
      {rows.length === 0 ? (
        <p className="field-hint">Aucun dossier à notifier pour le moment.</p>
      ) : (
        <div>
          <div className="tl-axis" aria-hidden="true">
            <span>Dossier</span>
            <div className="tl-scale">
              <span style={{ left: 0 }}>Constat</span>
              <span style={{ left: "50%" }}>12 h</span>
              <span style={{ left: "83.333%" }}>20 h</span>
              <span style={{ left: "100%" }}>24 h</span>
            </div>
            <span className="tl-time">Reste</span>
          </div>
          {rows.map(({ inc, left }) => {
            const elapsed = Math.min(1, Math.max(0, 1 - left / 86400));
            const tone = left <= 4 * 3600 ? "danger" : left <= 12 * 3600 ? "warn" : "";
            return (
              <button key={inc.id} type="button" className="tl-row" style={{ width: "100%" }} onClick={() => onOpen(inc.id)}>
                <span className="tl-name">{cleanIncidentTitle(inc.title)}</span>
                <span className="tl-track">
                  <span className={`tl-fill ${tone}`} style={{ width: `${elapsed * 100}%` }} />
                </span>
                <span className="tl-time mono">{left <= 0 ? "Dépassé" : formatRemainingSeconds(left)}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Hero({ incidents, onOpen }: { incidents: Incident[]; onOpen: (id: string) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const open = incidents.filter((i) => i.art35_required && !i.human_validated);
  const top = [...open].sort((a, b) => a.countdown.remaining_seconds_24h - b.countdown.remaining_seconds_24h)[0];
  const cats = Object.entries(
    incidents.reduce<Record<string, number>>((acc, i) => {
      const k = i.category_label.split(" / ")[0].split(" (")[0];
      acc[k] = (acc[k] ?? 0) + 1;
      return acc;
    }, {})
  ).sort((a, b) => b[1] - a[1]);
  if (!top) return null;
  const rawLeft = Math.floor((Date.parse(top.countdown.deadline_24h_iso) - now) / 1000);
  const overdue = rawLeft <= 0;
  const left = Math.max(0, rawLeft);
  const used = Math.min(1, 1 - left / 86400);
  return (
    <div className="hero">
      <section className="panel hero-main">
        <div className="ring" style={{ background: `conic-gradient(var(--danger) ${used * 360}deg, var(--raised) 0)` }}>
          <div>
            {overdue ? (
              <>
                <span className="mono ring-time" style={{ fontSize: 22, color: "var(--danger)" }}>Dépassé</span>
                <span className="field-hint">délai 24 h</span>
              </>
            ) : (
              <>
                <span className="mono ring-time">{formatRemainingSeconds(left).slice(0, 5)}</span>
                <span className="field-hint">restantes</span>
              </>
            )}
          </div>
        </div>
        <div className="hero-text">
          <span className="field-hint">Dossier le plus urgent</span>
          <h2>{cleanIncidentTitle(top.title)}</h2>
          <p className="field-hint">{top.category_label}</p>
          <button type="button" className="btn btn-primary" onClick={() => onOpen(top.id)}>Traiter ce dossier</button>
        </div>
      </section>
      <section className="panel">
        <h2 className="panel-title">Types de menaces</h2>
        {cats.map(([name, n]) => (
          <div key={name} className="cat">
            <span>{name}</span><strong>{n}</strong>
            <i style={{ width: `${(n / cats[0][1]) * 100}%` }} />
          </div>
        ))}
      </section>
    </div>
  );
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
  const [severity, setSeverity] = useState("ALL");
  const [regime, setRegime] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [search, setSearch] = useState("");
  const [seeding, setSeeding] = useState(false);

  const filtered = incidents.filter((inc) => {
    if (category !== "ALL" && inc.category_id !== category) return false;
    if (severity !== "ALL" && inc.severity_level !== severity) return false;
    if (regime === "ART35" && !inc.art35_required) return false;
    if (regime === "CDP" && !inc.cdp_72h_required) return false;
    if (regime === "VALIDATED" && !inc.human_validated) return false;
    const q = search.trim().toLowerCase();
    return !q || `${inc.reference} ${inc.title} ${inc.category_label}`.toLowerCase().includes(q);
  });

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onLoadDemoBatch(samples.length);
    } finally {
      setSeeding(false);
    }
  };

  const head = (
    <div className="page-head">
      <div>
        <h1 className="page-title">Incidents</h1>
        <p className="page-sub">Préparez la notification dans les 24 h suivant le constat (loi n° 2026-20).</p>
      </div>
    </div>
  );

  if (loading) return <>{head}<p className="field-hint">Chargement…</p></>;

  if (incidents.length === 0) {
    return (
      <>
        {head}
        <section className="panel empty">
          <h2 className="panel-title">Aucun incident enregistré</h2>
          <p className="page-sub">
            Saisissez une alerte pour obtenir sa gravité, les premières actions et un brouillon de rapport.
          </p>
          <button type="button" className="btn btn-primary" onClick={onNewAlert}>
            Saisir une alerte
          </button>
          {samples.length > 0 && (
            <button type="button" className="btn" onClick={handleSeed} disabled={seeding}>
              {seeding ? "Chargement…" : `Charger ${samples.length} exemples fictifs`}
            </button>
          )}
        </section>
      </>
    );
  }

  return (
    <>
      {head}
      <Hero incidents={incidents} onOpen={onOpenIncident} />
      <Timeline incidents={incidents} onOpen={onOpenIncident} />

      <div className="summary">
        <span><strong>{stats.art35_active}</strong>à notifier sous 24 h</span>
        <span><strong>{stats.cdp_active}</strong>à déclarer à la CDP sous 72 h</span>
        <span><strong>{stats.validated} sur {stats.total}</strong>dossiers validés</span>
        <button type="button" className="link" onClick={onOpenMaturity}>
          {maturity ? `Auto-évaluation : ${maturity.score}/100` : "Faire l'auto-évaluation"}
        </button>
      </div>

      <div className="page-head">
        <h2 className="section-title">Tous les dossiers</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input id="dash-search" name="search" type="search" className="input" style={{ width: 220 }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un dossier" aria-label="Rechercher un dossier" />
            <select id="dash-severity" name="severity" aria-label="Filtrer par gravité" className="select" style={{ width: "auto" }} value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="ALL">Toutes les gravités</option>
              <option value="CRITIQUE">Critique</option>
              <option value="ÉLEVÉE">Élevée</option>
              <option value="MODÉRÉE">Modérée</option>
              <option value="FAIBLE">Faible</option>
            </select>
            <select id="dash-regime" name="regime" aria-label="Filtrer par obligation" className="select" style={{ width: "auto" }} value={regime} onChange={(e) => setRegime(e.target.value)}>
              <option value="ALL">Tous les dossiers</option>
              <option value="ART35">À notifier sous 24 h</option>
              <option value="CDP">À déclarer à la CDP</option>
              <option value="VALIDATED">Validés</option>
            </select>
          </div>
      </div>

      <div className="pills" role="group" aria-label="Filtrer par type de menace">
        {[["ALL", "Tout"], ...Object.entries(CATEGORY).map(([id, c]) => [id, c.label])].map(([id, label]) => (
          <button key={id} type="button" className={`pill ${category === id ? "active" : ""}`} aria-pressed={category === id} onClick={() => setCategory(id)}>
            {label}
            <span>{id === "ALL" ? incidents.length : incidents.filter((i) => i.category_id === id).length}</span>
          </button>
        ))}
      </div>

      {filtered.length === 0 && <p className="field-hint">Aucun dossier ne correspond à ces filtres.</p>}
      <div className="cards">
        {filtered.map((inc) => {
          const { label, Icon } = CATEGORY[inc.category_id] ?? { label: inc.category_label, Icon: ShieldAlert };
          return (
            <article key={inc.id} className="card">
              <div className="card-art">
                <span className={`badge ${severityTag(inc.severity_level)}`}>{formatSeverityLabel(inc.severity_level)}</span>
                <Icon className="card-icon" size={54} strokeWidth={1.25} />
                <strong>{label}</strong>
                <span className="mono">{inc.reference}</span>
              </div>
              <div className="card-body">
                <h3>{cleanIncidentTitle(inc.title)}</h3>
                <p className="field-hint">
                  {inc.art35_required ? "Notification sous 24 h" : "Régime ordinaire"}
                  {inc.cdp_72h_required ? ", CDP sous 72 h" : ""}. {inc.human_validated ? "Validé" : "Brouillon"}
                </p>
                <div className="card-foot">
                  <DeadlineBar countdown={inc.countdown} art35Required={inc.art35_required} compact />
                  <span className="card-actions">
                    <a className="btn btn-sm btn-icon" href={`/api/incidents/${inc.id}/pdf`} title="Télécharger le PDF" aria-label={`Télécharger le PDF ${inc.reference}`}>
                      <FileDown size={15} />
                    </a>
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => onOpenIncident(inc.id)}>
                      Ouvrir
                    </button>
                  </span>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
