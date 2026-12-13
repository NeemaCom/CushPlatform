# Passport evidence files in Cloudflare R2

Passport evidence uploads are stored as AES-256-GCM ciphertext in a private
Cloudflare R2 bucket. Extracted text and review metadata remain encrypted in
the Passport database. The browser never receives an R2 URL: owners and
authorized document reviewers download files through authenticated, no-store
Passport API routes.

## Required server configuration

Create a private R2 bucket for Passport evidence. Do not enable public access,
attach a public custom domain, or use browser-direct uploads for this workflow.
The server needs a bucket-scoped R2 API token with object read, write, and
delete access:

- `R2_ACCOUNT_ID`
- `R2_BUCKET_NAME`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_ENDPOINT` (optional; defaults to `https://<account-id>.r2.cloudflarestorage.com`)
- `PASSPORT_EVIDENCE_ENCRYPTION_KEY`

Store these as server environment secrets in the app's hosting environment.
Never put the R2 keys in `VITE_*` variables or send them to the browser.
The application validates custom endpoints to ensure they remain on a
Cloudflare R2 hostname for the configured account.

The Replit Cloudflare integration is for managing Cloudflare resources; it does
not provide S3 credentials to the deployed application. R2 must be enabled in
the Cloudflare account before creating a bucket and S3 API token. Use a bucket
scoped token instead of account-wide credentials. R2 has free monthly usage
allowances, but usage above those allowances can be billed.

## Database and existing-file migration

The storage-reference SQL is provider-neutral and belongs in the Passport
database, not the separate Cush Verify database.

1. Confirm the target is the Passport production project and back up its
   database. Enable R2 and create a private bucket with a suitable location.
2. Apply `migrations/manual/move-passport-evidence-files-to-object-storage.sql`.
   It adds the storage reference while preserving existing encrypted files.
3. Configure the server secrets above and deploy the application. New uploads
   are encrypted before being written to R2; database-backed files remain
   readable during the transition.
4. From a secured environment with the Passport database URL and R2 credentials,
   run `npm run passport:evidence:migrate-r2`. This is a read-only dry run and
   reports only the number of legacy files.
5. After reviewing the count and confirming backups and R2 configuration, run
   `npm run passport:evidence:migrate-r2 -- --apply`. The resumable script
   uploads and reads back each encrypted object, checks it against the original
   encrypted value and recorded plaintext size, and only then clears the
   database file column. If any check fails, the original database copy stays.
6. Keep the legacy-file fallback until the migration count is zero and owner
   and admin downloads have been verified.

The migration SQL and script are provided for a controlled rollout; do not run
them automatically as part of application startup or against production
without an approved rollout and backup.

## PDF reading behavior

Searchable PDFs use PDF.js text extraction. Image-only scans use local English
OCR through Tesseract; documents are not sent to a third-party OCR service.
Searchable PDFs are limited to 20 pages, while OCR is limited to 10 pages.
Extracted values remain editable suggestions and affect a user's assessment
only after the user confirms and saves them. OCR output must be checked against
the original document.
