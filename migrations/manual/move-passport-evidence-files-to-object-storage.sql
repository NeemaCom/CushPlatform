-- Private object storage holds app-encrypted document bytes; Postgres keeps
-- metadata and encrypted extracted text. Existing rows remain readable until
-- the explicit, resumable copy script is run.
ALTER TABLE public.cush_passport_evidence_submissions
  ADD COLUMN IF NOT EXISTS storage_path text;

ALTER TABLE public.cush_passport_evidence_submissions
  ALTER COLUMN encrypted_file DROP NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'cush_passport_evidence_submissions_file_storage_check'
      AND conrelid = 'public.cush_passport_evidence_submissions'::regclass
  ) THEN
    ALTER TABLE public.cush_passport_evidence_submissions
      ADD CONSTRAINT cush_passport_evidence_submissions_file_storage_check
      CHECK ((encrypted_file IS NOT NULL) <> (storage_path IS NOT NULL))
      NOT VALID;
  END IF;
END
$$;

ALTER TABLE public.cush_passport_evidence_submissions
  VALIDATE CONSTRAINT cush_passport_evidence_submissions_file_storage_check;
