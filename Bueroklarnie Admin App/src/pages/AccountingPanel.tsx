import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import type { AccountingEntry, AccountingImportRun, Profile, UploadedFile } from '../types';
import { supabase } from '../lib/supabase';

type AccountingType = 'einnahme' | 'ausgabe';
type ImportAction = 'update_file' | 'update_entry' | 'create_entry' | 'invalid';
type ImportField =
  | 'entry_type'
  | 'invoice_number'
  | 'source_reference'
  | 'document_date'
  | 'payment_date'
  | 'vendor_name'
  | 'purpose'
  | 'category'
  | 'gross_amount'
  | 'net_amount'
  | 'tax_amount'
  | 'tax_rate'
  | 'account_number'
  | 'contra_account'
  | 'payment_method'
  | 'business_share'
  | 'vat_deductible';

interface ImportValues {
  entry_type?: AccountingType;
  invoice_number?: string;
  source_reference?: string;
  document_date?: string;
  payment_date?: string;
  vendor_name?: string;
  purpose?: string;
  category?: string;
  gross_amount?: number;
  net_amount?: number;
  tax_amount?: number;
  tax_rate?: number;
  account_number?: string;
  contra_account?: string;
  payment_method?: string;
  business_share?: number;
  vat_deductible?: boolean | null;
}

interface ImportPreviewRow {
  line: number;
  appId: string;
  action: ImportAction;
  fields: ImportValues;
  present: ImportField[];
  errors: string[];
  warnings: string[];
}

interface JournalRow {
  appId: string;
  receiptNumber: string;
  sourceReference: string;
  entryType: AccountingType | '';
  documentDate: string;
  paymentDate: string;
  category: string;
  invoiceNumber: string;
  vendorName: string;
  purpose: string;
  grossAmount: number | null;
  netAmount: number | null;
  taxAmount: number | null;
  taxRate: number | null;
  vatDeductible: boolean | null;
  businessShare: number;
  accountNumber: string;
  contraAccount: string;
  paymentMethod: string;
  status: string;
  ocrStatus: string;
  originalPresent: boolean;
  sha256: string;
  source: string;
  cancelled: boolean;
}

const JOURNAL_HEADERS = [
  'App-ID',
  'Belegnummer',
  'Quell-Belegnummer',
  'Buchungsart',
  'Belegdatum',
  'Zahlungsdatum',
  'Kategorie',
  'Rechnungsnummer',
  'Geschäftspartner',
  'Verwendungszweck',
  'Brutto (€)',
  'Netto (€)',
  'Umsatzsteuer (€)',
  'Steuersatz (%)',
  'Vorsteuer abzugsfähig',
  'Geschäftsanteil (%)',
  'GuV-Betrag (€)',
  'Konto',
  'Gegenkonto',
  'Zahlungsart',
  'Prüfstatus',
  'OCR-Status',
  'Original vorhanden',
  'SHA-256',
  'Quelle',
];

const IMPORT_HEADERS: Record<string, string> = {
  appid: 'app_id',
  belegid: 'app_id',
  dateiid: 'app_id',
  belegnummer: 'receipt_number',
  belegnr: 'receipt_number',
  quellbelegnummer: 'source_reference',
  externebelegnummer: 'source_reference',
  buchungsart: 'entry_type',
  einnahmeausgabe: 'entry_type',
  art: 'entry_type',
  belegdatum: 'document_date',
  rechnungsdatum: 'document_date',
  datum: 'document_date',
  zahlungsdatum: 'payment_date',
  kategorie: 'category',
  rechnungsnummer: 'invoice_number',
  rechnungsnr: 'invoice_number',
  geschaeftspartner: 'vendor_name',
  geschaftspartner: 'vendor_name',
  lieferant: 'vendor_name',
  empfaenger: 'vendor_name',
  verwendungszweck: 'purpose',
  zweck: 'purpose',
  beschreibung: 'purpose',
  brutto: 'gross_amount',
  bruttobetrag: 'gross_amount',
  netto: 'net_amount',
  nettobetrag: 'net_amount',
  umsatzsteuer: 'tax_amount',
  mwst: 'tax_amount',
  steuerbetrag: 'tax_amount',
  steuersatz: 'tax_rate',
  vorsteuerabzugsfaehig: 'vat_deductible',
  vorsteuerabzug: 'vat_deductible',
  geschaeftsanteil: 'business_share',
  geschaftsanteil: 'business_share',
  betrieblichanteil: 'business_share',
  konto: 'account_number',
  kontonummer: 'account_number',
  gegenkonto: 'contra_account',
  zahlungsart: 'payment_method',
  zahlungsweg: 'payment_method',
};

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
const MAX_IMPORT_ROWS = 5000;
const FORMULA_MARKER = '__UNSUPPORTED_SPREADSHEET_FORMULA__';

// Normalisiert Überschriften für einen robusten Tabellenimport.
function normalizeHeader(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

// Konvertiert deutsche und internationale Geldwerte in Zahlen.
function parseMoney(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  const isNegative = /^\(.*\)$/.test(trimmed);
  let normalized = trimmed
    .replace(/[()€$£\s]/g, '')
    .replace(/[^\d,.-]/g, '');
  const comma = normalized.lastIndexOf(',');
  const dot = normalized.lastIndexOf('.');

  if (comma >= 0 && dot >= 0) {
    normalized = comma > dot
      ? normalized.replace(/\./g, '').replace(',', '.')
      : normalized.replace(/,/g, '');
  } else if (comma >= 0) {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) throw new Error(`Ungültiger Zahlenwert: ${value}`);
  return isNegative ? -Math.abs(parsed) : parsed;
}

// Erkennt Datumsangaben aus Texten und Excel-Zeitwerten.
function parseDate(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = new Date(`${trimmed}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
      throw new Error(`Ungültiges Datum: ${value}`);
    }
    return trimmed;
  }

  const germanDate = trimmed.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (germanDate) {
    const [, day, month, year] = germanDate;
    const normalized = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
    const parsed = new Date(`${normalized}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== normalized) {
      throw new Error(`Ungültiges Datum: ${value}`);
    }
    return normalized;
  }

  const serial = Number(trimmed);
  if (Number.isFinite(serial) && serial >= 20000 && serial <= 80000) {
    const date = new Date(Date.UTC(1899, 11, 30) + Math.trunc(serial) * 86400000);
    return date.toISOString().slice(0, 10);
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) throw new Error(`Ungültiges Datum: ${value}`);
  return parsed.toISOString().slice(0, 10);
}

