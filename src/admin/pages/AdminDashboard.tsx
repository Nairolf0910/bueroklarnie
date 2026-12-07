import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  FileText,
  Upload,
  MessageCircle,
  Clock,
  CheckCircle,
  AlertCircle,
  Loader2,
  TrendingUp,
  ArrowRight,
  Activity,
  FileCheck,
  Bell,
  FolderX,
  HelpCircle,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

interface Stats {
  totalClients: number;
  totalRequests: number;
  openRequests: number;
  requestsByStatus: Record<string, number>;
  totalFiles: number;
  totalNotes: number;
  newClientsThisWeek: number;
  requestsThisWeek: number;
  openWithoutFiles: number;
  requestsWithQuestions: number;
  unreviewedFiles: number;
  issueFiles: number;
}

interface BackupRun {
  id: string;
  status: string;
  backup_name: string;
  file_count: number;
  created_at: string;
  error_message: string | null;
}

interface RecentRequest {
  id: string;
  title: string;
  status: string;
  created_at: string;
  profiles: { full_name: string; email: string } | null;
}

interface RecentUpload {
  id: string;
  file_name: string;
  category: string;
  created_at: string;
  profiles: { full_name: string } | null;
}

interface RecentNote {
  id: string;
  content: string;
  is_from_admin: boolean;
  created_at: string;
  user_id: string;
  request_id: string | null;
  service_requests: { title: string } | null;
}

interface AdminNotification {
  id: string;
  event_type: string;
  event_label: string;
  created_at: string;
  request_id: string | null;
}

interface ExportRun {
  id: string;
  status: string;
  file_name: string | null;
  file_count: number;
  started_at: string;
}

const statusConfig: Record<string, { color: string; bgColor: string; dotColor: string; icon: React.ReactNode; label: string }> = {
  Eingegangen:  { color: 'text-blue-700',   bgColor: 'bg-blue-50',   dotColor: 'bg-blue-500',   icon: <Clock className="w-4 h-4" />,                          label: 'Eingegangen' },
  'In Prüfung': { color: 'text-yellow-700', bgColor: 'bg-yellow-50', dotColor: 'bg-yellow-500', icon: <Loader2 className="w-4 h-4 animate-spin" />,            label: 'In Prüfung' },
  Rückfrage:    { color: 'text-orange-700', bgColor: 'bg-orange-50', dotColor: 'bg-orange-500', icon: <AlertCircle className="w-4 h-4" />,                    label: 'Rückfrage' },
  Abgeschlossen:{ color: 'text-green-700',  bgColor: 'bg-green-50',  dotColor: 'bg-green-500',  icon: <CheckCircle className="w-4 h-4" />,                    label: 'Abgeschlossen' },
};

