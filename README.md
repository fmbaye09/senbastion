# SENbastion

**Copilote souverain de conformité et de notification d'incidents de cybersécurité (24 h)**  
Calibré sur la **Loi sénégalaise n° 2026-20 du 10 septembre 2026** sur la protection des Infrastructures d'Information critiques et la sécurité numérique (*Journal officiel de la République du Sénégal* n° 7939 du 17 octobre 2026).

---

## Promesse produit

Permettre à un opérateur désigné comme exploitant d'Infrastructure d'Information Critique (IIC) de passer d'une alerte brute (JSON SIEM/EDR, Syslog, texte libre) à un dossier de notification réglementaire complet, relu, visé et exporté en PDF dans les **24 heures suivant le constat**, sans perte de temps ni oubli d'information légale — **100 % en local**.

## Cadre juridique implémenté (Loi n° 2026-20)

- **Notification simultanée sous 24 h (Art. 35, 31, 37)** : déclaration sans délai (et transmission des informations disponibles dans les 24 h) simultanément à l'**Autorité nationale de Cybersécurité (via le CERT national)** et à l'**Autorité sectorielle compétente**, avec suivi des jalons **H+12** et **H+20**.
- **Contenu exact du rapport (Art. 35 al. 4)** :
  1. Description détaillée, gravité et impact ;
  2. Type de menace ou cause profonde probable ;
  3. Mesures d'atténuation appliquées et en cours ;
  4. Impact transfrontière éventuel.
- **Critères légaux d'impact (Art. 24)** : grille pondérée des **6 critères non cumulatifs** (utilisateurs tributaires, dépendance d'autres secteurs essentiels, conséquences degré/durée, importance économique, zone géographique, absence de solutions de rechange).
- **Données personnelles (Art. 13)** : détection automatique et suivi parallèle du délai de **72 h auprès de la CDP** et d'information des personnes concernées.
- **Régime ordinaire (Art. 9 & Art. 15)** : orientation vers un prestataire agréé / déclaration volontaire ANC lorsque les seuils critiques Art. 35 ne sont pas atteints.
- **Mesures connexes** : conservation des journaux ≥ 6 mois (Art. 7), rappel d'exclusion des paiements de rançons en assurance et dépôt de plainte judiciaire (Art. 14 & Art. 29), sanctions administratives jusqu'à 800 M FCFA ou 1–5 % du CA (Art. 51) et responsabilité pénale (Art. 53–54).
- **Confidentialité & souveraineté (Art. 21 al. 8, Art. 12, Art. 43)** : fonctionnement **100 % local** (SQLite + YAML + ReportLab + Ollama local optionnel) ; aucune mention d'opérateur réel précis comme IIC (le répertoire national des IIC est tenu secret).

## Fonctionnalités clés

- **Décision expliquée (`backend/decision.py`)** : synthèse du verdict (*Notifier sous 24 h* / *Régime ordinaire*), principaux facteurs des règles, destinataires légaux et actions prioritaires.
- **IA locale souveraine via Ollama (`backend/ollama_client.py`)** :
  - *Avis de classification* : peut relever une gravité ambiguë, **jamais l'abaisser** en dessous du score issu des règles YAML.
  - *Propositions de l'IA* : analyse, causes possibles, actions proposées et informations à vérifier (jamais relancée automatiquement sur un dossier déjà validé afin de préserver le visa).
  - *Synthèse exécutive* : générée localement par Ollama avec **repli déterministe** automatique si Ollama est hors-ligne.
- **Visa humain & intégrité** : attestation obligatoire du responsable désigné avec empreinte **SHA-256** ; toute modification du dossier, du confinement ou de la synthèse révoque automatiquement le visa.
- **Rapport PDF institutionnel (`backend/pdf_export.py`)** : mise en page éditoriale à 2 colonnes avec emblème SENbastion (`backend/assets/senbastion_emblem.png`), Synthèse, Dossier, Motifs de la décision, 4 rubriques Art. 35 al. 4, Journal horodaté UTC, encadré de Visa (SHA-256), Annexe Propositions de l'IA et pied de page tricolore Sénégal (`X / N`).
- **Auto-évaluation de maturité** : questionnaire en 10 points calibré sur la Loi n° 2026-20 avec score sur 100 et plan d'actions prioritaires.

## Architecture & Outils

- **Backend** : Python 3.12+, `FastAPI`, `Uvicorn`, `PyYAML`, `ReportLab` (PDF Unicode), `SQLite`, `httpx` (connecteur `Ollama` local avec contexte unifié `num_ctx: 4096`).
- **Règles métier** : `rules/categories.yaml` (5 catégories mappées **MITRE ATT&CK** & **NIST SP 800-61** : `rancongiciel`, `compte_compromis`, `deni_de_service`, `fuite_donnees`, `systeme_industriel`, plus fallback `non_qualifie`), `rules/severity_rules.yaml`, `rules/maturity_checklist.yaml`.
- **Frontend** : `React`, `TypeScript`, `Vite`, `framer-motion`, `lucide-react`, polices auto-hébergées (`@fontsource/saira`, `manrope`, `ibm-plex-mono`), thème clair & sombre — servi directement par FastAPI sur le même port.

## Installation & Lancement rapide

### Prérequis
- Python 3.11+ (`uv` ou `pip`)
- Node.js 20+ (pour compiler le frontend si `frontend/dist` est absent)
- Optionnel : [Ollama](https://ollama.com) en local sur `http://127.0.0.1:11434` (ex. `ollama pull qwen2.5:3b`)

### Démarrage en 1 commande (Windows PowerShell)

```powershell
.\start.ps1
```

L'application est accessible sur `http://127.0.0.1:8000`.

### Variables d'environnement optionnelles

- `SENBASTION_MODEL` : force le modèle Ollama local à utiliser (ex. `$env:SENBASTION_MODEL = "qwen2.5:3b"`).
- `SENBASTION_DISABLE_AI=1` : désactive les appels Ollama (mode règles déterministes seules).

### Lancement manuel

```powershell
# 1. Backend
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

# 2. (Optionnel) Build frontend
cd frontend
npm install
npm run build
```

## Tests & Preuves de maturité

Lancer la suite de tests automatisés (**5 tests**, incluant les **10 scénarios d'incidents fictifs** multi-formats de bout en bout, l'asymétrie de l'avis IA, la révocation du visa et l'auto-évaluation) :

```powershell
.venv\Scripts\python.exe -m pytest -v
```

Artefacts disponibles :
- Tableau de résultats des 10 incidents fictifs : [docs/test_results.md](docs/test_results.md) (10/10 `PASS`).
- Exemple de rapport PDF officiel généré et validé : [docs/exemple_rapport_senbastion.pdf](docs/exemple_rapport_senbastion.pdf).
- Présentation PowerPoint du projet (10 slides) : [docs/SENbastion_Presentation.pptx](docs/SENbastion_Presentation.pptx).

## Limites assumées & Feuille de route

- **Prototype mono-poste local** : pas d'authentification multi-comptes ni d'envoi réseau automatique (le PDF est relu, visé et exporté par l'opérateur).
- **Connecteurs SIEM** : ingestion actuelle par copier-coller ou import de fichier (`.json`, `.log`, `.txt`) ; API webhook SIEM/SOAR et RBAC prévus en phase suivante.
- **Décrets d'application (Art. 55)** : les seuils sectoriels détaillés seront mis à jour directement dans `rules/severity_rules.yaml` dès publication des décrets.