// Ordnet Importtext einer Einnahme oder Ausgabe zu.
function parseType(value: string): AccountingType | undefined {
  const normalized = normalizeHeader(value);
  if (['einnahme', 'einnahmen', 'income', 'erlos', 'erloes'].includes(normalized)) return 'einnahme';
  if (['ausgabe', 'ausgaben', 'expense', 'aufwand'].includes(normalized)) return 'ausgabe';
  if (['offen', 'unklassifiziert', ''].includes(normalized)) return undefined;
  if (!value.trim()) return undefined;
  throw new Error(`Buchungsart muss Einnahme oder Ausgabe sein: ${value}`);
}

// Interpretiert Ja-/Nein-Werte aus Importtabellen.
function parseBoolean(value: string): boolean | null | undefined {
  const normalized = normalizeHeader(value);
  if (!normalized) return undefined;
  if (['ja', 'j', 'yes', 'y', 'true', '1', 'abzugsfaehig'].includes(normalized)) return true;
  if (['nein', 'n', 'no', 'false', '0', 'nichtabzugsfaehig'].includes(normalized)) return false;
  if (['unbekannt', 'unklar', 'unknown'].includes(normalized)) return null;
  throw new Error(`Ungültiger Wahrheitswert: ${value}`);
}

// Zerlegt CSV- oder Tabulatortext in Zeilen und Zellen.
function parseCsv(text: string): string[][] {
  const cleanText = text.replace(/^\uFEFF/, '');
  const firstLine = cleanText.split(/\r?\n/, 1)[0] || '';
  const delimiters = [',', ';', '\t'];
  const delimiter = delimiters
    .map((candidate) => {
      let count = 0;
      let quoted = false;
      for (let index = 0; index < firstLine.length; index++) {
        if (firstLine[index] === '"') {
          if (quoted && firstLine[index + 1] === '"') index++;
          else quoted = !quoted;
        } else if (!quoted && firstLine[index] === candidate) {
          count++;
        }
      }
      return { candidate, count };
    })
    .sort((left, right) => right.count - left.count)[0];
  if (!delimiter || delimiter.count === 0) throw new Error('CSV-Kopfzeile hat keine erkennbaren Spaltentrenner.');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < cleanText.length; index++) {
    const character = cleanText[index];
    if (character === '"') {
      if (quoted && cleanText[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && character === delimiter.candidate) {
      row.push(cell);
      cell = '';
    } else if (!quoted && (character === '\n' || character === '\r')) {
      if (character === '\r' && cleanText[index + 1] === '\n') index++;
      row.push(cell);
      if (row.some((item) => item.trim())) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += character;
    }
  }
  if (quoted) throw new Error('CSV-Datei enthält ein nicht geschlossenes Anführungszeichen.');
  row.push(cell);
  if (row.some((item) => item.trim())) rows.push(row);
  return rows;
}

// Ermittelt die Kopfzeile eines Buchungsimports.
function findHeaderRow(matrix: string[][]) {
  for (let index = 0; index < Math.min(matrix.length, 10); index++) {
    const columns = matrix[index].map((header) => IMPORT_HEADERS[normalizeHeader(header)] || '');
    const recognized = columns.filter(Boolean).length;
    if (recognized >= 3 && (columns.includes('document_date') || columns.includes('app_id'))) {
      return { headerIndex: index, columns };
    }
  }
  throw new Error('Keine passende Kopfzeile gefunden. Nutze eine Vorlage mit App-ID, Buchungsart und Belegdatum.');
}

// Wandelt eine Tabellenmatrix in benannte Buchungsdatensätze.
function matrixToRecords(matrix: string[][]) {
  const { headerIndex, columns } = findHeaderRow(matrix);
  return matrix.slice(headerIndex + 1).map((cells, index) => {
    const record: Record<string, string> = {};
    columns.forEach((field, columnIndex) => {
      if (field && record[field] === undefined) record[field] = cells[columnIndex] || '';
    });
    return { line: headerIndex + index + 2, record };
  }).filter(({ record }) => Object.values(record).some((value) => value.trim()));
}

// Liest CSV- oder Excel-Dateien und liefert eine Tabellenmatrix.
async function readWorkbook(file: File) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Importdateien dürfen höchstens 20 MB groß sein.');
  if (file.name.toLowerCase().endsWith('.csv')) {
    return matrixToRecords(parseCsv(await file.text()));
  }
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    throw new Error('Unterstützt werden Excel-Dateien (.xlsx) und CSV-Dateien (.csv).');
  }

  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());

  for (const worksheet of workbook.worksheets) {
    if (worksheet.rowCount > MAX_IMPORT_ROWS + 10) {
      throw new Error(`Tabellenblätter dürfen höchstens ${MAX_IMPORT_ROWS} Datenzeilen enthalten.`);
    }
    const matrix: string[][] = [];
    worksheet.eachRow({ includeEmpty: true }, (row) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (cell, columnNumber) => {
        const value = cell.value;
        if (value && typeof value === 'object' && ('formula' in value || 'sharedFormula' in value)) {
          cells[columnNumber - 1] = FORMULA_MARKER;
        } else if (value instanceof Date) {
          cells[columnNumber - 1] = value.toISOString().slice(0, 10);
        } else {
          cells[columnNumber - 1] = cell.text || '';
        }
      });
      matrix.push(cells);
    });

    try {
      return matrixToRecords(matrix);
    } catch {
      continue;
    }
  }
  throw new Error('In der Excel-Datei wurde kein Tabellenblatt mit passenden Spalten gefunden.');
}

