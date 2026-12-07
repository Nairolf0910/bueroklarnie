/*
# Security Fixes Part 3: Fix Remaining Functions and Revoke EXECUTE

## 1. Fix remaining function search paths (log_auth_register, sync_email_confirmed)
These are trigger functions returning TRIGGER, not void.

## 2. Revoke EXECUTE from anon on SECURITY DEFINER functions
Prevent unauthenticated users from calling functions that run with elevated privileges.
*/

-- Fix log_auth_register (trigger function returning TRIGGER)
CREATE OR REPLACE FUNCTION public.log_auth_register()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN NEW;

END;

$$;


-- Fix sync_email_confirmed (trigger function returning TRIGGER)
CREATE OR REPLACE FUNCTION public.sync_email_confirmed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  RETURN NEW;

END;

$$;


-- =============================================
-- Revoke EXECUTE from anon on all SECURITY DEFINER functions
-- =============================================

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;

REVOKE EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) FROM anon;

REVOKE EXECUTE ON FUNCTION public.log_auth_register() FROM anon;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_contact() FROM anon;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_request() FROM anon;

REVOKE EXECUTE ON FUNCTION public.notify_admin_on_file_upload() FROM anon;

REVOKE EXECUTE ON FUNCTION public.sync_email_confirmed() FROM anon;

REVOKE EXECUTE ON FUNCTION public.update_contact_messages_updated_at() FROM anon;


-- Grant execute to authenticated for RLS helper functions
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) TO authenticated;

;
