import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import type { CustomerDelivery, Profile, UploadedFile } from '../../types/database';

const categories = ['Rechnung', 'Quittung', 'Bankauszug', 'Bewirtung', 'Reisekosten', 'Sonstiges'];
const MAX_FILES_PER_DELIVERY = 100;

// Bereitet Text für die sichere Darstellung in einem PDF vor.
function safePdfText(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/€/g, 'EUR')
    .replace(/[^\x20-\x7E]/g, '?');
}

// Bereinigt Dateinamen für PDF- und Download-Ausgaben.
function safeFileName(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100) || 'Kunde';
}

// Berechnet die SHA-256-Prüfsumme von PDF-Dokumentdaten.
async function checksumSha256(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// Zeichnet eine Seite des Kunden-Belegregisters ins PDF.
function createRegisterPage(
  output: PDFDocument,
  files: UploadedFile[],
  customer: Profile,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
  bold: Awaited<ReturnType<PDFDocument['embedFont']>>,
) {
  let page = output.addPage([595, 842]);
  const drawHeader = (continued: boolean) => {
    page.drawText(continued ? 'BELEGREGISTER - FORTSETZUNG' : 'BUEROKLARNIE - GEORDNETE BELEGAKTE', {
      x: 48, y: 792, size: continued ? 12 : 17, font: bold, color: rgb(0.08, 0.25, 0.33),
    });
    if (!continued) {
      page.drawText(`Kunde: ${safePdfText(customer.full_name || customer.email)}`, { x: 48, y: 758, size: 10, font });
      page.drawText(`Firma: ${safePdfText(customer.company_name || '-')}`, { x: 48, y: 740, size: 10, font });
      page.drawText(`Erstellt: ${new Date().toLocaleDateString('de-DE')}`, { x: 48, y: 722, size: 10, font });
    }
    page.drawText('Nr.  Datum         Kategorie       Zweck / Bezeichnung', { x: 48, y: continued ? 760 : 688, size: 9, font: bold });
  };

  drawHeader(false);
  let y = 670;
  for (let index = 0; index < files.length; index++) {
    if (y < 55) {
      page = output.addPage([595, 842]);
      drawHeader(true);
      y = 738;
    }
    const file = files[index];
    const date = file.document_date || file.created_at;
    const formattedDate = new Date(date).toLocaleDateString('de-DE');
    const purpose = file.purpose || file.description || file.vendor_name || file.file_name;
    const line = `${String(index + 1).padStart(3, '0')}  ${formattedDate.padEnd(12)} ${safePdfText(file.category || 'Sonstiges').slice(0, 13).padEnd(14)} ${safePdfText(purpose).slice(0, 56)}`;
    page.drawText(line, { x: 48, y, size: 8, font });
    y -= 16;
    page.drawText(`     Datei: ${safePdfText(file.file_name).slice(0, 95)}`, { x: 48, y, size: 7, font, color: rgb(0.32, 0.38, 0.45) });
    y -= 17;
  }
}

export function AdminBelegakten() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [customerId, setCustomerId] = useState(searchParams.get('customer') || '');
  const [customers, setCustomers] = useState<Profile[]>([]);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [deliveries, setDeliveries] = useState<CustomerDelivery[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [category, setCategory] = useState('Alle');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const loadSequence = useRef(0);

  useEffect(() => {
    let active = true;
    const loadCustomers = async () => {
      setLoading(true);
      try {
        const { data, error: loadError } = await supabase
          .from('profiles')
          .select('*')
          .in('role', ['client', 'user'])
          .order('full_name');
        if (!active) return;
        if (loadError) setError(`Kunden konnten nicht geladen werden: ${loadError.message}`);
        else setCustomers((data || []) as Profile[]);
      } catch (loadError) {
        if (active) setError(`Kunden konnten nicht geladen werden: ${loadError instanceof Error ? loadError.message : 'Unbekannter Fehler'}`);
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadCustomers();
    return () => { active = false; };
  }, []);

  const loadCustomerFiles = async (id: string, showSpinner = true) => {
    const requestId = ++loadSequence.current;
    if (showSpinner) setRefreshing(true);
    setError('');
    try {
      const [filesResult, deliveriesResult] = await Promise.all([
        supabase.from('uploaded_files').select('*').eq('user_id', id).order('document_date', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }),
        supabase.from('customer_deliveries').select('*').eq('user_id', id).order('created_at', { ascending: false }),
      ]);
      if (requestId !== loadSequence.current) return;
      if (filesResult.error) setError(`Belege konnten nicht geladen werden: ${filesResult.error.message}`);
      else {
        setFiles((filesResult.data || []) as UploadedFile[]);
        setSelectedIds((filesResult.data || []).map((file) => file.id));
      }
      if (deliveriesResult.error) setError((current) => current || `Bereitstellungen konnten nicht geladen werden: ${deliveriesResult.error.message}`);
      else setDeliveries((deliveriesResult.data || []) as CustomerDelivery[]);
    } catch (loadError) {
      if (requestId === loadSequence.current) {
        setError(loadError instanceof Error ? loadError.message : 'Kundendaten konnten nicht geladen werden.');
      }
    } finally {
      if (requestId === loadSequence.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadSequence.current += 1;
    setFiles([]);
    setDeliveries([]);
    setSelectedIds([]);
    if (customerId) void loadCustomerFiles(customerId);
    else {
      setRefreshing(false);
    }
  }, [customerId]);

  useEffect(() => {
    if (!customerId) return;
    const channel = supabase.channel(`customer-deliveries-admin-${customerId}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'customer_deliveries',
        filter: `user_id=eq.${customerId}`,
      }, () => void loadCustomerFiles(customerId, false))
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'uploaded_files',
        filter: `user_id=eq.${customerId}`,
      }, () => void loadCustomerFiles(customerId, false))
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [customerId]);

  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const visibleFiles = useMemo(
    () => category === 'Alle' ? files : files.filter((file) => file.category === category),
    [files, category],
  );
  const selectedFiles = useMemo(
    () => selectedIds.map((id) => files.find((file) => file.id === id)).filter((file): file is UploadedFile => Boolean(file)),
    [selectedIds, files],
  );
  const tooManyFiles = selectedFiles.length > MAX_FILES_PER_DELIVERY;

  const toggleFile = (fileId: string) => {
    setSelectedIds((current) => current.includes(fileId)
      ? current.filter((id) => id !== fileId)
      : [...current, fileId]);
  };

  const moveFile = (fileId: string, direction: -1 | 1) => {
    setSelectedIds((current) => {
      const index = current.indexOf(fileId);
      const nextIndex = index + direction;
      if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return current;
      const next = [...current];
      [next[index], next[nextIndex]] = [next[nextIndex], next[index]];
      return next;
    });
  };

  const downloadDelivery = async (delivery: CustomerDelivery) => {
    const preview = window.open('about:blank', '_blank');
    if (!preview) {
      setError('Der PDF-Tab wurde vom Browser blockiert. Bitte erlauben Sie Pop-ups für diese Website.');
      return;
    }
    preview.opener = null;
    try {
      const { data, error: downloadError } = await supabase.storage
        .from('customer-exports')
        .createSignedUrl(delivery.storage_path, 900);
      if (downloadError) throw downloadError;
      preview.location.replace(data.signedUrl);
      setError('');
    } catch (downloadError) {
      preview.close();
      setError(`PDF konnte nicht geladen werden: ${downloadError instanceof Error ? downloadError.message : 'Unbekannter Fehler'}`);
    }
  };

  const createCustomerPdf = async () => {
    if (!selectedCustomer || !user?.id || selectedFiles.length === 0) return;
    if (tooManyFiles) {
      setError(`Eine PDF-Akte darf höchstens ${MAX_FILES_PER_DELIVERY} Belege enthalten. Bitte reduzieren Sie die Auswahl.`);
      return;
    }
    setCreating(true);
    setError('');
    setMessage('PDF-Export wird protokolliert …');

    let exportRunId: string | null = null;
    let storagePath: string | null = null;
    try {
      const datePart = new Date().toISOString().slice(0, 10);
      const fileName = `Geordnete_Belegakte_${safeFileName(selectedCustomer.company_name || selectedCustomer.full_name)}_${datePart}.pdf`;
      const { data: run, error: runError } = await supabase
        .from('export_runs')
        .insert({
          user_id: selectedCustomer.id,
          admin_user_id: user.id,
          export_type: 'pdf',
          status: 'laufend',
          file_name: fileName,
          file_count: selectedFiles.length,
          file_ids: selectedFiles.map((file) => file.id),
          settings: { category, exportOrder: selectedIds },
        })
        .select('id')
        .single();
      if (runError || !run) throw new Error(`Export konnte nicht protokolliert werden: ${runError?.message || 'Keine Export-ID erhalten.'}`);
      exportRunId = run.id;

      const output = await PDFDocument.create();
      const font = await output.embedFont(StandardFonts.Helvetica);
      const bold = await output.embedFont(StandardFonts.HelveticaBold);
      createRegisterPage(output, selectedFiles, selectedCustomer, font, bold);

      const omitted: string[] = [];
      for (let index = 0; index < selectedFiles.length; index++) {
        const file = selectedFiles[index];
        setMessage(`Verarbeite Beleg ${index + 1} von ${selectedFiles.length}: ${file.file_name}`);
        const { data: signed, error: signedError } = await supabase.storage
          .from('documents')
          .createSignedUrl(file.file_path, 900);
        if (signedError) {
          omitted.push(`${file.file_name} (Download nicht möglich)`);
          continue;
        }

        try {
          const response = await fetch(signed.signedUrl);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const bytes = new Uint8Array(await response.arrayBuffer());
          const mime = file.file_type || response.headers.get('content-type') || '';
          const lowerName = file.file_name.toLowerCase();
          if (mime.includes('pdf') || lowerName.endsWith('.pdf')) {
            const source = await PDFDocument.load(bytes);
            const copiedPages = await output.copyPages(source, source.getPageIndices());
            copiedPages.forEach((page) => output.addPage(page));
          } else if (mime.includes('jpeg') || mime.includes('jpg') || /\.(jpe?g)$/i.test(lowerName)) {
            const image = await output.embedJpg(bytes);
            const page = output.addPage([595, 842]);
            const scale = Math.min(500 / image.width, 740 / image.height);
            page.drawImage(image, {
              x: (595 - image.width * scale) / 2,
              y: (842 - image.height * scale) / 2,
              width: image.width * scale,
              height: image.height * scale,
            });
          } else if (mime.includes('png') || lowerName.endsWith('.png')) {
            const image = await output.embedPng(bytes);
            const page = output.addPage([595, 842]);
            const scale = Math.min(500 / image.width, 740 / image.height);
            page.drawImage(image, {
              x: (595 - image.width * scale) / 2,
              y: (842 - image.height * scale) / 2,
              width: image.width * scale,
              height: image.height * scale,
            });
          } else {
            omitted.push(`${file.file_name} (Dateiformat nicht in PDF einbettbar)`);
          }
        } catch (fileError) {
          omitted.push(`${file.file_name} (${fileError instanceof Error ? fileError.message : 'Verarbeitung fehlgeschlagen'})`);
        }
      }

      if (omitted.length) {
        let notice = output.addPage([595, 842]);
        const drawNoticeHeader = (continued: boolean) => {
          notice.drawText(
            continued ? 'NICHT EINGEBUNDENE DATEIEN - FORTSETZUNG' : 'NICHT IN DIE PDF-AKTE EINBEZOGEN',
            { x: 48, y: 792, size: continued ? 12 : 14, font: bold },
          );
          if (!continued) {
            notice.drawText('Diese Dateien sind im Original weiterhin im Kundenkonto vorhanden:', { x: 48, y: 770, size: 9, font });
          }
        };
        drawNoticeHeader(false);
        let y = 742;
        for (let index = 0; index < omitted.length; index++) {
          if (y < 50) {
            notice = output.addPage([595, 842]);
            drawNoticeHeader(true);
            y = 760;
          }
          notice.drawText(`- ${safePdfText(omitted[index]).slice(0, 100)}`, { x: 48, y, size: 8, font });
          y -= 16;
        }
      }

      const bytes = await output.save();
      const digest = await checksumSha256(bytes);
      const deliveryId = crypto.randomUUID();
      storagePath = `${selectedCustomer.id}/${deliveryId}/${fileName}`;
      setMessage('PDF wird sicher im Kundenkonto bereitgestellt …');
      const { error: uploadError } = await supabase.storage
        .from('customer-exports')
        .upload(storagePath, bytes, { contentType: 'application/pdf', upsert: false });
      if (uploadError) throw new Error(`PDF konnte nicht hochgeladen werden: ${uploadError.message}`);

      const { error: deliveryError } = await supabase.from('customer_deliveries').insert({
        id: deliveryId,
        user_id: selectedCustomer.id,
        export_run_id: exportRunId,
        file_name: fileName,
        storage_path: storagePath,
        file_size: bytes.byteLength,
        checksum_sha256: digest,
        file_count: selectedFiles.length,
        created_by: user.id,
      });
      if (deliveryError) {
        await supabase.storage.from('customer-exports').remove([storagePath]);
        storagePath = null;
        throw new Error(`PDF wurde hochgeladen, aber nicht veröffentlicht: ${deliveryError.message}`);
      }

      const { error: runUpdateError } = await supabase.from('export_runs').update({
        status: 'fertig',
        file_path: storagePath,
        output_checksum: digest,
        result_summary: {
          customerDeliveryId: deliveryId,
          fileCount: selectedFiles.length,
          omittedFiles: omitted,
        },
        completed_at: new Date().toISOString(),
      }).eq('id', exportRunId);
      if (runUpdateError) {
        setMessage(`PDF ist im Kundenkonto verfügbar, aber das Exportprotokoll konnte nicht aktualisiert werden: ${runUpdateError.message}`);
      } else {
        setMessage(`PDF wurde für ${selectedCustomer.full_name} bereitgestellt.${omitted.length ? ` ${omitted.length} Datei(en) stehen im PDF als nicht eingebunden.` : ''}`);
      }

      const { error: eventError } = await supabase.from('export_run_events').insert({
        export_run_id: exportRunId,
        event_type: 'customer_delivery_published',
        status: 'fertig',
        message: 'Geordnete PDF-Akte im Kundenkonto bereitgestellt.',
        metadata: { deliveryId, checksum: digest, omittedFiles: omitted },
        created_by: user.id,
      });
      if (eventError) setMessage((current) => `${current} Exportereignis konnte nicht protokolliert werden: ${eventError.message}`);

      await loadCustomerFiles(selectedCustomer.id, false);
    } catch (exportError) {
      const reason = exportError instanceof Error ? exportError.message : 'Unbekannter Fehler.';
      if (storagePath) await supabase.storage.from('customer-exports').remove([storagePath]);
      if (exportRunId) {
        const { error: updateError } = await supabase.from('export_runs').update({
          status: 'fehler',
          error_message: reason,
          completed_at: new Date().toISOString(),
        }).eq('id', exportRunId);
        setError(updateError ? `${reason} Exportfehler konnte zudem nicht protokolliert werden: ${updateError.message}` : reason);
      } else {
        setError(reason);
      }
      setMessage('');
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-petrol-600" /></div>;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <h1 className="text-2xl font-bold text-dark-blue-900">Belegakten & Kunden-PDFs</h1>
          <p className="mt-1 text-sm text-anthracite-600">
            Belege aus dem gemeinsamen Supabase-Bestand ordnen und die fertige Akte direkt im Kunden-Dashboard bereitstellen.
          </p>
        </div>
        <a
          href={selectedCustomer ? `/app-install.html?customer=${selectedCustomer.id}` : '/app-install.html'}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-petrol-200 bg-white px-4 py-2 text-sm font-medium text-petrol-700 hover:bg-petrol-50"
        >
          <ExternalLink className="h-4 w-4" />
          App öffnen / installieren
        </a>
        {selectedCustomer && (
          <a
            href={`/admin-app/?customer=${selectedCustomer.id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-petrol-200 bg-white px-4 py-2 text-sm font-medium text-petrol-700 hover:bg-petrol-50"
          >
            <ExternalLink className="h-4 w-4" />
            Im Browser öffnen
          </a>
        )}
      </header>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {message && <p role="status" className="rounded-lg border border-petrol-200 bg-petrol-50 px-4 py-3 text-sm text-petrol-900">{message}</p>}

      <section className="grid gap-4 rounded-xl border border-anthracite-200 bg-white p-5 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-anthracite-700">Kunde auswählen</span>
          <select
            value={customerId}
            onChange={(event) => setCustomerId(event.target.value)}
            className="w-full rounded-lg border border-anthracite-300 px-3 py-2 text-sm"
          >
            <option value="">Kunde auswählen …</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>{customer.full_name} · {customer.company_name || customer.email}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-anthracite-700">Kategorie</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="w-full rounded-lg border border-anthracite-300 px-3 py-2 text-sm"
          >
            <option>Alle</option>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <button
          type="button"
          onClick={() => customerId && void loadCustomerFiles(customerId)}
          disabled={!customerId || refreshing}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-anthracite-300 px-4 py-2 text-sm font-medium text-anthracite-700 hover:bg-anthracite-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Aktualisieren
        </button>
      </section>

      {selectedCustomer && (
        <>
          <section className="overflow-hidden rounded-xl border border-anthracite-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-anthracite-100 p-4">
              <div>
                <h2 className="font-semibold text-dark-blue-900">{selectedCustomer.full_name} · {visibleFiles.length} Belege</h2>
                <p className={`text-sm ${tooManyFiles ? 'text-red-700' : 'text-anthracite-500'}`}>
                  {selectedIds.length} für die Akte ausgewählt · maximal {MAX_FILES_PER_DELIVERY}
                </p>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setSelectedIds(visibleFiles.map((file) => file.id))} className="text-sm text-petrol-700 hover:underline">
                  Sichtbare auswählen
                </button>
                <button type="button" onClick={() => setSelectedIds([])} className="text-sm text-anthracite-600 hover:underline">
                  Auswahl leeren
                </button>
              </div>
            </div>
            <div className="divide-y divide-anthracite-100">
              {visibleFiles.length === 0 ? (
                <p className="p-8 text-center text-sm text-anthracite-500">Für diesen Kunden sind keine Belege vorhanden.</p>
              ) : visibleFiles.map((file) => {
                const index = selectedIds.indexOf(file.id);
                return (
                  <div key={file.id} className="flex items-center gap-3 p-4">
                    <input
                      type="checkbox"
                      checked={index >= 0}
                      onChange={() => toggleFile(file.id)}
                      aria-label={`${file.file_name} in PDF aufnehmen`}
                      className="h-4 w-4 accent-petrol-600"
                    />
                    <FileText className="h-5 w-5 shrink-0 text-anthracite-400" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-dark-blue-900">{file.file_name}</p>
                      <p className="truncate text-xs text-anthracite-500">
                        {file.document_date || new Date(file.created_at).toLocaleDateString('de-DE')}
                        {' · '}{file.category || 'Sonstiges'}
                        {' · '}{file.purpose || file.description || file.vendor_name || 'Ohne Verwendungszweck'}
                      </p>
                    </div>
                    <span className="hidden text-xs text-anthracite-500 sm:inline">{file.document_status}</span>
                    <button
                      type="button"
                      disabled={index <= 0}
                      onClick={() => moveFile(file.id, -1)}
                      aria-label={`${file.file_name} nach oben verschieben`}
                      className="rounded p-1 text-anthracite-500 hover:bg-anthracite-100 disabled:opacity-30"
                    ><ArrowUp className="h-4 w-4" /></button>
                    <button
                      type="button"
                      disabled={index < 0 || index >= selectedIds.length - 1}
                      onClick={() => moveFile(file.id, 1)}
                      aria-label={`${file.file_name} nach unten verschieben`}
                      className="rounded p-1 text-anthracite-500 hover:bg-anthracite-100 disabled:opacity-30"
                    ><ArrowDown className="h-4 w-4" /></button>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-anthracite-100 p-4">
              <p className="text-sm text-anthracite-600">Die PDF wird im privaten Kundenkonto bereitgestellt.</p>
              <button
                type="button"
                onClick={() => void createCustomerPdf()}
                disabled={creating || selectedFiles.length === 0 || tooManyFiles}
                className="inline-flex items-center gap-2 rounded-lg bg-petrol-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-petrol-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackageCheck className="h-4 w-4" />}
                {creating ? 'PDF wird erstellt …' : 'PDF erstellen & Kunden bereitstellen'}
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-xl border border-anthracite-200 bg-white">
            <div className="border-b border-anthracite-100 p-4">
              <h2 className="font-semibold text-dark-blue-900">Bereits bereitgestellt ({deliveries.length})</h2>
            </div>
            {deliveries.length === 0 ? (
              <p className="p-5 text-sm text-anthracite-500">Noch keine PDF-Akten im Kundenkonto.</p>
            ) : (
              <div className="divide-y divide-anthracite-100">
                {deliveries.map((delivery) => (
                  <div key={delivery.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-medium text-dark-blue-900">{delivery.file_name}</p>
                      <p className="text-xs text-anthracite-500">
                        {new Date(delivery.created_at).toLocaleString('de-DE')} · {delivery.file_count} Belege · {(delivery.file_size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void downloadDelivery(delivery)}
                      className="inline-flex items-center gap-2 rounded-lg border border-anthracite-300 px-3 py-2 text-sm text-anthracite-700 hover:bg-anthracite-50"
                    >
                      <Download className="h-4 w-4" /> PDF öffnen
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex flex-wrap gap-4 text-sm">
            <Link to={`/admin/kunden/${selectedCustomer.id}`} className="text-petrol-700 hover:underline">Kundenakte öffnen</Link>
            <Link to="/admin/dateien" className="text-petrol-700 hover:underline">Dateiverwaltung</Link>
          </div>
        </>
      )}
    </div>
  );
}