// Validiert und normalisiert Zeilen aus einem Buchungsimport.
function parseImportRows(
  records: Array<{ line: number; record: Record<string, string> }>,
  files: UploadedFile[],
  entries: AccountingEntry[],
): ImportPreviewRow[] {
  const fileById = new Map<string, UploadedFile>(files.map((file) => [file.id, file] as const));
  const entryById = new Map<string, AccountingEntry>(entries.map((entry) => [entry.id, entry] as const));
  const fileByReceipt = new Map<string, UploadedFile>();
  for (const file of files) {
    if (file.receipt_number) fileByReceipt.set(file.receipt_number, file);
  }
  const entryByReceipt = new Map<string, AccountingEntry>(
    entries.map((entry) => [entry.receipt_number, entry] as const),
  );
  const seenTargets = new Set<string>();

  return records.slice(0, MAX_IMPORT_ROWS).map(({ line, record }) => {
    const errors: string[] = [];
    const warnings: string[] = [];
    const present: ImportField[] = [];
    const fields: ImportValues = {};
    let action: ImportAction = 'invalid';
    const appId = (record.app_id || '').trim();
    const importedReceiptNumber = (record.receipt_number || '').trim();
    let file = appId ? fileById.get(appId) : undefined;
    let entry = appId ? entryById.get(appId) : undefined;

    if (!appId && importedReceiptNumber) {
      file = fileByReceipt.get(importedReceiptNumber);
      entry = entryByReceipt.get(importedReceiptNumber);
    }
    if (appId && !file && !entry) {
      errors.push('App-ID gehört nicht zu diesem Kunden oder existiert nicht; Zeile wird nicht als neue Buchung angelegt.');
    } else if (file) {
      action = 'update_file';
    } else if (entry) {
      action = 'update_entry';
    } else {
      action = 'create_entry';
      if (importedReceiptNumber) {
        fields.source_reference = importedReceiptNumber;
      }
    }

    const values: Array<[ImportField, string | undefined]> = [
      ['entry_type', record.entry_type],
      ['invoice_number', record.invoice_number],
      ['source_reference', record.source_reference],
      ['document_date', record.document_date],
      ['payment_date', record.payment_date],
      ['vendor_name', record.vendor_name],
      ['purpose', record.purpose],
      ['category', record.category],
      ['gross_amount', record.gross_amount],
      ['net_amount', record.net_amount],
      ['tax_amount', record.tax_amount],
      ['tax_rate', record.tax_rate],
      ['account_number', record.account_number],
      ['contra_account', record.contra_account],
      ['payment_method', record.payment_method],
      ['business_share', record.business_share],
      ['vat_deductible', record.vat_deductible],
    ];

    for (const [field, raw] of values) {
      const value = (raw || '').trim();
      if (!value) continue;
      if (value === FORMULA_MARKER) {
        errors.push(`Formeln werden nicht importiert (${field}).`);
        continue;
      }
      try {
        switch (field) {
          case 'entry_type':
            fields.entry_type = parseType(value);
            if (action === 'update_entry' && !fields.entry_type) {
              throw new Error('Bei einer externen Buchung kann die Buchungsart nicht geleert werden.');
            }
            break;
          case 'document_date':
          case 'payment_date':
            fields[field] = parseDate(value);
            break;
          case 'gross_amount':
          case 'net_amount':
          case 'tax_amount':
          case 'tax_rate':
          case 'business_share':
            fields[field] = parseMoney(value);
            break;
          case 'vat_deductible':
            fields.vat_deductible = parseBoolean(value);
            break;
          default:
            fields[field] = value;
        }
        present.push(field);
      } catch (reason) {
        errors.push(reason instanceof Error ? reason.message : `Ungültiger Wert für ${field}.`);
      }
    }

    if (file || entry) {
      const targetId = file?.id || entry?.id || '';
      if (seenTargets.has(targetId)) errors.push('Dieser Beleg ist in der Importdatei mehrfach enthalten.');
      seenTargets.add(targetId);
      if (!present.length) errors.push('Keine importierbaren Änderungen in dieser Zeile.');
    }

    if (action === 'create_entry') {
      if (!fields.entry_type) errors.push('Neue Buchungen benötigen die Buchungsart Einnahme oder Ausgabe.');
      if (!fields.document_date) errors.push('Neue Buchungen benötigen ein Belegdatum.');
      if (fields.gross_amount === undefined && fields.net_amount === undefined) {
        errors.push('Neue Buchungen benötigen mindestens einen Brutto- oder Nettobetrag.');
      }
      if (!fields.vendor_name) warnings.push('Geschäftspartner fehlt.');
      if (!fields.purpose) warnings.push('Verwendungszweck fehlt.');
      if (!fields.category) warnings.push('Kategorie fehlt.');
    }

    if (fields.business_share !== undefined && (fields.business_share < 0 || fields.business_share > 100)) {
      errors.push('Der Geschäftsanteil muss zwischen 0 und 100 Prozent liegen.');
    }
    if (fields.tax_rate !== undefined && (fields.tax_rate < 0 || fields.tax_rate > 100)) {
      errors.push('Der Steuersatz muss zwischen 0 und 100 Prozent liegen.');
    }

    return {
      line,
      appId: file?.id || entry?.id || appId,
      action: errors.length ? 'invalid' : action,
      fields,
      present,
      errors,
      warnings,
    };
  });
}

