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

Die Admin-App-Konfiguration und Einrichtung stehen in [`Bueroklarnie Admin App/README.md`](./Bueroklarnie%20Admin%20App/README.md).

## Supabase Preview und Migrationshistorie

Wenn der GitHub-Check `Supabase Preview` meldet, dass Remote-Migrationsversionen lokal fehlen, kann die Supabase CLI die gespeicherten SQL-Statements aus der Remote-Migrationshistorie als Dateien wiederherstellen. Mit einer aktuellen CLI und dem Projekt-Ref aus der Supabase-Projekt-URL:

```bash
npx supabase@latest migration fetch --remote=DEIN_PROJECT_REF
```

Falls noch nicht angemeldet, zuerst `npx supabase@latest login` ausführen. Der Fetch liest die Remote-Historie und schreibt die gespeicherten SQL-Dateien lokal nach `supabase/migrations`; er ändert nicht das Remote-Schema. Anschließend die wiederhergestellten Dateien prüfen, committen und den Preview-Check erneut ausführen. Nicht fehlende Migrationen als `reverted` markieren und keine leeren Platzhalter anlegen.
