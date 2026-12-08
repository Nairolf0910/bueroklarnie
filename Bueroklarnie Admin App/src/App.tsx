import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import { createWorker } from 'tesseract.js';
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {
  AlertCircle, Building2, Check, Download, FileCheck2, FileText,
  FolderDown, Loader2, LogOut, Search, ShieldCheck, UserRound, Eye,
  GripVertical, ChevronUp, ChevronDown, ScanText, X,
  GraduationCap, DatabaseBackup, LockKeyhole, HardDrive, Cloud, Users,
  FileSpreadsheet,
} from 'lucide-react';
import type { Profile, ServiceRequest, UploadedFile } from './types';
import { supabase } from './lib/supabase';
import { extractInvoiceFields, onlyFillMissingInvoiceFields } from '../../src/lib/invoiceFieldExtraction';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const AccountingPanel = lazy(() => import('./pages/AccountingPanel'));
const CATEGORIES = ['Rechnung', 'Quittung', 'Bankauszug', 'Bewirtung', 'Reisekosten', 'Sonstiges'];
const BACKUP_BUCKET = 'admin-backups';
const BACKUP_TABLES = [
  'profiles', 'service_requests', 'uploaded_files', 'notes', 'request_messages',
  'request_events', 'tasks', 'notifications', 'admin_notifications',
  'contact_messages', 'activity_log', 'file_access_log', 'auth_events',
  'faq_entries', 'pricing_plans', 'process_steps', 'trust_items', 'site_settings',
  'posts', 'comments', 'blog_users', 'export_runs', 'export_run_events',
  'workspaces', 'workspace_members', 'workspace_customers', 'training_progress', 'backup_runs',
  'accounting_entries', 'accounting_import_runs', 'customer_deliveries',
  'audit_logs',
];

type AppView = 'files' | 'accounting' | 'training' | 'backups' | 'vault';

interface BackupRun {
  id: string;
  status: string;
  backup_name: string;
  storage_path: string | null;
  encrypted_size: number | null;
  file_count: number;
  checksum: string | null;
  created_at: string;
  error_message: string | null;
}

interface VaultFile {
  id: string;
  name: string;
  createdAt: string;
}

interface EInvoiceValidationResult {
  fileId: string;
  xml: string | null;
}

// Codiert Byte-Daten als Base64 für IPC und Speicherübertragung.
function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

// Wandelt Byte-Daten in einen eigenständigen ArrayBuffer um.
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

// Ermittelt, ob eine Datei für die Admin-OCR verarbeitet werden kann.
function supportsAdminOcr(file: UploadedFile) {
  return file.file_name.toLowerCase().endsWith('.pdf')
    || Boolean(file.file_type?.includes('pdf'))
    || Boolean(file.file_type?.startsWith('image/'))
    || /\.(jpe?g|png|webp|tiff?)$/i.test(file.file_name);
}

// Bildet aus Byte-Daten eine hexadezimale SHA-256-Prüfsumme.
async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest('SHA-256', toArrayBuffer(bytes));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

// Leitet aus Passwort und Salt einen AES-Verschlüsselungsschlüssel ab.
async function deriveBackupKey(password: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations: 310_000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

// Verschlüsselt Sicherungsdaten in einem prüfbaren Backup-Format.
async function encryptBackup(data: Uint8Array, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(password, salt);
  const input = new Uint8Array(data.byteLength);
  input.set(data);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, input.buffer));
  const output = new Uint8Array(5 + salt.length + iv.length + encrypted.length);
  output.set(new TextEncoder().encode('BKNA1'), 0);
  output.set(salt, 5);
  output.set(iv, 21);
  output.set(encrypted, 33);
  return output;
}

// Entschlüsselt ein verschlüsseltes Admin-Backup.
async function decryptBackup(data: Uint8Array, password: string) {
  if (new TextDecoder().decode(data.slice(0, 5)) !== 'BKNA1' || data.length < 50) {
    throw new Error('Das Backupformat ist ungültig oder unbekannt.');
  }
  const salt = data.slice(5, 21);
  const iv = data.slice(21, 33);
  const key = await deriveBackupKey(password, salt);
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: toArrayBuffer(iv) },
      key,
      toArrayBuffer(data.slice(33)),
    );
    return new Uint8Array(plaintext);
  } catch {
    throw new Error('Entschlüsselung fehlgeschlagen. Prüfe das Passwort und die Datei.');
  }
}

function tagValue(tags: string[] | undefined, prefix: string) {
  return tags?.find((tag) => tag.startsWith(`${prefix}:`))?.slice(prefix.length + 1) ?? '';
}

// Ersetzt verwaltete Schlüssel-Tags durch aktualisierte Werte.
function toTags(tags: string[] | undefined, values: Record<string, string>) {
  const prefixes = Object.keys(values).map((key) => `${key}:`);
  const base = (tags ?? []).filter((tag) => !prefixes.some((prefix) => tag.startsWith(prefix)));
  return [
    ...base,
    ...Object.entries(values)
      .filter(([, value]) => value.trim())
      .map(([key, value]) => `${key}:${value.trim()}`),
  ];
}

