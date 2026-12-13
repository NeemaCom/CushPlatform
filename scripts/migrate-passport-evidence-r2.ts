import { pgPool } from "../server/db";
import { decryptEvidenceBytes } from "../server/passport-evidence-service";
import {
  downloadEncryptedPassportEvidence,
  uploadEncryptedPassportEvidence,
} from "../server/passport-evidence-storage";

type LegacyEvidenceRow = {
  id: number;
  encrypted_file: string;
  file_size: number;
};

const apply = process.argv.includes("--apply");
const batchSize = 3;

async function migrateLegacyEvidenceFiles() {
  const countResult = await pgPool.query<{ remaining: string | number }>(
    `SELECT count(*) AS remaining
     FROM public.cush_passport_evidence_submissions
     WHERE storage_path IS NULL AND encrypted_file IS NOT NULL`,
  );
  const [countRow] = countResult.rows;
  const initialCount = Number(countRow?.remaining ?? 0);

  if (!apply) {
    console.log(JSON.stringify({
      mode: "dry-run",
      legacyFilesToMove: initialCount,
      changed: false,
      nextStep: "Review the count, then rerun with --apply from the secured production environment.",
    }));
    return;
  }

  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("DATABASE_URL is required for an applied migration.");
  }

  let moved = 0;
  while (true) {
    const result = await pgPool.query<LegacyEvidenceRow>(
      `SELECT id, encrypted_file, file_size
       FROM public.cush_passport_evidence_submissions
       WHERE storage_path IS NULL AND encrypted_file IS NOT NULL
       ORDER BY id
       LIMIT $1`,
      [batchSize],
    );
    if (!result.rows.length) break;

    for (const row of result.rows) {
      const decrypted = decryptEvidenceBytes(row.encrypted_file);
      if (decrypted.length !== row.file_size) {
        throw new Error("A stored Passport document did not match its recorded size; no database content was removed.");
      }

      const path = `passport-evidence/legacy-${row.id}.enc`;
      await uploadEncryptedPassportEvidence(row.encrypted_file, path);
      const storedEnvelope = await downloadEncryptedPassportEvidence(path);
      if (storedEnvelope !== row.encrypted_file) {
        throw new Error("Cloudflare R2 verification failed; the original database copy was retained.");
      }

      const updated = await pgPool.query(
        `UPDATE public.cush_passport_evidence_submissions
         SET storage_path = $1, encrypted_file = NULL, updated_at = now()
         WHERE id = $2 AND storage_path IS NULL AND encrypted_file = $3`,
        [path, row.id, row.encrypted_file],
      );
      if (updated.rowCount !== 1) {
        const currentResult = await pgPool.query<{ storage_path: string | null }>(
          `SELECT storage_path
           FROM public.cush_passport_evidence_submissions
           WHERE id = $1`,
          [row.id],
        );
        const [current] = currentResult.rows;
        if (current?.storage_path !== path) {
          throw new Error("A Passport document changed during migration; the existing database copy was retained.");
        }
      }
      moved += 1;
    }
  }

  console.log(JSON.stringify({
    mode: "applied",
    filesFound: initialCount,
    filesMoved: moved,
    verifiedBeforeDatabaseCopyRemoval: true,
  }));
}

try {
  await migrateLegacyEvidenceFiles();
} catch (error) {
  console.error("Passport evidence storage migration stopped safely.", {
    errorType: error instanceof Error ? error.name : "UnknownError",
  });
  process.exitCode = 1;
} finally {
  await pgPool.end();
}
