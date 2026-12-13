import { afterEach, describe, expect, it } from "vitest";
import {
  createPassportEvidenceStoragePath,
  isValidPassportEvidenceStoragePath,
  PassportEvidenceStorageNotConfiguredError,
  uploadEncryptedPassportEvidence,
} from "./passport-evidence-storage";

const r2EnvKeys = [
  "R2_ACCOUNT_ID",
  "R2_BUCKET_NAME",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_ENDPOINT",
] as const;
const originalFirebaseEnv = Object.fromEntries(
  r2EnvKeys.map((key) => [key, process.env[key]]),
) as Record<(typeof r2EnvKeys)[number], string | undefined>;

afterEach(() => {
  for (const key of r2EnvKeys) {
    const originalValue = originalFirebaseEnv[key];
    if (originalValue === undefined) delete process.env[key];
    else process.env[key] = originalValue;
  }
});

describe("Passport evidence R2 object paths", () => {
  it("creates private, non-identifying object paths", () => {
    const path = createPassportEvidenceStoragePath();
    expect(path).toMatch(/^passport-evidence\/[0-9a-f-]{36}\.enc$/i);
    expect(isValidPassportEvidenceStoragePath(path)).toBe(true);
    expect(isValidPassportEvidenceStoragePath("passport-evidence/legacy-42.enc")).toBe(true);
    expect(isValidPassportEvidenceStoragePath("passport-evidence/user-42.pdf")).toBe(false);
    expect(isValidPassportEvidenceStoragePath("../private.pdf")).toBe(false);
  });

  it("requires R2 credentials before creating objects", async () => {
    for (const key of r2EnvKeys) delete process.env[key];
    await expect(uploadEncryptedPassportEvidence("v1.iv.tag.ciphertext"))
      .rejects.toBeInstanceOf(PassportEvidenceStorageNotConfiguredError);
  });

  it("rejects an R2 endpoint that points outside Cloudflare", async () => {
    process.env.R2_ACCOUNT_ID = "a".repeat(32);
    process.env.R2_BUCKET_NAME = "passport-evidence";
    process.env.R2_ACCESS_KEY_ID = "test-access-key";
    process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";
    process.env.R2_ENDPOINT = "https://example.com";
    await expect(uploadEncryptedPassportEvidence("v1.iv.tag.ciphertext"))
      .rejects.toBeInstanceOf(PassportEvidenceStorageNotConfiguredError);
  });
});
