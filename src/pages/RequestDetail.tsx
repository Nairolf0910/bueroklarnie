import { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Clock, CheckCircle, AlertCircle, Loader2, FileText,
  MessageCircle, Send, Upload, Download, Archive, X, PlusCircle,
  History, Paperclip, Info, Pencil, Copy, Save, Eye,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { calculateFileSha256 } from '../lib/fileIntegrity';
import { recognizeInvoiceText, supportsInvoiceOcr } from '../lib/invoiceOcr';
import { FilePreviewModal } from '../components/ui/FilePreviewModal';
import { showToast } from '../components/ui/Toast';
import type { RequestDocumentRequest, ServiceRequest, UploadedFile } from '../types/database';

const MAX_MSG_LENGTH = 1000;

const statusConfig: Record<string, { color: string; bgColor: string; icon: React.ReactNode; label: string; hint: string }> = {
  Eingegangen: { color: 'text-blue-700', bgColor: 'bg-blue-100', icon: <Clock className="w-5 h-5" />, label: 'Eingegangen', hint: 'Ihr Auftrag ist bei uns eingegangen und wird in Kürze bearbeitet.' },
  'In Prüfung': { color: 'text-yellow-700', bgColor: 'bg-yellow-100', icon: <Loader2 className="w-5 h-5 animate-spin" />, label: 'In Prüfung', hint: 'Wir prüfen Ihre Unterlagen sorgfältig. Bei Rückfragen melden wir uns.' },
  Rückfrage: { color: 'text-orange-700', bgColor: 'bg-orange-100', icon: <AlertCircle className="w-5 h-5" />, label: 'Rückfrage', hint: 'Wir benötigen noch weitere Informationen oder Unterlagen von Ihnen. Bitte prüfen Sie die Nachrichten.' },
  Abgeschlossen: { color: 'text-green-700', bgColor: 'bg-green-100', icon: <CheckCircle className="w-5 h-5" />, label: 'Abgeschlossen', hint: 'Ihr Auftrag wurde erfolgreich abgeschlossen. Vielen Dank!' },
};

const statusOrder = ['Eingegangen', 'In Prüfung', 'Rückfrage', 'Abgeschlossen'];

interface RequestMessage {
  id: string;
  sender_user_id?: string;
  sender_role: 'admin' | 'client';
  message: string;
  is_internal: boolean;
  created_at: string;
}

interface RequestEvent {
  id: string;
  event_type: string;
  event_label: string;
  metadata: Record<string, unknown>;
  visible_to_user: boolean;
  created_at: string;
}

interface InlineUploadFile {
  file: File;
  status: 'pending' | 'uploading' | 'success' | 'error';
  progress: number;
  phase?: 'upload' | 'ocr';
  ocrStatus?: 'fertig' | 'fehler';
  category: 'Rechnung' | 'Quittung' | 'Bankauszug' | 'Sonstiges';
  error?: string;
}

interface PreviewState {
  fileName: string;
  fileType: string;
  signedUrl: string;
  file: UploadedFile;
}

export function RequestDetail() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [request, setRequest] = useState<ServiceRequest | null>(null);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [documentRequests, setDocumentRequests] = useState<RequestDocumentRequest[]>([]);
  const [messages, setMessages] = useState<RequestMessage[]>([]);
  const [events, setEvents] = useState<RequestEvent[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [activeTab, setActiveTab] = useState<'messages' | 'events'>('messages');
  const [newMessageAlert, setNewMessageAlert] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [previewLoading, setPreviewLoading] = useState<string | null>(null);

  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<InlineUploadFile[]>([]);
  const [uploadTargetId, setUploadTargetId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadSuccessBanner, setUploadSuccessBanner] = useState<string | null>(null);
  const [documentRequestLoadError, setDocumentRequestLoadError] = useState('');

  const [editMode, setEditMode] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [duplicating, setDuplicating] = useState(false);

  useEffect(() => { if (user && id) loadData(); }, [user, id]);

  useEffect(() => {
    if (!id) return;
    const channel = supabase.channel(`request-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'request_messages', filter: `request_id=eq.${id}` }, (payload) => {
        const msg = payload.new as RequestMessage;
        if (!msg.is_internal) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === msg.id)) return prev;
            setNewMessageAlert(true);
            setTimeout(() => setNewMessageAlert(false), 3000);
            return [...prev, msg];
          });
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_requests', filter: `id=eq.${id}` }, (payload) => {
        setRequest((prev) => prev ? { ...prev, ...payload.new as ServiceRequest } : null);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'request_events', filter: `request_id=eq.${id}` }, (payload) => {
        const ev = payload.new as RequestEvent;
        if (ev.visible_to_user) {
          setEvents((prev) => prev.some((e) => e.id === ev.id) ? prev : [...prev, ev]);
          if (ev.event_type.startsWith('document_')) {
            void supabase
              .from('request_document_requests')
              .select('*')
              .eq('request_id', id)
              .order('created_at', { ascending: false })
              .then(({ data, error }) => {
                if (error) {
                  console.error('Error refreshing requested documents:', error);
                  setDocumentRequestLoadError('Nachforderungen konnten nicht aktualisiert werden. Bitte laden Sie die Seite neu.');
                  return;
                }
                setDocumentRequestLoadError('');
                setDocumentRequests(data || []);
              });
          }
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [id]);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages]);

  // Lädt Auftrag, Dateien, sichtbare Nachrichten, Ereignisse und Nachforderungen.
  const loadData = async () => {
    try {
      const { data: requestData, error: requestError } = await supabase.from('service_requests').select('*').eq('id', id).eq('user_id', user!.id).maybeSingle();
      if (requestError) throw requestError;
      if (!requestData) { navigate('/requests'); return; }
      setRequest(requestData);
      setEditTitle(requestData.title);
      setEditDescription(requestData.description || '');
      const { data: filesData } = await supabase.from('uploaded_files').select('*').eq('request_id', id).order('created_at', { ascending: false });
      setFiles(filesData || []);
      const { data: messagesData } = await supabase.from('request_messages').select('*').eq('request_id', id).eq('is_internal', false).order('created_at', { ascending: true });
      setMessages(messagesData || []);
      const { data: eventsData } = await supabase.from('request_events').select('*').eq('request_id', id).eq('visible_to_user', true).order('created_at', { ascending: true });
      setEvents(eventsData || []);
      const { data: documentRequestsData, error: documentRequestsError } = await supabase
        .from('request_document_requests')
        .select('*')
        .eq('request_id', id)
        .order('created_at', { ascending: false });
      if (documentRequestsError) {
        console.error('Error loading requested documents:', documentRequestsError);
        setDocumentRequestLoadError('Nachforderungen konnten nicht geladen werden. Bitte laden Sie die Seite neu oder kontaktieren Sie uns.');
      } else {
        setDocumentRequestLoadError('');
        setDocumentRequests(documentRequestsData || []);
      }
      setLoading(false);
    } catch (error) { console.error('Error loading data:', error); setLoading(false); }
  };

  // Speichert Titel und Beschreibung des eigenen Auftrags.
  const handleSaveEdit = async () => {
    if (!editTitle.trim()) return;
    setSaving(true); setSaveError(null);
    try {
      const { data, error } = await supabase.from('service_requests').update({ title: editTitle.trim(), description: editDescription.trim() }).eq('id', id).eq('user_id', user!.id).select().single();
      if (error) throw error;
      setRequest(data); setEditMode(false);
      showToast({ message: 'Auftrag gespeichert.', type: 'success' });
    } catch { setSaveError('Speichern fehlgeschlagen.'); } finally { setSaving(false); }
  };

  // Erstellt aus dem Auftrag eine neue Kopie für denselben Benutzer.
  const handleDuplicate = async () => {
    if (!request || duplicating) return;
    setDuplicating(true);
    try {
      const { data, error } = await supabase.from('service_requests').insert({ user_id: user!.id, title: `${request.title} (Kopie)`, description: request.description, priority: request.priority, category: request.category, status: 'Eingegangen' }).select().single();
      if (error) throw error;
      navigate(`/requests/${data.id}`);
    } catch { console.error('Duplicate failed'); } finally { setDuplicating(false); }
  };

  // Öffnet eine Vorschau über eine kurzzeitige signierte URL.
  const handlePreviewFile = async (file: UploadedFile) => {
    setPreviewLoading(file.id);
    try {
      const { data, error } = await supabase.storage.from('documents').createSignedUrl(file.file_path, 900);
      if (error) throw error;
      setPreview({ fileName: file.file_name, fileType: file.file_type || '', signedUrl: data.signedUrl, file });
    } catch { showToast({ message: 'Vorschau konnte nicht geladen werden.', type: 'error' }); }
    finally { setPreviewLoading(null); }
  };

  const addPendingFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    if (uploadTargetId && incoming.length > 1) {
      showToast({ message: 'Für eine Nachforderung bitte jeweils eine Datei hochladen.', type: 'error' });
      return;
    }
    setPendingFiles((prev) => [...prev, ...Array.from(incoming).map((f) => ({ file: f, status: 'pending' as const, progress: 0, category: 'Sonstiges' as const }))]);
    setShowUploadPanel(true);
  };

  // Öffnet den Uploadbereich für genau eine Nachforderung.
  const openDocumentRequestUpload = (documentRequest: RequestDocumentRequest) => {
    if (uploading) return;
    if (pendingFiles.some((file) => file.status === 'pending' || file.status === 'error')) {
      showToast({ message: 'Bitte schließen Sie zuerst den aktuellen Upload ab oder brechen Sie ihn ab.', type: 'warning' });
      return;
    }
    setPendingFiles([]);
    setUploadTargetId(documentRequest.id);
    setShowUploadPanel(true);
  };

  const toggleGeneralUpload = () => {
    if (uploading) return;
    if (uploadTargetId && pendingFiles.some((file) => file.status === 'pending' || file.status === 'error')) {
      showToast({ message: 'Bitte schließen Sie zuerst die Nachreichung ab oder brechen Sie sie ab.', type: 'warning' });
      return;
    }
    setUploadTargetId(null);
    if (pendingFiles.every((file) => file.status === 'success')) setPendingFiles([]);
    setShowUploadPanel((visible) => !visible);
  };

  const updatePending = (index: number, updates: Partial<InlineUploadFile>) => {
    setPendingFiles((prev) => prev.map((f, i) => (i === index ? { ...f, ...updates } : f)));
  };

  // Lädt ausgewählte Dateien hoch, führt OCR aus und ordnet Nachforderungen zu.
  const handleInlineUpload = async () => {
    if (pendingFiles.length === 0) return;
    if (uploadTargetId && pendingFiles.filter((file) => file.status !== 'success').length !== 1) {
      showToast({ message: 'Für eine Nachforderung bitte genau eine Datei auswählen.', type: 'error' });
      return;
    }
    setUploading(true); setUploadSuccessBanner(null);
    let successCount = 0;
    const targetDocumentRequestId = uploadTargetId;
    for (let i = 0; i < pendingFiles.length; i++) {
      const item = pendingFiles[i];
      if (item.status === 'success') { successCount++; continue; }
      updatePending(i, { status: 'uploading', progress: 0 });
      try {
        const ext = item.file.name.split('.').pop();
        const fileName = `${user!.id}/${Date.now()}_${Math.random().toString(36).substring(7)}.${ext}`;
        const originalSha256 = await calculateFileSha256(item.file);
        const { error: storageErr } = await supabase.storage.from('documents').upload(fileName, item.file, { upsert: false });
        if (storageErr) throw storageErr;
        let ocrMetadata: {
          ocr_text?: string;
          ocr_status?: 'fertig' | 'fehler';
          ocr_language?: string;
          ocr_processed_at?: string;
        } = {};
        if (supportsInvoiceOcr(item.file)) {
          updatePending(i, { phase: 'ocr' });
          try {
            ocrMetadata = {
              ocr_text: await recognizeInvoiceText(item.file),
              ocr_status: 'fertig',
              ocr_language: 'deu',
              ocr_processed_at: new Date().toISOString(),
            };
          } catch (ocrError) {
            ocrMetadata = {
              ocr_status: 'fehler',
              ocr_language: 'deu',
              ocr_processed_at: new Date().toISOString(),
            };
            updatePending(i, { ocrStatus: 'fehler' });
            console.error('OCR failed; the original upload will still be saved:', ocrError);
          }
          if (ocrMetadata.ocr_status === 'fertig') updatePending(i, { ocrStatus: 'fertig' });
        }
        const { data: inserted, error: dbErr } = await supabase.from('uploaded_files').insert({ user_id: user!.id, request_id: id, file_name: item.file.name, file_path: fileName, file_type: item.file.type, file_size: item.file.size, category: item.category, original_sha256: originalSha256, ...ocrMetadata }).select().single();
        if (dbErr) throw new Error(`Die Datei wurde gespeichert, aber ihr Datenbankeintrag ist fehlgeschlagen: ${dbErr.message}. Bitte den Support kontaktieren.`);
        setFiles((prev) => [inserted, ...prev]);
        if (targetDocumentRequestId) {
          const { data: updatedRequest, error: linkError } = await supabase
            .from('request_document_requests')
            .update({ status: 'eingereicht', submitted_file_id: inserted.id })
            .eq('id', targetDocumentRequestId)
            .eq('request_id', id)
            .select()
            .single();
          if (linkError) {
            throw new Error(`Die Datei wurde gespeichert, aber der Nachforderung nicht zugeordnet: ${linkError.message}. Bitte kontaktieren Sie uns.`);
          }
          setDocumentRequests((prev) => prev.map((documentRequest) => documentRequest.id === updatedRequest.id ? updatedRequest : documentRequest));
        }
        updatePending(i, { status: 'success', progress: 100 });
        successCount++;
        await supabase.from('request_events').insert({ request_id: id, event_type: 'file_uploaded', event_label: `Datei hochgeladen: ${item.file.name}`, metadata: { file_name: item.file.name, category: item.category }, visible_to_user: true });
      } catch (err) { console.error(err); updatePending(i, { status: 'error', error: err instanceof Error ? err.message : 'Upload fehlgeschlagen' }); }
    }
    setUploading(false);
    if (successCount > 0) {
      setUploadSuccessBanner(`${successCount} Datei${successCount !== 1 ? 'en' : ''} erfolgreich hochgeladen.`);
      showToast({ message: `${successCount} Datei${successCount !== 1 ? 'en' : ''} hochgeladen.`, type: 'success' });
    }
  };

  const clearSuccessFiles = () => {
    setPendingFiles((prev) => prev.filter((f) => f.status !== 'success'));
    if (pendingFiles.every((f) => f.status === 'success')) {
      setShowUploadPanel(false);
      setUploadTargetId(null);
    }
  };

  // Sendet eine öffentliche Kundennachricht zum Auftrag.
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !request || newMessage.length > MAX_MSG_LENGTH) return;
    setSendingMessage(true);
    try {
      const { data, error } = await supabase.from('request_messages').insert({ request_id: request.id, sender_user_id: user!.id, sender_role: 'client', message: newMessage.trim(), is_internal: false }).select().single();
      if (error) throw error;
      setMessages((prev) => [...prev, data]);
      setNewMessage('');
    } catch (error) { console.error('Error sending message:', error); showToast({ message: 'Nachricht konnte nicht gesendet werden.', type: 'error' }); }
    setSendingMessage(false);
  };

  // Öffnet eine kurzzeitige signierte Datei-URL.
  const handleDownloadFile = async (file: UploadedFile) => {
    try {
      const { data, error } = await supabase.storage.from('documents').createSignedUrl(file.file_path, 900);
      if (error) throw error;
      window.open(data.signedUrl, '_blank');
    } catch (error) { console.error('Error downloading file:', error); }
  };

  // Toast-Confirm statt browser confirm()
  const handleArchiveFile = (file: UploadedFile) => {
    showToast({
      message: `„${file.file_name}“ archivieren? Das Original bleibt unverändert erhalten.`,
      type: 'confirm',
      confirmLabel: 'Archivieren',
      cancelLabel: 'Abbrechen',
      onConfirm: async () => {
        try {
          const { error } = await supabase.from('uploaded_files')
            .update({ document_status: 'archiviert' })
            .eq('id', file.id)
            .eq('user_id', user!.id);
          if (error) throw error;
          setFiles((prev) => prev.map((item) => item.id === file.id
            ? { ...item, document_status: 'archiviert' }
            : item));
          showToast({ message: 'Datei archiviert. Das Original wurde nicht verändert.', type: 'success' });
        } catch (error) {
          console.error('Error archiving file:', error);
          showToast({ message: 'Archivieren fehlgeschlagen.', type: 'error' });
        }
      },
    });
  };

  const formatEventTime = (dateString: string) => {
    const date = new Date(dateString);
    const diffMs = Date.now() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    if (diffMins < 1) return 'Gerade eben';
    if (diffMins < 60) return `vor ${diffMins} Min.`;
    if (diffHours < 24) return `vor ${diffHours} Std.`;
    if (diffDays < 7) return `vor ${diffDays} Tag${diffDays > 1 ? 'en' : ''}`;
    return date.toLocaleDateString('de-DE');
  };

  if (loading) {
    return <div className="min-h-screen bg-anthracite-50 flex items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-petrol-600" /></div>;
  }
  if (!request) return null;

  const hasPending = pendingFiles.some((f) => f.status === 'pending' || f.status === 'error');
  const currentStatusHint = statusConfig[request.status]?.hint;
  const canEdit = request.status === 'Eingegangen';
  const msgRemaining = MAX_MSG_LENGTH - newMessage.length;
  const msgNearLimit = msgRemaining <= 100;

  return (
    <div className="min-h-screen bg-anthracite-50 overflow-x-hidden" style={{ paddingTop: 'env(safe-area-inset-top)', paddingBottom: 'env(safe-area-inset-bottom)', paddingLeft: 'env(safe-area-inset-left)', paddingRight: 'env(safe-area-inset-right)' }}>

      {preview && (
        <FilePreviewModal
          fileName={preview.fileName}
          fileType={preview.fileType}
          signedUrl={preview.signedUrl}
          onClose={() => setPreview(null)}
          onDownload={() => handleDownloadFile(preview.file)}
        />
      )}

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <Link to="/requests" className="inline-flex items-center gap-2 text-anthracite-600 hover:text-dark-blue-900 mb-4 transition-colors">
            <ArrowLeft className="w-4 h-4" />Zurück zur Übersicht
          </Link>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              {editMode ? (
                <div className="space-y-3">
                  <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className="w-full text-2xl font-bold text-dark-blue-900 border-b-2 border-petrol-500 bg-transparent focus:outline-none pb-1" autoFocus />
                  <textarea value={editDescription} onChange={(e) => setEditDescription(e.target.value)} rows={3} className="w-full text-sm text-anthracite-600 border border-anthracite-200 rounded-lg p-3 bg-white focus:outline-none focus:ring-2 focus:ring-petrol-500 resize-none" />
                  {saveError && <p className="text-sm text-red-600">{saveError}</p>}
                  <div className="flex gap-2">
                    <button onClick={handleSaveEdit} disabled={saving || !editTitle.trim()} className="inline-flex items-center gap-2 px-4 py-2 bg-petrol-600 text-white text-sm rounded-lg hover:bg-petrol-700 disabled:opacity-50">{saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}Speichern</button>
                    <button onClick={() => { setEditMode(false); setEditTitle(request.title); setEditDescription(request.description || ''); setSaveError(null); }} className="px-4 py-2 text-sm text-anthracite-600 border border-anthracite-200 rounded-lg">Abbrechen</button>
                  </div>
                </div>
              ) : (
                <><h1 className="text-3xl font-bold text-dark-blue-900 break-words">{request.title}</h1><p className="text-anthracite-600 mt-1">Erstellt am {new Date(request.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })}</p></>
              )}
            </div>
            {!editMode && (
              <div className="flex items-center gap-2 flex-shrink-0">
                <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full ${statusConfig[request.status]?.bgColor} ${statusConfig[request.status]?.color}`}>{statusConfig[request.status]?.icon}<span className="font-medium">{statusConfig[request.status]?.label}</span></div>
                {canEdit && <button type="button" onClick={() => setEditMode(true)} aria-label="Auftrag bearbeiten" className="p-2 rounded-lg border border-anthracite-200 bg-white text-anthracite-600 hover:bg-petrol-50 hover:text-petrol-700"><Pencil className="w-4 h-4" /></button>}
                <button type="button" onClick={handleDuplicate} disabled={duplicating} aria-label="Auftrag duplizieren" className="p-2 rounded-lg border border-anthracite-200 bg-white text-anthracite-600 hover:bg-dark-blue-50 disabled:opacity-50">{duplicating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}</button>
              </div>
            )}
          </div>
        </div>

        {currentStatusHint && !editMode && (
          <div className={`mb-6 flex items-start gap-3 px-5 py-4 rounded-xl border ${request.status === 'Rückfrage' ? 'bg-orange-50 border-orange-200 text-orange-800' : request.status === 'Abgeschlossen' ? 'bg-green-50 border-green-200 text-green-800' : 'bg-blue-50 border-blue-200 text-blue-800'}`}>
            <Info className="w-5 h-5 flex-shrink-0 mt-0.5" /><p className="text-sm font-medium">{currentStatusHint}</p>
          </div>
        )}

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6 min-w-0">
            {!editMode && request.description && (
              <div className="bg-white rounded-xl border border-anthracite-200 p-6"><h2 className="text-lg font-semibold text-dark-blue-900 mb-3">Beschreibung</h2><p className="text-anthracite-600 whitespace-pre-wrap break-words">{request.description}</p></div>
            )}

            {(documentRequests.length > 0 || documentRequestLoadError) && (
              <section className="bg-white rounded-xl border border-anthracite-200 p-6">
                <h2 className="text-lg font-semibold text-dark-blue-900 mb-1">Noch benötigte Unterlagen</h2>
                <p className="text-sm text-anthracite-500 mb-4">Hier sehen Sie, was noch fehlt und können es direkt zum Auftrag nachreichen.</p>
                {documentRequestLoadError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{documentRequestLoadError}</p>}
                <div className="divide-y divide-anthracite-100">
                  {documentRequests.map((item) => {
                    const submittedFile = files.find((file) => file.id === item.submitted_file_id);
                    const statusLabel = {
                      offen: 'Bitte einreichen',
                      eingereicht: 'Eingegangen – wird geprüft',
                      akzeptiert: 'Akzeptiert',
                      erneut_einreichen: 'Bitte korrigieren und erneut einreichen',
                    }[item.status];
                    const canSubmit = item.status === 'offen' || item.status === 'erneut_einreichen';
                    return (
                      <div key={item.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <h3 className="font-medium text-dark-blue-900">{item.title}</h3>
                          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                            item.status === 'akzeptiert' ? 'bg-green-100 text-green-700'
                              : item.status === 'erneut_einreichen' ? 'bg-orange-100 text-orange-700'
                                : item.status === 'eingereicht' ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                          }`}>
                            {statusLabel}
                          </span>
                        </div>
                        {item.instructions && <p className="mt-2 text-sm text-anthracite-600 whitespace-pre-wrap">{item.instructions}</p>}
                        {item.due_date && <p className="mt-2 text-xs text-anthracite-500">Bitte bis {new Date(`${item.due_date}T00:00:00`).toLocaleDateString('de-DE')} einreichen.</p>}
                        {item.status === 'erneut_einreichen' && item.review_note && (
                          <p className="mt-2 rounded-lg bg-orange-50 p-3 text-sm text-orange-800">Rückmeldung: {item.review_note}</p>
                        )}
                        {submittedFile && (
                          <p className="mt-2 text-xs text-anthracite-500">Zuletzt eingereicht: {submittedFile.file_name}</p>
                        )}
                        {canSubmit && request.status !== 'Abgeschlossen' && (
                          <button
                            type="button"
                            onClick={() => openDocumentRequestUpload(item)}
                            className="mt-3 inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-3 py-2 text-sm font-medium text-white hover:bg-petrol-700"
                          >
                            <Upload className="h-4 w-4" />
                            {item.status === 'erneut_einreichen' ? 'Korrigierte Unterlage hochladen' : 'Unterlage hochladen'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Files */}
            <div className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
              <div className="p-6 border-b border-anthracite-100 flex justify-between items-center">
                <h2 className="text-lg font-semibold text-dark-blue-900 flex items-center gap-2"><Paperclip className="w-5 h-5" />Dateien ({files.length})</h2>
                {request.status !== 'Abgeschlossen' && (
                  <button onClick={toggleGeneralUpload} disabled={uploading} className="inline-flex items-center gap-2 px-3 py-1.5 bg-petrol-600 text-white text-sm rounded-lg hover:bg-petrol-700 flex-shrink-0 disabled:opacity-50"><PlusCircle className="w-4 h-4" />Datei hochladen</button>
                )}
              </div>
              {uploadSuccessBanner && (
                <div className="flex items-center justify-between gap-3 px-5 py-3 bg-green-50 border-b border-green-200">
                  <div className="flex items-center gap-2 text-green-700 min-w-0"><CheckCircle className="w-4 h-4 flex-shrink-0" /><p className="text-sm font-medium truncate">{uploadSuccessBanner}</p></div>
                  <button type="button" onClick={() => setUploadSuccessBanner(null)} aria-label="Hinweis schließen" className="text-green-600 flex-shrink-0"><X className="w-4 h-4" /></button>
                </div>
              )}
              {showUploadPanel && request.status !== 'Abgeschlossen' && (
                <div className="p-4 border-b border-anthracite-100 bg-petrol-50/40">
                  {uploadTargetId && (
                    <p className="mb-3 text-sm font-medium text-dark-blue-900">
                      Nachreichung: {documentRequests.find((item) => item.id === uploadTargetId)?.title}
                    </p>
                  )}
                  <div onClick={() => fileInputRef.current?.click()} onDragOver={(e) => { e.preventDefault(); setDragOver(true); }} onDragLeave={() => setDragOver(false)} onDrop={(e) => { e.preventDefault(); setDragOver(false); addPendingFiles(e.dataTransfer.files); }} className={`border-2 border-dashed rounded-lg p-6 text-center cursor-pointer mb-4 ${dragOver ? 'border-petrol-500 bg-petrol-100' : 'border-anthracite-300 hover:border-petrol-400 hover:bg-white'}`}>
                    <Upload className="w-8 h-8 text-anthracite-400 mx-auto mb-2" />
                    <p className="text-sm font-medium text-dark-blue-900">Klicken oder Dateien hierher ziehen</p>
                    <p className="text-xs text-anthracite-500 mt-1">PDF, XML-E-Rechnung, JPG, PNG, Word, Excel – max. 50 MB</p>
                    <input ref={fileInputRef} type="file" multiple={!uploadTargetId} accept=".pdf,.xml,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt" className="hidden" onChange={(e) => { addPendingFiles(e.target.files); if (fileInputRef.current) fileInputRef.current.value = ''; }} />
                  </div>
                  {pendingFiles.length > 0 && (
                    <div className="space-y-2 mb-4">
                      {pendingFiles.map((item, idx) => (
                        <div key={idx} className="bg-white border border-anthracite-200 rounded-lg p-3">
                          <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
                            <div className="flex items-center gap-2 min-w-0 overflow-hidden"><FileText className="w-4 h-4 flex-shrink-0" /><span className="text-sm font-medium truncate">{item.file.name}</span><span className="text-xs text-anthracite-400 flex-shrink-0">{(item.file.size / 1024 / 1024).toFixed(1)} MB</span></div>
                            <div className="flex items-center gap-1 flex-shrink-0">
                              {item.status === 'success' && <CheckCircle className="w-4 h-4 text-green-600" />}
                              {item.status === 'error' && <AlertCircle className="w-4 h-4 text-red-500" />}
                              {item.status === 'uploading' && <><Loader2 className="w-4 h-4 animate-spin text-petrol-600" /><span className="text-xs text-petrol-700">{item.phase === 'ocr' ? 'OCR läuft…' : `${item.progress}%`}</span></>}
                              {item.ocrStatus && <span className={`text-xs ${item.ocrStatus === 'fertig' ? 'text-green-700' : 'text-amber-700'}`}>OCR {item.ocrStatus}</span>}
                              {item.status === 'pending' && <button type="button" aria-label={`${item.file.name} entfernen`} onClick={() => setPendingFiles((p) => p.filter((_, i) => i !== idx))}><X className="w-3.5 h-3.5" /></button>}
                            </div>
                          </div>
                          {item.status === 'pending' && (
                            <select value={item.category} onChange={(e) => updatePending(idx, { category: e.target.value as InlineUploadFile['category'] })} className="w-full sm:w-48 px-2 py-1.5 border border-anthracite-200 rounded text-xs">
                              <option>Rechnung</option><option>Quittung</option><option>Bankauszug</option><option>Sonstiges</option>
                            </select>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <button onClick={() => { setShowUploadPanel(false); setPendingFiles([]); setUploadTargetId(null); }} disabled={uploading} className="text-sm text-anthracite-500 disabled:opacity-50">Abbrechen</button>
                    <div className="flex items-center gap-2">
                      {pendingFiles.some((f) => f.status === 'success') && <button onClick={clearSuccessFiles} className="text-xs text-green-600 hover:underline">Erledigte ausblenden</button>}
                      <button onClick={handleInlineUpload} disabled={!hasPending || uploading} className="inline-flex items-center gap-2 px-4 py-2 bg-petrol-600 text-white text-sm rounded-lg disabled:opacity-50">
                        {uploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Hochladen...</> : <><Upload className="w-4 h-4" /> Hochladen</>}
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {files.length === 0 ? (
                <div className="p-8 text-center"><FileText className="w-10 h-10 text-anthracite-300 mx-auto mb-3" /><p className="text-anthracite-700 font-medium mb-1">Noch keine Unterlagen hochgeladen.</p><p className="text-anthracite-500 text-sm mb-4">Bitte laden Sie Ihre Unterlagen hoch.</p>{request.status !== 'Abgeschlossen' && <button onClick={() => setShowUploadPanel(true)} className="inline-flex items-center gap-2 px-4 py-2 border border-petrol-600 text-petrol-600 rounded-lg text-sm"><Upload className="w-4 h-4" />Erste Unterlage hochladen</button>}</div>
              ) : (
                <div className="divide-y divide-anthracite-100">
                  {files.map((file) => (
                    <div key={file.id} className="p-4 flex flex-wrap items-center gap-y-2 hover:bg-anthracite-50">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 bg-anthracite-100 rounded-lg flex items-center justify-center flex-shrink-0"><FileText className="w-5 h-5 text-anthracite-600" /></div>
                        <div className="min-w-0 overflow-hidden">
                          <button onClick={() => handlePreviewFile(file)} className="font-medium text-dark-blue-900 truncate hover:text-petrol-600 hover:underline text-left w-full">{file.file_name}</button>
                          <p className="text-sm text-anthracite-500">{file.category} • {file.document_status}{file.file_size ? ` • ${(file.file_size / 1024).toFixed(1)} KB` : ''}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0 ml-auto">
                        <button type="button" onClick={() => handlePreviewFile(file)} disabled={previewLoading === file.id} className="p-2 hover:bg-petrol-50 rounded-lg text-anthracite-400 hover:text-petrol-600" title="Vorschau" aria-label={`${file.file_name} ansehen`}>
                          {previewLoading === file.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Eye className="w-5 h-5" />}
                        </button>
                        <button type="button" onClick={() => handleDownloadFile(file)} className="p-2 hover:bg-petrol-50 rounded-lg text-anthracite-400 hover:text-petrol-600" title="Herunterladen" aria-label={`${file.file_name} herunterladen`}><Download className="w-5 h-5" /></button>
                        {request.status !== 'Abgeschlossen' && !['archiviert', 'storniert'].includes(file.document_status) && <button type="button" onClick={() => handleArchiveFile(file)} className="p-2 hover:bg-petrol-50 rounded-lg text-anthracite-400 hover:text-petrol-600" title="Archivieren" aria-label={`${file.file_name} archivieren`}><Archive className="w-5 h-5" /></button>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Messages & Events */}
            <div className="bg-white rounded-xl border border-anthracite-200 overflow-hidden">
              <div className="flex border-b border-anthracite-100">
                <button onClick={() => { setActiveTab('messages'); setNewMessageAlert(false); }} className={`flex-1 px-6 py-4 text-sm font-medium flex items-center justify-center gap-2 ${activeTab === 'messages' ? 'text-petrol-700 bg-petrol-50 border-b-2 border-petrol-600' : 'text-anthracite-600 hover:bg-anthracite-50'}`}>
                  <MessageCircle className="w-4 h-4" />Nachrichten ({messages.length})
                  {newMessageAlert && activeTab !== 'messages' && <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
                </button>
                <button onClick={() => setActiveTab('events')} className={`flex-1 px-6 py-4 text-sm font-medium flex items-center justify-center gap-2 ${activeTab === 'events' ? 'text-petrol-700 bg-petrol-50 border-b-2 border-petrol-600' : 'text-anthracite-600 hover:bg-anthracite-50'}`}>
                  <History className="w-4 h-4" />Verlauf ({events.length})
                </button>
              </div>
              {activeTab === 'messages' ? (
                <>
                  <div className="px-5 pt-4 pb-2"><p className="text-xs text-anthracite-500 flex items-center gap-1.5"><Info className="w-3.5 h-3.5 flex-shrink-0" />Diese Nachricht geht direkt ans Büro.</p></div>
                  <div className="divide-y divide-anthracite-100 max-h-80 overflow-y-auto">
                    {messages.length === 0 ? (
                      <div className="p-8 text-center text-anthracite-500"><MessageCircle className="w-8 h-8 mx-auto mb-2 text-anthracite-300" /><p className="font-medium mb-1">Noch keine Nachrichten.</p></div>
                    ) : messages.map((msg) => (
                      <div key={msg.id} className={`p-4 ${msg.sender_role === 'admin' ? 'bg-petrol-50' : 'bg-anthracite-50'}`}>
                        <div className="flex items-center gap-2 mb-2"><span className={`text-sm font-medium ${msg.sender_role === 'admin' ? 'text-petrol-700' : 'text-dark-blue-900'}`}>{msg.sender_role === 'admin' ? 'BüroKlarNie' : 'Sie'}</span><span className="text-xs text-anthracite-400">{new Date(msg.created_at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>
                        <p className="text-anthracite-700 whitespace-pre-wrap break-words">{msg.message}</p>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                  {request.status !== 'Abgeschlossen' && (
                    <form onSubmit={handleSendMessage} className="p-4 border-t border-anthracite-100">
                      <div className="flex gap-2">
                        <div className="flex-1 min-w-0 relative">
                          <input
                            type="text"
                            value={newMessage}
                            onChange={(e) => setNewMessage(e.target.value.slice(0, MAX_MSG_LENGTH))}
                            placeholder="Nachricht schreiben..."
                            className="w-full px-4 py-2 pr-16 border border-anthracite-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-petrol-500"
                          />
                          {/* Zeichen-Counter: erscheint ab 900 Zeichen */}
                          {newMessage.length > 900 && (
                            <span className={`absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium pointer-events-none ${
                              msgNearLimit ? (msgRemaining <= 20 ? 'text-red-600' : 'text-orange-500') : 'text-anthracite-400'
                            }`}>
                              {msgRemaining}
                            </span>
                          )}
                        </div>
                        <button type="submit" disabled={!newMessage.trim() || sendingMessage || newMessage.length > MAX_MSG_LENGTH} aria-label="Nachricht senden" className="px-4 py-2 bg-petrol-600 text-white rounded-lg hover:bg-petrol-700 disabled:opacity-50 flex-shrink-0">{sendingMessage ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}</button>
                      </div>
                    </form>
                  )}
                </>
              ) : (
                <div className="max-h-96 overflow-y-auto">
                  {events.length === 0 ? (
                    <div className="p-8 text-center text-anthracite-500"><History className="w-8 h-8 mx-auto mb-2 text-anthracite-300" />Noch keine Ereignisse.</div>
                  ) : (
                    <div className="divide-y divide-anthracite-100">
                      {events.map((event) => (
                        <div key={event.id} className="p-4 flex items-start gap-3 hover:bg-anthracite-50">
                          <div className="w-8 h-8 bg-petrol-100 rounded-full flex items-center justify-center flex-shrink-0">{event.event_type === 'status_change' ? <Clock className="w-4 h-4 text-petrol-600" /> : <FileText className="w-4 h-4 text-petrol-600" />}</div>
                          <div className="flex-1 min-w-0"><p className="text-sm text-dark-blue-900 break-words">{event.event_label}</p><p className="text-xs text-anthracite-500">{formatEventTime(event.created_at)}</p></div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Sidebar */}
          <div className="space-y-6 min-w-0">
            <div className="bg-white rounded-xl border border-anthracite-200 p-6">
              <h3 className="text-lg font-semibold text-dark-blue-900 mb-5">Bearbeitungsstand</h3>
              <div className="relative">
                <div className="absolute left-4 top-4 bottom-4 w-0.5 bg-anthracite-200" />
                <div className="space-y-6">
                  {statusOrder.map((status, index) => {
                    const isActive = request.status === status;
                    const isPast = statusOrder.indexOf(request.status) > index;
                    const isNext = !isActive && !isPast && statusOrder.indexOf(request.status) === index - 1;
                    return (
                      <div key={status} className="flex items-start gap-4 relative">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 z-10 ring-2 ${isActive ? `${statusConfig[status]?.bgColor} ring-petrol-400` : isPast ? 'bg-green-100 ring-green-300' : 'bg-anthracite-100 ring-anthracite-200'}`}>
                          {isPast ? <CheckCircle className="w-4 h-4 text-green-600" /> : isActive ? statusConfig[status]?.icon : <div className="w-2 h-2 rounded-full bg-anthracite-300" />}
                        </div>
                        <div className="pt-1 min-w-0"><p className={`text-sm font-medium ${isActive ? 'text-dark-blue-900' : isPast ? 'text-green-700' : 'text-anthracite-400'}`}>{status}</p>{isActive && <p className="text-xs text-anthracite-500">Aktueller Status</p>}{isNext && <p className="text-xs text-anthracite-400">Nächster Schritt</p>}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="bg-dark-blue-50 rounded-xl border border-dark-blue-100 p-6">
              <h3 className="font-semibold text-dark-blue-900 mb-3">Details</h3>
              <dl className="space-y-3 text-sm">
                <div><dt className="text-anthracite-500">Priorität</dt><dd className="font-medium text-dark-blue-900">{request.priority}</dd></div>
                {request.category && <div><dt className="text-anthracite-500">Kategorie</dt><dd className="font-medium text-dark-blue-900">{request.category}</dd></div>}
                <div><dt className="text-anthracite-500">Erstellt</dt><dd className="font-medium text-dark-blue-900">{new Date(request.created_at).toLocaleDateString('de-DE')}</dd></div>
              </dl>
            </div>
            <button onClick={handleDuplicate} disabled={duplicating} className="w-full flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-anthracite-300 rounded-xl text-anthracite-600 hover:border-petrol-400 hover:text-petrol-700 hover:bg-petrol-50 text-sm font-medium disabled:opacity-50">
              {duplicating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}Ähnlichen Auftrag erstellen
            </button>
            <div className="bg-anthracite-100 rounded-lg p-4"><p className="text-xs text-anthracite-600 leading-relaxed"><strong>Hinweis:</strong> BüroKlarNie bietet keine steuerliche Beratung.</p></div>
          </div>
        </div>
      </div>
    </div>
  );
}
