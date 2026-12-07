-- ============================================================
-- 1. uploaded_files: Alle alten/doppelten Policies entfernen
--    und durch saubere, nicht-redundante Policies ersetzen
-- ============================================================

-- Alle bestehenden Policies für uploaded_files löschen
DROP POLICY IF EXISTS "Admins can manage all uploaded_files" ON uploaded_files;
DROP POLICY IF EXISTS "Admin can delete all uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can delete own uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can delete own uploaded_files" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_delete_own" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_delete_owner_or_admin" ON uploaded_files;
DROP POLICY IF EXISTS "Users can insert own uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can insert own uploaded_files" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_insert_authenticated" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_insert_own" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_insert_owner_or_admin" ON uploaded_files;
DROP POLICY IF EXISTS "Admin can view all uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can select own uploaded_files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can view own uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_select_own" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_select_owner_or_admin" ON uploaded_files;
DROP POLICY IF EXISTS "Admin can update all uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can update own uploaded files" ON uploaded_files;
DROP POLICY IF EXISTS "Users can update own uploaded_files" ON uploaded_files;
DROP POLICY IF EXISTS "uploaded_files_update_owner_or_admin" ON uploaded_files;

-- Saubere, finale Policies für uploaded_files
CREATE POLICY "uf_select" ON uploaded_files
  FOR SELECT TO authenticated
  USING ((auth.uid() = user_id) OR is_admin());

CREATE POLICY "uf_insert" ON uploaded_files
  FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id) OR is_admin());

CREATE POLICY "uf_update" ON uploaded_files
  FOR UPDATE TO authenticated
  USING ((auth.uid() = user_id) OR is_admin())
  WITH CHECK ((auth.uid() = user_id) OR is_admin());

CREATE POLICY "uf_delete" ON uploaded_files
  FOR DELETE TO authenticated
  USING ((auth.uid() = user_id) OR is_admin());

-- ============================================================
-- 2. notes: Doppelte Policies bereinigen
--    (notes_insert_owner + notes_insert_owner_or_admin sind redundant)
-- ============================================================
DROP POLICY IF EXISTS "notes_insert_owner" ON notes;
DROP POLICY IF EXISTS "notes_delete_own_non_internal" ON notes;
DROP POLICY IF EXISTS "notes_insert_only_for_own_requests" ON notes;
DROP POLICY IF EXISTS "notes_select_visible_for_own_requests" ON notes;
DROP POLICY IF EXISTS "notes_update_own_non_internal" ON notes;

-- ============================================================
-- 3. profiles: Doppelten INSERT bereinigen
--    (profiles_insert_own ist Subset von profiles_insert_self_or_admin)
-- ============================================================
DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;

-- ============================================================
-- 4. admin_notifications: Fehlende INSERT Policy hinzufügen
--    (Admin muss auch Notifications erstellen können)
-- ============================================================
DROP POLICY IF EXISTS "admin_notifications_insert_admin" ON admin_notifications;
CREATE POLICY "admin_notifications_insert_admin" ON admin_notifications
  FOR INSERT TO authenticated
  WITH CHECK (is_admin());

-- ============================================================
-- 5. admin_notifications: Fehlende DELETE Policy
-- ============================================================
DROP POLICY IF EXISTS "admin_notifications_delete_admin" ON admin_notifications;
CREATE POLICY "admin_notifications_delete_admin" ON admin_notifications
  FOR DELETE TO authenticated
  USING (is_admin());

-- ============================================================
-- 6. auth_events: Fehlende INSERT Policy
--    (Login-Events müssen geschrieben werden können)
-- ============================================================
DROP POLICY IF EXISTS "auth_events_insert_own" ON auth_events;
CREATE POLICY "auth_events_insert_own" ON auth_events
  FOR INSERT TO authenticated
  WITH CHECK ((auth.uid() = user_id) OR is_admin());
;
