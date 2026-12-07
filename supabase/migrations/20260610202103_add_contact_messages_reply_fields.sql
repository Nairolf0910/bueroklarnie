
-- Add missing columns for admin reply functionality
ALTER TABLE contact_messages
  ADD COLUMN IF NOT EXISTS admin_reply text,
  ADD COLUMN IF NOT EXISTS replied_at timestamptz;

-- Set default status to 'neu' if not already set
ALTER TABLE contact_messages
  ALTER COLUMN status SET DEFAULT 'neu';

-- Update any NULL status rows
UPDATE contact_messages SET status = 'neu' WHERE status IS NULL;

-- Enable RLS
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

-- Drop existing policies if any to avoid conflicts
DROP POLICY IF EXISTS "Jeder kann Kontaktformular absenden" ON contact_messages;
DROP POLICY IF EXISTS "Admins können alle Nachrichten lesen" ON contact_messages;
DROP POLICY IF EXISTS "Admins können Nachrichten aktualisieren" ON contact_messages;

-- Anyone (even unauthenticated) can INSERT (public contact form)
CREATE POLICY "Jeder kann Kontaktformular absenden"
  ON contact_messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

-- Only admins can SELECT
CREATE POLICY "Admins können alle Nachrichten lesen"
  ON contact_messages
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );

-- Only admins can UPDATE (for status, admin_reply, replied_at)
CREATE POLICY "Admins können Nachrichten aktualisieren"
  ON contact_messages
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  )
  WITH CHECK (true);
;
