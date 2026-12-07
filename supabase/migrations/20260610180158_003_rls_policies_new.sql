-- Enable RLS on new tables
ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;


-- Helper function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
  );

END;

$$ LANGUAGE plpgsql SECURITY DEFINER;


-- =================== ACTIVITY_LOG RLS ===================
-- Users can read their own activity log
CREATE POLICY "activity_log_select_own" ON activity_log
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);


-- Admins can read all activity logs
CREATE POLICY "activity_log_select_admin" ON activity_log
  FOR SELECT TO authenticated
  USING (is_admin());


-- Authenticated users can insert activity logs
CREATE POLICY "activity_log_insert" ON activity_log
  FOR INSERT TO authenticated
  WITH CHECK (is_admin() OR auth.uid() = user_id);


-- =================== NOTIFICATIONS RLS ===================
-- Users can read their own notifications
CREATE POLICY "notifications_select_own" ON notifications
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);


-- Users can update their own notifications (mark as read)
CREATE POLICY "notifications_update_own" ON notifications
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);


-- Admins can create notifications for any user
CREATE POLICY "notifications_insert_admin" ON notifications
  FOR INSERT TO authenticated
  WITH CHECK (is_admin());


-- =================== TASKS RLS ===================
-- Only admins can access tasks
CREATE POLICY "tasks_select_admin" ON tasks
  FOR SELECT TO authenticated
  USING (is_admin());


CREATE POLICY "tasks_insert_admin" ON tasks
  FOR INSERT TO authenticated
  WITH CHECK (is_admin());


CREATE POLICY "tasks_update_admin" ON tasks
  FOR UPDATE TO authenticated
  USING (is_admin());


CREATE POLICY "tasks_delete_admin" ON tasks
  FOR DELETE TO authenticated
  USING (is_admin());


-- =================== STORAGE RLS for documents bucket ===================
-- Users can upload files to their own folder
CREATE POLICY "storage_upload_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);


-- Users can read their own files
CREATE POLICY "storage_read_own" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);


-- Admins can read all files
CREATE POLICY "storage_read_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND is_admin());


-- Users can delete their own files
CREATE POLICY "storage_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = auth.uid()::text);


-- Admins can delete all files
CREATE POLICY "storage_delete_admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'documents' AND is_admin());
;
