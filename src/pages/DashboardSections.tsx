import { Link } from 'react-router-dom';
import {
  AlertCircle, ArrowRight, CheckCircle, Clock, FileCheck, FileText,
  ListChecks, MessageCircle, Sparkles, Upload,
} from 'lucide-react';
import { RequestStatusBadge } from '../components/ui/StatusBadge';
import { TrainingGuide } from '../components/TrainingGuide';
import type { ServiceRequest } from '../types/database';

export interface DashboardStats {
  totalRequests: number;
  completedRequests: number;
  pendingRequests: number;
  totalFiles: number;
  rueckfrageRequests: number;
}

export function DashboardWelcome({
  firstName,
  companyName,
  isNewUser,
}: {
  firstName: string;
  companyName?: string;
  isNewUser: boolean;
}) {
  if (isNewUser) {
    return (
      <div className="mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-petrol-600 via-petrol-700 to-dark-blue-800 p-7 sm:p-8 text-white shadow-[0_16px_40px_rgba(35,128,137,0.16)]">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-white/20">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <h1 className="mb-2 text-3xl font-bold">Willkommen, {firstName}!</h1>
            <p className="text-lg text-petrol-200">Legen wir los — Starte mit deinem ersten Auftrag und lade deine Belege hoch.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-7 flex items-end justify-between gap-4">
      <div>
        <p className="mb-1 text-sm font-medium text-petrol-700">Ihr Kundenbereich</p>
        <h1 className="text-3xl font-bold tracking-tight text-dark-blue-900">Willkommen, {firstName}!</h1>
        {companyName && <p className="mt-1 text-anthracite-600">{companyName}</p>}
      </div>
    </div>
  );
}

export function GettingStartedSteps() {
  const steps = [
    { number: 1, title: 'Auftrag erstellen', description: 'Beschreiben Sie kurz, was wir für Sie tun sollen.', className: 'bg-petrol-50 border-petrol-100', numberClass: 'bg-petrol-600' },
    { number: 2, title: 'Belege hochladen', description: 'Laden Sie Rechnungen, Quittungen & Kontoauszüge hoch.', className: 'bg-anthracite-50 border-anthracite-100', numberClass: 'bg-anthracite-400' },
    { number: 3, title: 'Wir kümmern uns', description: 'Verfolgen Sie den Fortschritt direkt hier im Dashboard.', className: 'bg-green-50 border-green-100', numberClass: 'bg-green-600' },
  ];

  return (
    <section className="mb-8 rounded-xl border border-anthracite-100 bg-white p-6">
      <div className="mb-5 flex items-center gap-2">
        <ListChecks className="h-5 w-5 text-petrol-600" />
        <h2 className="text-lg font-semibold text-dark-blue-900">So geht's in 3 Schritten</h2>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {steps.map((step) => (
          <div key={step.number} className={`flex items-start gap-3 rounded-xl border p-4 ${step.className}`}>
            <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${step.numberClass}`}>
              {step.number}
            </div>
            <div>
              <p className="font-medium text-dark-blue-900">{step.title}</p>
              <p className="mt-0.5 text-sm text-anthracite-500">{step.description}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function DashboardQuickActions({ isNewUser }: { isNewUser: boolean }) {
  const requestTitle = isNewUser ? 'Ersten Auftrag erstellen' : 'Neuen Auftrag erstellen';
  const requestDescription = isNewUser ? 'Starte jetzt — dauert weniger als 2 Minuten' : 'Prüfung beantragen';
  const uploadAction = (
    <Link key="upload" to="/upload" className="group flex items-center gap-5 rounded-2xl bg-[linear-gradient(135deg,#258c70,#2daf8a)] p-6 text-white shadow-[0_12px_30px_rgba(37,140,112,0.16)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(37,140,112,0.22)]">
      <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-white/20 transition-transform group-hover:scale-110">
        <Upload className="h-8 w-8" />
      </div>
      <div>
        <h2 className="mb-1 text-xl font-semibold">Belege hochladen</h2>
        <p className="text-petrol-200">Rechnungen, Quittungen und mehr</p>
      </div>
      <ArrowRight className="ml-auto h-6 w-6" />
    </Link>
  );
  const requestAction = (
    <Link key="request" to="/request/new" className="group flex items-center gap-5 rounded-2xl bg-[linear-gradient(135deg,#121c2b,#303f55)] p-6 text-white shadow-[0_12px_30px_rgba(18,28,43,0.12)] transition-all hover:-translate-y-1 hover:shadow-[0_16px_36px_rgba(18,28,43,0.18)]">
      <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center rounded-xl bg-white/10 transition-transform group-hover:scale-110">
        <FileText className="h-8 w-8" />
      </div>
      <div>
        <h2 className="mb-1 text-xl font-semibold">{requestTitle}</h2>
        <p className="text-anthracite-300">{requestDescription}</p>
      </div>
      <ArrowRight className="ml-auto h-6 w-6" />
    </Link>
  );

  return (
    <div className="mb-8 grid gap-6 md:grid-cols-2">
      {isNewUser ? requestAction : uploadAction}
      {isNewUser ? uploadAction : requestAction}
    </div>
  );
}

export function DashboardStatsCards({ stats }: { stats: DashboardStats }) {
  const cards = [
    { label: 'Aufträge', value: stats.totalRequests, icon: FileText, iconColor: 'text-petrol-600', iconBg: 'bg-petrol-100' },
    { label: 'Abgeschlossen', value: stats.completedRequests, icon: CheckCircle, iconColor: 'text-green-600', iconBg: 'bg-green-100' },
    { label: 'In Bearbeitung', value: stats.pendingRequests, icon: Clock, iconColor: 'text-orange-600', iconBg: 'bg-orange-100' },
    { label: 'Dateien', value: stats.totalFiles, icon: Upload, iconColor: 'text-dark-blue-600', iconBg: 'bg-dark-blue-100' },
  ];

  return (
    <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, iconColor, iconBg }) => (
        <div key={label} className="rounded-xl border border-anthracite-100 bg-white p-5">
          <div className="mb-2 flex items-center gap-3">
            <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBg}`}>
              <Icon className={`h-5 w-5 ${iconColor}`} />
            </div>
            <p className="text-sm text-anthracite-600">{label}</p>
          </div>
          <p className="text-3xl font-bold text-dark-blue-900">{value}</p>
        </div>
      ))}
    </div>
  );
}

