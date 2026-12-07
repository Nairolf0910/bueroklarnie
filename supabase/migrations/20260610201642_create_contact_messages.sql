-- Kontaktnachrichten vom öffentlichen Formular
CREATE TABLE IF NOT EXISTS contact_messages (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  email        text NOT NULL,
  subject      text NOT NULL,
  message      text NOT NULL,
  status       text NOT NULL DEFAULT 'neu' CHECK (status IN ('neu', 'gelesen', 'beantwortet')),
  admin_reply  text,
  replied_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Nur Admins dürfen lesen/updaten, jeder darf einfügen
ALTER TABLE contact_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin kann alles" ON contact_messages
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
    )
  );

CREATE POLICY "Jeder darf einfügen" ON contact_messages
  FOR INSERT WITH CHECK (true);
;
