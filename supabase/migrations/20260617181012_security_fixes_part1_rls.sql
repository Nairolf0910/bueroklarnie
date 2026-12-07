/*
# Security Fixes Part 1: Enable RLS and Fix contact_messages Policies

## 1. Enable RLS on Tables Without It
- `comments` - Enable RLS
- `blog_users` - Enable RLS  
- `posts` - Enable RLS

## 2. Fix contact_messages RLS Policies
Replace WITH CHECK (true) policies with proper admin-only policies.

## Security Notes
- Tables `comments`, `blog_users`, `posts` are legacy tables with deny-all policies.
- `contact_messages` INSERT is intentionally public for the contact form.
*/

-- =============================================
-- 1. Enable RLS on tables without it
-- =============================================

ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

ALTER TABLE blog_users ENABLE ROW LEVEL SECURITY;

ALTER TABLE posts ENABLE ROW LEVEL SECURITY;


-- =============================================
-- 2. Fix contact_messages RLS policies
-- =============================================

DROP POLICY IF EXISTS "Admin kann alles" ON contact_messages;

DROP POLICY IF EXISTS "Admins können Nachrichten aktualisieren" ON contact_messages;

DROP POLICY IF EXISTS "Admins können alle Nachrichten lesen" ON contact_messages;

DROP POLICY IF EXISTS "Jeder darf einfügen" ON contact_messages;

DROP POLICY IF EXISTS "Jeder kann Kontaktformular absenden" ON contact_messages;

DROP POLICY IF EXISTS "contact_messages_delete_admin" ON contact_messages;

DROP POLICY IF EXISTS "contact_messages_insert_anon" ON contact_messages;

DROP POLICY IF EXISTS "contact_messages_insert_authenticated" ON contact_messages;

DROP POLICY IF EXISTS "contact_messages_select_admin" ON contact_messages;

DROP POLICY IF EXISTS "contact_messages_update_admin" ON contact_messages;


-- INSERT: Allow anon and authenticated to submit contact form
CREATE POLICY "Anyone can submit contact form"
ON contact_messages FOR INSERT
TO anon, authenticated
WITH CHECK (true);


-- SELECT: Only admins can read
CREATE POLICY "Admins can read contact messages"
ON contact_messages FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);


-- UPDATE: Only admins
CREATE POLICY "Admins can update contact messages"
ON contact_messages FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);


-- DELETE: Only admins
CREATE POLICY "Admins can delete contact messages"
ON contact_messages FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
  )
);


-- =============================================
-- 3. Deny-all policies for legacy tables
-- =============================================

DROP POLICY IF EXISTS "deny_all_comments" ON comments;

CREATE POLICY "deny_all_comments" ON comments FOR ALL
TO anon, authenticated
USING (false) WITH CHECK (false);


DROP POLICY IF EXISTS "deny_all_blog_users" ON blog_users;

CREATE POLICY "deny_all_blog_users" ON blog_users FOR ALL
TO anon, authenticated
USING (false) WITH CHECK (false);


DROP POLICY IF EXISTS "deny_all_posts" ON posts;

CREATE POLICY "deny_all_posts" ON posts FOR ALL
TO anon, authenticated
USING (false) WITH CHECK (false);

;