// Steuert die zentrale Anwendung und ihre Routen.
export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Alle');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'purpose' | 'category'>('date-desc');
  const [statusMessage, setStatusMessage] = useState('');
  const [activeView, setActiveView] = useState<AppView>('files');
  const [backupRuns, setBackupRuns] = useState<BackupRun[]>([]);
  const [vaultFiles, setVaultFiles] = useState<VaultFile[]>([]);
  const [vaultLoading, setVaultLoading] = useState(false);
  const [workspaceId, setWorkspaceId] = useState('');
  const [workspaceMembers, setWorkspaceMembers] = useState<Profile[]>([]);
  const [previewFile, setPreviewFile] = useState<UploadedFile | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewPosition, setPreviewPosition] = useState({ x: 40, y: 60 });
  const previewDragOffset = useRef<{ x: number; y: number } | null>(null);
  const [eInvoiceResult, setEInvoiceResult] = useState<EInvoiceValidationResult | null>(null);
  const [exportOrder, setExportOrder] = useState<string[]>([]);
  const [exportRuns, setExportRuns] = useState<Array<{ id: string; status: string; file_name: string | null; file_count: number; started_at: string }>>([]);
  const [pendingCustomerId, setPendingCustomerId] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    setAuthLoading(false);
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!window.adminApi?.onOpenCustomer) return;
    return window.adminApi.onOpenCustomer((customerId) => setPendingCustomerId(customerId));
  }, []);

  useEffect(() => {
    if (!pendingCustomerId || !profiles.length) return;
    if (profiles.some((profile) => profile.id === pendingCustomerId)) {
      setSelectedCustomerId(pendingCustomerId);
      setActiveView('files');
      setPendingCustomerId('');
      setStatusMessage('Kundenakte aus dem Web-Dashboard geöffnet.');
    } else if (profiles.length > 0) {
      setPendingCustomerId('');
      setStatusMessage('Der Kunde aus dem Dashboard ist für dieses Administratorkonto nicht verfügbar.');
    }
  }, [pendingCustomerId, profiles]);

  useEffect(() => {
    if (session) {
      void loadCustomers();
      void loadBackupContext();
    }
  }, [session]);

  useEffect(() => {
    setEInvoiceResult(null);
    if (selectedCustomerId) void loadCustomerData(selectedCustomerId);
  }, [selectedCustomerId]);

  useEffect(() => {
    if (!selectedCustomerId) return;

    const filesChannel = supabase.channel(`admin-files-${selectedCustomerId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'uploaded_files', filter: `user_id=eq.${selectedCustomerId}` },
        () => void loadCustomerData(selectedCustomerId))
      .subscribe();

    const exportChannel = supabase.channel(`admin-exports-${selectedCustomerId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'export_runs', filter: `user_id=eq.${selectedCustomerId}` },
        () => void loadCustomerData(selectedCustomerId))
      .subscribe();

    const requestChannel = supabase.channel(`admin-requests-${selectedCustomerId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'service_requests', filter: `user_id=eq.${selectedCustomerId}` },
        () => void loadCustomerData(selectedCustomerId))
      .subscribe();

    return () => {
      void supabase.removeChannel(filesChannel);
      void supabase.removeChannel(exportChannel);
      void supabase.removeChannel(requestChannel);
    };
  }, [selectedCustomerId]);

  useEffect(() => {
    if (!workspaceId) return;
    const channel = supabase.channel(`workspace-backups-${workspaceId}`)
      .on('postgres_changes',
        { event: '*', schema: 'public', table: 'backup_runs', filter: `workspace_id=eq.${workspaceId}` },
        () => void loadBackupContext())
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [workspaceId]);

  // Prüft die Admin-Sitzung und lädt die Kundenprofile.
  const loadCustomers = async () => {
    setLoading(true);
    setAuthError('');
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session?.user.id)
      .maybeSingle();
    if (profileError || profile?.role !== 'admin') {
      setAuthError('Dieses Konto besitzt keinen Administratorzugang.');
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .in('role', ['client', 'user'])
      .order('full_name');
    if (error) setAuthError(error.message);
    setProfiles(data || []);
    setLoading(false);
  };

  // Lädt den Büro-Workspace, Backup-Historie und Teammitglieder.
  const loadBackupContext = async () => {
    const { data: workspace, error: workspaceError } = await supabase
      .from('workspaces')
      .select('id')
      .eq('slug', 'bueroklarnie')
      .single();
    if (workspaceError) {
      setStatusMessage(`Büro-Mandant konnte nicht geladen werden: ${workspaceError.message}`);
      return;
    }
    setWorkspaceId(workspace.id);
    const { data, error } = await supabase
      .from('backup_runs')
      .select('*')
      .eq('workspace_id', workspace.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) setStatusMessage(`Backup-Historie konnte nicht geladen werden: ${error.message}`);
    else setBackupRuns((data || []) as BackupRun[]);
    const { data: membershipData, error: membershipError } = await supabase
      .from('workspace_members')
      .select('user_id')
      .eq('workspace_id', workspace.id);
    if (membershipError) setStatusMessage(`Teamdaten konnten nicht geladen werden: ${membershipError.message}`);
    const memberIds = (membershipData || []).map((member) => member.user_id);
    if (memberIds.length) {
      const { data: memberProfiles, error: memberProfileError } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, created_at')
        .in('id', memberIds);
      if (memberProfileError) setStatusMessage(`Teamprofile konnten nicht geladen werden: ${memberProfileError.message}`);
      setWorkspaceMembers((memberProfiles || []) as Profile[]);
    } else {
      setWorkspaceMembers([]);
    }
  };

  // Lädt Aufträge, Dateien und Exporthistorie des ausgewählten Kunden.
  const loadCustomerData = async (customerId: string) => {
    setLoading(true);
    const [{ data: requestData }, { data: fileData }] = await Promise.all([
      supabase.from('service_requests').select('*').eq('user_id', customerId).order('created_at', { ascending: false }),
      supabase.from('uploaded_files').select('*').eq('user_id', customerId).order('created_at', { ascending: false }),
    ]);
    setRequests(requestData || []);
    setFiles(fileData || []);
    const { data: exportData } = await supabase
      .from('export_runs')
      .select('id,status,file_name,file_count,started_at')
      .eq('user_id', customerId)
      .order('started_at', { ascending: false })
      .limit(10);
    setExportRuns(exportData || []);
    setSelectedRequestId('');
    setLoading(false);
  };

  // Meldet einen Benutzer mit den eingegebenen Zugangsdaten an.
  const signIn = async (event: React.FormEvent) => {
    event.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setAuthError(error.message);
    setAuthLoading(false);
  };

  // Meldet den aktuellen Benutzer ab.
  const signOut = async () => {
    await supabase.auth.signOut();
    setProfiles([]);
    setFiles([]);
  };

  const selectedCustomer = profiles.find((profile) => profile.id === selectedCustomerId);
  const filteredFiles = useMemo(() => {
    let result = files.filter((file) => {
      if (selectedRequestId && file.request_id !== selectedRequestId) return false;
      if (category !== 'Alle' && file.category !== category) return false;
      if (search) {
        const haystack = [
          file.file_name,
          file.description,
          file.invoice_number,
          file.vendor_name,
          file.purpose,
          file.account_number,
          file.contra_account,
          ...(file.tags || []),
          tagValue(file.tags, 'Zweck'),
          tagValue(file.tags, 'Betrag'),
          tagValue(file.tags, 'Belegdatum'),
          tagValue(file.tags, 'Empfaenger'),
        ].join(' ').toLowerCase();
        if (!haystack.includes(search.toLowerCase())) return false;
      }
      const date = new Date(file.created_at);
      if (fromDate && date < new Date(`${fromDate}T00:00:00`)) return false;
      if (toDate && date > new Date(`${toDate}T23:59:59`)) return false;
      return true;
    });
    result = [...result].sort((a, b) => {
      if (sortBy === 'date-asc') return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      if (sortBy === 'purpose') return (a.description || '').localeCompare(b.description || '', 'de');
      if (sortBy === 'category') return (a.category || '').localeCompare(b.category || '', 'de');
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
    return result;
  }, [files, selectedRequestId, category, search, fromDate, toDate, sortBy]);

  useEffect(() => {
    setExportOrder(filteredFiles.map((file) => file.id));
  }, [filteredFiles]);

  // Speichert geänderte Belegdaten und aktualisiert die lokale Liste.
  const updateFile = async (fileId: string, patch: Partial<UploadedFile>) => {
    setStatusMessage('Änderung wird gespeichert...');
    const { error } = await supabase.from('uploaded_files').update(patch).eq('id', fileId);
    if (error) {
      setStatusMessage(`Fehler: ${error.message}`);
      return;
    }
    setFiles((current) => current.map((file) => file.id === fileId ? { ...file, ...patch } : file));
    setStatusMessage('Gespeichert');
  };

  // Erzeugt eine kurzzeitige Download-URL für ein Dokument.
  const getSignedUrl = async (file: UploadedFile) => {
    const { data, error } = await supabase.storage.from('documents').createSignedUrl(file.file_path, 900);
    if (error) throw error;
    return data.signedUrl;
  };

  // Aktualisiert die Anzeige der verschlüsselten lokalen Dateien.
  const loadVaultFiles = async () => {
    setVaultLoading(true);
    try {
      setVaultFiles(await window.adminApi.listVaultFiles());
    } catch (error) {
      setStatusMessage(`Tresor konnte nicht geladen werden: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`);
    } finally {
      setVaultLoading(false);
    }
  };

  // Entschlüsselt eine ausgewählte Tresordatei und bietet sie zum Speichern an.
  const exportVaultFile = async (id: string) => {
    try {
      const result = await window.adminApi.exportVaultFile(id);
      setStatusMessage(result.canceled
        ? 'Entschlüsselter Export abgebrochen.'
        : `Datei entschlüsselt exportiert: ${result.filePath}`);
    } catch (error) {
      setStatusMessage(`Tresor-Export fehlgeschlagen: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`);
    }
  };

  // Lädt eine Vorschau-URL und zeigt das ausgewählte Dokument.
  const openPreview = async (file: UploadedFile) => {
    setPreviewLoading(true);
    setPreviewPosition({ x: Math.max(12, window.innerWidth - 780), y: 60 });
    try {
      const url = await getSignedUrl(file);
      setPreviewUrl(url);
      setPreviewFile(file);
    } catch (error) {
      setStatusMessage(`Vorschau fehlgeschlagen: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`);
    } finally {
      setPreviewLoading(false);
    }
  };

  // Liest PDF oder Bild mit OCR aus und speichert Text sowie erkannte Belegfelder.
  const runOcr = async (file: UploadedFile) => {
    setStatusMessage(`OCR wird gestartet: ${file.file_name}`);
    const { error: startError } = await supabase.from('uploaded_files').update({
      ocr_status: 'laufend',
      ocr_language: 'deu',
    }).eq('id', file.id);
    if (startError) {
      setStatusMessage(`OCR konnte nicht gestartet werden: ${startError.message}`);
      return;
    }
    setFiles((current) => current.map((item) => item.id === file.id
      ? { ...item, ocr_status: 'laufend', ocr_language: 'deu' }
      : item));

    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
    try {
      const signedUrl = await getSignedUrl(file);
      const response = await fetch(signedUrl);
      if (!response.ok) throw new Error(`Beleg konnte nicht geladen werden (HTTP ${response.status}).`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      let text = '';

      const isPdf = (file.file_type || response.headers.get('content-type') || '').includes('pdf')
        || file.file_name.toLowerCase().endsWith('.pdf');

      if (isPdf) {
        const loadingTask = getDocument({ data: bytes.slice().buffer });
        const pdf = await loadingTask.promise;
        try {
          const pageLimit = Math.min(pdf.numPages, 10);
          for (let pageNumber = 1; pageNumber <= pageLimit; pageNumber++) {
            setStatusMessage(`OCR Seite ${pageNumber}/${pageLimit}: ${file.file_name}`);
            const page = await pdf.getPage(pageNumber);
            const content = await page.getTextContent();
            const nativeText = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .trim();
            if (nativeText.length >= 24) {
              text += `\n\n[Seite ${pageNumber}]\n${nativeText}`;
              continue;
            }

            worker ??= await createWorker('deu');
            const viewport = page.getViewport({ scale: 1.5 });
            const canvas = document.createElement('canvas');
            canvas.width = viewport.width;
            canvas.height = viewport.height;
            const context = canvas.getContext('2d');
            if (!context) throw new Error('Canvas konnte nicht erstellt werden.');
            await page.render({ canvasContext: context, canvas, viewport }).promise;
            const result = await worker.recognize(canvas);
            text += `\n\n[Seite ${pageNumber}]\n${result.data.text}`;
            canvas.width = 0;
            canvas.height = 0;
          }
          if (pageLimit < pdf.numPages) {
            text += `\n\n[Hinweis: Verarbeitung auf die ersten ${pageLimit} Seiten begrenzt.]`;
          }
        } finally {
          await loadingTask.destroy();
        }
      } else {
        worker = await createWorker('deu');
        const mime = file.file_type || response.headers.get('content-type') || 'application/octet-stream';
        const blob = new Blob([bytes], { type: mime });
        const result = await worker.recognize(blob);
        text = result.data.text;
      }

      const extractedFields = onlyFillMissingInvoiceFields(file, extractInvoiceFields(text));
      const patch = {
        ocr_text: text.trim(),
        ocr_status: 'fertig',
        ocr_language: 'deu',
        ocr_processed_at: new Date().toISOString(),
        ...extractedFields,
      } satisfies Partial<UploadedFile>;
      const { error: saveError } = await supabase.from('uploaded_files').update(patch).eq('id', file.id);
      if (saveError) throw new Error(`OCR-Ergebnis konnte nicht gespeichert werden: ${saveError.message}`);
      setFiles((current) => current.map((item) => item.id === file.id ? { ...item, ...patch } : item));
      setStatusMessage(`OCR abgeschlossen: ${file.file_name}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'OCR fehlgeschlagen';
      const { error: saveError } = await supabase.from('uploaded_files').update({
        ocr_status: 'fehler',
        ocr_text: message,
        ocr_processed_at: new Date().toISOString(),
      }).eq('id', file.id);
      if (saveError) {
        setStatusMessage(`OCR fehlgeschlagen: ${message}. Fehlerstatus konnte nicht gespeichert werden: ${saveError.message}`);
        return;
      }
      setFiles((current) => current.map((item) => item.id === file.id
        ? { ...item, ocr_status: 'fehler', ocr_text: message }
        : item));
      setStatusMessage(`OCR fehlgeschlagen: ${message}`);
    } finally {
      await worker?.terminate();
    }
  };

  // Prüft eine PDF- oder XML-E-Rechnung und speichert das Mustangproject-Ergebnis.
  const runEInvoiceValidation = async (file: UploadedFile) => {
    const isPdf = file.file_name.toLowerCase().endsWith('.pdf');
    const isXml = file.file_name.toLowerCase().endsWith('.xml');
    if (!isPdf && !isXml) return;
    if (file.file_size && file.file_size > 50 * 1024 * 1024) {
      setStatusMessage('E-Rechnungen über 50 MB können nicht mit Mustangproject geprüft werden.');
      return;
    }

    let validationStarted = false;
    setEInvoiceResult(null);
    setStatusMessage(`Mustangproject prüft: ${file.file_name}`);
    try {
      const { error: startError } = await supabase.from('uploaded_files').update({
        e_invoice_status: 'laufend',
        e_invoice_processed_at: null,
      }).eq('id', file.id);
      if (startError) throw new Error(`Prüfstatus konnte nicht gespeichert werden: ${startError.message}`);
      validationStarted = true;
      setFiles((current) => current.map((item) => item.id === file.id
        ? { ...item, e_invoice_status: 'laufend' }
        : item));

      const signedUrl = await getSignedUrl(file);
      const response = await fetch(signedUrl);
      if (!response.ok) throw new Error(`Beleg konnte nicht geladen werden (HTTP ${response.status}).`);
      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > 50 * 1024 * 1024) throw new Error('Die E-Rechnung ist größer als 50 MB.');
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 50 * 1024 * 1024) {
        throw new Error('Die E-Rechnung ist leer oder größer als 50 MB.');
      }

      const result = await window.adminApi.validateEInvoice({
        name: file.file_name,
        base64: bytesToBase64(bytes),
      });
      const output = [result.validationXml, result.validationStderr, result.extractionOutput, result.extractionError]
        .filter(Boolean)
        .join('\n')
        .slice(0, 6000);
      const status = isPdf && !result.extractedXml
        ? result.extractionError ? 'fehler' : 'kein_xml'
        : result.validationExitCode === 0
          ? 'gueltig'
          : 'ungueltig';
      const profileValue = output.match(/(?:profile|profil)\s*["'\s:=]+([^\s"'<>]+)/i)?.[1] || null;
      const profile = profileValue && !['null', 'none', 'unknown'].includes(profileValue.toLowerCase())
        ? profileValue
        : null;
      const report = {
        status,
        profile,
        messages: output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, 30),
      };
      const processedAt = new Date().toISOString();
      const { error: saveError } = await supabase.from('uploaded_files').update({
        e_invoice_status: status,
        e_invoice_profile: profile,
        e_invoice_report: report,
        e_invoice_processed_at: processedAt,
      }).eq('id', file.id);
      if (saveError) throw new Error(`Prüfergebnis konnte nicht gespeichert werden: ${saveError.message}`);

      setFiles((current) => current.map((item) => item.id === file.id
        ? {
          ...item,
          e_invoice_status: status,
          e_invoice_profile: profile,
          e_invoice_report: report,
          e_invoice_processed_at: processedAt,
        }
        : item));
      setEInvoiceResult({ fileId: file.id, xml: result.extractedXml });
      setStatusMessage(`Mustangproject-Prüfung abgeschlossen: ${file.file_name} (${status})`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'E-Rechnungsprüfung fehlgeschlagen.';
      if (validationStarted) {
        const processedAt = new Date().toISOString();
        const { error: saveError } = await supabase.from('uploaded_files').update({
          e_invoice_status: 'fehler',
          e_invoice_profile: null,
          e_invoice_report: { status: 'fehler', messages: [message] },
          e_invoice_processed_at: processedAt,
        }).eq('id', file.id);
        setFiles((current) => current.map((item) => item.id === file.id
          ? {
            ...item,
            e_invoice_status: 'fehler',
            e_invoice_profile: null,
            e_invoice_report: { status: 'fehler', messages: [message] },
            e_invoice_processed_at: processedAt,
          }
          : item));
        setStatusMessage(saveError
          ? `E-Rechnungsprüfung fehlgeschlagen: ${message}. Fehler beim Speichern des Status: ${saveError.message}`
          : `E-Rechnungsprüfung fehlgeschlagen: ${message}`);
      } else {
        setStatusMessage(`E-Rechnungsprüfung konnte nicht gestartet werden: ${message}`);
      }
    }
  };

  // Speichert die aus einer E-Rechnung extrahierte XML-Datei.
  const saveExtractedXml = async (fileName: string, xml: string) => {
    const name = `${fileName.replace(/\.[^.]+$/, '')}.xml`;
    try {
      const result = await window.adminApi.saveFile({
        name,
        base64: bytesToBase64(new TextEncoder().encode(xml)),
      });
      setStatusMessage(result.canceled ? 'XML-Speicherung abgebrochen.' : `E-Rechnungs-XML gespeichert: ${result.filePath}`);
    } catch (error) {
      setStatusMessage(`XML-Speicherung fehlgeschlagen: ${error instanceof Error ? error.message : 'Unbekannter Fehler'}`);
    }
  };

  // Lädt die Originaldateien eines ausgewählten Kunden als ZIP herunter.
  const downloadOriginals = async () => {
    if (!filteredFiles.length) return;
    const adminUserId = session?.user.id;
    if (!adminUserId || !selectedCustomerId) {
      setStatusMessage('Export nicht gestartet: Admin-Sitzung oder Kundenauswahl fehlt.');
      return;
    }

    const fileName = `Originalbelege_${new Date().toISOString().slice(0, 10)}`;
    const { data: exportRun, error: exportRunError } = await supabase
      .from('export_runs')
      .insert({
        user_id: selectedCustomerId,
        admin_user_id: adminUserId,
        request_id: selectedRequestId || null,
        export_type: 'original_files',
        status: 'laufend',
        file_name: fileName,
        file_count: filteredFiles.length,
        file_ids: filteredFiles.map((file) => file.id),
        settings: { category, sortBy, fromDate, toDate, search },
      })
      .select('id')
      .single();

    if (exportRunError || !exportRun) {
      setStatusMessage(`Export nicht gestartet: Der Vorgang konnte nicht revisionsbezogen protokolliert werden${exportRunError ? ` (${exportRunError.message})` : '.'}`);
      return;
    }

    setStatusMessage('Originaldateien werden geladen...');
    const payload: Array<{ name: string; base64: string }> = [];
    const exportedFileIds: string[] = [];
    const failedFileNames: string[] = [];
    for (let index = 0; index < filteredFiles.length; index++) {
      const file = filteredFiles[index];
      setStatusMessage(`Lade ${index + 1}/${filteredFiles.length}: ${file.file_name}`);
      try {
        const signedUrl = await getSignedUrl(file);
        const response = await fetch(signedUrl);
        if (!response.ok) {
          failedFileNames.push(file.file_name);
          continue;
        }
        const bytes = new Uint8Array(await response.arrayBuffer());
        let binary = '';
        bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
        const categoryName = (file.category || 'Sonstiges').replace(/[^a-zA-Z0-9_-]/g, '_');
        const dateName = new Date(file.created_at).toISOString().slice(0, 10);
        payload.push({ name: `${String(index + 1).padStart(3, '0')}_${dateName}_${categoryName}_${file.file_name}`, base64: btoa(binary) });
        exportedFileIds.push(file.id);
      } catch (error) {
        console.error(error);
        failedFileNames.push(file.file_name);
      }
    }
    if (!payload.length) {
      const { error: completionError } = await supabase.from('export_runs').update({
        status: 'fehler',
        error_message: 'Keine Originaldateien konnten geladen werden.',
        result_summary: { exportedFiles: 0, failedFileNames },
        completed_at: new Date().toISOString(),
      }).eq('id', exportRun.id);
      setStatusMessage(completionError
        ? `Keine Dateien geladen; Exportstatus konnte nicht gespeichert werden: ${completionError.message}`
        : 'Keine Dateien konnten geladen werden.');
      return;
    }
    try {
      await window.adminApi.writeFiles({ folder: null, files: payload });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unbekannter Fehler beim Speichern.';
      await supabase.from('export_runs').update({
        status: 'fehler',
        error_message: message,
        result_summary: { exportedFiles: 0, failedFileNames },
        completed_at: new Date().toISOString(),
      }).eq('id', exportRun.id);
      setStatusMessage(`Originaldateien konnten nicht gespeichert werden: ${message}`);
      return;
    }

    const exportStatus = failedFileNames.length ? 'fehler' : 'fertig';
    const { error: completionError } = await supabase.from('export_runs').update({
      status: exportStatus,
      file_count: exportedFileIds.length,
      file_ids: exportedFileIds,
      error_message: failedFileNames.length ? `${failedFileNames.length} Datei(en) konnten nicht geladen werden.` : null,
      result_summary: { exportedFiles: exportedFileIds.length, failedFileNames },
      completed_at: new Date().toISOString(),
    }).eq('id', exportRun.id);
    if (completionError) {
      setStatusMessage(`Dateien gespeichert, aber der Exportstatus konnte nicht aktualisiert werden: ${completionError.message}`);
      return;
    }
    const storageMessage = window.adminApi.isDesktop
      ? 'im verschlüsselten Tresor gespeichert'
      : 'als Browser-Downloads bereitgestellt';
    setStatusMessage(`${payload.length} Originaldateien ${storageMessage}${failedFileNames.length ? `; ${failedFileNames.length} Datei(en) fehlgeschlagen` : ''}.`);
  };

  // Erstellt die sortierte Kunden-Belegakte, stellt sie bereit und protokolliert den Export.
  const createOrderedPdf = async () => {
    const orderedFiles = exportOrder
      .map((fileId) => filteredFiles.find((file) => file.id === fileId))
      .filter((file): file is UploadedFile => Boolean(file));
    if (!orderedFiles.length) return;

    const customerName = (selectedCustomer?.company_name || selectedCustomer?.full_name || 'Kunde')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Geordnete_Belegakte_${customerName}_${new Date().toISOString().slice(0, 10)}.pdf`;
    let exportRunId: string | null = null;
    const eventLogErrors: string[] = [];

    const { data: exportRun, error: exportRunError } = await supabase
      .from('export_runs')
      .insert({
        user_id: selectedCustomerId,
        admin_user_id: session?.user.id,
        request_id: selectedRequestId || null,
        export_type: 'pdf',
        status: 'laufend',
        file_name: fileName,
        file_count: orderedFiles.length,
        file_ids: orderedFiles.map((file) => file.id),
        settings: {
          category,
          sortBy,
          fromDate,
          toDate,
          search,
          exportOrder: orderedFiles.map((file) => file.id),
        },
      })
      .select('id')
      .single();

    if (exportRunError || !exportRun) {
      setStatusMessage(`Export nicht gestartet: Der Vorgang konnte nicht revisionsbezogen protokolliert werden${exportRunError ? ` (${exportRunError.message})` : '.'}`);
      return;
    }

    exportRunId = exportRun.id;
    const { error: startEventError } = await supabase.from('export_run_events').insert({
      export_run_id: exportRun.id,
      event_type: 'export_started',
      status: 'laufend',
      message: `${orderedFiles.length} Dateien werden verarbeitet.`,
      metadata: { exportType: 'pdf', fileIds: orderedFiles.map((file) => file.id) },
      created_by: session?.user.id,
    });
    if (startEventError) eventLogErrors.push(startEventError.message);

    setStatusMessage('PDF wird erstellt...');
    try {
    const output = await PDFDocument.create();
    const font = await output.embedFont(StandardFonts.Helvetica);
    const bold = await output.embedFont(StandardFonts.HelveticaBold);
    const cover = output.addPage([595, 842]);
    cover.drawText('BUEROKLARNIE - GEORDNETE BELEGAKTE', { x: 50, y: 770, size: 20, font: bold, color: rgb(0.08, 0.25, 0.33) });
    cover.drawText(`Kunde: ${selectedCustomer?.full_name || 'Unbekannt'}`, { x: 50, y: 720, size: 12, font });
    cover.drawText(`Firma: ${selectedCustomer?.company_name || '-'}`, { x: 50, y: 695, size: 12, font });
    cover.drawText(`Dokumente: ${orderedFiles.length}`, { x: 50, y: 670, size: 12, font });
    cover.drawText(`Erstellt: ${new Date().toLocaleDateString('de-DE')}`, { x: 50, y: 645, size: 12, font });

    let y = 610;
    for (let index = 0; index < orderedFiles.length; index++) {
      const file = orderedFiles[index];
      if (y < 80) {
        y = 790;
        cover.drawText(`Fortsetzung Belegregister`, { x: 50, y, size: 10, font: bold });
        y -= 30;
      }
      const purpose = file.description || '-';
      const line = `${index + 1}. ${new Date(file.created_at).toLocaleDateString('de-DE')} | ${file.category} | ${purpose} | ${file.file_name}`.slice(0, 100);
      cover.drawText(line, { x: 50, y, size: 8.5, font });
      y -= 18;
    }

    const unsupported: string[] = [];
    for (let index = 0; index < orderedFiles.length; index++) {
      const file = orderedFiles[index];
      setStatusMessage(`Füge Dokument ${index + 1}/${orderedFiles.length} ein: ${file.file_name}`);
      try {
        const signedUrl = await getSignedUrl(file);
        const response = await fetch(signedUrl);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const mime = file.file_type || response.headers.get('content-type') || '';
        if (mime.includes('pdf') || file.file_name.toLowerCase().endsWith('.pdf')) {
          const source = await PDFDocument.load(bytes);
          const pages = await output.copyPages(source, source.getPageIndices());
          pages.forEach((page) => output.addPage(page));
        } else if (mime.includes('jpeg') || mime.includes('jpg') || file.file_name.toLowerCase().endsWith('.jpg') || file.file_name.toLowerCase().endsWith('.jpeg')) {
          const image = await output.embedJpg(bytes);
          const page = output.addPage([595, 842]);
          const scale = Math.min(500 / image.width, 740 / image.height);
          page.drawImage(image, { x: (595 - image.width * scale) / 2, y: (842 - image.height * scale) / 2, width: image.width * scale, height: image.height * scale });
        } else if (mime.includes('png') || file.file_name.toLowerCase().endsWith('.png')) {
          const image = await output.embedPng(bytes);
          const page = output.addPage([595, 842]);
          const scale = Math.min(500 / image.width, 740 / image.height);
          page.drawImage(image, { x: (595 - image.width * scale) / 2, y: (842 - image.height * scale) / 2, width: image.width * scale, height: image.height * scale });
        } else {
          unsupported.push(file.file_name);
        }
      } catch (error) {
        unsupported.push(file.file_name);
        console.error(error);
      }
    }

    if (unsupported.length) {
      const page = output.addPage([595, 842]);
      page.drawText('NICHT IN DIE PDF AKTE EINBEZOGEN', { x: 50, y: 790, size: 16, font: bold });
      let yNotice = 750;
      for (const name of unsupported) {
        page.drawText(`- ${name}`, { x: 50, y: yNotice, size: 10, font });
        yNotice -= 20;
      }
    }

    const bytes = await output.save();
    const outputChecksum = await sha256Hex(bytes);
    const base64 = bytesToBase64(bytes);
    const deliveryId = crypto.randomUUID();
    const storagePath = `${selectedCustomerId}/${deliveryId}/${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from('customer-exports')
      .upload(storagePath, bytes, { contentType: 'application/pdf', upsert: false });
    if (uploadError) throw new Error(`PDF konnte nicht im Kundenkonto bereitgestellt werden: ${uploadError.message}`);

    const { error: deliveryError } = await supabase.from('customer_deliveries').insert({
      id: deliveryId,
      user_id: selectedCustomerId,
      export_run_id: exportRunId,
      file_name: fileName,
      storage_path: storagePath,
      file_size: bytes.byteLength,
      checksum_sha256: outputChecksum,
      file_count: orderedFiles.length,
      created_by: session?.user.id,
    });
    if (deliveryError) {
      await supabase.storage.from('customer-exports').remove([storagePath]);
      throw new Error(`PDF wurde hochgeladen, aber nicht im Kundenkonto bereitgestellt: ${deliveryError.message}`);
    }

    let localResult: { canceled: boolean; filePath?: string } = { canceled: true };
    let localSaveError = '';
    try {
      localResult = await window.adminApi.saveFile({ name: fileName, base64 });
    } catch (error) {
      localSaveError = error instanceof Error ? error.message : 'Unbekannter Fehler beim lokalen Speichern.';
    }

    if (exportRunId) {
      const { error: completionError } = await supabase.from('export_runs').update({
        status: 'fertig',
        file_path: storagePath,
        output_checksum: outputChecksum,
        result_summary: {
          customerDeliveryId: deliveryId,
          fileCount: orderedFiles.length,
          includedPdfPages: orderedFiles.length,
          unsupportedFiles: unsupported,
          outputChecksum,
          localFilePath: localResult.filePath || null,
        },
        completed_at: new Date().toISOString(),
      }).eq('id', exportRunId);
      if (completionError) {
        setStatusMessage(`PDF wurde im Kundenkonto bereitgestellt, aber das Exportprotokoll konnte nicht aktualisiert werden: ${completionError.message}`);
        return;
      }
      const { error: completionEventError } = await supabase.from('export_run_events').insert({
        export_run_id: exportRunId,
        event_type: 'customer_delivery_published',
        status: 'fertig',
        message: `PDF im Kundenkonto bereitgestellt. Prüfsumme: ${outputChecksum}`,
        metadata: { deliveryId, fileCount: orderedFiles.length, unsupportedFiles: unsupported, outputChecksum },
        created_by: session?.user.id,
      });
      if (completionEventError) eventLogErrors.push(completionEventError.message);
      const { data: exportData } = await supabase
        .from('export_runs')
        .select('id,status,file_name,file_count,started_at')
        .eq('user_id', selectedCustomerId)
        .order('started_at', { ascending: false })
        .limit(10);
      setExportRuns(exportData || []);
    }

    const localStatus = localResult.filePath
      ? ` Lokale Kopie: ${localResult.filePath}`
      : localSaveError
        ? ` Lokale Kopie konnte nicht gespeichert werden: ${localSaveError}`
        : ' Lokale Speicherung wurde übersprungen.';
    const resultMessage = `PDF wurde im Kunden-Dashboard bereitgestellt.${localStatus}`;
    setStatusMessage(eventLogErrors.length
      ? `${resultMessage} Ereignisdetails konnten nicht vollständig gespeichert werden: ${eventLogErrors.join('; ')}`
      : resultMessage);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unbekannter Exportfehler';
      if (exportRunId) {
        await supabase.from('export_runs').update({
          status: 'fehler',
          error_message: message,
          completed_at: new Date().toISOString(),
        }).eq('id', exportRunId);
        await supabase.from('export_run_events').insert({
          export_run_id: exportRunId,
          event_type: 'export_failed',
          status: 'fehler',
          message,
          metadata: { fileCount: orderedFiles.length },
          created_by: session?.user.id,
        });
      }
      setStatusMessage(`Export fehlgeschlagen: ${message}`);
    }
  };

  // Sichert Datenbanktabellen und Dokumente verschlüsselt lokal und in Supabase.
  const createEncryptedBackup = async (passwordValue: string) => {
    if (!session?.user.id || !workspaceId) throw new Error('Büro-Mandant oder Admin-Sitzung fehlt.');
    const backupId = crypto.randomUUID();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `Bueroklarnie_Backup_${timestamp}.bknbak`;
    const { error: runError } = await supabase.from('backup_runs').insert({
      id: backupId,
      workspace_id: workspaceId,
      created_by: session.user.id,
      status: 'started',
      backup_name: backupName,
    });
    if (runError) throw new Error(`Backup-Protokoll konnte nicht angelegt werden: ${runError.message}`);

    try {
      setStatusMessage('Datenbanktabellen werden gesichert...');
      const archive = new JSZip();
      const tableCounts: Record<string, number> = {};
      const tableData: Record<string, unknown[]> = {};

      for (const table of BACKUP_TABLES) {
        const rows: unknown[] = [];
        for (let offset = 0; ; offset += 500) {
          const { data, error } = await supabase.from(table).select('*').range(offset, offset + 499);
          if (error) throw new Error(`Tabelle ${table} konnte nicht gesichert werden: ${error.message}`);
          rows.push(...(data || []));
          if (!data || data.length < 500) break;
        }
        if (table === 'backup_runs') {
          const previousRuns = rows.filter((row) => (row as { id?: string }).id !== backupId);
          rows.splice(0, rows.length, ...previousRuns);
        }
        tableCounts[table] = rows.length;
        tableData[table] = rows;
        archive.file(`database/${table}.json`, JSON.stringify(rows, null, 2));
      }

      const storedFiles = (tableData.uploaded_files || []) as UploadedFile[];
      let completedFiles = 0;
      for (const file of storedFiles) {
        completedFiles += 1;
        setStatusMessage(`Dateien werden gesichert (${completedFiles}/${storedFiles.length}): ${file.file_name}`);
        const signedUrl = await getSignedUrl(file);
        const response = await fetch(signedUrl);
        if (!response.ok) throw new Error(`Datei ${file.file_name} konnte nicht geladen werden (HTTP ${response.status}).`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const safeName = file.file_name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
        archive.file(`documents/${file.user_id}/${file.id}_${safeName}`, bytes);
      }

      const manifest = {
        format: 'bueroklarnie-backup',
        version: 1,
        createdAt: new Date().toISOString(),
        workspace: 'BüroKlarNie',
        encrypted: true,
        tables: tableCounts,
        storageFileCount: storedFiles.length,
      };
      archive.file('manifest.json', JSON.stringify(manifest, null, 2));
      setStatusMessage('Backup wird komprimiert und verschlüsselt...');
      const archiveBytes = await archive.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const encryptedBytes = await encryptBackup(archiveBytes, passwordValue);
      const checksum = await sha256Hex(encryptedBytes);
      const encryptedBlob = new Blob([encryptedBytes], { type: 'application/octet-stream' });

      setStatusMessage('Verschlüsseltes Backup wird lokal gespeichert...');
      const local = await window.adminApi.saveFile({ name: backupName, base64: bytesToBase64(encryptedBytes) });

      setStatusMessage('Verschlüsseltes Backup wird nach Supabase übertragen...');
      const storagePath = `${workspaceId}/${timestamp}_${backupId}.bknbak`;
      const { error: uploadError } = await supabase.storage
        .from(BACKUP_BUCKET)
        .upload(storagePath, encryptedBlob, { contentType: 'application/octet-stream', upsert: false });

      if (uploadError) {
        await supabase.from('backup_runs').update({
          status: 'failed',
          checksum,
          encrypted_size: encryptedBytes.byteLength,
          file_count: storedFiles.length,
          table_counts: tableCounts,
          error_message: `Supabase-Upload fehlgeschlagen: ${uploadError.message}`,
          completed_at: new Date().toISOString(),
        }).eq('id', backupId);
        throw new Error(`Lokale Sicherung ${local.canceled ? 'nicht gespeichert' : 'gespeichert'}, Cloud-Backup fehlgeschlagen: ${uploadError.message}. Bucket "${BACKUP_BUCKET}" und Admin-Storage-Policies prüfen.`);
      }

      const { error: updateError } = await supabase.from('backup_runs').update({
        status: 'completed',
        storage_path: storagePath,
        checksum,
        encrypted_size: encryptedBytes.byteLength,
        file_count: storedFiles.length,
        table_counts: tableCounts,
        completed_at: new Date().toISOString(),
      }).eq('id', backupId);
      if (updateError) throw new Error(`Backup liegt lokal und in Supabase, aber die Historie konnte nicht abgeschlossen werden: ${updateError.message}`);

      setStatusMessage(`${local.canceled ? 'Cloud-Backup erstellt; lokales Speichern übersprungen.' : 'Lokales und Cloud-Backup erstellt.'} ${Object.values(tableCounts).reduce((sum, count) => sum + count, 0)} Datensätze und ${storedFiles.length} Dateien; SHA-256 ${checksum.slice(0, 16)}…`);
      await loadBackupContext();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
      await supabase.from('backup_runs').update({
        status: 'failed',
        error_message: message,
        completed_at: new Date().toISOString(),
      }).eq('id', backupId);
      await loadBackupContext();
      throw error;
    }
  };

  // Lädt ein Cloud-Backup herunter und bietet die verschlüsselte Datei lokal zum Speichern an.
  const saveCloudBackupLocally = async (run: BackupRun) => {
    if (!run.storage_path) return;
    const { data, error } = await supabase.storage.from(BACKUP_BUCKET).createSignedUrl(run.storage_path, 120);
    if (error) throw error;
    const response = await fetch(data.signedUrl);
    if (!response.ok) throw new Error(`Backup-Download fehlgeschlagen (HTTP ${response.status}).`);
    const encryptedBytes = new Uint8Array(await response.arrayBuffer());
    const checksum = await sha256Hex(encryptedBytes);
    if (run.checksum && checksum !== run.checksum) {
      throw new Error('Prüfsumme stimmt nicht überein. Das Cloud-Backup wurde möglicherweise beschädigt.');
    }
    const saved = await window.adminApi.saveFile({
      name: run.backup_name,
      base64: bytesToBase64(encryptedBytes),
    });
    setStatusMessage(saved.canceled ? 'Download abgebrochen.' : `Verschlüsseltes Backup gespeichert: ${saved.filePath}`);
  };

  const extractEncryptedBackup = async (passwordValue: string) => {
    const selected = await window.adminApi.openBackup();
    if (!selected) return;
    const encryptedBytes = Uint8Array.from(atob(selected.base64), (char) => char.charCodeAt(0));
    const zipBytes = await decryptBackup(encryptedBytes, passwordValue);
    const archive = await JSZip.loadAsync(zipBytes);
    const manifestFile = archive.file('manifest.json');
    if (!manifestFile) throw new Error('Das Backup enthält kein Manifest.');
    const filesToWrite: Array<{ name: string; base64: string }> = [];
    for (const [name, entry] of Object.entries(archive.files)) {
      if (entry.dir) continue;
      const bytes = await entry.async('uint8array');
      filesToWrite.push({
        name: name.replace(/[\\/]/g, '__'),
        base64: bytesToBase64(bytes),
      });
    }
    await window.adminApi.writeFiles({ folder: null, files: filesToWrite });
    const storageMessage = window.adminApi.isDesktop
      ? 'entschlüsselt und erneut im lokalen Tresor abgelegt'
      : 'entschlüsselt und als Browser-Downloads bereitgestellt';
    setStatusMessage(`${filesToWrite.length} Backupdateien wurden ${storageMessage}. Die Datenbankdateien liegen als JSON vor; ein automatisches Einspielen erfolgt nicht.`);
  };

  const trainingSteps = [
    { id: 'auth', title: 'Sicher anmelden', description: 'Melde dich nur mit deinem persönlichen Admin-Konto an.' },
    { id: 'customer', title: 'Kundenakte öffnen', description: 'Prüfe Kontaktdaten und offene Aufträge des Kunden.' },
    { id: 'review', title: 'Belege erfassen und prüfen', description: 'Kategorisiere Dokumente, ergänze Steuerangaben und kontrolliere OCR-Ergebnisse.' },
    { id: 'export', title: 'Export nachvollziehen', description: 'Erstelle eine geordnete Akte und prüfe Exportstatus und Prüfsumme.' },
    { id: 'backup', title: 'Verschlüsseltes Backup erstellen', description: 'Sichere Datenbank und Originaldateien lokal und im privaten Cloud-Bucket.' },
  ];

  if (authLoading) {
    return <div className="screen-center"><Loader2 className="spin" /> <span>Anmeldung wird geprüft...</span></div>;
  }

  if (!session) {
    return (
      <main className="login-screen">
        <form className="login-card" onSubmit={signIn}>
          <div className="brand-mark"><ShieldCheck /></div>
          <h1>BüroKlarNie Admin</h1>
          <p>Mit einem bestehenden Administrator-Konto anmelden.</p>
          {authError && <div className="error"><AlertCircle /> {authError}</div>}
          <label>E-Mail<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label>
          <label>Passwort<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          <button className="primary" disabled={authLoading}>{authLoading ? <Loader2 className="spin" /> : null} Anmelden</button>
        </form>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><FileCheck2 /><span>BüroKlarNie<br /><small>Admin App</small></span></div>
        <div className="sidebar-actions">
          <button className={activeView === 'files' ? 'side-action active' : 'side-action'} onClick={() => setActiveView('files')}><FileText /> Belegverwaltung</button>
          <button className={activeView === 'accounting' ? 'side-action active' : 'side-action'} onClick={() => setActiveView('accounting')}><FileSpreadsheet /> Buchhaltung & GuV</button>
          <button className={activeView === 'training' ? 'side-action active' : 'side-action'} onClick={() => setActiveView('training')}><GraduationCap /> Schulung</button>
          <button className={activeView === 'backups' ? 'side-action active' : 'side-action'} onClick={() => setActiveView('backups')}><ShieldCheck /> Backups</button>
          {window.adminApi.isDesktop && (
            <button
              className={activeView === 'vault' ? 'side-action active' : 'side-action'}
              onClick={() => { setActiveView('vault'); void loadVaultFiles(); }}
            >
              <LockKeyhole /> Lokaler Tresor
            </button>
          )}
        </div>
        {(activeView === 'files' || activeView === 'accounting') && (
          <>
        <div className="customer-heading">Kunden ({profiles.length})</div>
        <div className="customer-list">
          {profiles.map((profile) => (
            <button
              key={profile.id}
              className={selectedCustomerId === profile.id ? 'customer active' : 'customer'}
              onClick={() => setSelectedCustomerId(profile.id)}
            >
              <div className="avatar">{profile.full_name?.[0]?.toUpperCase() || <UserRound />}</div>
              <div><strong>{profile.full_name || 'Ohne Namen'}</strong><small>{profile.company_name || profile.email}</small></div>
            </button>
          ))}
        </div>
          </>
        )}
        <button className="logout" onClick={signOut}><LogOut /> Abmelden</button>
      </aside>

      <main className="content">
        {activeView === 'training' ? (
          <AdminTrainingPanel userId={session.user.id} />
        ) : activeView === 'vault' ? (
          <LocalVaultPanel files={vaultFiles} loading={vaultLoading} onRefresh={loadVaultFiles} onExport={exportVaultFile} />
        ) : activeView === 'backups' ? (
          <BackupPanel
            workspaceId={workspaceId}
            workspaceMembers={workspaceMembers}
            runs={backupRuns}
            statusMessage={statusMessage}
            onCreate={createEncryptedBackup}
            onExtract={extractEncryptedBackup}
            onDownload={saveCloudBackupLocally}
          />
        ) : activeView === 'accounting' ? (
          !selectedCustomer ? (
            <div className="empty-state"><Building2 /><h1>Kundenakte auswählen</h1><p>Wählen Sie links einen Kunden für die Buchhaltung und GuV.</p></div>
          ) : (
            <Suspense fallback={<div className="screen-center"><Loader2 className="spin" /> <span>Buchhaltung wird geladen...</span></div>}>
              <AccountingPanel key={selectedCustomer.id} customer={selectedCustomer} adminUserId={session.user.id} files={files} />
            </Suspense>
          )
        ) : !selectedCustomer ? (
          <div className="empty-state"><Building2 /><h1>Kundenakte auswählen</h1><p>Wählen Sie links einen Kunden, um Aufträge und Belege zu verwalten.</p></div>
        ) : (
          <>
            <header className="customer-header">
              <div>
                <p className="eyebrow">Kundenakte</p>
                <h1>{selectedCustomer.full_name}</h1>
                <p>{selectedCustomer.company_name || selectedCustomer.email}</p>
              </div>
              <div className="actions">
                <button onClick={downloadOriginals} disabled={!filteredFiles.length}>
                  <FolderDown /> {window.adminApi.isDesktop ? 'Originale im Tresor speichern' : 'Originale herunterladen'}
                </button>
                <button className="primary" onClick={createOrderedPdf} disabled={!filteredFiles.length}><Download /> Geordnete PDF erstellen</button>
              </div>
            </header>

            <section className="filters">
              <label><span>Auftrag</span><select value={selectedRequestId} onChange={(event) => setSelectedRequestId(event.target.value)}><option value="">Alle Aufträge</option>{requests.map((request) => <option key={request.id} value={request.id}>{request.title}</option>)}</select></label>
              <label><span>Kategorie</span><select value={category} onChange={(event) => setCategory(event.target.value)}><option>Alle</option>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select></label>
              <label><span>Von</span><input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} /></label>
              <label><span>Bis</span><input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} /></label>
              <label><span>Sortierung</span><select value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}><option value="date-desc">Datum absteigend</option><option value="date-asc">Datum aufsteigend</option><option value="purpose">Verwendungszweck</option><option value="category">Kategorie</option></select></label>
              <label className="search"><span>Suche</span><div><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Datei, Zweck, Betrag, Empfänger..." /></div></label>
            </section>

            {statusMessage && <div className="status">{statusMessage}</div>}

            {exportRuns.length > 0 && (
              <section className="export-history">
                <h2>Letzte Exporte</h2>
                {exportRuns.map((run) => (
                  <div key={run.id} className="export-run">
                    <span className={`run-status ${run.status}`}>{run.status}</span>
                    <strong>{run.file_name || 'Geordnete PDF-Akte'}</strong>
                    <span>{run.file_count} Dateien</span>
                    <span>{new Date(run.started_at).toLocaleString('de-DE')}</span>
                  </div>
                ))}
              </section>
            )}

            <section className="file-table">
              <div className="table-head"><span>Datei</span><span>Kategorie</span><span>Steuerrelevante Angaben</span><span>Prüfung</span></div>
              {loading ? (
                <div className="table-empty"><Loader2 className="spin" /> Laden...</div>
              ) : filteredFiles.length === 0 ? (
                <div className="table-empty"><FileText /> Keine Belege entsprechen den Filtern.</div>
              ) : exportOrder
                .map((fileId) => filteredFiles.find((file) => file.id === fileId))
                .filter((file): file is UploadedFile => Boolean(file))
                .map((file) => (
                  <FileEditor
                    key={file.id}
                    file={file}
                    onSave={updateFile}
                    onPreview={openPreview}
                    onOcr={runOcr}
                    onEInvoice={runEInvoiceValidation}
                    onSaveXml={saveExtractedXml}
                    extractedXml={eInvoiceResult?.fileId === file.id ? eInvoiceResult.xml : null}
                    onMove={(direction) => {
                      setExportOrder((current) => {
                        const index = current.indexOf(file.id);
                        const target = index + direction;
                        if (index < 0 || target < 0 || target >= current.length) return current;
                        const next = [...current];
                        [next[index], next[target]] = [next[target], next[index]];
                        return next;
                      });
                    }}
                  />
                ))}
            </section>
          </>
        )}
      </main>
      {previewFile && (
        <div className="preview-overlay">
          <section
            className="preview-modal"
            role="dialog"
            aria-modal="false"
            aria-label={`Vorschau ${previewFile.file_name}`}
            style={{ left: previewPosition.x, top: previewPosition.y }}
          >
            <header
              onPointerDown={(event) => {
                if (event.target instanceof HTMLElement && event.target.closest('button')) return;
                previewDragOffset.current = {
                  x: event.clientX - previewPosition.x,
                  y: event.clientY - previewPosition.y,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
              }}
              onPointerMove={(event) => {
                if (!previewDragOffset.current) return;
                setPreviewPosition({
                  x: Math.min(
                    Math.max(0, event.clientX - previewDragOffset.current.x),
                    Math.max(0, window.innerWidth - 360),
                  ),
                  y: Math.min(
                    Math.max(0, event.clientY - previewDragOffset.current.y),
                    Math.max(0, window.innerHeight - 120),
                  ),
                });
              }}
              onPointerUp={() => { previewDragOffset.current = null; }}
              onPointerCancel={() => { previewDragOffset.current = null; }}
            >
              <div>
                <p className="eyebrow">Dokumentvorschau</p>
                <strong>{previewFile.file_name}</strong>
              </div>
              <button
                type="button"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={() => { setPreviewFile(null); setPreviewUrl(''); }}
                aria-label="Vorschau schließen"
              >
                <X />
              </button>
            </header>
            <div className="preview-body">
              {previewLoading ? (
                <Loader2 className="spin" />
              ) : previewUrl ? (
                (previewFile.file_type || previewFile.file_name).match(/\.(png|jpe?g|webp)$/i) ||
                (previewFile.file_type || '').startsWith('image/')
                  ? <img src={previewUrl} alt={previewFile.file_name} />
                  : <iframe src={previewUrl} title={previewFile.file_name} />
              ) : (
                <p>Die Vorschau konnte nicht geladen werden.</p>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function LocalVaultPanel({
  files,
  loading,
  onRefresh,
  onExport,
}: {
  files: VaultFile[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onExport: (id: string) => Promise<void>;
}) {
  return (
    <section className="workspace-panel">
      <h1>Lokaler Tresor</h1>
      <p className="panel-intro">
        In der Desktop-App gespeicherte PDFs, Tabellen, XML-Dateien und Backups liegen hier verschlüsselt.
        Zum Verwenden können Sie eine Datei ausdrücklich entschlüsselt exportieren.
      </p>
      <p className="accounting-note">
        Entschlüsselte Exporte außerhalb dieses Tresors sind nicht mehr durch das Tresorpasswort geschützt.
        Bewahren Sie sie nur in einem geschützten Ordner auf.
      </p>
      <div className="vault-actions">
        <button type="button" onClick={() => void onRefresh()} disabled={loading}>
          {loading ? <Loader2 className="spin" /> : <DatabaseBackup />}
          Tresor aktualisieren
        </button>
      </div>
      {loading ? (
        <div className="table-empty"><Loader2 className="spin" /> Tresor wird geladen...</div>
      ) : files.length ? (
        <div className="vault-files">
          {files.map((file) => (
            <article key={file.id} className="vault-file">
              <div>
                <strong>{file.name}</strong>
                <small>Gespeichert: {new Date(file.createdAt).toLocaleString('de-DE')}</small>
              </div>
              <button type="button" onClick={() => void onExport(file.id)}>
                <Download /> Entschlüsselt exportieren
              </button>
            </article>
          ))}
        </div>
      ) : (
        <div className="table-empty">Im Tresor sind noch keine Dateien gespeichert.</div>
      )}
    </section>
  );
}

function FileEditor({
  file,
  onSave,
  onPreview,
  onOcr,
  onEInvoice,
  onSaveXml,
  extractedXml,
  onMove,
}: {
  file: UploadedFile;
  onSave: (id: string, patch: Partial<UploadedFile>) => void;
  onPreview: (file: UploadedFile) => void;
  onOcr: (file: UploadedFile) => void;
  onEInvoice: (file: UploadedFile) => void;
  onSaveXml: (fileName: string, xml: string) => void;
  extractedXml: string | null;
  onMove: (direction: -1 | 1) => void;
}) {
  const [category, setCategory] = useState(file.category || 'Sonstiges');
  const [purpose, setPurpose] = useState(file.purpose || file.description || '');
  const [documentDate, setDocumentDate] = useState(file.document_date || tagValue(file.tags, 'Belegdatum'));
  const [amount, setAmount] = useState(file.gross_amount?.toString() || tagValue(file.tags, 'Betrag'));
  const [netAmount, setNetAmount] = useState(file.net_amount?.toString() || '');
  const [taxAmount, setTaxAmount] = useState(file.tax_amount?.toString() || '');
  const [taxRate, setTaxRate] = useState(file.tax_rate?.toString() || '');
  const [recipient, setRecipient] = useState(file.vendor_name || tagValue(file.tags, 'Empfaenger'));
  const [invoiceNumber, setInvoiceNumber] = useState(file.invoice_number || '');
  const [accountingType, setAccountingType] = useState(file.accounting_type || '');
  const [accountNumber, setAccountNumber] = useState(file.account_number || '');
  const [contraAccount, setContraAccount] = useState(file.contra_account || '');
  const [paymentMethod, setPaymentMethod] = useState(file.payment_method || '');
  const [paymentDate, setPaymentDate] = useState(file.payment_date || '');
  const [businessShare, setBusinessShare] = useState(file.business_share?.toString() || '100');
  const [vatDeductible, setVatDeductible] = useState(
    file.vat_deductible === true ? 'ja' : file.vat_deductible === false ? 'nein' : '',
  );
  const [documentStatus, setDocumentStatus] = useState(file.document_status || 'offen');
  const [reviewNotes, setReviewNotes] = useState(file.review_notes || '');
  const [verified, setVerified] = useState(Boolean(file.is_verified));

  useEffect(() => {
    setPurpose((current) => current || file.purpose || file.description || '');
    setDocumentDate((current) => current || file.document_date || '');
    setAmount((current) => current || file.gross_amount?.toString() || '');
    setNetAmount((current) => current || file.net_amount?.toString() || '');
    setTaxAmount((current) => current || file.tax_amount?.toString() || '');
    setTaxRate((current) => current || file.tax_rate?.toString() || '');
    setRecipient((current) => current || file.vendor_name || '');
    setInvoiceNumber((current) => current || file.invoice_number || '');
  }, [
    file.description,
    file.document_date,
    file.gross_amount,
    file.invoice_number,
    file.net_amount,
    file.ocr_processed_at,
    file.purpose,
    file.tax_amount,
    file.tax_rate,
    file.vendor_name,
  ]);
  const eInvoiceStatusLabels: Record<NonNullable<UploadedFile['e_invoice_status']>, string> = {
    offen: 'Offen',
    laufend: 'Prüfung läuft',
    gueltig: 'Gültig',
    ungueltig: 'Ungültig',
    kein_xml: 'Kein XML extrahierbar',
    fehler: 'Prüffehler',
  };

  // Speichert die Daten.
  const save = () => {
    onSave(file.id, {
      category,
      description: purpose,
      purpose,
      invoice_number: invoiceNumber || null,
      accounting_type: accountingType || null,
      document_date: documentDate || null,
      gross_amount: amount ? Number(amount.replace(',', '.')) : null,
      net_amount: netAmount ? Number(netAmount.replace(',', '.')) : null,
      tax_amount: taxAmount ? Number(taxAmount.replace(',', '.')) : null,
      tax_rate: taxRate ? Number(taxRate.replace(',', '.')) : null,
      vendor_name: recipient || null,
      payment_date: paymentDate || null,
      payment_method: paymentMethod || null,
      account_number: accountNumber || null,
      contra_account: contraAccount || null,
      business_share: businessShare ? Number(businessShare) : 100,
      private_share: 100 - (businessShare ? Number(businessShare) : 100),
      vat_deductible: vatDeductible === 'ja' ? true : vatDeductible === 'nein' ? false : null,
      document_status: documentStatus,
      review_notes: reviewNotes || null,
      tags: toTags(file.tags, {
        Belegdatum: documentDate,
        Betrag: amount,
        Empfaenger: recipient,
        Zweck: purpose,
      }),
      is_verified: verified,
      verified_at: verified ? new Date().toISOString() : null,
    } as Partial<UploadedFile>);
  };

  return (
    <div className="file-row">
      <div className="file-name">
        <div className="reorder-controls">
          <GripVertical />
          <button type="button" onClick={() => onMove(-1)} aria-label="In Export weiter nach oben"><ChevronUp /></button>
          <button type="button" onClick={() => onMove(1)} aria-label="In Export weiter nach unten"><ChevronDown /></button>
        </div>
        <div className="file-icon"><FileText /></div>
        <div>
          <strong>{file.file_name}</strong>
          <small>Belegnummer: {file.receipt_number || 'wird von Supabase vergeben'}</small>
          <small>{new Date(file.created_at).toLocaleDateString('de-DE')} · {file.file_size ? `${(file.file_size / 1024 / 1024).toFixed(2)} MB` : 'Dateigröße unbekannt'}</small>
          <small title={file.original_sha256 || undefined}>
            {file.original_sha256 ? `SHA-256: ${file.original_sha256}` : 'Kein SHA-256 (Altbestand)'}
          </small>
          <div className="document-actions">
            <button type="button" onClick={() => onPreview(file)}><Eye /> Vorschau</button>
            {supportsAdminOcr(file) && (
              <button type="button" onClick={() => onOcr(file)} disabled={file.ocr_status === 'laufend'}><ScanText /> OCR</button>
            )}
            {/\.(pdf|xml)$/i.test(file.file_name) && (
              <button type="button" onClick={() => onEInvoice(file)} disabled={file.e_invoice_status === 'laufend'}>
                <FileCheck2 /> {file.e_invoice_status === 'laufend' ? 'Prüfung läuft…' : 'E-Rechnung prüfen'}
              </button>
            )}
            {extractedXml && <button type="button" onClick={() => onSaveXml(file.file_name, extractedXml)}><Download /> XML speichern</button>}
          </div>
          {file.e_invoice_status && (
            <details className="einvoice-result">
              <summary>E-Rechnung: {eInvoiceStatusLabels[file.e_invoice_status]}{file.e_invoice_profile ? ` · ${file.e_invoice_profile}` : ''}</summary>
              {file.e_invoice_report?.messages?.length ? <pre>{file.e_invoice_report.messages.join('\n')}</pre> : null}
            </details>
          )}
        </div>
      </div>
      <div>
        <select value={category} onChange={(event) => setCategory(event.target.value)}>{CATEGORIES.map((item) => <option key={item}>{item}</option>)}</select>
      </div>
      <div className="tax-fields">
        <input value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="Verwendungszweck" />
        <input type="date" value={documentDate} onChange={(event) => setDocumentDate(event.target.value)} aria-label="Belegdatum" />
        <input value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} placeholder="Rechnungsnummer" />
        <select value={accountingType} onChange={(event) => setAccountingType(event.target.value as '' | 'einnahme' | 'ausgabe')} aria-label="Buchungsart">
          <option value="">Art noch offen</option>
          <option value="einnahme">Einnahme</option>
          <option value="ausgabe">Ausgabe</option>
        </select>
        <input value={recipient} onChange={(event) => setRecipient(event.target.value)} placeholder="Empfänger / Lieferant" />
        <input value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="Brutto (€)" />
        <input value={netAmount} onChange={(event) => setNetAmount(event.target.value)} placeholder="Netto (€)" />
        <input value={taxAmount} onChange={(event) => setTaxAmount(event.target.value)} placeholder="MwSt (€)" />
        <input value={taxRate} onChange={(event) => setTaxRate(event.target.value)} placeholder="Steuersatz (%)" />
        <input value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} placeholder="Kontennummer" />
        <input value={contraAccount} onChange={(event) => setContraAccount(event.target.value)} placeholder="Gegenkonto" />
        <input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} aria-label="Zahlungsdatum" />
        <input value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)} placeholder="Zahlungsart" />
        <input value={businessShare} onChange={(event) => setBusinessShare(event.target.value)} placeholder="Geschäftsanteil (%)" />
        <input value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} placeholder="Prüfhinweis" />
        <label className="tax-checkbox">Vorsteuerabzug
          <select value={vatDeductible} onChange={(event) => setVatDeductible(event.target.value)}>
            <option value="">Ungeklärt</option>
            <option value="ja">Ja</option>
            <option value="nein">Nein</option>
          </select>
        </label>
      </div>
      <div className="verification">
        <label><input type="checkbox" checked={verified} onChange={(event) => setVerified(event.target.checked)} /> Geprüft</label>
        {file.ocr_status && <span className={`ocr-status ${file.ocr_status}`}>OCR: {file.ocr_status}</span>}
        {file.ocr_text && <button type="button" className="ocr-text-button" onClick={() => navigator.clipboard.writeText(file.ocr_text || '')}>OCR-Text kopieren</button>}
        <select value={documentStatus} onChange={(event) => setDocumentStatus(event.target.value as UploadedFile['document_status'])} aria-label="Belegstatus">
          <option value="offen">Offen</option>
          <option value="geprueft">Geprüft</option>
          <option value="beanstandet">Beanstandet</option>
          <option value="uebernommen">Übernommen</option>
          <option value="archiviert">Archiviert</option>
          <option value="storniert">Storniert</option>
        </select>
        <button onClick={save}><Check /> Speichern</button>
      </div>
    </div>
  );
}

const ADMIN_TRAINING = [
  { id: 'auth', title: 'Sicher anmelden', description: 'Verwenden Sie ausschließlich Ihr persönliches Admin-Konto und melden Sie sich nach der Arbeit ab.' },
  { id: 'customer', title: 'Kundenakte öffnen', description: 'Prüfen Sie Kundendaten und wählen Sie den passenden Auftrag vor der Bearbeitung.' },
  { id: 'review', title: 'Belege erfassen und prüfen', description: 'Kategorisieren Sie Dokumente, ergänzen Sie Belegdaten und kontrollieren Sie OCR-Texte manuell.' },
  { id: 'export', title: 'Export nachvollziehen', description: 'Ordnen Sie Dokumente, erstellen Sie eine Akte und kontrollieren Sie die Exporthistorie.' },
  { id: 'backup', title: 'Verschlüsselte Backups erstellen', description: 'Sichern Sie den gemeinsamen Bürobestand lokal und in den privaten Cloud-Speicher.' },
];

function AdminTrainingPanel({ userId }: { userId: string }) {
  const [completed, setCompleted] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.from('training_progress')
      .select('completed_steps')
      .eq('user_id', userId)
      .eq('audience', 'admin')
      .maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError) setError(loadError.message);
        else setCompleted(data?.completed_steps || []);
        setLoading(false);
      });
  }, [userId]);

  const toggleStep = async (stepId: string) => {
    const next = completed.includes(stepId)
      ? completed.filter((id) => id !== stepId)
      : [...completed, stepId];
    setError('');
    const { error: saveError } = await supabase.from('training_progress').upsert({
      user_id: userId,
      audience: 'admin',
      completed_steps: next,
      completed_at: next.length === ADMIN_TRAINING.length ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,audience' });
    if (saveError) setError(saveError.message);
    else setCompleted(next);
  };

  return (
    <section className="workspace-panel">
      <p className="eyebrow">Onboarding</p>
      <h1>Admin-Schulung</h1>
      <p className="panel-intro">Geführte Abläufe für die gemeinsame Büroverwaltung. Fortschritt wird in Supabase für dein Admin-Konto gespeichert.</p>
      {error && <div className="panel-error">{error}</div>}
      {loading ? <Loader2 className="spin" /> : (
        <div className="training-list">
          {ADMIN_TRAINING.map((step, index) => {
            const done = completed.includes(step.id);
            return (
              <article key={step.id} className="training-step">
                <span className={done ? 'step-index complete' : 'step-index'}>{done ? <Check /> : index + 1}</span>
                <div><h2>{step.title}</h2><p>{step.description}</p></div>
                <button type="button" onClick={() => void toggleStep(step.id)}>{done ? 'Rückgängig' : 'Erledigt'}</button>
              </article>
            );
          })}
        </div>
      )}
      <p className="training-progress">{completed.length} / {ADMIN_TRAINING.length} Schritte abgeschlossen</p>
    </section>
  );
}

function BackupPanel({
  workspaceId,
  workspaceMembers,
  runs,
  statusMessage,
  onCreate,
  onExtract,
  onDownload,
}: {
  workspaceId: string;
  workspaceMembers: Profile[];
  runs: BackupRun[];
  statusMessage: string;
  onCreate: (password: string) => Promise<void>;
  onExtract: (password: string) => Promise<void>;
  onDownload: (run: BackupRun) => Promise<void>;
}) {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Erstellt die Daten.
  const create = async () => {
    if (password.length < 12) {
      setError('Bitte eine Backup-Passphrase mit mindestens 12 Zeichen verwenden.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Die Passphrasen stimmen nicht überein.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onCreate(password);
      setPassword('');
      setConfirmPassword('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Backup fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  const extract = async () => {
    if (password.length < 12) {
      setError('Gib die Passphrase ein, mit der das Backup verschlüsselt wurde.');
      return;
    }
    if (!window.confirm('Das Backup wird entschlüsselt und als unverschlüsselte JSON- und Dateiablage in den gewählten Ordner entpackt. Fortfahren?')) return;
    setBusy(true);
    setError('');
    try {
      await onExtract(password);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Backup konnte nicht entpackt werden.');
    } finally {
      setBusy(false);
    }
  };

  // Erstellt den verschlüsselten Backup-Download oder überträgt die Sicherung.
  const download = async (run: BackupRun) => {
    setBusy(true);
    setError('');
    try {
      await onDownload(run);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Cloud-Backup konnte nicht geladen werden.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="workspace-panel backup-panel">
      <p className="eyebrow">Datensicherung · Gemeinsamer Mandant</p>
      <h1>Backups & Büro-Team</h1>
      <p className="panel-intro">Ein gemeinsamer Bürobestand mit mehreren Admin-Konten. Backups enthalten verschlüsselte Datenbank-JSONs und Originaldateien.</p>

      <section className="team-summary">
        <div className="summary-icon"><Users /></div>
        <div><h2>BüroKlarNie · {workspaceMembers.length} Admin{workspaceMembers.length === 1 ? '' : 's'}</h2>
          <p>Alle gelisteten Teammitglieder nutzen denselben Kunden- und Belegdatenbestand.</p>
          <div className="member-pills">{workspaceMembers.map((member) => <span key={member.id}>{member.full_name || member.email}</span>)}</div>
        </div>
      </section>

      <section className="backup-card">
        <div className="backup-card-title"><LockKeyhole /><div><h2>Verschlüsseltes Backup erstellen</h2><p>AES-256-GCM · PBKDF2-SHA-256 · 310.000 Iterationen</p></div></div>
        <div className="backup-passwords">
          <label>Backup-Passphrase<input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Mindestens 12 Zeichen" /></label>
          <label>Passphrase bestätigen<input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Passphrase erneut eingeben" /></label>
        </div>
        <div className="backup-actions">
          <button type="button" className="primary" disabled={busy || !workspaceId} onClick={() => void create()}>{busy ? <Loader2 className="spin" /> : <HardDrive />} Lokales + Cloud-Backup starten</button>
          <button type="button" disabled={busy || password.length < 12} onClick={() => void extract()}><FolderDown /> Verschlüsseltes Backup entpacken</button>
        </div>
        <p className="security-note">Die Passphrase wird nie gespeichert oder übertragen. Sie wird nur lokal zum Ver- und Entschlüsseln verwendet. Ohne sie ist das Backup nicht wiederherstellbar.</p>
      </section>

      {statusMessage && <div className="status"><Cloud />{statusMessage}</div>}
      {error && <div role="alert" className="panel-error">{error}</div>}
      <section className="backup-history">
        <h2>Backup-Historie</h2>
        {runs.length === 0 ? <p>Noch keine Backups vorhanden.</p> : runs.map((run) => (
          <div className="backup-run" key={run.id}>
            <span className={`run-status ${run.status}`}>{run.status}</span>
            <div className="backup-run-main"><strong>{run.backup_name}</strong><small>{new Date(run.created_at).toLocaleString('de-DE')} · {run.file_count} Dateien · {run.encrypted_size ? `${(run.encrypted_size / 1024 / 1024).toFixed(1)} MB` : 'Größe unbekannt'}</small>
              {run.error_message && <small className="backup-error">{run.error_message}</small>}
            </div>
            {run.checksum && <code title={run.checksum}>SHA-256 {run.checksum.slice(0, 12)}…</code>}
            {run.storage_path && <button type="button" disabled={busy} onClick={() => void download(run)}><Download /> Cloud-Backup laden</button>}
          </div>
        ))}
      </section>
    </div>
  );
}
