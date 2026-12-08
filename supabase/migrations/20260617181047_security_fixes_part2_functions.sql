/*
# Security Fixes Part 2: Secure Function Search Paths

Fix search_path on all functions using CREATE OR REPLACE (preserves dependencies).
Each function is recreated with SET search_path = ''.
*/

-- Use CREATE OR REPLACE to preserve triggers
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


-- Aktualisiert den Änderungszeitstempel einer Zeile.
CREATE OR REPLACE FUNCTION public.update_updated_at()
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


DROP FUNCTION IF EXISTS public.validate_password(text);

-- Prüft ein Passwort gegen die Anforderungsregeln.
CREATE FUNCTION public.validate_password(pwd text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF length(pwd) < 6 THEN
    RETURN false;

  END IF;

  RETURN true;

END;

$$;


-- Prüft, ob der aktuelle Benutzer Administratorrechte besitzt.
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  );

END;

$$;


-- Erlaubt Zugriff nur für Eigentümer oder Administratoren.
CREATE OR REPLACE FUNCTION public.is_owner_or_admin(owner_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN auth.uid() = owner_id OR is_admin();

END;

$$;


-- Benachrichtigt Administratoren über einen neuen Dateiupload.
CREATE OR REPLACE FUNCTION public.notify_admin_on_file_upload()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO admin_notifications (event_type, event_id, title, message)
  SELECT 'file_uploaded', NEW.id, 'Neue Datei hochgeladen', 
         'Datei: ' || NEW.file_name || ' von Benutzer ' || NEW.user_id::text;

  RETURN NEW;

END;

$$;


-- Versorgt neu angelegte Benutzer mit erforderlichen Stammdaten.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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


-- Benachrichtigt Administratoren über eine neue Kontaktanfrage.
CREATE OR REPLACE FUNCTION public.notify_admin_new_contact()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO admin_notifications (event_type, event_id, title, message)
  VALUES ('new_contact_message', NEW.id, 'Neue Kontaktanfrage', 'Von: ' || NEW.name);

  RETURN NEW;

END;

$$;


-- Benachrichtigt Administratoren über einen neuen Auftrag.
CREATE OR REPLACE FUNCTION public.notify_admin_new_request()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO admin_notifications (event_type, event_id, title, message)
  VALUES ('new_request', NEW.id, 'Neuer Auftrag', NEW.title);

  RETURN NEW;

END;

$$;


-- Aktualisiert den Zeitstempel einer Kontaktantwort.
CREATE OR REPLACE FUNCTION public.update_contact_messages_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();

  RETURN NEW;

END;

$$;

;
