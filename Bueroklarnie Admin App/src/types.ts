export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  company_name?: string;
  street?: string;
  postal_code?: string;
  city?: string;
  role: 'admin' | 'client' | 'user';
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface UploadedFile {
  id: string;
  request_id?: string;
  user_id: string;
  file_name: string;
  file_path: string;
  file_type?: string;
  file_size?: number;
  category: string;
  description?: string;
  is_verified?: boolean;
  verified_at?: string;
  tags?: string[];
  invoice_number?: string;
  document_date?: string;
  gross_amount?: number;
  net_amount?: number;
  tax_amount?: number;
  tax_rate?: number;
  vendor_name?: string;
  payment_date?: string;
  payment_method?: string;
  purpose?: string;
  account_number?: string;
  contra_account?: string;
  receipt_number?: string;
  accounting_type?: 'einnahme' | 'ausgabe' | null;
  business_share?: number;
  vat_deductible?: boolean | null;
  private_share?: number;
  document_status: 'offen' | 'geprueft' | 'beanstandet' | 'uebernommen' | 'archiviert' | 'storniert';
  original_sha256?: string | null;
  reviewed_by?: string;
  review_notes?: string;
  ocr_text?: string;
  ocr_status?: 'offen' | 'laufend' | 'fertig' | 'fehler';
  ocr_language?: string;
  ocr_processed_at?: string;
  e_invoice_status?: 'offen' | 'laufend' | 'gueltig' | 'ungueltig' | 'kein_xml' | 'fehler';
  e_invoice_profile?: string | null;
  e_invoice_report?: {
    status?: string;
    profile?: string | null;
    messages?: string[];
  } | null;
  e_invoice_processed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountingEntry {
  id: string;
  user_id: string;
  created_by: string;
  import_run_id: string;
  receipt_number: string;
  source_reference: string | null;
  entry_type: 'einnahme' | 'ausgabe';
  invoice_number: string | null;
  document_date: string;
  payment_date: string | null;
  vendor_name: string | null;
  purpose: string | null;
  category: string | null;
  gross_amount: number | null;
  net_amount: number | null;
  tax_amount: number | null;
  tax_rate: number | null;
  account_number: string | null;
  contra_account: string | null;
  payment_method: string | null;
  business_share: number;
  vat_deductible: boolean | null;
  source_file_name: string;
  created_at: string;
  updated_at: string;
}

export interface AccountingImportRun {
  id: string;
  user_id: string;
  admin_user_id: string;
  source_file_name: string;
  source_sha256: string;
  status: 'gestartet' | 'fertig' | 'teilweise' | 'fehler';
  rows_total: number;
  rows_created: number;
  rows_updated: number;
  rows_rejected: number;
  result_summary: Record<string, unknown>;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
}
