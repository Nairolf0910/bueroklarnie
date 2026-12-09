import { useState, useEffect, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FileText, Search, Filter, ArrowRight, Plus, Clock,
  CheckCircle, AlertCircle, X,
} from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { supabase } from '../lib/supabase';
import { RequestStatusBadge } from '../components/ui/StatusBadge';
import { SkeletonList } from '../components/ui';
import type { ServiceRequest } from '../types/database';

const ALL_STATUSES = ['Eingegangen', 'In Prüfung', 'Rückfrage', 'Abgeschlossen'];
const ALL_PRIORITIES = ['Niedrig', 'Normal', 'Hoch', 'Dringend'];

export function Requests() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Filter-State aus URL lesen
  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? '');
  const [priorityFilter, setPriorityFilter] = useState(searchParams.get('priority') ?? '');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'updated'>(
    (searchParams.get('sort') as 'newest' | 'oldest' | 'updated') ?? 'newest'
  );

  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(!!(searchParams.get('status') || searchParams.get('priority')));

  // URL aktualisieren wenn Filter sich ändern
  const syncToUrl = useCallback((q: string, status: string, priority: string, sort: string) => {
    const params: Record<string, string> = {};
    if (q) params.q = q;
    if (status) params.status = status;
    if (priority) params.priority = priority;
    if (sort && sort !== 'newest') params.sort = sort;
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  useEffect(() => { syncToUrl(search, statusFilter, priorityFilter, sortBy); }, [syncToUrl, search, statusFilter, priorityFilter, sortBy]);

  const loadRequests = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('service_requests')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setRequests(data || []);
    } catch (error) { console.error('Error loading requests:', error); }
    finally { setLoading(false); }
  }, [user]);

  useEffect(() => { if (user) void loadRequests(); }, [user, loadRequests]);

  const filtered = requests
    .filter((r) => {
      if (search && !r.title.toLowerCase().includes(search.toLowerCase()) && !(r.description?.toLowerCase().includes(search.toLowerCase()))) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (priorityFilter && r.priority !== priorityFilter) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'oldest') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === 'updated') return new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime();
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const activeFilterCount = [statusFilter, priorityFilter].filter(Boolean).length;

  const clearAllFilters = () => {
    setSearch('');
    setStatusFilter('');
    setPriorityFilter('');
    setSortBy('newest');
  };

  const stats = {
    total: requests.length,
    open: requests.filter((r) => r.status !== 'Abgeschlossen').length,
    rueckfrage: requests.filter((r) => r.status === 'Rückfrage').length,
    done: requests.filter((r) => r.status === 'Abgeschlossen').length,
  };

  return (
    <div className="min-h-screen bg-[#f7f9f9]" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">

        {/* Header */}
        <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-dark-blue-900">Meine Aufträge</h1>
            <p className="text-anthracite-600 mt-1">{stats.total} Aufträge gesamt</p>
          </div>
          <Link to="/request/new" className="inline-flex items-center gap-2 px-5 py-2.5 bg-petrol-600 text-white rounded-xl hover:bg-petrol-700 font-medium flex-shrink-0">
            <Plus className="w-5 h-5" />Neuer Auftrag
          </Link>
        </div>

        {/* Stats */}
        {!loading && requests.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <button onClick={() => { setStatusFilter(''); setSortBy('newest'); }} className={`bg-white rounded-xl p-4 border text-left hover:border-petrol-300 transition-colors ${!statusFilter ? 'border-petrol-400 ring-1 ring-petrol-400' : 'border-anthracite-100'}`}>
              <p className="text-2xl font-bold text-dark-blue-900">{stats.total}</p><p className="text-xs text-anthracite-500 mt-0.5">Alle</p>
            </button>
            <button onClick={() => setStatusFilter(statusFilter === '' ? 'Eingegangen' : '')} className={`bg-white rounded-xl p-4 border text-left hover:border-blue-300 transition-colors ${statusFilter === 'Eingegangen' ? 'border-blue-400 ring-1 ring-blue-400' : 'border-anthracite-100'}`}>
              <div className="flex items-center gap-1.5 mb-1"><Clock className="w-3.5 h-3.5 text-blue-600" /><p className="text-2xl font-bold text-dark-blue-900">{stats.open}</p></div><p className="text-xs text-anthracite-500">Offen</p>
            </button>
            <button onClick={() => setStatusFilter(statusFilter === 'Rückfrage' ? '' : 'Rückfrage')} className={`bg-white rounded-xl p-4 border text-left hover:border-orange-300 transition-colors ${statusFilter === 'Rückfrage' ? 'border-orange-400 ring-1 ring-orange-400' : 'border-anthracite-100'}`}>
              <div className="flex items-center gap-1.5 mb-1"><AlertCircle className="w-3.5 h-3.5 text-orange-600" /><p className="text-2xl font-bold text-dark-blue-900">{stats.rueckfrage}</p></div><p className="text-xs text-anthracite-500">Rückfragen</p>
            </button>
            <button onClick={() => setStatusFilter(statusFilter === 'Abgeschlossen' ? '' : 'Abgeschlossen')} className={`bg-white rounded-xl p-4 border text-left hover:border-green-300 transition-colors ${statusFilter === 'Abgeschlossen' ? 'border-green-400 ring-1 ring-green-400' : 'border-anthracite-100'}`}>
              <div className="flex items-center gap-1.5 mb-1"><CheckCircle className="w-3.5 h-3.5 text-green-600" /><p className="text-2xl font-bold text-dark-blue-900">{stats.done}</p></div><p className="text-xs text-anthracite-500">Abgeschlossen</p>
            </button>
          </div>
        )}

        {/* Search & Filter */}
        <div className="bg-white rounded-xl border border-anthracite-100 p-4 mb-6 space-y-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-anthracite-400" />
              <input
                aria-label="Auftrag suchen"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Auftrag suchen..."
                className="w-full pl-9 pr-4 py-2.5 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500 text-sm"
              />
              {search && (
                <button type="button" aria-label="Suche zurücksetzen" onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-anthracite-400 hover:text-anthracite-600">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              onClick={() => setShowFilters((v) => !v)}
              aria-expanded={showFilters}
              aria-controls="request-filter-options"
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 border rounded-lg text-sm font-medium transition-colors ${
                showFilters || activeFilterCount > 0
                  ? 'bg-petrol-50 border-petrol-400 text-petrol-700'
                  : 'border-anthracite-200 text-anthracite-600 hover:bg-anthracite-50'
              }`}
            >
              <Filter className="w-4 h-4" />
              Filter{activeFilterCount > 0 && <span className="w-5 h-5 bg-petrol-600 text-white text-xs rounded-full flex items-center justify-center">{activeFilterCount}</span>}
            </button>
          </div>

          {showFilters && (
            <div id="request-filter-options" className="flex flex-wrap gap-2 pt-1">
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-anthracite-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500">
                <option value="">Alle Status</option>
                {ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="px-3 py-2 border border-anthracite-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500">
                <option value="">Alle Prioritäten</option>
                {ALL_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="px-3 py-2 border border-anthracite-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-petrol-500">
                <option value="newest">Neueste zuerst</option>
                <option value="oldest">Älteste zuerst</option>
                <option value="updated">Zuletzt aktualisiert</option>
              </select>
              {(search || activeFilterCount > 0 || sortBy !== 'newest') && (
                <button onClick={clearAllFilters} className="px-3 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg border border-red-200">
                  Alle zurücksetzen
                </button>
              )}
            </div>
          )}
        </div>

        {/* Liste */}
        {loading ? (
          <SkeletonList items={4} />
        ) : requests.length === 0 ? (
          <div className="bg-white rounded-xl border border-anthracite-100 p-12 text-center">
            <FileText className="w-12 h-12 text-anthracite-300 mx-auto mb-4" />
            <h2 className="text-xl font-semibold text-dark-blue-900 mb-2">Noch keine Aufträge</h2>
            <p className="text-anthracite-600 mb-6">Erstellen Sie Ihren ersten Auftrag.</p>
            <Link to="/request/new" className="inline-flex items-center gap-2 px-5 py-2.5 bg-petrol-600 text-white rounded-xl hover:bg-petrol-700 font-medium">
              <Plus className="w-5 h-5" />Ersten Auftrag erstellen
            </Link>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-anthracite-100 p-10 text-center">
            <Search className="w-10 h-10 text-anthracite-300 mx-auto mb-3" />
            <p className="text-dark-blue-900 font-semibold mb-1">Keine Ergebnisse</p>
            <p className="text-anthracite-500 text-sm mb-4">Keine Aufträge passen zu Ihrer Suche.</p>
            <button onClick={clearAllFilters} className="text-sm text-petrol-600 hover:underline">Filter zurücksetzen</button>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-anthracite-100 overflow-hidden">
            <div className="px-6 py-3 border-b border-anthracite-100 bg-anthracite-50">
              <p className="text-xs text-anthracite-500">{filtered.length} von {requests.length} Aufträgen</p>
            </div>
            <div className="divide-y divide-anthracite-100">
              {filtered.map((request) => (
                <Link key={request.id} to={`/requests/${request.id}`} className="p-5 hover:bg-anthracite-50 transition-colors flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-10 h-10 rounded-lg flex items-center justify-center bg-anthracite-100 flex-shrink-0"><FileText className="w-5 h-5 text-anthracite-600" /></div>
                    <div className="min-w-0">
                      <p className="font-semibold text-dark-blue-900 truncate">{request.title}</p>
                      <p className="text-sm text-anthracite-500">
                        {new Date(request.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}
                        {request.priority !== 'Normal' && <span className="ml-2 text-xs px-1.5 py-0.5 bg-anthracite-100 rounded">{request.priority}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    <RequestStatusBadge status={request.status} size="sm" />
                    <ArrowRight className="w-4 h-4 text-anthracite-400" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