// Ermittelt eine kryptografische Prüfsumme für Importdaten.
function digestBytes(bytes: ArrayBuffer | Uint8Array) {
  const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const stableInput = new Uint8Array(input);
  return crypto.subtle.digest('SHA-256', stableInput.buffer).then((digest) =>
    Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join(''));
}

// Codiert Byte-Daten als Base64 für IPC und Speicherübertragung.
function bytesToBase64(bytes: Uint8Array) {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

// Baut Journalzeilen für den Buchungsbericht auf.
function journalRows(files: UploadedFile[], entries: AccountingEntry[]): JournalRow[] {
  const uploadedRows: JournalRow[] = files.map((file) => ({
    appId: file.id,
    receiptNumber: file.receipt_number || '',
    sourceReference: '',
    entryType: file.accounting_type || '',
    documentDate: file.document_date || '',
    paymentDate: file.payment_date || '',
    category: file.category || '',
    invoiceNumber: file.invoice_number || '',
    vendorName: file.vendor_name || '',
    purpose: file.purpose || file.description || '',
    grossAmount: file.gross_amount ?? null,
    netAmount: file.net_amount ?? null,
    taxAmount: file.tax_amount ?? null,
    taxRate: file.tax_rate ?? null,
    vatDeductible: file.vat_deductible ?? null,
    businessShare: file.business_share ?? 100,
    accountNumber: file.account_number || '',
    contraAccount: file.contra_account || '',
    paymentMethod: file.payment_method || '',
    status: file.document_status || 'offen',
    ocrStatus: file.ocr_status || '',
    originalPresent: true,
    sha256: file.original_sha256 || '',
    source: 'App-Beleg',
    cancelled: file.document_status === 'storniert',
  }));
  const importedRows: JournalRow[] = entries.map((entry) => ({
    appId: entry.id,
    receiptNumber: entry.receipt_number,
    sourceReference: entry.source_reference || '',
    entryType: entry.entry_type,
    documentDate: entry.document_date,
    paymentDate: entry.payment_date || '',
    category: entry.category || '',
    invoiceNumber: entry.invoice_number || '',
    vendorName: entry.vendor_name || '',
    purpose: entry.purpose || '',
    grossAmount: entry.gross_amount,
    netAmount: entry.net_amount,
    taxAmount: entry.tax_amount,
    taxRate: entry.tax_rate,
    vatDeductible: entry.vat_deductible ?? null,
    businessShare: entry.business_share,
    accountNumber: entry.account_number || '',
    contraAccount: entry.contra_account || '',
    paymentMethod: entry.payment_method || '',
    status: 'Extern importiert · Original fehlt',
    ocrStatus: '',
    originalPresent: false,
    sha256: '',
    source: entry.source_file_name,
    cancelled: false,
  }));
  return [...uploadedRows, ...importedRows].sort((left, right) =>
    left.documentDate.localeCompare(right.documentDate)
      || left.receiptNumber.localeCompare(right.receiptNumber, 'de'));
}

// Ermittelt den Jahreswert einer Gewinn- und Verlustzeile.
function pnlAmount(row: JournalRow): number | null {
  if (row.cancelled || !row.entryType) return null;
  if (row.grossAmount === null && row.netAmount === null) return null;

  const net = row.netAmount ?? (
    row.grossAmount !== null && row.taxAmount !== null
      ? row.grossAmount - row.taxAmount
      : row.grossAmount
  );
  if (net === null) return null;
  if (row.entryType === 'einnahme') return net;
  if (row.vatDeductible !== true && row.grossAmount !== null) {
    return row.grossAmount * (row.businessShare / 100);
  }
  return net * (row.businessShare / 100);
}

// Gestaltet Tabellenkopfzellen der exportierten Arbeitsmappe.
function styleHeader(row: { eachCell: (callback: (cell: { font: object; fill: object; alignment: object }) => void) => void }) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF20545E' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
}

