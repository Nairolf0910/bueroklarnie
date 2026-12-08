export interface ExtractedInvoiceFields {
  invoice_number?: string;
  document_date?: string;
  vendor_name?: string;
  purpose?: string;
  gross_amount?: number;
  net_amount?: number;
  tax_amount?: number;
  tax_rate?: number;
}

type ExistingInvoiceFields = Partial<Record<keyof ExtractedInvoiceFields, string | number | null>>;

const MONEY_PATTERN = /(?:^|[^\d])(-?(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d{2})(?!\d)(?!\s*%)/g;
const DATE_PATTERN = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})\b|\b(20\d{2})-(\d{2})-(\d{2})\b/;

// Normalisiert einen einzelnen Geldbetrag und erkennt negative Beträge.
function parseAmount(value: string) {
  const normalized = value.replace(/[ .]/g, '').replace(',', '.');
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : null;
}

function amountsIn(line: string) {
  return Array.from(line.matchAll(MONEY_PATTERN), (match) => parseAmount(match[1]))
    .filter((amount): amount is number => amount !== null);
}

function amountForLabel(lines: string[], pattern: RegExp) {
  for (let index = 0; index < lines.length; index += 1) {
    if (!pattern.test(lines[index])) continue;
    pattern.lastIndex = 0;
    const sameLineAmounts = amountsIn(lines[index]);
    if (sameLineAmounts.length) return sameLineAmounts[sameLineAmounts.length - 1];
    const nextLineAmounts = amountsIn(lines[index + 1] || '');
    if (nextLineAmounts.length) return nextLineAmounts[0];
  }
  return null;
}

function textForLabel(lines: string[], pattern: RegExp) {
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(pattern);
    if (!match) continue;
    const valueOnLine = lines[index].slice(match[0].length).replace(/^[\s:#-]+/, '').trim();
    if (valueOnLine) return valueOnLine.slice(0, 120);
    const nextLine = lines[index + 1]?.trim();
    if (nextLine && nextLine.length <= 120) return nextLine;
  }
  return null;
}

function dateForLabel(lines: string[], pattern: RegExp) {
  for (let index = 0; index < lines.length; index += 1) {
    if (!pattern.test(lines[index])) continue;
    pattern.lastIndex = 0;
    const candidate = `${lines[index]} ${lines[index + 1] || ''}`.match(DATE_PATTERN);
    if (!candidate) continue;

    const [, dayText, monthText, yearText, isoYear, isoMonth, isoDay] = candidate;
    const year = Number(isoYear || yearText);
    const month = Number(isoMonth || monthText);
    const day = Number(isoDay || dayText);
    const normalizedYear = year < 100 ? 2000 + year : year;
    const date = new Date(Date.UTC(normalizedYear, month - 1, day));
    if (
      date.getUTCFullYear() === normalizedYear
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day
    ) {
      return date.toISOString().slice(0, 10);
    }
  }
  return null;
}

function roundAmount(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

// Extrahiert Belegdaten wie Betrag, Datum und Rechnungsnummer aus OCR-Text.
export function extractInvoiceFields(text: string): ExtractedInvoiceFields {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const result: ExtractedInvoiceFields = {};

  const invoiceNumber = textForLabel(lines, /^(?:rechnungs(?:nummer|nr\.?)|rechnung\s*#|invoice\s*(?:number|no\.?))\b\s*/i);
  if (invoiceNumber) result.invoice_number = invoiceNumber.split(/\s{2,}|(?=\s(?:rechnungsdatum|datum)\b)/i)[0].trim();

  const documentDate = dateForLabel(
    lines,
    /\b(?:rechnungsdatum|belegdatum|ausstellungsdatum|invoice date|datum)\b/i,
  );
  if (documentDate) result.document_date = documentDate;

  const vendor = textForLabel(
    lines,
    /^(?:lieferant|rechnungsaussteller|aussteller|vendor|rechnung von)\b\s*/i,
  );
  if (vendor) result.vendor_name = vendor;

  const purpose = textForLabel(
    lines,
    /^(?:leistungsbeschreibung|beschreibung|verwendungszweck|artikel|leistung)\b\s*/i,
  );
  if (purpose) result.purpose = purpose;

  const net = amountForLabel(lines, /\b(?:netto(?:betrag|summe)?|summe netto)\b/i);
  const gross = amountForLabel(
    lines,
    /\b(?:brutto(?:betrag|summe)?|summe brutto|rechnungsbetrag|gesamtbetrag|endbetrag|zahlbetrag|zu zahlen|fälliger betrag|total amount)\b/i,
  );
  const tax = amountForLabel(lines, /\b(?:mwst|mwst\.|mehrwertsteuer|umsatzsteuer|ust)\b/i);

  if (net !== null) result.net_amount = net;
  if (gross !== null) result.gross_amount = gross;
  if (tax !== null) result.tax_amount = tax;

  for (const line of lines) {
    if (!/\b(?:mwst|mehrwertsteuer|umsatzsteuer|ust)\b/i.test(line)) continue;
    const rate = line.match(/\b(\d{1,2}(?:[,.]\d{1,2})?)\s*%/);
    if (!rate) continue;
    const parsedRate = Number(rate[1].replace(',', '.'));
    if (Number.isFinite(parsedRate) && parsedRate >= 0 && parsedRate <= 100) {
      result.tax_rate = parsedRate;
      break;
    }
  }

  if (result.net_amount !== undefined && result.gross_amount !== undefined) {
    if (result.tax_amount === undefined) {
      result.tax_amount = roundAmount(result.gross_amount - result.net_amount);
    }
    if (result.tax_rate === undefined && result.net_amount > 0) {
      result.tax_rate = roundAmount((result.tax_amount / result.net_amount) * 100);
    }
  }

  return result;
}

// Füllt fehlende Rechnungsfelder ergänzend aus einem zweiten Text.
export function onlyFillMissingInvoiceFields(
  existing: ExistingInvoiceFields,
  extracted: ExtractedInvoiceFields,
): ExtractedInvoiceFields {
  const patch: ExtractedInvoiceFields = {};
  for (const [key, value] of Object.entries(extracted) as Array<[keyof ExtractedInvoiceFields, string | number]>) {
    const currentValue = existing[key];
    if (currentValue === null || currentValue === undefined || currentValue === '') {
      Object.assign(patch, { [key]: value });
    }
  }
  return patch;
}
