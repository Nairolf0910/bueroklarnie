import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle, Download, FileCheck2, Loader2 } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { supabase } from '../lib/supabase';
import { SkeletonStats, SkeletonList } from '../components/ui';
import type { CustomerDelivery, Profile, ServiceRequest } from '../types/database';
import {
  DashboardQuickActions,
  DashboardStatsCards,
  DashboardSupport,
  DashboardWelcome,
  FollowUpAlert,
  GettingStartedSteps,
  RecentRequestsPanel,
  type DashboardStats,
} from './DashboardSections';

export function Dashboard() {
  const { user, profile } = useAuth();
  return (
    <DashboardContent
      key={user?.id ?? 'signed-out'}
      userId={user?.id ?? null}
      profile={profile}
    />
  );
}

function DashboardContent({ userId, profile }: { userId: string | null; profile: Profile | null }) {
  const [recentRequests, setRecentRequests] = useState<ServiceRequest[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);

  const loadDashboardData = useCallback(async (userId: string, showLoading = false) => {
    const requestId = ++requestSequence.current;
    if (showLoading) setLoading(true);
    try {
      setError(null);
      const [requestsResult, statsResult, rueckfrageResult] = await Promise.all([
        supabase.from('service_requests').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(5),
        supabase.rpc('get_dashboard_stats', { p_user_id: userId }),
        supabase.from('service_requests').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'Rückfrage'),
      ]);

      if (requestsResult.error) throw requestsResult.error;
      if (statsResult.error) throw statsResult.error;
      if (rueckfrageResult.error) throw rueckfrageResult.error;
      if (!statsResult.data) throw new Error('Dashboard-Statistiken wurden nicht zurückgegeben.');
      if (requestId !== requestSequence.current) return;

      setRecentRequests(requestsResult.data || []);
      setStats({
        totalRequests: statsResult.data.total_requests || 0,
        completedRequests: statsResult.data.completed_requests || 0,
        pendingRequests: statsResult.data.pending_requests || 0,
        totalFiles: statsResult.data.total_files || 0,
        rueckfrageRequests: rueckfrageResult.count || 0,
      });
    } catch (err) {
      console.error('Error loading dashboard data:', err);
      if (requestId === requestSequence.current) {
        const message = err instanceof Error ? err.message : 'Unbekannter Fehler';
        setError(`Daten konnten nicht geladen werden: ${message}`);
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    void loadDashboardData(userId, true);

    const channel = supabase.channel(`customer-dashboard-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'service_requests',
        filter: `user_id=eq.${userId}`,
      }, () => void loadDashboardData(userId))
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'uploaded_files',
        filter: `user_id=eq.${userId}`,
      }, () => void loadDashboardData(userId))
      .subscribe();

    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void loadDashboardData(userId);
    };
    window.addEventListener('focus', refreshOnFocus);

    return () => {
      requestSequence.current += 1;
      window.removeEventListener('focus', refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId, loadDashboardData]);

  const firstName = profile?.full_name?.split(' ')[0] || 'zurück';
  const isNewUser = stats?.totalRequests === 0 && stats.totalFiles === 0;

  if (loading || !userId || !stats) {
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
            onClick={() => {
              void loadDashboardData(userId, true);
            }}
            className="px-4 py-2 bg-petrol-600 text-white rounded-lg text-sm font-medium hover:bg-petrol-700 transition-colors"
          >
            Erneut versuchen
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f7f9f9]" style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        <DashboardWelcome
          firstName={firstName}
          companyName={profile?.company_name}
          isNewUser={isNewUser}
        />
        {isNewUser && <GettingStartedSteps />}
        <DashboardQuickActions isNewUser={isNewUser} />
        {!isNewUser && (
          <>
            <DashboardStatsCards stats={stats} />
            <FollowUpAlert count={stats.rueckfrageRequests} />
            <RecentRequestsPanel requests={recentRequests} />
          </>
        )}
        <CustomerDeliveries userId={userId} />
        <DashboardSupport />
      </div>
    </div>
  );
}

function CustomerDeliveries({ userId }: { userId: string }) {
  const [deliveries, setDeliveries] = useState<CustomerDelivery[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadDeliveries = async () => {
      try {
        const { data, error: resultError } = await supabase
          .from('customer_deliveries')
          .select('*')
          .eq('user_id', userId)
          .order('created_at', { ascending: false });
        if (!active) return;
        if (resultError) setError(`Bereitgestellte PDF-Akten konnten nicht geladen werden: ${resultError.message}`);
        else {
          setError('');
          setDeliveries((data || []) as CustomerDelivery[]);
        }
      } catch (loadError) {
        if (active) setError(`Bereitgestellte PDF-Akten konnten nicht geladen werden: ${loadError instanceof Error ? loadError.message : 'Unbekannter Fehler'}`);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadDeliveries();
    const channel = supabase.channel(`customer-deliveries-${userId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'customer_deliveries',
        filter: `user_id=eq.${userId}`,
      }, () => void loadDeliveries())
      .subscribe();
    const refreshOnFocus = () => {
      if (document.visibilityState === 'visible') void loadDeliveries();
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshOnFocus);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  // Lädt eine bereitgestellte PDF-Akte aus dem Supabase-Storage herunter.
  const downloadDelivery = async (delivery: CustomerDelivery) => {
    setDownloadingId(delivery.id);
    setError('');
    const preview = window.open('about:blank', '_blank');
    if (!preview) {
      setError('Der PDF-Tab wurde vom Browser blockiert. Bitte erlauben Sie Pop-ups für diese Website.');
      setDownloadingId(null);
      return;
    }
    preview.opener = null;
    try {
      const { data, error: signedUrlError } = await supabase.storage
        .from('customer-exports')
        .createSignedUrl(delivery.storage_path, 900);
      if (signedUrlError) throw signedUrlError;
      preview.location.replace(data.signedUrl);
    } catch (downloadError) {
      preview.close();
      setError(`PDF konnte nicht geöffnet werden: ${downloadError instanceof Error ? downloadError.message : 'Unbekannter Fehler'}`);
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) {
    return (
      <section className="rounded-xl border border-anthracite-200 bg-white p-5">
        <div className="flex items-center gap-2 text-sm text-anthracite-600">
          <Loader2 className="h-4 w-4 animate-spin" /> Kunden-PDFs werden geladen …
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-xl border border-anthracite-200 bg-white p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-petrol-50">
          <FileCheck2 className="h-5 w-5 text-petrol-700" />
        </div>
        <div>
          <h2 className="font-semibold text-dark-blue-900">Fertige Belegakten</h2>
          <p className="text-sm text-anthracite-500">PDF-Unterlagen, die BüroKlarNie für Sie bereitgestellt hat.</p>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!error && deliveries.length === 0 ? (
        <p className="mt-4 text-sm text-anthracite-500">Hier erscheinen Ihre fertigen PDF-Akten, sobald sie bereitgestellt wurden.</p>
      ) : (
        <ul className="mt-4 divide-y divide-anthracite-100">
          {deliveries.map((delivery) => (
            <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="text-sm font-medium text-dark-blue-900">{delivery.file_name}</p>
                <p className="text-xs text-anthracite-500">
                  {new Date(delivery.created_at).toLocaleDateString('de-DE')} · {delivery.file_count} Belege
                </p>
              </div>
              <button
                type="button"
                onClick={() => void downloadDelivery(delivery)}
                disabled={downloadingId === delivery.id}
                className="inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-3 py-2 text-sm font-medium text-white hover:bg-petrol-700 disabled:opacity-50"
              >
                {downloadingId === delivery.id
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : <Download className="h-4 w-4" />}
                PDF herunterladen
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
