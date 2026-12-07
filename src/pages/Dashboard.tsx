import { useState, useEffect, useCallback, useRef } from 'react';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { SkeletonStats, SkeletonList } from '../components/ui';
import type { Profile, ServiceRequest } from '../types/database';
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
    <div className="min-h-screen bg-anthracite-50" style={{ paddingTop: 'env(safe-area-inset-top)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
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
        <DashboardSupport />
      </div>
    </div>
  );
}
