import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const EVIDENCE_OBJECT_PREFIX = "passport-evidence/";
const VALID_EVIDENCE_OBJECT_PATH = /^passport-evidence\/(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|legacy-[1-9]\d*)\.enc$/i;
const MAX_ENCRYPTED_ENVELOPE_BYTES = 8 * 1024 * 1024;
const REQUIRED_R2_ENV_KEYS = [
  "R2_ACCOUNT_ID",
  "R2_BUCKET_NAME",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
] as const;
let cachedR2Client: {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  client: S3Client;
} | undefined;

export class PassportEvidenceStorageNotConfiguredError extends Error {
  constructor() {
    super("Cloudflare R2 is not configured for Passport evidence.");
    this.name = "PassportEvidenceStorageNotConfiguredError";
  }
}

export class PassportEvidenceStorageOperationError extends Error {
  constructor() {
    super("Cloudflare R2 could not complete the Passport evidence request.");
    this.name = "PassportEvidenceStorageOperationError";
  }
}

export function isValidPassportEvidenceStoragePath(path: string): boolean {
  return VALID_EVIDENCE_OBJECT_PATH.test(path);
}

export function createPassportEvidenceStoragePath(): string {
  return `${EVIDENCE_OBJECT_PREFIX}${randomUUID()}.enc`;
}

function getR2Configuration() {
  const values = Object.fromEntries(
    REQUIRED_R2_ENV_KEYS.map((key) => [key, process.env[key]?.trim()]),
  ) as Record<(typeof REQUIRED_R2_ENV_KEYS)[number], string | undefined>;
  if (Object.values(values).some((value) => !value)) {
    throw new PassportEvidenceStorageNotConfiguredError();
  }

  const accountId = values.R2_ACCOUNT_ID!;
  const bucketName = values.R2_BUCKET_NAME!;
  if (!/^[a-f0-9]{32}$/i.test(accountId) || !/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucketName)) {
    throw new PassportEvidenceStorageNotConfiguredError();
  }

  const endpoint = process.env.R2_ENDPOINT?.trim() ||
    `https://${accountId}.r2.cloudflarestorage.com`;
  let parsedEndpoint: URL;
  try {
    parsedEndpoint = new URL(endpoint);
  } catch {
    throw new PassportEvidenceStorageNotConfiguredError();
  }
  const endpointHostPattern = new RegExp(
    `^${accountId}(?:\\.[a-z0-9-]+)?\\.r2\\.cloudflarestorage\\.com$`,
    "i",
  );
  if (
    parsedEndpoint.protocol !== "https:" ||
    parsedEndpoint.username ||
    parsedEndpoint.password ||
    parsedEndpoint.port ||
    parsedEndpoint.pathname !== "/" ||
    parsedEndpoint.search ||
    parsedEndpoint.hash ||
    !endpointHostPattern.test(parsedEndpoint.hostname)
  ) {
    throw new PassportEvidenceStorageNotConfiguredError();
  }

  return {
    accountId,
    bucketName,
    endpoint: parsedEndpoint.origin,
    accessKeyId: values.R2_ACCESS_KEY_ID!,
    secretAccessKey: values.R2_SECRET_ACCESS_KEY!,
  };
}

function getR2Client(endpoint: string, accessKeyId: string, secretAccessKey: string) {
  if (
    cachedR2Client?.endpoint === endpoint &&
    cachedR2Client.accessKeyId === accessKeyId &&
    cachedR2Client.secretAccessKey === secretAccessKey
  ) {
    return cachedR2Client.client;
  }
  cachedR2Client = {
    endpoint,
    accessKeyId,
    secretAccessKey,
    client: new S3Client({
      endpoint,
      region: "auto",
      credentials: { accessKeyId, secretAccessKey },
    }),
  };
  return cachedR2Client.client;
}

function validateObjectPath(path: string): void {
  if (!isValidPassportEvidenceStoragePath(path)) {
    throw new PassportEvidenceStorageOperationError();
  }
}

export async function uploadEncryptedPassportEvidence(
  encryptedEnvelope: string,
  path = createPassportEvidenceStoragePath(),
): Promise<string> {
  validateObjectPath(path);
  if (
    !encryptedEnvelope.startsWith("v1.") ||
    Buffer.byteLength(encryptedEnvelope, "utf8") > MAX_ENCRYPTED_ENVELOPE_BYTES
  ) {
    throw new PassportEvidenceStorageOperationError();
  }

  try {
    const { endpoint, bucketName, accessKeyId, secretAccessKey } = getR2Configuration();
    const client = getR2Client(endpoint, accessKeyId, secretAccessKey);
    await client.send(new PutObjectCommand({
      Bucket: bucketName,
      Key: path,
      Body: Buffer.from(encryptedEnvelope, "utf8"),
      ContentType: "application/octet-stream",
      CacheControl: "private, no-store",
    }));
    return path;
  } catch (error) {
    if (error instanceof PassportEvidenceStorageNotConfiguredError) throw error;
    throw new PassportEvidenceStorageOperationError();
  }
}

export async function downloadEncryptedPassportEvidence(path: string): Promise<string> {
  validateObjectPath(path);
  try {
    const { endpoint, bucketName, accessKeyId, secretAccessKey } = getR2Configuration();
    const client = getR2Client(endpoint, accessKeyId, secretAccessKey);
    const response = await client.send(new GetObjectCommand({ Bucket: bucketName, Key: path }));
    if (!response.Body || (response.ContentLength ?? 0) > MAX_ENCRYPTED_ENVELOPE_BYTES) {
      throw new PassportEvidenceStorageOperationError();
    }
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      const bytes = Buffer.from(chunk);
      totalBytes += bytes.length;
      if (totalBytes > MAX_ENCRYPTED_ENVELOPE_BYTES) {
        throw new PassportEvidenceStorageOperationError();
      }
      chunks.push(bytes);
    }
    const bytes = Buffer.concat(chunks, totalBytes);
    if (
      bytes.length > MAX_ENCRYPTED_ENVELOPE_BYTES ||
      !bytes.subarray(0, 3).equals(Buffer.from("v1.", "utf8"))
    ) {
      throw new PassportEvidenceStorageOperationError();
    }
    return bytes.toString("utf8");
  } catch (error) {
    if (
      error instanceof PassportEvidenceStorageNotConfiguredError ||
      error instanceof PassportEvidenceStorageOperationError
    ) {
      throw error;
    }
    throw new PassportEvidenceStorageOperationError();
  }
}

export async function deleteEncryptedPassportEvidence(path: string): Promise<void> {
  validateObjectPath(path);
  try {
    const { endpoint, bucketName, accessKeyId, secretAccessKey } = getR2Configuration();
    const client = getR2Client(endpoint, accessKeyId, secretAccessKey);
    await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: path }));
  } catch (error) {
    if (error instanceof PassportEvidenceStorageNotConfiguredError) throw error;
    throw new PassportEvidenceStorageOperationError();
  }
}
