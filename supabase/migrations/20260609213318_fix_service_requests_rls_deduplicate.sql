-- Remove duplicate/conflicting policies, keep only the _owner_or_admin variants
DROP POLICY IF EXISTS "service_requests_select_own" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_insert_own" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_update_own" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_delete_own" ON public.service_requests;
DROP POLICY IF EXISTS "service_requests_insert_authenticated" ON public.service_requests;

-- Make sure the admin select policy is correct and uses USING not WITH CHECK
DROP POLICY IF EXISTS "service_requests_select_owner_or_admin" ON public.service_requests;
CREATE POLICY "service_requests_select_owner_or_admin"
  ON public.service_requests FOR SELECT
  TO authenticated
  USING ((auth.uid() = user_id) OR is_admin());
;
