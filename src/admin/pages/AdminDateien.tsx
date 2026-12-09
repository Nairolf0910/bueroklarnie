import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  Search,
  Loader2,
  Download,
  Archive,
  ExternalLink,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/useAuth';
import type { UploadedFile } from '../../types/database';

interface FileWithDetails extends UploadedFile {
  profileName: string | null;
  profileEmail: string | null;
  requestTitle: string | null;
  requestStatus: string | null;
}

const categoryConfig: Record<string, { color: string; label: string }> = {
  Rechnung: { color: 'bg-blue-100 text-blue-700', label: 'Rechnung' },
  Quittung: { color: 'bg-green-100 text-green-700', label: 'Quittung' },
  Bankauszug: { color: 'bg-purple-100 text-purple-700', label: 'Bankauszug' },
  Sonstiges: { color: 'bg-gray-100 text-gray-700', label: 'Sonstiges' },
  Bewirtung: { color: 'bg-orange-100 text-orange-700', label: 'Bewirtung' },
  Reisekosten: { color: 'bg-cyan-100 text-cyan-700', label: 'Reisekosten' },
};

// Hilfsfunktion: Audit-Log Eintrag schreiben
async function logFileAccess(
  userId: string,
  filePath: string,
  action: 'upload' | 'download' | 'view'
) {
  try {
    await supabase.from('file_access_log').insert({
      user_id: userId,
      file_path: filePath,
      action,
    });
  } catch (err) {
    console.error('Audit-Log Fehler:', err);
  }
}

