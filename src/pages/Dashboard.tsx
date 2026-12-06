import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  FileCheck, Upload, FileText, MessageCircle,
  CheckCircle, Clock, ArrowRight, Sparkles, ListChecks, AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { SkeletonStats, SkeletonList } from '../components/ui';
import { RequestStatusBadge } from '../components/ui/StatusBadge';
import { TrainingGuide } from '../components/TrainingGuide';
import type { ServiceRequest } from '../types/database';

interface Stats {
  totalRequests: number;
  completedRequests: number;
  pendingRequests: number;
  totalFiles: number;
  rueckfrageRequests: number;
}

export function Dashboard() {
  const { user, profile } = useAuth();
  const [recentRequests, setRecentRequests] = useState<ServiceRequest[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) loadDashboardData();
  }, [user]);

  const loadDashboardData = async () => {
    try {
      setError(null);
      const [requestsResult, statsResult, rueckfrageResult] = await Promise.all([
        supabase.from('service_requests').select('*').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(5),
        supabase.rpc('get_dashboard_stats', { p_user_id: user!.id }),
        supabase.from('service_requests').select('id', { count: 'exact', head: true }).eq('user_id', user!.id).eq('status', 'Rückfrage'),
      ]);

      if (requestsResult.error) throw requestsResult.error;
      setRecentRequests(requestsResult.data || []);

      if (statsResult.data) {
        setStats({
          totalRequests: statsResult.data.total_requests || 0,
          completedRequests: statsResult.data.completed_requests || 0,
          pendingRequests: statsResult.data.pending_requests || 0,
          totalFiles: statsResult.data.total_files || 0,
          rueckfrageRequests: rueckfrageResult.count || 0,
        });
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      setError('Daten konnten nicht geladen werden. Bitte Seite neu laden.');
    } finally {
      setLoading(false);
    }
  };

  const firstName = profile?.full_name?.split(' ')[0] || 'zurück';
  const isNewUser = !stats || (stats.totalRequests === 0 && stats.totalFiles === 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-anthracite-50" style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
          <div className="h-8 bg-anthracite-200 rounded w-48 animate-pulse" />
          <SkeletonStats />
          <SkeletonList items={3} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-anthracite-50 flex items-center justify-center">
        <div className="bg-white rounded-xl border border-red-200 p-8 max-w-md w-full mx-4 text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-lg font-semibold text-dark-blue-900 mb-2">Fehler beim Laden</h2>
          <p className="text-anthracite-600 text-sm mb-4">{error}</p>
          <button
            onClick={() => { setLoading(true); loadDashboardData(); }}
            className="px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium hover:bg-petrol-700 transition-colors"
          >
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-anthracite-50" style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {isNewUser ? (
          <>
            <div className="mb-8 bg-gradient-to-br from-petrol-600 to-dark-blue-800 rounded-2xl p-8 text-white">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0"><Sparkles className="w-6 h-6" /></div>
                <div>
                  <h1 className="text-3xl font-bold mb-2">Willkommen, {firstName}!</h1>
                  <p className="text-petrol-200 text-lg">Legen wir los — Starte mit deinem ersten Auftrag und lade deine Belege hoch.</p>
                </div>
              </div>
            </div>
            <div className="mb-8 bg-white rounded-xl border border-anthracite-100 p-6">
              <div className="flex items-center gap-2 mb-5"><ListChecks className="w-5 h-5 text-petrol-600" /><h2 className="text-lg font-semibold text-dark-blue-900">So geht's in 3 Schritten</h2></div>
              <div className="grid md:grid-cols-3 gap-4">
                <div className="flex items-start gap-3 p-4 bg-petrol-50 rounded-xl border border-petrol-100"><div className="w-8 h-8 bg-petrol-600 text-white rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0">1</div><div><p className="font-medium text-dark-blue-900">Auftrag erstellen</p><p className="text-sm text-anthracite-500 mt-0.5">Beschreiben Sie kurz, was wir für Sie tun sollen.</p></div></div>
                <div className="flex items-start gap-3 p-4 bg-anthracite-50 rounded-xl border border-anthracite-100"><div className="w-8 h-8 bg-anthracite-400 text-white rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0">2</div><div><p className="font-medium text-dark-blue-900">Belege hochladen</p><p className="text-sm text-anthracite-500 mt-0.5">Laden Sie Rechnungen, Quittungen & Kontoauszüge hoch.</p></div></div>
                <div className="flex items-start gap-3 p-4 bg-green-50 rounded-xl border border-green-100"><div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0">3</div><div><p className="font-medium text-dark-blue-900">Wir kümmern uns</p><p className="text-sm text-anthracite-500 mt-0.5">Verfolgen Sie den Fortschritt direkt hier im Dashboard.</p></div></div>
              </div>
            </div>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <Link to="/request/new" className="bg-dark-blue-900 hover:bg-dark-blue-800 rounded-xl p-6 text-white flex items-center gap-6 transition-colors group"><div className="w-16 h-16 bg-white/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"><FileText className="w-8 h-8" /></div><div><h2 className="text-xl font-semibold mb-1">Ersten Auftrag erstellen</h2><p className="text-anthracite-300">Starte jetzt — dauert weniger als 2 Minuten</p></div><ArrowRight className="w-6 h-6 ml-auto" /></Link>
              <Link to="/upload" className="bg-petrol-600 hover:bg-petrol-700 rounded-xl p-6 text-white flex items-center gap-6 transition-colors group"><div className="w-16 h-16 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"><Upload className="w-8 h-8" /></div><div><h2 className="text-xl font-semibold mb-1">Belege hochladen</h2><p className="text-petrol-200">Rechnungen, Quittungen und mehr</p></div><ArrowRight className="w-6 h-6 ml-auto" /></Link>
            </div>
          </>
        ) : (
          <>
            <div className="mb-8"><h1 className="text-3xl font-bold text-dark-blue-900">Willkommen, {firstName}!</h1>{profile?.company_name && <p className="text-anthracite-600 mt-1">{profile.company_name}</p>}</div>
            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <Link to="/upload" className="bg-petrol-600 hover:bg-petrol-700 rounded-xl p-6 text-white flex items-center gap-6 transition-colors group"><div className="w-16 h-16 bg-white/20 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"><Upload className="w-8 h-8" /></div><div><h2 className="text-xl font-semibold mb-1">Belege hochladen</h2><p className="text-petrol-200">Rechnungen, Quittungen und mehr</p></div><ArrowRight className="w-6 h-6 ml-auto" /></Link>
              <Link to="/request/new" className="bg-dark-blue-900 hover:bg-dark-blue-800 rounded-xl p-6 text-white flex items-center gap-6 transition-colors group"><div className="w-16 h-16 bg-white/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"><FileText className="w-8 h-8" /></div><div><h2 className="text-xl font-semibold mb-1">Neuen Auftrag erstellen</h2><p className="text-anthracite-300">Prüfung beantragen</p></div><ArrowRight className="w-6 h-6 ml-auto" /></Link>
            </div>
            {stats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                <div className="bg-white rounded-xl p-5 border border-anthracite-100"><div className="flex items-center gap-3 mb-2"><div className="w-10 h-10 bg-petrol-100 rounded-lg flex items-center justify-center"><FileText className="w-5 h-5 text-petrol-600" /></div><p className="text-sm text-anthracite-600">Aufträge</p></div><p className="text-3xl font-bold text-dark-blue-900">{stats.totalRequests}</p></div>
                <div className="bg-white rounded-xl p-5 border border-anthracite-100"><div className="flex items-center gap-3 mb-2"><div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center"><CheckCircle className="w-5 h-5 text-green-600" /></div><p className="text-sm text-anthracite-600">Abgeschlossen</p></div><p className="text-3xl font-bold text-dark-blue-900">{stats.completedRequests}</p></div>
                <div className="bg-white rounded-xl p-5 border border-anthracite-100"><div className="flex items-center gap-3 mb-2"><div className="w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center"><Clock className="w-5 h-5 text-orange-600" /></div><p className="text-sm text-anthracite-600">In Bearbeitung</p></div><p className="text-3xl font-bold text-dark-blue-900">{stats.pendingRequests}</p></div>
                <div className="bg-white rounded-xl p-5 border border-anthracite-100"><div className="flex items-center gap-3 mb-2"><div className="w-10 h-10 bg-dark-blue-100 rounded-lg flex items-center justify-center"><Upload className="w-5 h-5 text-dark-blue-600" /></div><p className="text-sm text-anthracite-600">Dateien</p></div><p className="text-3xl font-bold text-dark-blue-900">{stats.totalFiles}</p></div>
              </div>
            )}
            {stats && stats.rueckfrageRequests > 0 && (
              <Link
                to="/requests?status=Rückfrage"
                className="mb-8 flex items-center justify-between gap-4 rounded-xl border border-orange-200 bg-orange-50 p-4 text-orange-900 transition-colors hover:bg-orange-100"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-orange-100">
                    <AlertCircle className="h-5 w-5 text-orange-600" />
                  </div>
                  <div>
                    <p className="font-semibold">{stats.rueckfrageRequests} offene Rückfrage{stats.rueckfrageRequests === 1 ? '' : 'n'}</p>
                    <p className="text-sm text-orange-700">Bitte prüfen Sie die Nachricht und ergänzen Sie fehlende Unterlagen.</p>
                  </div>
                </div>
                <ArrowRight className="h-5 w-5 flex-shrink-0" />
              </Link>
            )}
            <div className="bg-white rounded-xl border border-anthracite-100 overflow-hidden">
              <div className="p-6 border-b border-anthracite-100 flex justify-between items-center"><h2 className="text-xl font-semibold text-dark-blue-900">Letzte Aufträge</h2><Link to="/requests" className="text-sm font-medium text-petrol-600 hover:text-petrol-700 flex items-center gap-1">Alle anzeigen<ArrowRight className="w-4 h-4" /></Link></div>
              {recentRequests.length === 0 ? (
                <div className="p-12 text-center"><FileCheck className="w-12 h-12 text-anthracite-300 mx-auto mb-4" /><p className="text-anthracite-600 mb-4">Starte mit deinem ersten Auftrag.</p><Link to="/request/new" className="inline-flex items-center gap-2 px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium hover:bg-petrol-700 transition-colors">Ersten Auftrag erstellen<ArrowRight className="w-4 h-4" /></Link></div>
              ) : (
                <div className="divide-y divide-anthracite-100">
                  {recentRequests.map((request) => (
                    <Link key={request.id} to={`/requests/${request.id}`} className="p-6 hover:bg-anthracite-50 transition-colors flex items-center justify-between">
                      <div className="flex items-center gap-4"><div className="w-10 h-10 rounded-lg flex items-center justify-center bg-anthracite-100"><FileText className="w-5 h-5 text-anthracite-600" /></div><div><p className="font-medium text-dark-blue-900">{request.title}</p><p className="text-sm text-anthracite-500">Erstellt am {new Date(request.created_at).toLocaleDateString('de-DE')}</p></div></div>
                      <div className="flex items-center gap-4"><RequestStatusBadge status={request.status} size="sm" /><ArrowRight className="w-5 h-5 text-anthracite-400" /></div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
        <div className="mt-8 bg-dark-blue-50 rounded-xl p-6 border border-dark-blue-100">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 bg-dark-blue-100 rounded-lg flex items-center justify-center flex-shrink-0"><MessageCircle className="w-5 h-5 text-dark-blue-600" /></div>
            <div><h3 className="font-semibold text-dark-blue-900 mb-1">Haben Sie Fragen?</h3><p className="text-anthracite-600 text-sm mb-3">Kontaktieren Sie uns bei Fragen zu Ihren Aufträgen oder Belegen.</p><Link to="/kontakt" className="text-sm font-medium text-petrol-600 hover:text-petrol-700">Zum Kontaktformular →</Link></div>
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
        </div>
      </div>
    </div>
  );
}
