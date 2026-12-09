# BüroKlarNie

## Website

```bash
npm install
npm run dev
```

## Admin-Desktop-App

Die Admin-App liegt im Unterordner `Bueroklarnie Admin App` und verwendet die gemeinsame Supabase-Datenbank. Lege die `.env` im Repository-Hauptordner an; kopiere dazu `Bueroklarnie Admin App/.env.example` nach `.env` und trage die Supabase-Projekt-URL sowie den öffentlichen Anon-Key ein. Die `.env` wird nicht mit Git versioniert.

```bash
npm run admin:install
npm run admin:dev
```

### Windows-Installer lokal bauen

Auf einem Windows-x64-Rechner nach dem Klonen oder `git pull` Node.js 22 (mindestens 22.12) installieren, die `.env` wie oben beschrieben einrichten und im Repository-Hauptordner ausführen:

```powershell
npm run admin:install
npm run admin:dist:windows
```

Der Installer wird unter `Bueroklarnie Admin App/release/Bueroklarnie-Admin-Setup.exe` erstellt. Build-Ausgaben, `node_modules`, lokale Umgebungsdateien und die automatisch vorbereitete Mustang-/Java-Laufzeit sind von Git ausgeschlossen; sie werden beim Setup bzw. Build lokal neu erzeugt. Die Lockdatei wird mitversioniert, damit npm dieselben Abhängigkeiten verwendet.

Weitere Befehle:

- `npm run admin:build` – Admin-App prüfen und bauen
- `npm run admin:dist` – Desktop-Paket für das aktuelle Betriebssystem erstellen
- `npm run admin:dist:linux` – Linux-Paket erstellen
- `npm run admin:dist:windows` – Windows-Paket erstellen (auf Windows x64)

Die Admin-App wird beim normalen Website-Build ebenfalls als Web-App unter `/admin-app/` erzeugt und bereitgestellt.

Für Mitarbeiter gibt es Windows- und Linux-Installer. Node.js und npm müssen auf den Mitarbeiterrechnern nicht installiert werden. Eine Veröffentlichung wird durch einen Tag wie `admin-v1.0.0` ausgelöst; der GitHub-Workflow baut die Pakete und hängt sie an ein Release. Die Website bietet die Installer unter **App öffnen / installieren** an.

Vor der Verteilung an Mitarbeiter muss ein Windows-Code-Signaturzertifikat als Repository-Secret `WINDOWS_SIGNING_CERTIFICATE` (PFX-Datei oder sicherer Download-Link) und `WINDOWS_SIGNING_CERTIFICATE_PASSWORD` eingerichtet werden. Ohne Zertifikat kann Windows den Herausgeber als unbekannt anzeigen; Mitarbeiter sollen solche Warnungen nicht umgehen.

Die Admin-App-Konfiguration und Einrichtung stehen in [`Bueroklarnie Admin App/README.md`](./Bueroklarnie%20Admin%20App/README.md).

## Fehlende Unterlagen nachfordern

Im Adminbereich kann bei einem Auftrag eine konkrete Unterlage mit Erklärung und optionaler Frist angefordert werden. Der Kunde sieht die offene Aufgabe im Auftrag und kann die Datei direkt dort nachreichen. Admins können die eingereichte Datei akzeptieren oder mit einer konkreten Rückmeldung erneut anfordern. Benachrichtigungen und sichtbare Auftragsereignisse werden automatisch erfasst.

Vor der Nutzung muss die Migration `supabase/migrations/20261208020000_request_document_requests.sql` auf dem Supabase-Projekt angewendet werden. Die Tabellenrichtlinien begrenzen die Einsicht auf Admins und den jeweiligen Kunden.

## Supabase Preview und Migrationshistorie

Wenn der GitHub-Check `Supabase Preview` meldet, dass Remote-Migrationsversionen lokal fehlen, kann die Supabase CLI die gespeicherten SQL-Statements aus der Remote-Migrationshistorie als Dateien wiederherstellen. Mit einer aktuellen CLI und dem Projekt-Ref aus der Supabase-Projekt-URL:

```bash
npx supabase@latest migration fetch --remote=DEIN_PROJECT_REF
```

Falls noch nicht angemeldet, zuerst `npx supabase@latest login` ausführen. Der Fetch liest die Remote-Historie und schreibt die gespeicherten SQL-Dateien lokal nach `supabase/migrations`; er ändert nicht das Remote-Schema. Anschließend die wiederhergestellten Dateien prüfen, committen und den Preview-Check erneut ausführen. Nicht fehlende Migrationen als `reverted` markieren und keine leeren Platzhalter anlegen.