// Berechnet Tabellenzeilen und Formatierung für den Excel-Export.
function buildWorkbookRows(rows: JournalRow[]) {
  const journal = rows.map((row) => ({
    'App-ID': row.appId,
    'Belegnummer': row.receiptNumber,
    'Quell-Belegnummer': row.sourceReference,
    'Buchungsart': row.entryType === 'einnahme' ? 'Einnahme' : row.entryType === 'ausgabe' ? 'Ausgabe' : 'Offen',
    'Belegdatum': row.documentDate,
    'Zahlungsdatum': row.paymentDate,
    'Kategorie': row.category,
    'Rechnungsnummer': row.invoiceNumber,
    'Geschäftspartner': row.vendorName,
    'Verwendungszweck': row.purpose,
    'Brutto (€)': row.grossAmount,
    'Netto (€)': row.netAmount,
    'Umsatzsteuer (€)': row.taxAmount,
    'Steuersatz (%)': row.taxRate,
    'Vorsteuer abzugsfähig': row.vatDeductible === null ? 'Unbekannt' : row.vatDeductible ? 'Ja' : 'Nein',
    'Geschäftsanteil (%)': row.businessShare,
    'GuV-Betrag (€)': pnlAmount(row),
    'Konto': row.accountNumber,
    'Gegenkonto': row.contraAccount,
    'Zahlungsart': row.paymentMethod,
    'Prüfstatus': row.status,
    'OCR-Status': row.ocrStatus,
    'Original vorhanden': row.originalPresent ? 'Ja' : 'Nein',
    'SHA-256': row.sha256,
    'Quelle': row.source,
  }));

  const periods = new Map<string, { income: number; expense: number }>();
  for (const row of rows) {
    const amount = pnlAmount(row);
    if (amount === null) continue;
    const period = row.documentDate ? row.documentDate.slice(0, 7) : 'Ohne Belegdatum';
    const totals = periods.get(period) || { income: 0, expense: 0 };
    if (row.entryType === 'einnahme') totals.income += amount;
    else totals.expense += amount;
    periods.set(period, totals);
  }
  const sortedPeriods = [...periods.entries()].sort(([left], [right]) =>
    left === 'Ohne Belegdatum' ? 1 : right === 'Ohne Belegdatum' ? -1 : left.localeCompare(right));
  const pnl = sortedPeriods.map(([period, totals]) => ({
    Zeitraum: period,
    Einnahmen: Number(totals.income.toFixed(2)),
    Aufwendungen: Number(totals.expense.toFixed(2)),
    Ergebnis: Number((totals.income - totals.expense).toFixed(2)),
  }));

  const issues = rows.flatMap((row) => {
    const rowIssues: string[] = [];
    if (!row.entryType && !row.cancelled) rowIssues.push('Buchungsart fehlt; nicht in GuV enthalten.');
    if (!row.documentDate) rowIssues.push('Belegdatum fehlt; Zeitraum unklar.');
    if (row.grossAmount === null && row.netAmount === null) rowIssues.push('Betrag fehlt; nicht in GuV enthalten.');
    if (!row.originalPresent) rowIssues.push('Originaldatei fehlt; externer Import.');
    if (row.originalPresent && !row.sha256) rowIssues.push('Kein SHA-256; Altbestand.');
    if (!row.vendorName) rowIssues.push('Geschäftspartner fehlt.');
    if (!row.purpose) rowIssues.push('Verwendungszweck fehlt.');
    if (row.entryType === 'ausgabe' && row.vatDeductible === null) {
      rowIssues.push('Vorsteuerabzug ungeklärt; GuV rechnet vorsorglich mit Brutto.');
    }
    if (
      row.grossAmount !== null
      && row.netAmount === null
      && row.taxAmount === null
      && (row.entryType === 'einnahme' || (row.entryType === 'ausgabe' && row.vatDeductible === true))
    ) {
      rowIssues.push('Netto- und Steuerbetrag fehlen; Brutto dient als GuV-Näherung.');
    }
    if (row.cancelled) rowIssues.push('Storniert; von der GuV ausgeschlossen.');
    return rowIssues.map((issue) => ({ Belegnummer: row.receiptNumber, App_ID: row.appId, Prüfhinweis: issue }));
  });
  return { journal, pnl, issues };
}

// Erstellt eine Excel-Arbeitsmappe aus Buchungsdaten.
async function makeWorkbook(rows: JournalRow[], customerName: string) {
  const ExcelJS = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'BüroKlarNie Admin App';
  workbook.subject = `Buchungsjournal und GuV für ${customerName}`;
  workbook.title = `Buchungsjournal ${customerName}`;
  workbook.created = new Date();
  const { journal, pnl, issues } = buildWorkbookRows(rows);

  const journalSheet = workbook.addWorksheet('Buchungsjournal');
  journalSheet.columns = JOURNAL_HEADERS.map((header) => ({
    header,
    key: header,
    width: Math.min(34, Math.max(14, header.length + 3)),
  }));
  journalSheet.addRows(journal);
  journalSheet.views = [{ state: 'frozen', ySplit: 1 }];
  journalSheet.autoFilter = { from: 'A1', to: `${journalSheet.getColumn(JOURNAL_HEADERS.length).letter}1` };
  styleHeader(journalSheet.getRow(1));
  [11, 12, 13, 17].forEach((column) => {
    journalSheet.getColumn(column).numFmt = '#,##0.00;[Red]-#,##0.00';
  });

  const pnlSheet = workbook.addWorksheet('GuV');
  pnlSheet.columns = [
    { header: 'Zeitraum', key: 'Zeitraum', width: 22 },
    { header: 'Einnahmen netto (€)', key: 'Einnahmen', width: 24 },
    { header: 'Aufwendungen (€)', key: 'Aufwendungen', width: 24 },
    { header: 'Ergebnis (€)', key: 'Ergebnis', width: 20 },
  ];
  pnlSheet.addRows(pnl);
  pnlSheet.addRow({
    Zeitraum: 'Gesamt',
    Einnahmen: Number(pnl.reduce((total, item) => total + item.Einnahmen, 0).toFixed(2)),
    Aufwendungen: Number(pnl.reduce((total, item) => total + item.Aufwendungen, 0).toFixed(2)),
    Ergebnis: Number(pnl.reduce((total, item) => total + item.Ergebnis, 0).toFixed(2)),
  });
  styleHeader(pnlSheet.getRow(1));
  pnlSheet.views = [{ state: 'frozen', ySplit: 1 }];
  [2, 3, 4].forEach((column) => { pnlSheet.getColumn(column).numFmt = '#,##0.00;[Red]-#,##0.00'; });
  pnlSheet.addRow([]);
  pnlSheet.addRow(['Berechnungsbasis', 'GuV nach Belegdatum; Zahlungen sind separat ausgewiesen.']);
  pnlSheet.addRow(['GuV-Wert', 'Einnahmen netto (Netto, sonst Brutto minus Steuer soweit erfasst).']);
  pnlSheet.addRow(['Aufwendungen', 'Netto bei abzugsfähiger Vorsteuer, sonst Brutto; Geschäftsanteil berücksichtigt.']);
  pnlSheet.addRow(['Hinweis', 'Keine Steuerberatung oder Steuererklärung. Fehlende/unklare Angaben in „Prüfhinweise“ kontrollieren.']);
  pnlSheet.getColumn(2).width = 95;

  const checksSheet = workbook.addWorksheet('Prüfhinweise');
  checksSheet.columns = [
    { header: 'Belegnummer', key: 'Belegnummer', width: 22 },
    { header: 'App-ID', key: 'App_ID', width: 38 },
    { header: 'Prüfhinweis', key: 'Prüfhinweis', width: 64 },
  ];
  checksSheet.addRows(issues);
  styleHeader(checksSheet.getRow(1));
  checksSheet.views = [{ state: 'frozen', ySplit: 1 }];
  checksSheet.autoFilter = { from: 'A1', to: 'C1' };

  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer);
}

