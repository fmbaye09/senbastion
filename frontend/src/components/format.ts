import type { Art24Context } from "../types";

const UTC_SHORT = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

export function formatUtc(iso: string): string {
  return UTC_SHORT.format(new Date(iso)).replace(",", "");
}

/** Libellés courts des 6 critères de l'art. 24 ; l'intitulé légal complet reste dans le PDF. */
export const ART24_SHORT: Record<keyof Art24Context, string> = {
  art24_a: "Utilisateurs dépendants du service",
  art24_b: "Effet sur d'autres secteurs",
  art24_c: "Conséquences et durée",
  art24_d: "Poids économique de l'entité",
  art24_e: "Zone géographique touchée",
  art24_f: "Absence de solution de rechange",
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
