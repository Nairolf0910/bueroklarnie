-- Drop the duplicate FK (service_request_id), keep request_id as canonical
ALTER TABLE public.notes DROP CONSTRAINT IF EXISTS notes_service_request_id_fkey;
-- Drop the column if it's truly unused
ALTER TABLE public.notes DROP COLUMN IF EXISTS service_request_id;;
