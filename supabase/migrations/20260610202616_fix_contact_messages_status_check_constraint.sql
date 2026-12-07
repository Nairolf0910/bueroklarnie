-- Check constraint erlaubt 'neu' nicht, obwohl es der Default-Wert ist
-- Constraint prüfen und reparieren
DO $$
DECLARE
  constraint_name text;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'contact_messages'::regclass
    AND contype = 'c'
    AND conname LIKE '%status%';
    
  IF constraint_name IS NOT NULL THEN
    EXECUTE 'ALTER TABLE contact_messages DROP CONSTRAINT ' || quote_ident(constraint_name);
  END IF;
END $$;

-- Neuen Constraint setzen der ALLE gültigen Werte inkl. 'neu' erlaubt
ALTER TABLE contact_messages
  ADD CONSTRAINT contact_messages_status_check
  CHECK (status IN ('neu', 'in_bearbeitung', 'beantwortet', 'geschlossen', 'gelesen', 'offen'));;
