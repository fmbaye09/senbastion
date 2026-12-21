import {
  BarChart2,
  Calendar,
  Download,
  Eye,
  List,
  Moon,
  RotateCw,
  Sun,
  User,
} from "lucide-react";
import type { Incident } from "../types";
import { BrandMark } from "./BrandMark";

export type ActiveRoute =
  | { view: "dashboard" }
  | { view: "intake" }
  | { view: "incident"; id: string }
  | { view: "maturity" };

interface SidebarProps {
  route: ActiveRoute;
  onNavigate: (r: ActiveRoute) => void;
  urgentIncident: Incident | null;
  activeIncident: Incident | null;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onRefresh: () => void;
}

export function Sidebar({
  route,
  onNavigate,
  urgentIncident,
  activeIncident,
  theme,
  onToggleTheme,
  onRefresh,
}: SidebarProps) {
  const targetIncident = activeIncident ?? urgentIncident;

  return (
    <aside className="icon-rail" aria-label="Navigation principale">
      <div className="rail-top-group">
        <button
          type="button"
          className="rail-brand"
          onClick={() => onNavigate({ view: "dashboard" })}
          title="SENbastion — Tableau de bord"
          aria-label="SENbastion Accueil"
        >
          <BrandMark size={34} />
        </button>

        <button
          type="button"
          className={`rail-btn ${route.view === "dashboard" ? "active" : ""}`}
          onClick={() => onNavigate({ view: "dashboard" })}
          title="Tableau de bord 24 h"
          aria-label="Tableau de bord"
        >
          <List size={22} strokeWidth={2} />
        </button>

        <button
          type="button"
          className={`rail-btn ${route.view === "intake" ? "active" : ""}`}
          onClick={() => onNavigate({ view: "intake" })}
          title="Nouvelle alerte"
          aria-label="Nouvelle alerte"
        >
          <Eye size={22} strokeWidth={2} />
        </button>

        <button
          type="button"
          className={`rail-btn ${route.view === "incident" ? "active" : ""}`}
          onClick={() => {
            if (targetIncident) onNavigate({ view: "incident", id: targetIncident.id });
            else onNavigate({ view: "intake" });
          }}
          title={targetIncident ? `Dossier ${targetIncident.reference}` : "Ouvrir un dossier"}
          aria-label="Dossier incident"
        >
          <BarChart2 size={22} strokeWidth={2} />
        </button>

        <button
          type="button"
          className={`rail-btn ${route.view === "maturity" ? "active" : ""}`}
          onClick={() => onNavigate({ view: "maturity" })}
          title="Maturité Loi n° 2026-20"
          aria-label="Maturité Loi 2026-20"
        >
          <User size={22} strokeWidth={2} />
        </button>

        {targetIncident ? (
          <a
            className="rail-btn"
            href={`/api/incidents/${targetIncident.id}/pdf`}
            title={`Exporter PDF ${targetIncident.reference}`}
            aria-label="Télécharger le rapport PDF"
          >
            <Download size={22} strokeWidth={2} />
          </a>
        ) : (
          <button
            type="button"
            className="rail-btn"
            onClick={() => onNavigate({ view: "intake" })}
            title="Exporter PDF"
            aria-label="Exporter PDF"
          >
            <Download size={22} strokeWidth={2} />
          </button>
        )}

        <button
          type="button"
          className="rail-btn"
          onClick={() => {
            onNavigate({ view: "dashboard" });
            window.setTimeout(() => {
              document.getElementById("registre-complet")?.scrollIntoView({ behavior: "smooth" });
            }, 80);
          }}
          title="Calendrier et registre complet"
          aria-label="Registre complet"
        >
          <Calendar size={22} strokeWidth={2} />
        </button>

        <button
          type="button"
          className="rail-btn"
          onClick={onToggleTheme}
          title={theme === "light" ? "Activer le thème sombre" : "Activer le thème clair"}
          aria-label={theme === "light" ? "Thème sombre" : "Thème clair"}
        >
          {theme === "light" ? <Moon size={21} strokeWidth={2} /> : <Sun size={21} strokeWidth={2} />}
        </button>
      </div>

      <div className="rail-bottom-group">
        <button
          type="button"
          className="rail-btn"
          onClick={onRefresh}
          title="Actualiser les délais 24 h"
          aria-label="Actualiser"
        >
          <RotateCw size={20} strokeWidth={2} />
        </button>
      </div>
    </aside>
  );
}
