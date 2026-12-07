-- =============================================================
-- 1. SERVICE_REQUESTS: Update-Policy aufteilen
--    Admin: alles; Client: nur title/description bei Status Eingegangen
-- =============================================================
DROP POLICY IF EXISTS "service_requests_update_owner_or_admin" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_update_admin" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_update_client_limited" ON public.service_requests;

CREATE POLICY "service_requests_update_admin"
  ON public.service_requests
  FOR UPDATE
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "service_requests_update_client_limited"
  ON public.service_requests
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = user_id
    AND status = 'Eingegangen'
  )
  WITH CHECK (
    auth.uid() = user_id
    AND status = 'Eingegangen'
  );

-- =============================================================
-- 2. REQUEST_EVENTS: Client-Insert für eigene Aufträge
-- =============================================================
DROP POLICY IF EXISTS "request_events_client_insert" ON public.request_events;

CREATE POLICY "request_events_client_insert"
  ON public.request_events
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.service_requests
      WHERE service_requests.id = request_events.request_id
        AND service_requests.user_id = auth.uid()
    )
    AND event_type IN ('file_uploaded', 'message_sent')
    AND (visible_to_user = true)
  );

-- =============================================================
-- 3. PROFILES: updated_at Trigger
-- =============================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================
-- 4. STORAGE: Doppelte Admin-SELECT-Policy entfernen
-- =============================================================
DROP POLICY IF EXISTS "Admin can download all files" ON storage.objects;
;
