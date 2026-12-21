# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

FastAPI (Python 3.12 + PyYAML + SQLite + ReportLab + Ollama local) + React/Vite (TypeScript)

## Users

Responsables désignés de la sécurité des systèmes d'information (RSSI), analystes SOC et opérateurs de conformité exerçant au sein d'opérateurs désignés comme exploitants d'Infrastructures d'Information Critiques (IIC) au Sénégal, en situation de gestion de crise cyber dans les premières 24 heures suivant le constat d'un incident.

## Product Purpose

Aider un opérateur d'infrastructure critique à passer d'une alerte brute (texte libre, JSON SIEM/EDR, syslog) à un dossier de notification réglementaire prêt à relire, valider et transmettre dans le délai légal de 24 heures fixé par la Loi sénégalaise n° 2026-20 (JO n° 7939 du 17 octobre 2026).

Le succès signifie qu'aucun délai critique (H+12, H+20, H+24 Art. 35, H+72 Art. 13 CDP) n'est manqué, que chaque qualification de gravité est entièrement explicable devant les autorités, que les premières mesures d'atténuation sont tracées avec horodatage et qu'aucun rapport n'est exporté sans validation humaine explicite.

## Positioning

Un copilote de conformité souverain et 100 % local (SQLite local, moteur de règles YAML transparent, synthèse optionnelle via Ollama local) spécialement calibré sur la Loi n° 2026-20 du 10 septembre 2026 : double notification simultanée (Autorité nationale de Cybersécurité / CERT national et Autorité sectorielle), grille légale des 6 critères non cumulatifs de l'Article 24, détection automatique de l'obligation CDP 72 h (Article 13), et export PDF structuré directement sur les 4 rubriques exigées par l'Article 35 alinéa 4.

## Operating Context

Utilisé en poste de crise ou bureau de conformité dès la détection d'un incident potentiel :
- Ingestion d'alertes multi-formats (SIEM JSON, Syslog, texte d'alerte).
- Suivi parallèle de plusieurs incidents actifs avec compte à rebours temps réel depuis la date/heure de constat.
- Exécution et journalisation horodatée des fiches de confinement par catégorie (rançongiciel, compte compromis, déni de service, fuite de données, système industriel OT/SCADA), mappées sur MITRE ATT&CK et NIST SP 800-61.
- Rédaction assistée (Ollama local ou repli déterministe) puis relecture et visa humain nominatif avant génération du dossier PDF officiel.

## Capabilities and Constraints

- **Cadre légal exact (Loi n° 2026-20 du 10 septembre 2026, JO n° 7939 du 17 octobre 2026)** :
  - **Article 35** : déclaration sans délai (et transmission des informations disponibles dans les 24 heures suivant le constat) simultanément à l'Autorité nationale de Cybersécurité (via le CERT national, Art. 31) et à l'Autorité sectorielle (et son CERT sectoriel, Art. 37). Contenu exigé (al. 4) : (1) description détaillée, gravité et impact ; (2) type de menace ou cause profonde probable ; (3) mesures d'atténuation appliquées et en cours ; (4) impact transfrontière éventuel.
  - **Article 24** : 6 critères non cumulatifs de détermination de la gravité (nombre d'utilisateurs tributaires, dépendance d'autres secteurs essentiels, conséquences en degré et durée, importance économique, zone géographique, absence de solutions de rechange).
  - **Article 13** : notification à la Commission des Données à caractère Personnel (CDP) et information des personnes concernées (délai 72 h, prolongeable par décision écrite de l'ANC).
  - **Article 9** : régime ordinaire (notification auprès d'un prestataire de services de cybersécurité agréé Art. 15, et déclaration volontaire possible à l'ANC) lorsque les seuils critiques Art. 35 ne sont pas atteints.
  - **Article 7 & Articles 14/29** : conservation des journaux pendant au moins 6 mois (Art. 7) ; exclusion des paiements de rançons des contrats d'assurance cyber et obligation de dépôt de plainte auprès des autorités judiciaires compétentes (Art. 14 al. 3–4 et Art. 29).
  - **Articles 51, 53 al. 9, 54 al. 6** : sanctions administratives de 1 M à 800 M FCFA ou 1 à 5 % du chiffre d'affaires (Art. 51) ; responsabilité pénale des personnes morales (Art. 53) ; peines d'emprisonnement de 6 mois à 5 ans et amende de 500 000 à 10 M FCFA pour le préposé omettant de déclarer un incident critique (Art. 54).
- **Confidentialité stricte (Article 21 al. 8 & Article 43)** : le répertoire national des IIC est tenu secret. Le produit ne doit jamais affirmer qu'un opérateur réel précis est désigné comme critique ; il utilise exclusivement la mention générique « opérateur désigné comme critique — secteur [X] » (hors catégories classées d'office à l'Art. 20 : Défense nationale, sécurité publique, cours et tribunaux, Administration pénitentiaire, Administration des Douanes).
- **Souveraineté des données (Article 12)** : aucune donnée d'incident ne quitte la machine vers un cloud tiers.
- **Validation humaine obligatoire** : aucun envoi automatique n'est effectué ; le rapport PDF porte le statut explicite « BROUILLON NON VALIDÉ » tant qu'un responsable désigné n'a pas apposé son visa nominatif.

## Brand Commitments

- Nom du produit : **SENbastion**.
- Langue de l'interface, des règles et des rapports : **français**.
- Ton institutionnel, rigoureux, factuel et sobre ; zéro jargon marketing ou allégation commerciale inventée.

## Evidence on Hand

- Texte officiel vérifié : Loi n° 2026-20 du 10 septembre 2026 (Journal officiel de la République du Sénégal n° 7939 du 17 octobre 2026).
- Jeu de 10 scénarios d'incidents fictifs multi-formats (`data/sample_incidents.json`) explicitement étiquetés synthétiques à des fins de démonstration et de test.

## Product Principles

1. **Explicabilité totale** : chaque score de gravité affiche les règles YAML exactes et les critères de l'Article 24 qui l'ont produit.
2. **Maîtrise du temps réglementaire** : le compte à rebours 24 h (avec paliers H+12 et H+20) et le suivi CDP 72 h restent visibles en permanence sans masquer l'action en cours.
3. **Souveraineté par construction** : fonctionnement complet hors-ligne en local (SQLite, moteur YAML, PDF ReportLab, Ollama local optionnel avec repli déterministe).
4. **Contrôle humain souverain** : l'outil assiste la qualification, le confinement et la rédaction, mais le responsable désigné relit, ajuste et valide avant tout export officiel.
