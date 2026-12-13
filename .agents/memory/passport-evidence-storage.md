---
name: Passport evidence storage
description: The storage boundary and rollout rule for uploaded Passport financial documents
---

Store original evidence files as AES-256-GCM ciphertext in a private Cloudflare R2 bucket. Keep extracted text, user corrections, and review history encrypted in the Passport database. Serve documents only through authenticated owner and authorized-admin routes; never expose direct client download URLs.

**Why:** Firebase Storage cost made it unsuitable for this project, and the user selected Cloudflare R2. R2 has a free monthly allowance but charges for usage above it; the connected Cloudflare account still needs R2 activation and a private bucket.

**How to apply:** Keep R2 credentials server-only and bucket-scoped. Apply the provider-neutral database schema change before rollout, deploy the app before copying legacy files, and run the resumable copy only with explicit `--apply`; retain the legacy fallback until verification is complete. The separate Cush Verify database is not the Passport evidence database.
