-- ============================================================
-- STEP 1: Alle alten INSERT-Policies auf storage.objects löschen
-- ============================================================
DROP POLICY IF EXISTS "storage_upload_own" ON storage.objects;
DROP POLICY IF EXISTS "Admin can upload files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload files" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload own files" ON storage.objects;
DROP POLICY IF EXISTS "documents_insert_own_objects" ON storage.objects;

-- ============================================================
-- STEP 2: Doppelte SELECT-Policies bereinigen
-- ============================================================
DROP POLICY IF EXISTS "Users can view own files" ON storage.objects;
DROP POLICY IF EXISTS "Users can download own files" ON storage.objects;
DROP POLICY IF EXISTS "documents_select_own_objects" ON storage.objects;
DROP POLICY IF EXISTS "Admins can view all files" ON storage.objects;
DROP POLICY IF EXISTS "storage_read_own" ON storage.objects;
DROP POLICY IF EXISTS "storage_read_admin" ON storage.objects;

-- ============================================================
-- STEP 3: Doppelte DELETE-Policies bereinigen
-- ============================================================
DROP POLICY IF EXISTS "Users can delete own files" ON storage.objects;
DROP POLICY IF EXISTS "storage_delete_own" ON storage.objects;
DROP POLICY IF EXISTS "documents_delete_own_objects" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete all files" ON storage.objects;
DROP POLICY IF EXISTS "storage_delete_admin" ON storage.objects;

-- ============================================================
-- STEP 4: Saubere, sichere Policies neu anlegen
-- ============================================================

-- INSERT: Kunden nur in eigenen Ordner hochladen
CREATE POLICY "storage_insert_own_folder"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- INSERT: Admin darf überall hochladen
CREATE POLICY "storage_insert_admin"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'documents' AND
  is_admin()
);

-- SELECT: Kunden sehen nur eigene Dateien
CREATE POLICY "storage_select_own_folder"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- SELECT: Admin sieht alle Dateien
CREATE POLICY "storage_select_admin"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documents' AND
  is_admin()
);

-- DELETE: Kunden löschen nur eigene Dateien
CREATE POLICY "storage_delete_own_folder"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- DELETE: Admin darf alle Dateien löschen
CREATE POLICY "storage_delete_admin"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'documents' AND
  is_admin()
);

-- UPDATE: Kunden nur eigene Dateien
DROP POLICY IF EXISTS "documents_update_own_objects" ON storage.objects;
CREATE POLICY "storage_update_own_folder"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'documents' AND
  (storage.foldername(name))[1] = auth.uid()::text
);

-- ============================================================
-- STEP 5: Audit-Log Tabelle anlegen
-- ============================================================
CREATE TABLE IF NOT EXISTS public.file_access_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_path   TEXT NOT NULL,
  user_id     UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action      TEXT NOT NULL CHECK (action IN ('upload', 'download', 'delete', 'view')),
  ip_address  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS für Audit-Log: Nur Admin kann lesen
ALTER TABLE public.file_access_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "audit_log_select_admin_only"
ON public.file_access_log FOR SELECT TO authenticated
USING (is_admin());

CREATE POLICY "audit_log_insert_authenticated"
ON public.file_access_log FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid());

-- Index für schnelle Abfragen
CREATE INDEX IF NOT EXISTS idx_file_access_log_user_id ON public.file_access_log(user_id);
CREATE INDEX IF NOT EXISTS idx_file_access_log_created_at ON public.file_access_log(created_at DESC);;
