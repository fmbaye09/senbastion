---
version: 1
slug: "frontend-src-app-tsx"
primary_target: "frontend/src/App.tsx"
related_targets: []
---

# Surface Brief: SENbastion Cockpit

## Scope & Mode
- **Surface:** Application web complète SENbastion (Tableau de bord multi-incidents, Ingestion multi-format, Dossier incident 4 onglets, Évaluation maturité Loi n° 2026-20)
- **Mode:** Operate
- **Audience:** RSSI, analystes SOC et responsables de conformité d'opérateurs désignés comme exploitants d'Infrastructures d'Information Critiques (IIC) au Sénégal.
- **Job:** Passer d'une alerte brute à un dossier de notification Art. 35 (24 h) qualifié, confiné, validé et exporté en PDF sans manquer les paliers H+12, H+20 et CDP 72 h (Art. 13).

## Direction contract
- **THESIS:** Un registre officiel de crise cyber conçu pour la précision administrative et la lisibilité sous pression — refusant le tableau de bord SOC sombre générique à néons.
- **OWN-WORLD:** Rail latéral institutionnel vert-ardoise profond (`#10231C`), surface archivistique claire (`#F6F5F0`), feuilles de travail nettes (`#FFFFFF`), encre `#141A17`, Public Sans pour l'interface et JetBrains Mono exclusivement pour les logs, empreintes et chronomètres tabulaires, avec la `DeadlineBar` graduée 24 h (H+0 → H+12 → H+20 → H+24) + piste CDP 72 h en signature move.
- **STORY:** L'opérateur ouvre le cockpit, repère immédiatement les incidents proches de H+12/H+20/H+24, importe ou colle une alerte brute, vérifie la qualification explicable (YAML + Art. 24), coche les mesures de confinement horodatées, génère la synthèse locale, appose son visa humain et télécharge le PDF conforme Art. 35.
- **FIRST VIEWPORT:** Rail latéral fixe à gauche (navigation + file des incidents triés par urgence 24 h + statut local SQLite/Ollama) et zone de travail principale claire à droite affichant en haut les alertes d'échéance actives et la table multi-incidents avec chronomètre temps réel par ligne.
- **FORM:** Registre institutionnel clair à rail sombre (position 5 de la liste candidate, `seed:d272ef79b26f5636`).
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
