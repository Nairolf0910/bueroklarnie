export interface Profile {
  id: string;
  email: string;
  full_name: string;
  phone?: string;
  company_name?: string;
  street?: string;
  postal_code?: string;
  city?: string;
  avatar_url?: string;
  role: 'admin' | 'client' | 'user';
  customer_type?: 'b2b' | 'b2c' | null;
  onboarding_completed?: boolean;
  terms_accepted_at?: string;
  email_confirmed?: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServiceRequest {
  id: string;
  user_id: string;
  title: string;
  description?: string;
  status: 'Eingegangen' | 'In Prüfung' | 'Rückfrage' | 'Abgeschlossen';
  priority: 'Niedrig' | 'Normal' | 'Hoch';
  category?: string;
  due_date?: string;
  completed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface RequestDocumentRequest {
  id: string;
  request_id: string;
  title: string;
  instructions: string | null;
  due_date: string | null;
  status: 'offen' | 'eingereicht' | 'akzeptiert' | 'erneut_einreichen';
  submitted_file_id: string | null;
  created_by: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface Note {
  id: string;
  request_id: string;
  user_id: string;
  content: string;
  is_from_admin: boolean;
  is_internal: boolean;
  note_type: 'system' | 'user' | 'status' | 'info';
  created_at: string;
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
  verified_by?: string;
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

export interface ActivityLog {
  id: string;
  user_id?: string;
  action: string;
  entity_type: 'request' | 'file' | 'note' | 'profile' | 'task';
  entity_id?: string;
  metadata?: Record<string, unknown>;
  ip_address?: string;
  user_agent?: string;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_user_id: string;
  subject_user_id: string;
  action: string;
  entity_type: 'uploaded_file' | 'export_run' | 'accounting_entry' | 'accounting_import';
  entity_id: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface CustomerDelivery {
  id: string;
  user_id: string;
  export_run_id: string | null;
  file_name: string;
  storage_path: string;
  file_size: number;
  checksum_sha256: string;
  file_count: number;
  created_by: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error' | 'request_update' | 'new_message';
  is_read: boolean;
  link?: string;
  request_id?: string;
  created_at: string;
}

export interface Task {
  id: string;
  request_id?: string;
  assigned_to?: string;
  title: string;
  description?: string;
  status: 'offen' | 'in_bearbeitung' | 'erledigt';
  priority: 'Niedrig' | 'Normal' | 'Hoch';
  due_date?: string;
  created_by: string;
  completed_at?: string;
  completed_by?: string;
  created_at: string;
  updated_at: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: 'unread' | 'read' | 'responded' | 'archived';
  admin_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface AdminNotification {
  id: string;
  event_type: 'new_request' | 'new_contact_message' | 'request_updated' | 'file_uploaded' | 'note_added';
  event_id?: string;
  title: string;
  message?: string;
  is_read: boolean;
  created_at: string;
}

export interface FaqEntry {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SiteSetting {
  id: string;
  key: string;
  value: string;
  created_at: string;
  updated_at: string;
}

export interface PricingPlan {
  id: string;
  name: string;
  subtitle?: string;
  price_text: string;
  description?: string;
  features: string[];
  is_featured: boolean;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProcessStep {
  id: string;
  title: string;
  description: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TrustItem {
  id: string;
  title: string;
  description?: string;
  icon: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RequestMessage {
  id: string;
  request_id: string;
  sender_user_id?: string;
  sender_role: 'admin' | 'client';
  message: string;
  is_internal: boolean;
  created_at: string;
}

export interface RequestEvent {
  id: string;
  request_id: string;
  event_type: string;
  event_label: string;
  metadata: Record<string, unknown>;
  visible_to_user: boolean;
  created_at: string;
}
