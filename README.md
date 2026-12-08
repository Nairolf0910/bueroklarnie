# BüroKlarNie

## Website

```bash
npm install
npm run dev
```

## Admin-Desktop-App

Die Admin-App liegt im Unterordner `Bueroklarnie Admin App` und verwendet die gemeinsame Supabase-Datenbank. Lege dort die `.env` anhand der `.env.example` an.

```bash
npm run admin:install
npm run admin:dev
```

Weitere Befehle:

- `npm run admin:build` – Admin-App prüfen und bauen
- `npm run admin:dist` – Desktop-Paket für das aktuelle Betriebssystem erstellen
- `npm run admin:dist:linux` – Linux-Paket erstellen
- `npm run admin:dist:windows` – Windows-Paket erstellen (auf Windows x64)

Die Admin-App wird beim normalen Website-Build ebenfalls als Web-App unter `/admin-app/` erzeugt und bereitgestellt.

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
