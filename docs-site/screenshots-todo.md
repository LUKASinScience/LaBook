# Screenshots: was fotografiert werden muss

Bilder in `docs-site/docs/assets/screenshots/` ablegen (PNG, 1500x900), Name genau wie unten. Danach in den Seiten den Hinweis „Screenshot fehlt“ wieder durch `![Alt](pfad)` ersetzen oder `python3 scripts/guide_screenshots.py` mit Playwright laufen lassen.

**Regeln:** nur erfundene Demo-Daten, Nutzer „Lukas“ ist ok. Keine echten Pfade (`/Users/...`), keine Cluster-Namen, keine IPs, keine Fremd-PDFs, keine echten Probennamen.

| Datei | Was zeigen | Vorkommen |
|---|---|---|
| `activity-modal-computational.png` | Aktivitäts-Auswahl mit der Rubrik „Computational“ sichtbar. | guide/experiments-activities.md |
| `activity-modal-picker.png` | Aktivitäts-Auswahl (alle Rubriken) beim Hinzufügen. | tutorials/first-experiment.md |
| `analysis.png` | Analysis-Tab eines Projekts mit mehreren Compute-Jobs (erfundene Jobnamen). | guide/computational-work.md, tutorials/purification-run.md |
| `dashboard.png` | Dashboard-Tab eines Demo-Projekts: Projektname, Kennzahlen/Karten, ein paar Aktivitäten. Nur erfundene Daten. | README.md, guide/computational-work.md, index.md, tutorials/first-experiment.md |
| `experiment.png` | Experiment-Tab mit mehreren Aktivitäten. | README.md, tutorials/first-experiment.md |
| `follow-protocol.png` | Ein Protokoll in „Follow“-Ansicht. Nur das Beispiel-Protokoll Example_Protocol verwenden, kein Fremd-PDF. | guide/experiments-activities.md, guide/protocols.md |
| `help-modal.png` | Hilfe-Fenster (Fragezeichen-Symbol) geöffnet. | installation.md |
| `inventory-scan-button.png` | Inventar-Werkzeugleiste mit dem Scan-Button, daneben ein paar erfundene Einträge. | guide/materials-inventory.md |
| `inventory-scan-fullscreen.png` | Vollbild-Scanner mit dem manuellen Aufnahme-Knopf; Kamerabild neutral oder leer. | guide/materials-inventory.md |
| `literature.png` | Literature-Tab mit 2–3 öffentlichen Papers (Titel/DOI). | guide/literature.md |
| `login-screen.png` | Login-Bildschirm mit Namensfeld und Datenordner-Feld. Als Ordner nur den Platzhalter (z. B. ~/LaBook-Data) zeigen, nie einen echten Pfad. | installation.md |
| `new-project-modal.png` | Dialog „Neues Projekt“ mit erfundenem Namen (z. B. „Demo-Projekt“). | installation.md, tutorials/first-experiment.md |
| `purification-workflow.png` | Reinigungs-Workflow mit Referenz: ein Schritt mit „significant deviation“, ein offener Pflicht-Test, der Block „Release tests“. Erfundene Demo-Daten. | guide/purification-workflow.md |
| `samples.png` | Samples-Tab mit 2–3 erfundenen Proben. | guide/computational-work.md, tutorials/cryoem-project.md |
| `sidebar-qr-code.png` | Unterer Rand der Seitenleiste mit dem QR-Code für den Handy-Zugriff. Adresse/IP unkenntlich machen. | installation.md |
| `storage-files.png` | Storage & Files-Browser. Der Pfad oben muss ein Demo-Ordner sein, keinen echten Pfad zeigen. | README.md, guide/computational-work.md |
| `templates-modal.png` | Fenster mit Aktivitäts-Vorlagen (Templates). | guide/experiments-activities.md |
| `tutorial-modal.png` | Tutorial-Fenster beim ersten Start. Keine Cluster-Pfade oder Hostnamen sichtbar. | installation.md |
