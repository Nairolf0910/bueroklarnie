-- RLS Policies for faq_entries (public read, admin write)
CREATE POLICY "faq_entries_public_select"
  ON faq_entries FOR SELECT
  USING (is_active = true);


CREATE POLICY "faq_entries_admin_all"
  ON faq_entries FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for site_settings (public read, admin write)
CREATE POLICY "site_settings_public_select"
  ON site_settings FOR SELECT
  USING (true);


CREATE POLICY "site_settings_admin_all"
  ON site_settings FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for pricing_plans (public read, admin write)
CREATE POLICY "pricing_plans_public_select"
  ON pricing_plans FOR SELECT
  USING (is_active = true);


CREATE POLICY "pricing_plans_admin_all"
  ON pricing_plans FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for process_steps (public read, admin write)
CREATE POLICY "process_steps_public_select"
  ON process_steps FOR SELECT
  USING (is_active = true);


CREATE POLICY "process_steps_admin_all"
  ON process_steps FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for trust_items (public read, admin write)
CREATE POLICY "trust_items_public_select"
  ON trust_items FOR SELECT
  USING (is_active = true);


CREATE POLICY "trust_items_admin_all"
  ON trust_items FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for request_messages
-- Users can see all messages on their own requests
CREATE POLICY "request_messages_client_select"
  ON request_messages FOR SELECT
  TO authenticated
  USING (
    NOT is_internal
    AND EXISTS (
      SELECT 1 FROM service_requests
      WHERE service_requests.id = request_messages.request_id
      AND service_requests.user_id = auth.uid()
    )
  );


-- Admins can see all messages
CREATE POLICY "request_messages_admin_select"
  ON request_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- Users can insert messages on their own requests
CREATE POLICY "request_messages_client_insert"
  ON request_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    sender_role = 'client'
    AND sender_user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM service_requests
      WHERE service_requests.id = request_messages.request_id
      AND service_requests.user_id = auth.uid()
    )
    AND NOT is_internal
  );


-- Admins can insert any message
CREATE POLICY "request_messages_admin_insert"
  ON request_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- RLS Policies for request_events
-- Users can see visible events on their own requests
CREATE POLICY "request_events_client_select"
  ON request_events FOR SELECT
  TO authenticated
  USING (
    visible_to_user = true
    AND EXISTS (
      SELECT 1 FROM service_requests
      WHERE service_requests.id = request_events.request_id
      AND service_requests.user_id = auth.uid()
    )
  );


-- Admins can see all events
CREATE POLICY "request_events_admin_select"
  ON request_events FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );


-- Admins can insert events
CREATE POLICY "request_events_admin_insert"
  ON request_events FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles
      WHERE profiles.id = auth.uid()
      AND profiles.role = 'admin'
    )
  );
;
