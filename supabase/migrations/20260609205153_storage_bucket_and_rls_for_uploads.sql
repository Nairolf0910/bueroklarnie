-- ============================================================
-- 1. STORAGE BUCKET erstellen (falls nicht vorhanden)
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,  -- NICHT öffentlich! Nur per signierter URL zugänglich
  52428800,  -- 50MB Limit
  ARRAY['image/jpeg','image/jpg','image/png','image/webp','image/gif','application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','text/plain']
)
ON CONFLICT (id) DO UPDATE SET
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ============================================================
-- 2. STORAGE POLICIES — Wer darf was mit Dateien machen?
-- ============================================================

-- Alte Policies zuerst löschen (idempotent)
DROP POLICY IF EXISTS "Users can upload own files" ON storage.objects;
DROP POLICY IF EXISTS "Users can view own files" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete own files" ON storage.objects;
DROP POLICY IF EXISTS "Admins can view all files" ON storage.objects;
DROP POLICY IF EXISTS "Admins can delete all files" ON storage.objects;

-- USER: Darf Dateien hochladen (Pfad muss mit eigener user_id beginnen)
CREATE POLICY "Users can upload own files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- USER: Darf eigene Dateien sehen (signierte URL / Download)
CREATE POLICY "Users can view own files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- USER: Darf eigene Dateien löschen
CREATE POLICY "Users can delete own files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documents'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ADMIN: Darf ALLE Dateien im Bucket sehen
CREATE POLICY "Admins can view all files"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'documents'
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- ADMIN: Darf ALLE Dateien löschen
CREATE POLICY "Admins can delete all files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'documents'
  AND EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- ============================================================
-- 3. RLS POLICIES für uploaded_files Tabelle
-- ============================================================

DROP POLICY IF EXISTS "Users can insert own uploaded_files" ON public.uploaded_files;
DROP POLICY IF EXISTS "Users can select own uploaded_files" ON public.uploaded_files;
DROP POLICY IF EXISTS "Users can update own uploaded_files" ON public.uploaded_files;
DROP POLICY IF EXISTS "Users can delete own uploaded_files" ON public.uploaded_files;
DROP POLICY IF EXISTS "Admins can manage all uploaded_files" ON public.uploaded_files;

-- USER: Darf eigene Dateimetadaten einfügen
CREATE POLICY "Users can insert own uploaded_files"
ON public.uploaded_files FOR INSERT
TO authenticated
WITH CHECK (user_id = auth.uid());

-- USER: Darf eigene Dateimetadaten lesen
CREATE POLICY "Users can select own uploaded_files"
ON public.uploaded_files FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- USER: Darf eigene Dateimetadaten updaten (Kategorie, Beschreibung)
CREATE POLICY "Users can update own uploaded_files"
ON public.uploaded_files FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- USER: Darf eigene Dateimetadaten löschen
CREATE POLICY "Users can delete own uploaded_files"
ON public.uploaded_files FOR DELETE
TO authenticated
USING (user_id = auth.uid());

-- ADMIN: Vollzugriff auf alle uploaded_files
CREATE POLICY "Admins can manage all uploaded_files"
ON public.uploaded_files FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- ============================================================
-- 4. Admin-Notification Trigger beim File-Upload
-- ============================================================

-- Benachrichtigt Administratoren über einen neuen Dateiupload.
CREATE OR REPLACE FUNCTION public.notify_admin_on_file_upload()
RETURNS TRIGGER AS $$
DECLARE
  v_user_name text;
BEGIN
  SELECT COALESCE(full_name, email) INTO v_user_name
  FROM public.profiles WHERE id = NEW.user_id;

  INSERT INTO public.admin_notifications (event_type, event_id, title, message)
  VALUES (
    'file_uploaded',
    NEW.id,
    'Neue Datei hochgeladen',
    v_user_name || ' hat "' || NEW.file_name || '" hochgeladen'
      || CASE WHEN NEW.request_id IS NOT NULL THEN ' (Auftrag verknüpft)' ELSE '' END
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_file_uploaded ON public.uploaded_files;
CREATE TRIGGER on_file_uploaded
  AFTER INSERT ON public.uploaded_files
  FOR EACH ROW EXECUTE FUNCTION public.notify_admin_on_file_upload();
;
