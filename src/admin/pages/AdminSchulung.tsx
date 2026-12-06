import { TrainingGuide } from '../../components/TrainingGuide';

export function AdminSchulung() {
  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-petrol-700">Wissensbereich</p>
        <h1 className="text-2xl font-bold text-dark-blue-900 mt-1">Admin-Schulung</h1>
        <p className="text-anthracite-600 mt-2">Geführte Abläufe für Kunden, Aufträge, Belegprüfung und sichere Exporte.</p>
      </header>
      <TrainingGuide
        audience="admin"
        title="Backoffice-Grundlagen"
        description="Gehen Sie die wichtigsten Arbeitsschritte im BüroKlarNie-Backoffice durch."
        steps={[
          { id: 'customers', title: 'Kundenakte prüfen', description: 'Kontaktdaten, Aufträge und Kundennotizen kontrollieren.', href: '/admin/kunden', action: 'Kunden öffnen' },
          { id: 'requests', title: 'Auftrag bearbeiten', description: 'Auftragsdetails, Priorität und Bearbeitungsstatus aktualisieren.', href: '/admin/auftraege', action: 'Aufträge öffnen' },
          { id: 'files', title: 'Belege kategorisieren', description: 'Dateien Kunden und Aufträgen zuordnen und den Prüfstatus pflegen.', href: '/admin/dateien', action: 'Dateiverwaltung öffnen' },
          { id: 'messages', title: 'Rückfragen beantworten', description: 'Mit Kunden über die Auftragsnachrichten kommunizieren.', href: '/admin/auftraege', action: 'Aufträge öffnen' },
          { id: 'exports', title: 'Export und Backup nachvollziehen', description: 'Prüfen Sie Exporthistorie, Dateizahl und Status vor der Übergabe.', href: '/admin', action: 'Dashboard öffnen' },
        ]}
      />
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        <strong>Hinweis:</strong> BüroKlarNie unterstützt die Belegorganisation und Vorbereitung. Die fachliche steuerliche Beurteilung bleibt dem zuständigen Steuerberater vorbehalten.
      </div>
    </div>
  );
}
