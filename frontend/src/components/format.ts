export function cleanIncidentTitle(title: string): string {
  return title.replace(/^\[Fictif\]\s*/i, "").trim();
}

export function formatSeverityLabel(level: string): string {
  if (level === "CRITIQUE") return "Critique";
  if (level === "ÉLEVÉE") return "Élevée";
  if (level === "MODÉRÉE") return "Modérée";
  return "Faible";
}

export function severityTag(level: string): string {
  if (level === "CRITIQUE") return "tag-danger";
  if (level === "ÉLEVÉE") return "tag-warn";
  if (level === "MODÉRÉE") return "tag-info";
  return "tag-ok";
}
