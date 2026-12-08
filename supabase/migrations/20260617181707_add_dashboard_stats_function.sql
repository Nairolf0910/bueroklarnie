/*
# Add Dashboard Stats RPC Function

Creates an optimized RPC function that returns all dashboard stats in a single call
instead of 4 separate queries.

Returns:
- total_requests: Total count of user's service requests
- completed_requests: Count of completed requests  
- pending_requests: Count of requests in progress
- total_files: Count of user's uploaded files
*/

-- Ermittelt die Kennzahlen für das Admin-Dashboard.
CREATE OR REPLACE FUNCTION public.get_dashboard_stats(p_user_id uuid)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  result json;

BEGIN
  SELECT json_build_object(
    'total_requests', (SELECT COUNT(*) FROM service_requests WHERE user_id = p_user_id),
    'completed_requests', (SELECT COUNT(*) FROM service_requests WHERE user_id = p_user_id AND status = 'Abgeschlossen'),
    'pending_requests', (SELECT COUNT(*) FROM service_requests WHERE user_id = p_user_id AND status IN ('Eingegangen', 'In Prüfung', 'Rückfrage')),
    'total_files', (SELECT COUNT(*) FROM uploaded_files WHERE user_id = p_user_id)
  ) INTO result;

  
  RETURN result;

END;

$$;

;