export function AdminDashboard() {
  const { profile } = useAuth();
  const [stats, setStats] = useState<Stats | null>(null);
  const [recentRequests, setRecentRequests] = useState<RecentRequest[]>([]);
  const [recentUploads, setRecentUploads] = useState<RecentUpload[]>([]);
  const [recentNotes, setRecentNotes] = useState<RecentNote[]>([]);
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [exportRuns, setExportRuns] = useState<ExportRun[]>([]);
  const [backupRuns, setBackupRuns] = useState<BackupRun[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadData();

    const channel = supabase.channel('admin-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'uploaded_files' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_requests' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'export_runs' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'backup_runs' }, () => void loadData())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'request_events' }, () => void loadData())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, []);

  const loadData = async () => {
    try {
      const { count: totalClients } = await supabase.from('profiles').select('*', { count: 'exact', head: true });
      const { count: totalRequests } = await supabase.from('service_requests').select('*', { count: 'exact', head: true });
      const { count: openRequests } = await supabase.from('service_requests').select('*', { count: 'exact', head: true }).in('status', ['Eingegangen', 'In Prüfung', 'Rückfrage']);

      const statuses = ['Eingegangen', 'In Prüfung', 'Rückfrage', 'Abgeschlossen'];
      const requestsByStatus: Record<string, number> = {};
      for (const status of statuses) {
        const { count } = await supabase.from('service_requests').select('*', { count: 'exact', head: true }).eq('status', status);
        requestsByStatus[status] = count || 0;
      }

      const { count: totalFiles } = await supabase.from('uploaded_files').select('*', { count: 'exact', head: true });
      const { count: unreviewedFiles } = await supabase.from('uploaded_files').select('*', { count: 'exact', head: true }).in('document_status', ['offen', 'beanstandet']);
      const { count: issueFiles } = await supabase.from('uploaded_files').select('*', { count: 'exact', head: true }).eq('document_status', 'beanstandet');
      const { count: totalNotes } = await supabase.from('notes').select('*', { count: 'exact', head: true });

      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);
      const { count: newClientsThisWeek } = await supabase.from('profiles').select('*', { count: 'exact', head: true }).gte('created_at', oneWeekAgo.toISOString());
      const { count: requestsThisWeek } = await supabase.from('service_requests').select('*', { count: 'exact', head: true }).gte('created_at', oneWeekAgo.toISOString());

      const { data: openRequestIds } = await supabase.from('service_requests').select('id').in('status', ['Eingegangen', 'In Prüfung', 'Rückfrage']);
      const allOpenIds = (openRequestIds || []).map((r: { id: string }) => r.id);
      let openWithoutFiles = 0;
      if (allOpenIds.length > 0) {
        const { data: withFiles } = await supabase.from('uploaded_files').select('request_id').in('request_id', allOpenIds);
        const idsWithFiles = new Set((withFiles || []).map((f: { request_id: string }) => f.request_id));
        openWithoutFiles = allOpenIds.filter((id: string) => !idsWithFiles.has(id)).length;
      }

      setStats({
        totalClients: totalClients || 0, totalRequests: totalRequests || 0, openRequests: openRequests || 0,
        requestsByStatus, totalFiles: totalFiles || 0, totalNotes: totalNotes || 0,
        newClientsThisWeek: newClientsThisWeek || 0, requestsThisWeek: requestsThisWeek || 0,
        openWithoutFiles, requestsWithQuestions: requestsByStatus['Rückfrage'] || 0,
        unreviewedFiles: unreviewedFiles || 0,
        issueFiles: issueFiles || 0,
      });

      const { data: requestsData } = await supabase.from('service_requests').select('id, title, status, created_at, profiles ( full_name, email )').order('created_at', { ascending: false }).limit(5);
      setRecentRequests((requestsData || []).map((r: { profiles: unknown }) => ({ ...r, profiles: Array.isArray(r.profiles) ? r.profiles[0] : r.profiles })) as RecentRequest[]);

      const { data: uploadsData } = await supabase.from('uploaded_files').select('id, file_name, category, created_at, profiles ( full_name )').order('created_at', { ascending: false }).limit(5);
      setRecentUploads((uploadsData || []).map((u: { profiles: unknown }) => ({ ...u, profiles: Array.isArray(u.profiles) ? u.profiles[0] : u.profiles })) as RecentUpload[]);

      const { data: notesData, error: notesError } = await supabase.from('notes').select('id, content, is_from_admin, created_at, user_id, request_id, service_requests ( title )').order('created_at', { ascending: false }).limit(5);
      if (notesError) {
        const { data: notesFallback } = await supabase.from('notes').select('id, content, is_from_admin, created_at, user_id, request_id').order('created_at', { ascending: false }).limit(5);
        setRecentNotes((notesFallback || []).map(n => ({ ...n, service_requests: null })));
      } else {
        setRecentNotes((notesData || []).map((n: { service_requests: unknown }) => ({ ...n, service_requests: Array.isArray(n.service_requests) ? n.service_requests[0] : n.service_requests })) as RecentNote[]);
      }

      const { data: notifData } = await supabase.from('request_events').select('id, event_type, event_label, created_at, request_id').order('created_at', { ascending: false }).limit(5);
      setAdminNotifications((notifData || []) as AdminNotification[]);
      const { data: exportData } = await supabase
        .from('export_runs')
        .select('id,status,file_name,file_count,started_at')
        .order('started_at', { ascending: false })
        .limit(5);
      setExportRuns((exportData || []) as ExportRun[]);
      const { data: backupData } = await supabase
        .from('backup_runs')
        .select('id,status,backup_name,file_count,created_at,error_message')
        .order('created_at', { ascending: false })
        .limit(5);
      setBackupRuns((backupData || []) as BackupRun[]);
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3">
        <Loader2 className="w-10 h-10 animate-spin text-petrol-600" />
        <p className="text-sm text-anthracite-500">Daten werden geladen…</p>
      </div>
    );
  }

  const firstName = profile?.full_name?.split(' ')[0] || 'Admin';

  return (
    <div className="space-y-8">

      {/* Hero Header */}
      <div className="bg-gradient-to-br from-dark-blue-900 via-dark-blue-800 to-petrol-800 rounded-2xl p-6 lg:p-8 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: 'radial-gradient(circle at 80% 20%, white 1px, transparent 1px)', backgroundSize: '32px 32px' }} />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-white/15 rounded-xl flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-6 h-6 text-petrol-300" />
            </div>
            <div>
              <h1 className="text-2xl lg:text-3xl font-bold">Guten Tag, {firstName}!</h1>
              <p className="text-white/60 mt-0.5 text-sm">
                {new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
              <p className="text-2xl font-bold">{stats?.openRequests || 0}</p>
              <p className="text-xs text-white/60">Offen</p>
            </div>
            <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
              <p className="text-2xl font-bold">{stats?.requestsThisWeek || 0}</p>
              <p className="text-xs text-white/60">Diese Woche</p>
            </div>
            <div className="bg-white/10 rounded-xl px-4 py-2 text-center">
              <p className="text-2xl font-bold">{stats?.newClientsThisWeek || 0}</p>
              <p className="text-xs text-white/60">Neue Kunden</p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Kunden gesamt', value: stats?.totalClients || 0, sub: `+${stats?.newClientsThisWeek || 0} diese Woche`, icon: Users, from: 'from-petrol-500', to: 'to-petrol-700' },
          { label: 'Aufträge gesamt', value: stats?.totalRequests || 0, sub: `+${stats?.requestsThisWeek || 0} diese Woche`, icon: FileText, from: 'from-dark-blue-500', to: 'to-dark-blue-700' },
          { label: 'Offen', value: stats?.openRequests || 0, sub: 'Aktive Aufträge', icon: TrendingUp, from: 'from-orange-500', to: 'to-orange-600' },
          { label: 'Abgeschlossen', value: stats?.requestsByStatus?.['Abgeschlossen'] || 0, sub: 'Erfolgreich', icon: CheckCircle, from: 'from-green-500', to: 'to-green-600' },
        ].map((card) => (
          <div key={card.label} className={`bg-gradient-to-br ${card.from} ${card.to} rounded-2xl p-5 text-white relative overflow-hidden`}>
            <div className="absolute -top-4 -right-4 w-24 h-24 bg-white/10 rounded-full" />
            <div className="relative">
              <card.icon className="w-6 h-6 opacity-70 mb-3" />
              <p className="text-3xl font-bold">{card.value}</p>
              <p className="text-white/70 text-sm mt-1">{card.label}</p>
              <p className="text-white/50 text-xs mt-0.5">{card.sub}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Fokus-Karten */}
      <div className="bg-white rounded-2xl border border-anthracite-200 p-6">
        <h2 className="text-base font-semibold text-dark-blue-900 mb-4 flex items-center gap-2">
          <Activity className="w-5 h-5 text-petrol-600" />
          Handlungsbedarf heute
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Link to="/admin/auftraege" className="group flex items-center gap-4 p-4 rounded-xl bg-red-50 border border-red-100 hover:border-red-300 hover:shadow-sm transition-all">
            <div className="w-11 h-11 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <FolderX className="w-5 h-5 text-red-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-dark-blue-900">Ohne Unterlagen</p>
              <p className="text-xs text-anthracite-500">Offene Aufträge ohne Dateien</p>
            </div>
            <span className="text-2xl font-bold text-red-600">{stats?.openWithoutFiles || 0}</span>
          </Link>

          <Link to="/admin/aufgaben" className="group flex items-center gap-4 p-4 rounded-xl bg-orange-50 border border-orange-100 hover:border-orange-300 hover:shadow-sm transition-all">
            <div className="w-11 h-11 bg-orange-100 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <HelpCircle className="w-5 h-5 text-orange-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-dark-blue-900">Rückfragen offen</p>
              <p className="text-xs text-anthracite-500">Warten auf Kundenantwort</p>
            </div>
            <span className="text-2xl font-bold text-orange-600">{stats?.requestsWithQuestions || 0}</span>
          </Link>

          <Link to="/admin/kunden" className="group flex items-center gap-4 p-4 rounded-xl bg-petrol-50 border border-petrol-100 hover:border-petrol-300 hover:shadow-sm transition-all">
            <div className="w-11 h-11 bg-petrol-100 rounded-xl flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
              <UserPlus className="w-5 h-5 text-petrol-600" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-dark-blue-900">Neue Kunden</p>
              <p className="text-xs text-anthracite-500">Diese Woche registriert</p>
            </div>
            <span className="text-2xl font-bold text-petrol-600">{stats?.newClientsThisWeek || 0}</span>
          </Link>
        </div>
      </div>

      {/* Status-Übersicht */}
      <div className="bg-white rounded-2xl border border-anthracite-200 p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold text-dark-blue-900">Aufträge nach Status</h2>
          <Link to="/admin/auftraege" className="text-sm text-petrol-600 hover:text-petrol-700 font-medium flex items-center gap-1">
            Alle ansehen <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {Object.entries(stats?.requestsByStatus || {}).map(([status, count]) => {
            const config = statusConfig[status];
            const total = stats?.totalRequests || 1;
            const percentage = Math.round((count / total) * 100);
            return (
              <div key={status} className={`p-4 rounded-xl ${config.bgColor} border border-transparent hover:border-anthracite-200 transition-all`}>
                <div className="flex items-center gap-2 mb-3">
                  <div className={`w-2 h-2 rounded-full ${config.dotColor}`} />
                  <span className={`text-xs font-semibold uppercase tracking-wide ${config.color}`}>{config.label}</span>
                </div>
                <p className={`text-3xl font-bold ${config.color}`}>{count}</p>
                <div className="mt-3 flex items-center justify-between">
                  <div className="flex-1 h-1.5 bg-black/10 rounded-full overflow-hidden mr-2">
                    <div
                      className={`h-full rounded-full transition-all ${config.dotColor}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                  <span className="text-xs text-anthracite-400 font-medium">{percentage}%</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Schnellaktionen + Neueste Aufträge */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-anthracite-200 p-6">
          <h2 className="text-base font-semibold text-dark-blue-900 mb-4">Schnellaktionen</h2>
          <div className="space-y-2">
            {[
              { to: '/admin/auftraege', label: 'Aufträge verwalten', sub: `${stats?.openRequests || 0} offene Aufträge`, icon: FileText, bg: 'bg-petrol-50 hover:bg-petrol-100', iconBg: 'bg-petrol-100', iconColor: 'text-petrol-700' },
              { to: '/admin/belegakten', label: 'Belegakten & PDFs', sub: 'PDF erstellen und Kunden bereitstellen', icon: FileCheck, bg: 'bg-green-50 hover:bg-green-100', iconBg: 'bg-green-100', iconColor: 'text-green-700' },
              { to: '/admin/kunden',    label: 'Kundenübersicht',     sub: `${stats?.totalClients || 0} Kunden`,            icon: Users,     bg: 'bg-dark-blue-50 hover:bg-dark-blue-100', iconBg: 'bg-dark-blue-100', iconColor: 'text-dark-blue-700' },
              { to: '/admin/aufgaben',  label: 'Aufgaben',             sub: `${stats?.requestsByStatus?.['Rückfrage'] || 0} Rückfragen`, icon: AlertCircle, bg: 'bg-orange-50 hover:bg-orange-100', iconBg: 'bg-orange-100', iconColor: 'text-orange-700' },
            ].map((item) => (
              <Link key={item.to} to={item.to} className={`flex items-center gap-3 p-3 rounded-xl ${item.bg} transition-colors group`}>
                <div className={`w-10 h-10 ${item.iconBg} rounded-xl flex items-center justify-center group-hover:scale-105 transition-transform`}>
                  <item.icon className={`w-5 h-5 ${item.iconColor}`} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-semibold text-dark-blue-900">{item.label}</p>
                  <p className="text-xs text-anthracite-500">{item.sub}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-anthracite-400" />
              </Link>
            ))}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-anthracite-100 flex justify-between items-center">
            <h2 className="text-base font-semibold text-dark-blue-900">Neueste Aufträge</h2>
            <Link to="/admin/auftraege" className="text-sm text-petrol-600 hover:text-petrol-700 flex items-center gap-1">Alle <ArrowRight className="w-4 h-4" /></Link>
          </div>
          {recentRequests.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="w-10 h-10 text-anthracite-300 mx-auto mb-3" />
              <p className="text-sm text-anthracite-500">Keine Aufträge vorhanden</p>
            </div>
          ) : (
            <div className="divide-y divide-anthracite-100">
              {recentRequests.map((request) => (
                <Link key={request.id} to={`/admin/auftraege/${request.id}`} className="px-6 py-4 hover:bg-anthracite-50 flex items-center justify-between gap-4 transition-colors group">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${statusConfig[request.status]?.bgColor}`}>
                      <span className={statusConfig[request.status]?.color}>{statusConfig[request.status]?.icon}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-medium text-dark-blue-900 truncate">{request.title}</p>
                      <p className="text-xs text-anthracite-500">{request.profiles?.full_name || 'Unbekannt'} · {new Date(request.created_at).toLocaleDateString('de-DE')}</p>
                    </div>
                  </div>
                  <span className={`flex-shrink-0 px-2.5 py-1 rounded-full text-xs font-semibold ${statusConfig[request.status]?.bgColor} ${statusConfig[request.status]?.color}`}>
                    {statusConfig[request.status]?.label}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Benachrichtigungen + Uploads + Notizen */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Benachrichtigungen */}
        <div className="bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-anthracite-100 flex items-center gap-2">
            <Bell className="w-4 h-4 text-petrol-600" />
            <h2 className="text-base font-semibold text-dark-blue-900">Ereignisse</h2>
          </div>
          {adminNotifications.length === 0 ? (
            <div className="p-8 text-center">
              <Bell className="w-8 h-8 text-anthracite-300 mx-auto mb-2" />
              <p className="text-sm text-anthracite-500">Keine Ereignisse</p>
            </div>
          ) : (
            <div className="divide-y divide-anthracite-100 max-h-72 overflow-y-auto">
              {adminNotifications.map((notif) => (
                <div key={notif.id} className="px-5 py-3 hover:bg-anthracite-50 transition-colors">
                  <p className="text-sm font-medium text-dark-blue-900 leading-snug">{notif.event_label}</p>
                  <p className="text-xs text-anthracite-400 mt-0.5">{new Date(notif.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Neueste Dateien */}
        <div className="bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-anthracite-100 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <Upload className="w-4 h-4 text-petrol-600" />
              <h2 className="text-base font-semibold text-dark-blue-900">Neueste Dateien</h2>
            </div>
            <Link to="/admin/dateien" className="text-sm text-petrol-600 hover:text-petrol-700 flex items-center gap-0.5">Alle <ArrowRight className="w-4 h-4" /></Link>
          </div>
          {recentUploads.length === 0 ? (
            <div className="p-8 text-center">
              <Upload className="w-8 h-8 text-anthracite-300 mx-auto mb-2" />
              <p className="text-sm text-anthracite-500">Keine Dateien</p>
            </div>
          ) : (
            <div className="divide-y divide-anthracite-100">
              {recentUploads.map((file) => (
                <div key={file.id} className="px-5 py-3 hover:bg-anthracite-50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-anthracite-100 rounded-lg flex items-center justify-center flex-shrink-0">
                      <FileCheck className="w-4 h-4 text-anthracite-500" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-dark-blue-900 truncate">{file.file_name}</p>
                      <p className="text-xs text-anthracite-500 truncate">{file.profiles?.full_name || 'Unbekannt'} · {file.category}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Neueste Notizen */}
        <div className="bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-anthracite-100 flex justify-between items-center">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-petrol-600" />
              <h2 className="text-base font-semibold text-dark-blue-900">Neueste Notizen</h2>
            </div>
            <Link to="/admin/notizen" className="text-sm text-petrol-600 hover:text-petrol-700 flex items-center gap-0.5">Alle <ArrowRight className="w-4 h-4" /></Link>
          </div>
          {recentNotes.length === 0 ? (
            <div className="p-8 text-center">
              <MessageCircle className="w-8 h-8 text-anthracite-300 mx-auto mb-2" />
              <p className="text-sm text-anthracite-500">Keine Notizen</p>
            </div>
          ) : (
            <div className="divide-y divide-anthracite-100 max-h-80 overflow-y-auto">
              {recentNotes.map((note) => (
                <div key={note.id} className={`px-5 py-3 ${note.is_from_admin ? 'bg-petrol-50/40' : ''}`}>
                  <div className="flex items-start gap-2.5">
                    <div className={`w-1.5 h-1.5 rounded-full mt-2 flex-shrink-0 ${note.is_from_admin ? 'bg-petrol-500' : 'bg-anthracite-300'}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        {note.is_from_admin && (
                          <span className="text-xs bg-petrol-100 text-petrol-700 px-1.5 py-0.5 rounded font-semibold">Admin</span>
                        )}
                        <span className="text-xs text-anthracite-400">{new Date(note.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <p className="text-sm text-anthracite-700 line-clamp-2">{note.content}</p>
                      {note.service_requests && (
                        <p className="text-xs text-anthracite-400 mt-1 flex items-center gap-1">
                          <FileText className="w-3 h-3" />{note.service_requests.title}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {exportRuns.length > 0 && (
        <div className="bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-anthracite-100">
            <h2 className="text-base font-semibold text-dark-blue-900">Letzte PDF-Exporte</h2>
          </div>
          <div className="divide-y divide-anthracite-100">
            {exportRuns.map((run) => (
              <div key={run.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-dark-blue-900 truncate">{run.file_name || 'Geordnete Belegakte'}</p>
                  <p className="text-xs text-anthracite-500">{run.file_count} Dateien · {new Date(run.started_at).toLocaleString('de-DE')}</p>
                </div>
                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                  run.status === 'fertig' ? 'bg-green-100 text-green-700'
                    : run.status === 'fehler' ? 'bg-red-100 text-red-700'
                    : run.status === 'abgebrochen' ? 'bg-orange-100 text-orange-700'
                    : 'bg-blue-100 text-blue-700'
                }`}>
                  {run.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {backupRuns.length > 0 && (
        <div className="bg-white rounded-2xl border border-anthracite-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-anthracite-100">
            <h2 className="text-base font-semibold text-dark-blue-900">Letzte Büro-Backups</h2>
          </div>
          <div className="divide-y divide-anthracite-100">
            {backupRuns.map((run) => (
              <div key={run.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-dark-blue-900 truncate">{run.backup_name}</p>
                  <p className="text-xs text-anthracite-500">{run.file_count} Dateien · {new Date(run.created_at).toLocaleString('de-DE')}</p>
                  {run.error_message && <p className="text-xs text-red-600 mt-1">{run.error_message}</p>}
                </div>
                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                  run.status === 'completed' ? 'bg-green-100 text-green-700'
                    : run.status === 'failed' ? 'bg-red-100 text-red-700'
                    : run.status === 'cancelled' ? 'bg-orange-100 text-orange-700'
                    : 'bg-blue-100 text-blue-700'
                }`}>
                  {run.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary Footer Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Dateien gesamt', value: stats?.totalFiles || 0, icon: Upload, bg: 'bg-white', color: 'text-anthracite-500' },
          { label: 'Offene Belege', value: stats?.unreviewedFiles || 0, icon: FileCheck, bg: 'bg-yellow-50', color: 'text-yellow-600' },
          { label: 'Beanstandete Belege', value: stats?.issueFiles || 0, icon: AlertCircle, bg: 'bg-red-50', color: 'text-red-600' },
          { label: 'Notizen gesamt', value: stats?.totalNotes || 0, icon: MessageCircle, bg: 'bg-white', color: 'text-anthracite-500' },
          { label: 'Rückfragen', value: stats?.requestsByStatus?.['Rückfrage'] || 0, icon: AlertCircle, bg: 'bg-orange-50', color: 'text-orange-500' },
          { label: 'Wartend', value: stats?.requestsByStatus?.['Eingegangen'] || 0, icon: Clock, bg: 'bg-blue-50', color: 'text-blue-500' },
        ].map((item) => (
          <div key={item.label} className={`${item.bg} rounded-xl p-4 border border-anthracite-200 flex items-center gap-3`}>
            <item.icon className={`w-5 h-5 ${item.color} flex-shrink-0`} />
            <div>
              <p className="text-xl font-bold text-dark-blue-900">{item.value}</p>
              <p className="text-xs text-anthracite-500">{item.label}</p>
            </div>
          </div>
        ))}
      </div>

    </div>
  );
}