export function AdminDateien() {
  const { user } = useAuth();
  const [files, setFiles] = useState<FileWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [actionError, setActionError] = useState('');

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      let query = supabase
        .from('uploaded_files')
        .select('*')
        .order('created_at', { ascending: false });

      if (categoryFilter !== 'all') {
        query = query.eq('category', categoryFilter);
      }
      if (statusFilter !== 'all') {
        query = query.eq('document_status', statusFilter);
      }

      const { data: fileData, error } = await query;
      if (error) throw error;
      if (!fileData || fileData.length === 0) {
        setFiles([]);
        return;
      }

      const userIds = [...new Set(fileData.map((f) => f.user_id).filter(Boolean))];
      const requestIds = [...new Set(fileData.map((f) => f.request_id).filter(Boolean))];

      const [{ data: profileData }, { data: requestData }] = await Promise.all([
        userIds.length > 0
          ? supabase.from('profiles').select('id, full_name, email').in('id', userIds)
          : Promise.resolve({ data: [] }),
        requestIds.length > 0
          ? supabase.from('service_requests').select('id, title, status').in('id', requestIds)
          : Promise.resolve({ data: [] }),
      ]);

      const profileMap: Record<string, { full_name: string; email: string }> = {};
      (profileData || []).forEach((p) => { profileMap[p.id] = p; });

      const requestMap: Record<string, { title: string; status: string }> = {};
      (requestData || []).forEach((r) => { requestMap[r.id] = r; });

      const enriched: FileWithDetails[] = fileData.map((f) => ({
        ...f,
        profileName: profileMap[f.user_id]?.full_name ?? null,
        profileEmail: profileMap[f.user_id]?.email ?? null,
        requestTitle: f.request_id ? (requestMap[f.request_id]?.title ?? null) : null,
        requestStatus: f.request_id ? (requestMap[f.request_id]?.status ?? null) : null,
      }));

      setFiles(enriched);
    } catch (error) {
      console.error('Error loading files:', error);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter]);

  useEffect(() => {
    void loadFiles();
  }, [loadFiles]);

  const filteredFiles = files.filter((file) => {
    if (!search) return true;
    const s = search.toLowerCase();
    return (
      (file.file_name ?? '').toLowerCase().includes(s) ||
      (file.profileName ?? '').toLowerCase().includes(s) ||
      (file.profileEmail ?? '').toLowerCase().includes(s) ||
      (file.description ?? '').toLowerCase().includes(s) ||
      (file.invoice_number ?? '').toLowerCase().includes(s) ||
      (file.vendor_name ?? '').toLowerCase().includes(s) ||
      (file.account_number ?? '').toLowerCase().includes(s)
    );
  });

  const handleDownload = async (file: FileWithDetails) => {
    try {
      const { data, error } = await supabase.storage
        .from('documents')
        .createSignedUrl(file.file_path, 900);
      if (error) throw error;

      // ✅ Audit-Log: Download protokollieren
      if (user) await logFileAccess(user.id, file.file_path, 'download');

      window.open(data.signedUrl, '_blank');
    } catch (error) {
      console.error('Error downloading file:', error);
    }
  };

  const handleArchive = async (file: FileWithDetails) => {
    if (!confirm(`„${file.file_name}“ archivieren? Das Original bleibt unverändert erhalten.`)) return;
    try {
      setActionError('');
      const { error } = await supabase.from('uploaded_files')
        .update({ document_status: 'archiviert' })
        .eq('id', file.id);
      if (error) throw error;
      await loadFiles();
    } catch (error) {
      console.error('Error archiving file:', error);
      setActionError(error instanceof Error ? error.message : 'Datei konnte nicht archiviert werden.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-petrol-600" />
      </div>
    );
  }

  const totalSize = files.reduce((sum, f) => sum + (f.file_size || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-dark-blue-900">Dateien</h1>
          <p className="text-anthracite-600">
            {files.length} Dateien • {(totalSize / 1024 / 1024).toFixed(2)} MB gesamt
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <a
            href="/admin-app/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-petrol-200 px-3 py-2 text-sm font-medium text-petrol-700 hover:bg-petrol-50"
          >
            Erweiterte Belegverwaltung
            <ExternalLink className="h-4 w-4" />
          </a>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-anthracite-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suche nach Dateiname, Kunde..."
              className="pl-10 pr-4 py-2 w-full sm:w-64 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-4 py-2 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500"
          >
            <option value="all">Alle Kategorien</option>
            <option value="Rechnung">Rechnung</option>
            <option value="Quittung">Quittung</option>
            <option value="Bankauszug">Bankauszug</option>
            <option value="Bewirtung">Bewirtung</option>
            <option value="Reisekosten">Reisekosten</option>
            <option value="Sonstiges">Sonstiges</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500"
          >
            <option value="all">Alle Prüfstatus</option>
            <option value="offen">Offen</option>
            <option value="geprueft">Geprüft</option>
            <option value="beanstandet">Beanstandet</option>
            <option value="uebernommen">Übernommen</option>
            <option value="archiviert">Archiviert</option>
            <option value="storniert">Storniert</option>
          </select>
        </div>
      </div>
      {actionError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}

      {/* Category Stats */}
      <div className="flex flex-wrap gap-3">
        {Object.entries(categoryConfig).map(([cat, config]) => {
          const count = files.filter((f) => f.category === cat).length;
          return (
            <button
              key={cat}
              onClick={() => setCategoryFilter(categoryFilter === cat ? 'all' : cat)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                categoryFilter === cat
                  ? 'bg-dark-blue-900 text-white'
                  : `${config.color} hover:opacity-80`
              }`}
            >
              {config.label}
              <span className="bg-white/20 px-1.5 py-0.5 rounded text-xs">{count}</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-anthracite-50 border-b border-anthracite-200">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900">Datei</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900 hidden lg:table-cell">Kunde</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900">Kategorie</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900 hidden lg:table-cell">Auftrag</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900 hidden md:table-cell">Größe</th>
                <th className="px-4 py-3 text-left text-sm font-semibold text-dark-blue-900 hidden sm:table-cell">Datum</th>
                <th className="px-4 py-3 text-right text-sm font-semibold text-dark-blue-900">Aktionen</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-anthracite-100">
              {filteredFiles.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-anthracite-500">
                    {search ? 'Keine Dateien gefunden' : 'Keine Dateien vorhanden'}
                  </td>
                </tr>
              ) : (
                filteredFiles.map((file) => (
                  <tr key={file.id} className="hover:bg-anthracite-50">
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-anthracite-100 rounded-lg flex items-center justify-center flex-shrink-0">
                          <FileText className="w-5 h-5 text-anthracite-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-dark-blue-900 truncate">{file.file_name}</p>
                          {file.description && (
                            <p className="text-sm text-anthracite-500 truncate">{file.description}</p>
                          )}
                          {file.original_sha256 ? (
                            <p className="truncate text-xs text-anthracite-400" title={file.original_sha256}>
                              SHA-256: {file.original_sha256}
                            </p>
                          ) : (
                            <p className="text-xs text-orange-600">Kein SHA-256 (vor Aktivierung des Integritätsschutzes)</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell">
                      {file.profileName ? (
                        <Link
                          to={`/admin/kunden/${file.user_id}`}
                          className="text-sm text-petrol-600 hover:text-petrol-700"
                        >
                          {file.profileName}
                        </Link>
                      ) : (
                        <span className="text-sm text-anthracite-400">Unbekannt</span>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2 py-1 rounded text-xs font-medium whitespace-nowrap ${categoryConfig[file.category || 'Sonstiges']?.color}`}>
                        {categoryConfig[file.category || 'Sonstiges']?.label}
                      </span>
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell">
                      {file.requestTitle ? (
                        <Link
                          to={`/admin/auftraege/${file.request_id}`}
                          className="text-sm text-petrol-600 hover:text-petrol-700"
                        >
                          {file.requestTitle}
                        </Link>
                      ) : (
                        <span className="text-sm text-anthracite-400">–</span>
                      )}
                    </td>
                    <td className="px-4 py-4 hidden md:table-cell">
                      <span className="text-sm text-anthracite-600">
                        {file.file_size ? `${(file.file_size / 1024).toFixed(1)} KB` : '–'}
                      </span>
                    </td>
                    <td className="px-4 py-4 hidden sm:table-cell">
                      <span className="text-sm text-anthracite-600">
                        {new Date(file.created_at).toLocaleDateString('de-DE')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleDownload(file)}
                          className="p-2 hover:bg-petrol-50 rounded-lg text-anthracite-400 hover:text-petrol-600"
                          title="Herunterladen"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleArchive(file)}
                          disabled={file.document_status === 'archiviert' || file.document_status === 'storniert'}
                          className="p-2 hover:bg-petrol-50 rounded-lg text-anthracite-400 hover:text-petrol-600 disabled:opacity-40"
                          title="Archivieren"
                          aria-label={`${file.file_name} archivieren`}
                        >
                          <Archive className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