// Formatiert einen Eurobetrag für die Anzeige.
function formatAmount(value: number | null | undefined) {
  return value === null || value === undefined
    ? '—'
    : new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(value);
}

export default function AccountingPanel({
  customer,
  adminUserId,
  files,
}: {
  customer: Profile;
  adminUserId: string;
  files: UploadedFile[];
}) {
  const [entries, setEntries] = useState<AccountingEntry[]>([]);
  const [importRuns, setImportRuns] = useState<AccountingImportRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [previewFile, setPreviewFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewRow[]>([]);
  const [sourceHash, setSourceHash] = useState('');
  const requestId = useRef(0);
  const customerFiles = useMemo(() => files.filter((file) => file.user_id === customer.id), [files, customer.id]);
  const rows = useMemo(() => journalRows(customerFiles, entries), [customerFiles, entries]);
  const validPreviewCount = preview.filter((row) => row.action !== 'invalid').length;
  const invalidPreviewCount = preview.length - validPreviewCount;

  const refresh = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    const [entryResult, runResult] = await Promise.all([
      supabase.from('accounting_entries').select('*').eq('user_id', customer.id).order('document_date', { ascending: false }),
      supabase.from('accounting_import_runs').select('*').eq('user_id', customer.id).order('created_at', { ascending: false }).limit(20),
    ]);
    if (currentRequest !== requestId.current) return;
    if (entryResult.error || runResult.error) {
      setError(`Buchhaltungsdaten konnten nicht geladen werden: ${entryResult.error?.message || runResult.error?.message}`);
    } else {
      setEntries((entryResult.data || []) as AccountingEntry[]);
      setImportRuns((runResult.data || []) as AccountingImportRun[]);
      setError('');
    }
    setLoading(false);
  }, [customer.id]);

  useEffect(() => {
    const effectRequestId = requestId.current + 1;
    requestId.current = effectRequestId;
    void refresh();
    const channel = supabase.channel(`accounting-${customer.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'accounting_entries',
        filter: `user_id=eq.${customer.id}`,
      }, () => void refresh())
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'accounting_import_runs',
        filter: `user_id=eq.${customer.id}`,
      }, () => void refresh())
      .subscribe();
    return () => {
      if (requestId.current === effectRequestId) requestId.current++;
      void supabase.removeChannel(channel);
    };
  }, [customer.id, refresh]);

  // Erstellt aus geprüften Buchungen eine Excel-Arbeitsmappe.
  const exportWorkbook = async () => {
    setError('');
    setMessage('');
    setBusy(true);
    const safeCustomerName = (customer.company_name || customer.full_name || 'Kunde')
      .replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `Buchungsjournal_GuV_${safeCustomerName}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    const fileIds = customerFiles.map((file) => file.id);
    const { data: exportRun, error: startError } = await supabase.from('export_runs').insert({
      user_id: customer.id,
      admin_user_id: adminUserId,
      export_type: 'accounting_xlsx',
      status: 'laufend',
      file_name: fileName,
      file_count: rows.length,
      file_ids: fileIds,
      settings: { report: 'GuV nach Belegdatum', includedExternalEntries: entries.length },
    }).select('id').single();

    if (startError || !exportRun) {
      setBusy(false);
      setError(`Excel-Export nicht gestartet: ${startError?.message || 'Protokolleintrag fehlt.'}`);
      return;
    }

    try {
      const bytes = await makeWorkbook(rows, customer.company_name || customer.full_name);
      const checksum = await digestBytes(bytes);
      const result = await window.adminApi.saveFile({ name: fileName, base64: bytesToBase64(bytes) });
      const canceled = result.canceled;
      const { error: completionError } = await supabase.from('export_runs').update({
        status: canceled ? 'abgebrochen' : 'fertig',
        file_path: canceled ? null : result.filePath,
        output_checksum: checksum,
        result_summary: {
          rowCount: rows.length,
          externalRows: entries.length,
          excludedFromPnl: rows.filter((row) => pnlAmount(row) === null).length,
          outputChecksum: checksum,
        },
        completed_at: new Date().toISOString(),
      }).eq('id', exportRun.id);
      if (completionError) {
        setError(`Excel-Datei ${canceled ? 'nicht gespeichert' : 'gespeichert'}, aber der Exportstatus konnte nicht aktualisiert werden: ${completionError.message}`);
        return;
      }

      const { error: eventError } = await supabase.from('export_run_events').insert({
        export_run_id: exportRun.id,
        event_type: canceled ? 'accounting_export_cancelled' : 'accounting_export_completed',
        status: canceled ? 'abgebrochen' : 'fertig',
        message: canceled ? 'Buchhaltungs-Excel wurde abgebrochen.' : `Excel-Export erstellt. SHA-256: ${checksum}`,
        metadata: { rowCount: rows.length, outputChecksum: checksum },
        created_by: adminUserId,
      });
      setMessage(canceled ? 'Excel-Export abgebrochen.' : `Excel-Datei erstellt: ${result.filePath || fileName}`);
      if (eventError) setError(`Export gespeichert, aber das Ereignisprotokoll meldet: ${eventError.message}`);
    } catch (reason) {
      const errorMessage = reason instanceof Error ? reason.message : 'Unbekannter Fehler beim Excel-Export.';
      const { error: failureLogError } = await supabase.from('export_runs').update({
        status: 'fehler',
        error_message: errorMessage,
        completed_at: new Date().toISOString(),
      }).eq('id', exportRun.id);
      setError(failureLogError
        ? `Excel-Export fehlgeschlagen: ${errorMessage}. Der Exportstatus konnte nicht gespeichert werden: ${failureLogError.message}`
        : `Excel-Export fehlgeschlagen: ${errorMessage}`);
    } finally {
      setBusy(false);
    }
  };

  // Prüft und normalisiert ausgewählte CSV- oder Excel-Buchungsdaten.
  const prepareImport = async (file: File | undefined) => {
    setPreview([]);
    setPreviewFile(null);
    setSourceHash('');
    setError('');
    setMessage('');
    if (!file) return;
    setBusy(true);
    try {
      const [records, hash] = await Promise.all([
        readWorkbook(file),
        file.arrayBuffer().then(digestBytes),
      ]);
      if (records.length > MAX_IMPORT_ROWS) {
        throw new Error(`Import enthält mehr als ${MAX_IMPORT_ROWS} Datenzeilen.`);
      }
      const parsed = parseImportRows(records, customerFiles, entries);
      if (!parsed.length) throw new Error('Die Importdatei enthält keine Datenzeilen.');
      setPreviewFile(file);
      setSourceHash(hash);
      setPreview(parsed);
      setMessage(`${parsed.length} Zeilen geprüft. Leere Felder lassen bestehende App-Angaben unverändert.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Datei konnte nicht gelesen werden.');
    } finally {
      setBusy(false);
    }
  };

  // Überträgt validierte Importzeilen in die Kundenbuchhaltung.
  const applyImport = async () => {
    if (!previewFile || !sourceHash || !preview.length) return;
    const readyRows = preview.filter((row) => row.action !== 'invalid');
    if (!readyRows.length) {
      setError('Keine gültigen Zeilen zum Übernehmen.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    const { data: run, error: runError } = await supabase.from('accounting_import_runs').insert({
      user_id: customer.id,
      admin_user_id: adminUserId,
      source_file_name: previewFile.name,
      source_sha256: sourceHash,
      status: 'gestartet',
      rows_total: preview.length,
      rows_rejected: invalidPreviewCount,
    }).select('id').single();

    if (runError || !run) {
      setBusy(false);
      setError(`Import wurde nicht gestartet: ${runError?.message || 'Protokolleintrag fehlt.'}`);
      return;
    }

    let created = 0;
    let updated = 0;
    let rejected = invalidPreviewCount;
    const failures: string[] = preview
      .filter((row) => row.action === 'invalid')
      .map((row) => `Zeile ${row.line}: ${row.errors.join(' ')}`);

    for (const row of readyRows) {
      const patch: Record<string, unknown> = {};
      for (const field of row.present) {
        const value = row.fields[field];
        if (field === 'source_reference' && row.action === 'update_file') continue;
        if (field === 'entry_type') {
          if (row.action === 'update_file') patch.accounting_type = value ?? null;
          else patch.entry_type = value ?? null;
        } else {
          patch[field] = value ?? null;
        }
      }

      let writeError: { message: string } | null = null;
      if (row.action === 'update_file') {
        const result = await supabase.from('uploaded_files').update(patch)
          .eq('id', row.appId).eq('user_id', customer.id);
        writeError = result.error;
      } else if (row.action === 'update_entry') {
        const result = await supabase.from('accounting_entries').update(patch)
          .eq('id', row.appId).eq('user_id', customer.id);
        writeError = result.error;
      } else {
        const result = await supabase.from('accounting_entries').insert({
          user_id: customer.id,
          created_by: adminUserId,
          import_run_id: run.id,
          entry_type: row.fields.entry_type,
          document_date: row.fields.document_date,
          gross_amount: row.fields.gross_amount ?? null,
          net_amount: row.fields.net_amount ?? null,
          tax_amount: row.fields.tax_amount ?? null,
          tax_rate: row.fields.tax_rate ?? null,
          business_share: row.fields.business_share ?? 100,
          vat_deductible: row.fields.vat_deductible ?? null,
          invoice_number: row.fields.invoice_number ?? null,
          source_reference: row.fields.source_reference ?? null,
          payment_date: row.fields.payment_date ?? null,
          vendor_name: row.fields.vendor_name ?? null,
          purpose: row.fields.purpose ?? null,
          category: row.fields.category ?? null,
          account_number: row.fields.account_number ?? null,
          contra_account: row.fields.contra_account ?? null,
          payment_method: row.fields.payment_method ?? null,
          source_file_name: previewFile.name,
        });
        writeError = result.error;
      }

      if (writeError) {
        rejected++;
        failures.push(`Zeile ${row.line}: ${writeError.message}`);
      } else if (row.action === 'create_entry') {
        created++;
      } else {
        updated++;
      }
    }

    const status = rejected === 0 ? 'fertig' : created + updated > 0 ? 'teilweise' : 'fehler';
    const { error: finishError } = await supabase.from('accounting_import_runs').update({
      status,
      rows_created: created,
      rows_updated: updated,
      rows_rejected: rejected,
      result_summary: { failures },
      error_message: failures.length ? failures.join('\n').slice(0, 4000) : null,
      completed_at: new Date().toISOString(),
    }).eq('id', run.id);
    await refresh();
    setBusy(false);
    if (finishError) {
      setError(`Importdaten wurden verarbeitet, aber das Importprotokoll konnte nicht abgeschlossen werden: ${finishError.message}`);
      return;
    }
    setMessage(`Import abgeschlossen: ${created} neue Buchungen, ${updated} aktualisierte Belege, ${rejected} abgewiesene Zeilen.`);
    setPreview([]);
    setPreviewFile(null);
    setSourceHash('');
  };

  // Erstellt eine leere Buchungsvorlage zum Download.
  const createTemplate = async () => {
    setBusy(true);
    setError('');
    try {
      const ExcelJS = await import('exceljs');
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Import');
      sheet.addRow(JOURNAL_HEADERS);
      sheet.addRow([
        '',
        '',
        '',
        'Ausgabe',
        '2026-01-31',
        '',
        'Rechnung',
        'RE-123',
        'Beispiel-Lieferant',
        'Büromaterial',
        119,
        100,
        19,
        19,
        'Ja',
        100,
        '',
        '4930',
        '',
        'Überweisung',
      ]);
      sheet.columns = JOURNAL_HEADERS.map((header) => ({
        header,
        key: header,
        width: Math.min(34, Math.max(14, header.length + 3)),
      }));
      styleHeader(sheet.getRow(1));
      sheet.views = [{ state: 'frozen', ySplit: 1 }];
      const bytes = new Uint8Array(await workbook.xlsx.writeBuffer());
      const result = await window.adminApi.saveFile({
        name: 'Bueroklarnie_Importvorlage.xlsx',
        base64: bytesToBase64(bytes),
      });
      if (!result.canceled) setMessage(`Importvorlage gespeichert: ${result.filePath || ''}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Importvorlage konnte nicht erstellt werden.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="workspace-panel accounting-panel">
      <p className="eyebrow">Buchhaltung · {customer.company_name || customer.full_name}</p>
      <h1>Buchungsjournal & GuV</h1>
      <p className="panel-intro">
        Belege aus der App und externe Tabellenzeilen werden je Kunde zusammengeführt. Importierte Zeilen werden vor der Übernahme geprüft und protokolliert.
      </p>

      <div className="accounting-note">
        GuV nach Belegdatum: Einnahmen netto; Aufwendungen netto bei abzugsfähiger Vorsteuer, sonst brutto. Der Geschäftsanteil wird berücksichtigt. Das ersetzt keine steuerliche Prüfung oder Steuerberatung.
      </div>

      <div className="accounting-actions">
        <button type="button" className="primary" disabled={busy || loading} onClick={() => void exportWorkbook()}>
          {busy ? <Loader2 className="spin" /> : <Download />} Excel mit Belegjournal & GuV erstellen
        </button>
        <button type="button" disabled={busy} onClick={() => void createTemplate()}>
          <FileSpreadsheet /> Importvorlage
        </button>
        <label className="accounting-file-button">
          <Upload /> Excel/CSV prüfen
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void prepareImport(file);
            }}
          />
        </label>
      </div>

      {message && <div className="status">{message}</div>}
      {error && <div className="panel-error" role="alert">{error}</div>}

      {previewFile && (
        <section className="accounting-card import-preview">
          <div className="accounting-card-heading">
            <div><h2>Importvorschau: {previewFile.name}</h2><p>{validPreviewCount} gültige Zeilen · {invalidPreviewCount} abgewiesen</p></div>
            <button type="button" aria-label="Vorschau schließen" onClick={() => { setPreview([]); setPreviewFile(null); setSourceHash(''); }}><X /></button>
          </div>
          <p className="accounting-note">Vorhandene Zeilen werden über App-ID oder Belegnummer zugeordnet. Neue Zeilen werden als externe Buchungen ohne Originaldatei angelegt. Leere Zellen überschreiben keine vorhandenen Werte.</p>
          <div className="accounting-preview-table">
            <table>
              <thead><tr><th>Zeile</th><th>Aktion</th><th>Art / Datum</th><th>Betrag</th><th>Prüfung</th></tr></thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.line} className={row.action === 'invalid' ? 'invalid' : ''}>
                    <td>{row.line}</td>
                    <td>{row.action === 'update_file' ? 'App-Beleg aktualisieren' : row.action === 'update_entry' ? 'Import aktualisieren' : row.action === 'create_entry' ? 'Neue externe Buchung' : 'Nicht übernommen'}</td>
                    <td>{row.fields.entry_type || '—'} · {row.fields.document_date || '—'}</td>
                    <td>{formatAmount(row.fields.gross_amount ?? row.fields.net_amount)}</td>
                    <td>{[...row.errors, ...row.warnings].join(' ') || 'OK'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="accounting-card-actions">
            <button type="button" disabled={busy || validPreviewCount === 0} onClick={() => void applyImport()}>
              {busy ? <Loader2 className="spin" /> : <Check />} Gültige Zeilen übernehmen
            </button>
            <span>SHA-256 der Importdatei: <code>{sourceHash}</code></span>
          </div>
        </section>
      )}

      <section className="accounting-summary">
        <div><strong>{rows.length}</strong><span>Buchungen gesamt</span></div>
        <div><strong>{customerFiles.length}</strong><span>App-Belege</span></div>
        <div><strong>{entries.length}</strong><span>Externe Buchungen</span></div>
        <div><strong>{rows.filter((row) => !row.entryType || pnlAmount(row) === null).length}</strong><span>Vor GuV zu prüfen</span></div>
      </section>

      <section className="accounting-card">
        <h2>Importhistorie</h2>
        {loading ? <Loader2 className="spin" /> : importRuns.length === 0 ? (
          <p>Noch keine Tabellenimporte für diesen Kunden.</p>
        ) : (
          <div className="accounting-import-history">
            {importRuns.map((run) => (
              <article key={run.id}>
                <span className={`run-status ${run.status === 'fertig' ? 'fertig' : run.status === 'fehler' ? 'fehler' : ''}`}>{run.status}</span>
                <div><strong>{run.source_file_name}</strong><small>{new Date(run.created_at).toLocaleString('de-DE')} · SHA-256 {run.source_sha256.slice(0, 12)}…</small></div>
                <span>{run.rows_created} neu · {run.rows_updated} aktualisiert · {run.rows_rejected} abgewiesen</span>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}