export function FollowUpAlert({ count }: { count: number }) {
  if (count === 0) return null;

  return (
    <Link
      to="/requests?status=Rückfrage"
      className="mb-8 flex items-center justify-between gap-4 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-900 transition-colors hover:bg-orange-100"
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-orange-100">
          <AlertCircle className="h-5 w-5 text-orange-600" />
        </div>
        <div>
          <p className="font-semibold">{count} offene Rückfrage{count === 1 ? '' : 'n'}</p>
          <p className="text-sm text-orange-700">Bitte prüfen Sie die Nachricht und ergänzen Sie fehlende Unterlagen.</p>
        </div>
      </div>
      <ArrowRight className="h-5 w-5 flex-shrink-0" />
    </Link>
  );
}

export function RecentRequestsPanel({ requests }: { requests: ServiceRequest[] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-anthracite-100 bg-white">
      <div className="flex items-center justify-between border-b border-anthracite-100 p-6">
        <h2 className="text-xl font-semibold text-dark-blue-900">Letzte Aufträge</h2>
        <Link to="/requests" className="flex items-center gap-1 text-sm font-medium text-petrol-600 hover:text-petrol-700">
          Alle anzeigen <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      {requests.length === 0 ? (
        <div className="p-12 text-center">
          <FileCheck className="mx-auto mb-4 h-12 w-12 text-anthracite-300" />
          <p className="mb-4 text-anthracite-600">Starte mit deinem ersten Auftrag.</p>
          <Link to="/request/new" className="inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-petrol-700">
            Ersten Auftrag erstellen <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      ) : (
        <div className="divide-y divide-anthracite-100">
          {requests.map((request) => (
            <Link key={request.id} to={`/requests/${request.id}`} className="flex items-center justify-between p-6 transition-colors hover:bg-anthracite-50">
              <div className="flex items-center gap-4">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-anthracite-100">
                  <FileText className="h-5 w-5 text-anthracite-600" />
                </div>
                <div>
                  <p className="font-medium text-dark-blue-900">{request.title}</p>
                  <p className="text-sm text-anthracite-500">Erstellt am {new Date(request.created_at).toLocaleDateString('de-DE')}</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <RequestStatusBadge status={request.status} size="sm" />
                <ArrowRight className="h-5 w-5 text-anthracite-400" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function DashboardSupport() {
  return (
    <section className="mt-8 rounded-xl border border-dark-blue-100 bg-dark-blue-50 p-6">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-dark-blue-100">
          <MessageCircle className="h-5 w-5 text-dark-blue-600" />
        </div>
        <div>
          <h2 className="mb-1 font-semibold text-dark-blue-900">Haben Sie Fragen?</h2>
          <p className="mb-3 text-sm text-anthracite-600">Kontaktieren Sie uns bei Fragen zu Ihren Aufträgen oder Belegen.</p>
          <Link to="/kontakt" className="text-sm font-medium text-petrol-600 hover:text-petrol-700">Zum Kontaktformular →</Link>
        </div>
      </div>
      <div className="mt-6">
        <TrainingGuide
          audience="client"
          title="Kunden-Onboarding"
          description="Die wichtigsten Schritte für Belegaufträge und die Zusammenarbeit mit BüroKlarNie."
          steps={[
            { id: 'profile', title: 'Profil vervollständigen', description: 'Prüfen Sie Firmen- und Kontaktdaten.', href: '/profil', action: 'Zum Profil' },
            { id: 'request', title: 'Auftrag anlegen', description: 'Beschreiben Sie den Zeitraum und Ihr Anliegen.', href: '/request/new', action: 'Auftrag erstellen' },
            { id: 'upload', title: 'Belege hochladen', description: 'Laden Sie Dokumente hoch und ordnen Sie sie einem Auftrag zu.', href: '/upload', action: 'Upload öffnen' },
            { id: 'messages', title: 'Status und Rückfragen prüfen', description: 'Verfolgen Sie Bearbeitungsstand und Nachrichten.', href: '/requests', action: 'Aufträge ansehen' },
          ]}
        />
      </div>
    </section>
  );
}
