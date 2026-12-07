-- 1. Entziehe anon den EXECUTE auf get_dashboard_stats
REVOKE EXECUTE ON FUNCTION public.get_dashboard_stats(uuid) FROM anon;

-- 2. get_dashboard_stats: SECURITY INVOKER reicht hier nicht (ruft is_admin auf),
--    aber anon-Zugriff ist jetzt weg. Funktion hat bereits auth.uid() IS NULL Check.

-- 3. is_admin: nur authenticated braucht das, anon nie
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM anon;

-- 4. is_owner_or_admin: nur authenticated braucht das
REVOKE EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) FROM anon;

-- Sicherheitshalber: Bestätige dass nur authenticated + service_role Zugriff haben
GRANT EXECUTE ON FUNCTION public.get_dashboard_stats(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_owner_or_admin(uuid) TO authenticated, service_role;;
