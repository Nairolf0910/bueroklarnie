/*
# Security Fixes Part 4: Revoke PUBLIC EXECUTE on SECURITY DEFINER Functions

PUBLIC role includes anon, so we need to revoke from PUBLIC as well.
These functions should only be callable by database triggers or authenticated users (for RLS helpers).
*/

-- Revoke PUBLIC EXECUTE on all SECURITY DEFINER functions
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.log_auth_register() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_contact() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.notify_admin_new_request() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.notify_admin_on_file_upload() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.sync_email_confirmed() FROM PUBLIC;

REVOKE EXECUTE ON FUNCTION public.update_contact_messages_updated_at() FROM PUBLIC;


-- Grant back to authenticated for RLS helper functions (needed in policies)
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) TO authenticated;

;
