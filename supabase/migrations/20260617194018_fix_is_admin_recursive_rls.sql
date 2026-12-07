-- Step 1: Fix is_admin() to bypass RLS by using SECURITY DEFINER with correct search_path
-- The function reads from public.profiles but profiles has RLS calling is_admin() → infinite recursion
-- Fix: set search_path so the query runs as the function owner (bypassing RLS)
CREATE OR REPLACE FUNCTION public.is_admin()
  RETURNS boolean
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
END;
$$;

-- Step 2: Remove the duplicate/redundant profiles SELECT policies to avoid conflict
-- Keep only 'profiles_select_self_or_admin' which covers both cases cleanly
DROP POLICY IF EXISTS profiles_select_own ON public.profiles;

-- Step 3: Ensure profiles_select_self_or_admin is clean
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((auth.uid() = id) OR is_admin());;
