/*
# Add Performance Indexes

Add indexes for frequently queried columns to improve performance.

Index List:
- service_requests: user_id, status, created_at
- uploaded_files: user_id, request_id, created_at
- notifications: user_id, is_read, created_at
- tasks: assigned_to, status, request_id
- contact_messages: status, created_at
- notes: request_id, created_at
- request_messages: request_id, created_at
*/

CREATE INDEX IF NOT EXISTS idx_service_requests_user_id ON service_requests(user_id);

CREATE INDEX IF NOT EXISTS idx_service_requests_status ON service_requests(status);

CREATE INDEX IF NOT EXISTS idx_service_requests_created_at ON service_requests(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_service_requests_user_status ON service_requests(user_id, status);


CREATE INDEX IF NOT EXISTS idx_uploaded_files_user_id ON uploaded_files(user_id);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_request_id ON uploaded_files(request_id);

CREATE INDEX IF NOT EXISTS idx_uploaded_files_created_at ON uploaded_files(created_at DESC);


CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);

CREATE INDEX IF NOT EXISTS idx_notifications_is_read ON notifications(is_read);

CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at DESC);


CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);

CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);

CREATE INDEX IF NOT EXISTS idx_tasks_request_id ON tasks(request_id);


CREATE INDEX IF NOT EXISTS idx_contact_messages_status ON contact_messages(status);

CREATE INDEX IF NOT EXISTS idx_contact_messages_created_at ON contact_messages(created_at DESC);


CREATE INDEX IF NOT EXISTS idx_notes_request_id ON notes(request_id);

CREATE INDEX IF NOT EXISTS idx_notes_created_at ON notes(created_at DESC);


CREATE INDEX IF NOT EXISTS idx_request_messages_request_id ON request_messages(request_id);

CREATE INDEX IF NOT EXISTS idx_request_messages_created_at ON request_messages(created_at DESC);


CREATE INDEX IF NOT EXISTS idx_request_events_request_id ON request_events(request_id);


CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

;
