ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS is_from_admin boolean NOT NULL DEFAULT false;
ALTER TABLE public.notes ADD COLUMN IF NOT EXISTS service_request_id uuid REFERENCES public.service_requests(id) ON DELETE CASCADE;
UPDATE public.notes SET service_request_id = request_id WHERE service_request_id IS NULL AND request_id IS NOT NULL;
UPDATE public.notes SET is_from_admin = true WHERE note_type = 'system';;
