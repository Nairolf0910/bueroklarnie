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
