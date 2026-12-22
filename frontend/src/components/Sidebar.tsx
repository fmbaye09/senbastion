import { ClipboardCheck, List, Moon, Plus, Sun } from "lucide-react";
import { BrandMark } from "./BrandMark";

export type ActiveRoute =
  | { view: "dashboard" }
  | { view: "intake" }
  | { view: "incident"; id: string }
  | { view: "maturity" };

interface SidebarProps {
  route: ActiveRoute;
  onNavigate: (r: ActiveRoute) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

export function Sidebar({ route, onNavigate, theme, onToggleTheme }: SidebarProps) {
  const items = [
    { view: "dashboard" as const, label: "Incidents", Icon: List },
    { view: "maturity" as const, label: "Auto-évaluation", Icon: ClipboardCheck },
  ];
  return (
    <header className="topbar">
      <nav aria-label="Navigation principale">
        <button type="button" className="nav-brand" onClick={() => onNavigate({ view: "dashboard" })}>
          <BrandMark />
          SENbastion
        </button>
        <div className="nav-links">
          {items.map(({ view, label, Icon }) => (
            <button
              key={view}
              type="button"
              className={`nav-btn ${route.view === view || (view === "dashboard" && route.view === "incident") ? "active" : ""}`}
              onClick={() => onNavigate({ view })}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="nav-btn" onClick={onToggleTheme} aria-label={theme === "light" ? "Thème sombre" : "Thème clair"}>
          {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <button type="button" className="nav-cta" onClick={() => onNavigate({ view: "intake" })}>
          <Plus size={17} />
          Nouvelle alerte
        </button>
      </nav>
    </header>
  );
}
