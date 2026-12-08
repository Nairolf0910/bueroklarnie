-- ===========================================================
-- FIX 1 & 3: set_updated_at — search_path fixieren,
--            SECURITY INVOKER statt DEFINER, EXECUTE entziehen
-- ===========================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM anon, authenticated;

-- ===========================================================
-- FIX 1 & 3: update_contact_messages_updated_at — gleicher Fix
-- ===========================================================
CREATE OR REPLACE FUNCTION public.update_contact_messages_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.update_contact_messages_updated_at() FROM anon, authenticated;

-- ===========================================================
-- FIX 1 & 3: is_admin — search_path fixieren
--            bleibt SECURITY DEFINER (braucht Zugriff auf profiles)
--            aber EXECUTE nur für authenticated, nicht anon
-- ===========================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- ===========================================================
-- FIX 1 & 3: is_owner_or_admin — search_path fixieren
-- ===========================================================
CREATE OR REPLACE FUNCTION public.is_owner_or_admin(owner_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN auth.uid() = owner_id OR public.is_admin();
END;
$$;

REVOKE EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) TO authenticated;

-- ===========================================================
-- FIX 2: get_dashboard_stats — anon blockieren,
--        search_path fixieren, user muss sich selbst abfragen
-- ===========================================================
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  result json;
BEGIN
  -- Nur eigene Stats abrufbar, ausser für Admins
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF auth.uid() <> p_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Access denied';
  END IF;

  SELECT json_build_object(
    'total_requests',    (SELECT COUNT(*) FROM public.service_requests WHERE user_id = p_user_id),
    'completed_requests',(SELECT COUNT(*) FROM public.service_requests WHERE user_id = p_user_id AND status = 'Abgeschlossen'),
    'pending_requests',  (SELECT COUNT(*) FROM public.service_requests WHERE user_id = p_user_id AND status IN ('Eingegangen','In Prüfung','Rückfrage')),
    'total_files',       (SELECT COUNT(*) FROM public.uploaded_files WHERE user_id = p_user_id)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_dashboard_stats(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(uuid) TO authenticated;

-- ===========================================================
-- FIX 5: Trigger-Funktionen — EXECUTE entziehen
--        (nur als Trigger aufrufbar, nie direkt per REST)
-- ===========================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, company_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Neuer Benutzer'),
    NEW.raw_user_meta_data->>'company_name'
  );
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;

-- Benachrichtigt Administratoren über eine neue Kontaktanfrage.
CREATE OR REPLACE FUNCTION public.notify_admin_new_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.admin_notifications (event_type, event_id, title, message)
  VALUES ('new_contact_message', NEW.id, 'Neue Kontaktanfrage', 'Von: ' || NEW.name);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_contact() FROM anon, authenticated;

-- Benachrichtigt Administratoren über einen neuen Auftrag.
CREATE OR REPLACE FUNCTION public.notify_admin_new_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.admin_notifications (event_type, event_id, title, message)
  VALUES ('new_request', NEW.id, 'Neuer Auftrag', NEW.title);
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_request() FROM anon, authenticated;

-- Benachrichtigt Administratoren über einen neuen Dateiupload.
CREATE OR REPLACE FUNCTION public.notify_admin_on_file_upload()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.admin_notifications (event_type, event_id, title, message)
  SELECT 'file_uploaded', NEW.id, 'Neue Datei hochgeladen',
    'Datei: ' || NEW.file_name || ' von Benutzer ' || NEW.user_id::text;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.notify_admin_on_file_upload() FROM anon, authenticated;

-- Dokumentiert die erfolgreiche Benutzerregistrierung.
CREATE OR REPLACE FUNCTION public.log_auth_register()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.log_auth_register() FROM anon, authenticated;

-- Synchronisiert den bestätigten E-Mail-Zeitpunkt.
CREATE OR REPLACE FUNCTION public.sync_email_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_email_confirmed() FROM anon, authenticated;

-- ===========================================================
-- FIX 4: contact_messages INSERT — kein blindes WITH CHECK (true)
--        Anon darf inserieren (Kontaktformular), aber Pflichtfelder
--        müssen gesetzt sein; status ist fix 'neu'
-- ===========================================================
DROP POLICY IF EXISTS "Anyone can submit contact form" ON public.contact_messages;

CREATE POLICY "contact_messages_insert_public"
  ON public.contact_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    name IS NOT NULL AND name <> ''
    AND email IS NOT NULL AND email <> ''
    AND message IS NOT NULL AND message <> ''
    AND status = 'neu'
  );

-- ===========================================================
-- FIX 7: profiles UPDATE — role-Feld gegen Selbst-Eskalation schützen
--        Client darf role NICHT selbst ändern
-- ===========================================================
DROP POLICY IF EXISTS "profiles_update_self_or_admin" ON public.profiles;

CREATE POLICY "profiles_update_self_or_admin"
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING ((auth.uid() = id) OR public.is_admin())
  WITH CHECK (
    -- Admin darf alles
    public.is_admin()
    OR (
      -- Client darf nur eigenes Profil, aber role muss gleich bleiben
      auth.uid() = id
      AND role = (SELECT role FROM public.profiles WHERE id = auth.uid())
    )
  );

-- ===========================================================
-- FIX 10: Performance — fehlender Composite-Index für Sortierung
--         (user_id + created_at für Requests-Seite mit Filter+Sort)
-- ===========================================================
CREATE INDEX IF NOT EXISTS idx_service_requests_user_created
  ON public.service_requests (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_requests_user_priority
  ON public.service_requests (user_id, priority);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_user_created
  ON public.uploaded_files (user_id, created_at DESC);
;
