import { createDecipheriv, createCipheriv, randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import {
  getDocument,
  type PDFDocumentProxy,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { createWorker } from "tesseract.js";
import { z } from "zod";
import { isIsoCurrencyCode } from "./currency-catalog";

export const MAX_EVIDENCE_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_EXTRACTED_TEXT_CHARS = 25_000;
export const MAX_EVIDENCE_PDF_PAGES = 20;
export const MAX_EVIDENCE_OCR_PAGES = 10;

const PDF_OCR_MIN_NATIVE_CHARACTERS = 60;
const PDF_OCR_MAX_PIXELS = 4_000_000;
const PDF_OCR_MAX_DIMENSION = 2_400;
const PDF_OCR_RUNTIME_DIRECTORY = join(tmpdir(), "cush-passport-ocr");
const requireFromEvidenceService = createRequire(import.meta.url);
const pdfjsBuildPath = requireFromEvidenceService.resolve("pdfjs-dist/legacy/build/pdf.mjs");
const pdfjsRoot = resolve(dirname(dirname(pdfjsBuildPath)));
const englishOcrData = requireFromEvidenceService("@tesseract.js-data/eng") as {
  langPath: string;
  gzip: boolean;
};

function pdfResourceUrl(directory: string): string {
  return pathToFileURL(join(pdfjsRoot, directory) + sep).href;
}

const optionalText = (max: number) => z.string().trim().max(max).default("");
const amountText = z.string().trim().max(32).default("").refine(
  (value) => value === "" || (/^\d{1,18}(?:\.\d{1,4})?$/.test(value) && Number(value) > 0),
  "Use a positive amount with up to four decimal places.",
);

const passportFinancialHistoryEntrySchema = z.object({
  id: z.string().uuid(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  label: z.string().trim().min(1).max(100),
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  currencyCode: z.string().trim().toUpperCase().refine(isIsoCurrencyCode, "Enter a valid ISO 4217 currency code."),
  incomeAmount: amountText,
  incomeFrequency: z.enum(["weekly", "monthly", "annual", "variable", ""]).default(""),
  incomeCategory: z.enum(["salary", "contract", "business", "family_support", "other"]).default("other"),
  recurring: z.boolean().default(true),
  variable: z.boolean().default(false),
  savingsAmount: amountText,
  savingsLabel: z.string().trim().max(100).default(""),
  expensesAmount: amountText,
  completeCashFlow: z.boolean().default(false),
}).strict();

export const passportFinancialProfileSchema = z.object({
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  currencyCode: z.string().trim().toUpperCase().refine(isIsoCurrencyCode, "Enter a valid ISO 4217 currency code."),
  employmentStatus: optionalText(80),
  employer: optionalText(160),
  jobTitle: optionalText(120),
  incomeAmount: amountText,
  incomeFrequency: z.enum(["weekly", "monthly", "annual", "variable", ""]).default(""),
  incomeCategory: z.enum(["salary", "contract", "business", "family_support", "other"]).default("other"),
  housingStatus: optionalText(100),
  housingCost: amountText,
  savingsAmount: amountText,
  savingsLabel: z.string().trim().max(100).default(""),
  commitmentsAmount: amountText,
  completeCashFlow: z.boolean().default(false),
  financialHistorySummary: optionalText(2000),
  financialHistory: z.array(passportFinancialHistoryEntrySchema).max(72).default([]),
}).strict().superRefine((profile, context) => {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const seenIds = new Set<string>();
  const seenRows = new Set<string>();
  if (profile.incomeAmount && !profile.incomeFrequency) {
    context.addIssue({
      code: "custom",
      path: ["incomeFrequency"],
      message: "Choose how often this income is received.",
    });
  }
  if (
    profile.completeCashFlow &&
    !profile.incomeAmount &&
    !profile.housingCost &&
    !profile.commitmentsAmount
  ) {
    context.addIssue({
      code: "custom",
      path: ["completeCashFlow"],
      message: "Enter monthly income or expenses before marking the current cash flow complete.",
    });
  }
  for (const [index, entry] of profile.financialHistory.entries()) {
    if (entry.incomeAmount && !entry.incomeFrequency) {
      context.addIssue({
        code: "custom",
        path: ["financialHistory", index, "incomeFrequency"],
        message: "Choose how often this income was received.",
      });
    }
    if (entry.month > currentMonth) {
      context.addIssue({
        code: "custom",
        path: ["financialHistory", index, "month"],
        message: "Future months cannot be submitted as financial history.",
      });
    }
    if (entry.completeCashFlow && !entry.incomeAmount && !entry.expensesAmount) {
      context.addIssue({
        code: "custom",
        path: ["financialHistory", index, "completeCashFlow"],
        message: "Enter monthly income or expenses before marking a history row complete.",
      });
    }
    if (seenIds.has(entry.id)) {
      context.addIssue({
        code: "custom",
        path: ["financialHistory", index, "id"],
        message: "History entry IDs must be unique.",
      });
    }
    seenIds.add(entry.id);
    const key = `${entry.month}:${entry.countryCode}:${entry.currencyCode}:${entry.label.toLowerCase()}`;
    if (seenRows.has(key)) {
      context.addIssue({
        code: "custom",
        path: ["financialHistory", index],
        message: "Keep one history row per month, country, currency, and source label.",
      });
    }
    seenRows.add(key);
  }
});

const passportFinancialHistoryDraftSchema = z.object({
  id: z.string().max(64),
  month: z.string().max(7),
  label: z.string().max(100),
  countryCode: z.string().max(2),
  currencyCode: z.string().max(3),
  incomeAmount: z.string().max(32),
  incomeFrequency: z.enum(["weekly", "monthly", "annual", "variable", ""]),
  incomeCategory: z.enum(["salary", "contract", "business", "family_support", "other"]),
  recurring: z.boolean(),
  variable: z.boolean(),
  savingsAmount: z.string().max(32),
  savingsLabel: z.string().max(100),
  expensesAmount: z.string().max(32),
  completeCashFlow: z.boolean(),
}).strict();

export const passportFinancialProfileDraftSchema = z.object({
  countryCode: z.string().max(2),
  currencyCode: z.string().max(3),
  employmentStatus: z.string().max(80),
  employer: z.string().max(160),
  jobTitle: z.string().max(120),
  incomeAmount: z.string().max(32),
  incomeFrequency: z.enum(["weekly", "monthly", "annual", "variable", ""]),
  incomeCategory: z.enum(["salary", "contract", "business", "family_support", "other"]),
  housingStatus: z.string().max(100),
  housingCost: z.string().max(32),
  savingsAmount: z.string().max(32),
  savingsLabel: z.string().max(100),
  commitmentsAmount: z.string().max(32),
  completeCashFlow: z.boolean(),
  financialHistorySummary: z.string().max(2000),
  financialHistory: z.array(passportFinancialHistoryDraftSchema).max(72),
}).strict();

export type PassportFinancialProfile = z.infer<typeof passportFinancialProfileSchema>;

export function validatePassportFinancialProfilePeriod(
  profile: PassportFinancialProfile,
  period: "pre_arrival" | "post_arrival",
  arrivalDate: string | null,
): "arrival_required" | "history_before_arrival" | null {
  if (period === "pre_arrival") return null;
  if (!arrivalDate) return "arrival_required";
  const arrivalMonth = arrivalDate.slice(0, 7);
  return profile.financialHistory.some((entry) => entry.month < arrivalMonth)
    ? "history_before_arrival"
    : null;
}

export const evidenceDocumentTypeSchema = z.enum([
  "payslip",
  "bank_statement",
  "rent_receipt",
  "savings_statement",
  "commitment_statement",
  "proof_of_residency",
  "tax_return",
  "employment_contract",
  "transfer_receipt",
  "other",
]);

export const evidenceUploadMetadataSchema = z.object({
  documentType: evidenceDocumentTypeSchema,
  label: z.string().trim().min(1).max(120),
  countryCode: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/),
  currencyCode: z.string().trim().toUpperCase().refine(isIsoCurrencyCode, "Enter a valid ISO 4217 currency code."),
  fileName: z.string().trim().min(1).max(180),
}).strict();

export const evidenceDraftCorrectionSchema = z.object({
  correctedDraft: z.string().max(MAX_EXTRACTED_TEXT_CHARS, "Corrections must be 25,000 characters or fewer."),
  currencyCode: z.string().trim().toUpperCase()
    .refine(isIsoCurrencyCode, "Enter a valid ISO 4217 currency code.")
    .optional(),
}).strict();

export const evidenceReviewSchema = z.object({
  reviewStatus: z.enum(["under_review", "additional_information_required", "approved", "rejected"]),
  evidenceClassification: z.enum([
    "self_declared",
    "document_supported",
    "independently_verified",
    "institution_confirmed",
  ]),
  notes: z.string().trim().max(1200).default(""),
  reviewBasis: z.string().trim().max(1200).default(""),
}).strict().superRefine((value, context) => {
  if (
    ["independently_verified", "institution_confirmed"].includes(value.evidenceClassification) &&
    value.reviewBasis.length < 20
  ) {
    context.addIssue({
      code: "custom",
      path: ["reviewBasis"],
      message: "Record at least 20 characters describing the independent confirmation basis.",
    });
  }
});

export class EvidenceEncryptionUnavailableError extends Error {
  constructor() {
    super("Passport evidence encryption is not configured.");
    this.name = "EvidenceEncryptionUnavailableError";
  }
}

function encryptionKey(): Buffer {
  const encoded = process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY?.trim();
  if (!encoded) throw new EvidenceEncryptionUnavailableError();
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32 || key.toString("base64").replace(/=+$/, "") !== encoded.replace(/=+$/, "")) {
    throw new EvidenceEncryptionUnavailableError();
  }
  return key;
}

export function encryptEvidenceBytes(plainText: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plainText), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(".");
}

export function decryptEvidenceBytes(envelope: string): Buffer {
  const [version, ivEncoded, tagEncoded, ciphertextEncoded, ...extra] = envelope.split(".");
  if (version !== "v1" || !ivEncoded || !tagEncoded || !ciphertextEncoded || extra.length > 0) {
    throw new Error("Evidence content is not in a supported encrypted format.");
  }
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivEncoded, "base64"));
  decipher.setAuthTag(Buffer.from(tagEncoded, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextEncoded, "base64")),
    decipher.final(),
  ]);
}

export function encryptEvidenceJson(value: unknown): string {
  return encryptEvidenceBytes(Buffer.from(JSON.stringify(value), "utf8"));
}

export function decryptEvidenceJson<T>(envelope: string): T {
  return JSON.parse(decryptEvidenceBytes(envelope).toString("utf8")) as T;
}

export function getFinancialProfileProgress(profile: PassportFinancialProfile | null) {
  const steps = [
    { id: "employment", label: "Employment details", complete: Boolean(profile?.employmentStatus || profile?.employer || profile?.jobTitle) },
    { id: "income", label: "Income details", complete: Boolean(profile?.incomeAmount && profile?.incomeFrequency) },
    { id: "housing", label: "Housing costs", complete: Boolean(profile?.housingStatus || profile?.housingCost) },
    { id: "savings", label: "Savings", complete: Boolean(profile?.savingsAmount) },
    { id: "commitments", label: "Financial commitments", complete: Boolean(profile?.commitmentsAmount) },
    { id: "history", label: "Financial history", complete: Boolean(profile?.financialHistorySummary || profile?.financialHistory.length) },
  ];
  const completed = steps.filter((step) => step.complete).length;
  return {
    completed,
    total: steps.length,
    percent: Math.round((completed / steps.length) * 100),
    steps,
  };
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
      cell = "";
      if (rows.length >= 1000) break;
    } else {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim())) rows.push(row);
  }
  return rows;
}

export class EvidencePdfReadError extends Error {
  constructor(message = "The PDF could not be read. Upload an unlocked, non-corrupt PDF.") {
    super(message);
    this.name = "EvidencePdfReadError";
  }
}

export class EvidencePdfOcrUnavailableError extends Error {
  constructor(cause?: unknown) {
    super("Scanned-PDF reading is temporarily unavailable. Try again later or upload a text-searchable PDF or CSV.");
    this.name = "EvidencePdfOcrUnavailableError";
    if (cause !== undefined) {
      Object.defineProperty(this, "cause", { value: cause, configurable: true });
    }
  }
}

export type EvidenceExtractionMethod =
  | "csv-text-v1"
  | "pdfjs-text-v1"
  | "pdfjs-ocr-v1"
  | "pdfjs-no-text-v1";

export interface EvidenceDraft {
  text: string;
  extractionMethod: EvidenceExtractionMethod;
}

function normalizeExtractedText(value: string): string {
  return value
    .replace(/\u0000/g, " ")
    .replace(/\uFFFD/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_EXTRACTED_TEXT_CHARS);
}

type PdfCanvasAndContext = {
  canvas: { toBuffer(format: "image/png"): Buffer };
  context: CanvasRenderingContext2D;
};

type PdfCanvasFactory = {
  create(width: number, height: number): PdfCanvasAndContext;
  destroy(value: PdfCanvasAndContext): void;
};

async function extractScannedPdfText(
  pdf: PDFDocumentProxy,
): Promise<string> {
  if (pdf.numPages > MAX_EVIDENCE_OCR_PAGES) {
    throw new EvidencePdfReadError(
      `This scanned PDF has more than ${MAX_EVIDENCE_OCR_PAGES} pages. Split it into smaller files before uploading.`,
    );
  }

  let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
  try {
    await mkdir(PDF_OCR_RUNTIME_DIRECTORY, { recursive: true });
    worker = await createWorker("eng", undefined, {
      langPath: englishOcrData.langPath,
      gzip: englishOcrData.gzip,
      cachePath: PDF_OCR_RUNTIME_DIRECTORY,
      logger: () => undefined,
    });
    const canvasFactory = pdf.canvasFactory as PdfCanvasFactory;
    const pages: string[] = [];

    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const baseViewport = page.getViewport({ scale: 1 });
      const dimensionScale = Math.min(
        1,
        PDF_OCR_MAX_DIMENSION / baseViewport.width,
        PDF_OCR_MAX_DIMENSION / baseViewport.height,
      );
      const areaScale = Math.sqrt(
        PDF_OCR_MAX_PIXELS / (baseViewport.width * baseViewport.height),
      );
      const viewport = page.getViewport({ scale: Math.min(1.5, dimensionScale, areaScale) });
      const canvas = canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));

      try {
        await page.render({
          canvasContext: canvas.context,
          canvas: canvas.canvas as unknown as HTMLCanvasElement,
          viewport,
        }).promise;
        const result = await worker.recognize(canvas.canvas.toBuffer("image/png"));
        pages.push(result.data.text);
      } finally {
        canvasFactory.destroy(canvas);
        page.cleanup();
      }
    }

    return normalizeExtractedText(pages.join("\n"));
  } catch (error) {
    if (error instanceof EvidencePdfReadError) throw error;
    throw new EvidencePdfOcrUnavailableError(error);
  } finally {
    await worker?.terminate().catch(() => undefined);
  }
}

export async function extractPdfDraft(file: Buffer): Promise<EvidenceDraft> {
  if (file.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new EvidencePdfReadError("This file does not appear to be a valid PDF.");
  }

  let loadingTask: ReturnType<typeof getDocument> | null = null;
  try {
    loadingTask = getDocument({
      data: new Uint8Array(file),
      cMapUrl: pdfResourceUrl("cmaps"),
      cMapPacked: true,
      standardFontDataUrl: pdfResourceUrl("standard_fonts"),
      wasmUrl: pdfResourceUrl("wasm"),
      useSystemFonts: true,
      stopAtErrors: true,
      maxImageSize: PDF_OCR_MAX_PIXELS,
    });
    const pdf = await loadingTask.promise;
    if (pdf.numPages > MAX_EVIDENCE_PDF_PAGES) {
      throw new EvidencePdfReadError(
        `This PDF has more than ${MAX_EVIDENCE_PDF_PAGES} pages. Split it into smaller files before uploading.`,
      );
    }

    const pageTexts: string[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        const pageText = content.items
          .filter((item) => "str" in item)
          .map((item) => {
            const textItem = item as { str: string; hasEOL?: boolean };
            return `${textItem.str}${textItem.hasEOL ? "\n" : " "}`;
          })
          .join("");
        pageTexts.push(pageText);
      } finally {
        page.cleanup();
      }
    }

    const nativeText = normalizeExtractedText(pageTexts.join("\n"));
    const readableCharacters = nativeText.replace(/\s/g, "").length;
    if (readableCharacters >= PDF_OCR_MIN_NATIVE_CHARACTERS) {
      return { text: nativeText, extractionMethod: "pdfjs-text-v1" };
    }

    let ocrText: string;
    try {
      ocrText = await extractScannedPdfText(pdf);
    } catch (error) {
      if (nativeText && error instanceof EvidencePdfOcrUnavailableError) {
        return { text: nativeText, extractionMethod: "pdfjs-text-v1" };
      }
      throw error;
    }
    return {
      text: ocrText || nativeText,
      extractionMethod: ocrText ? "pdfjs-ocr-v1" : "pdfjs-no-text-v1",
    };
  } catch (error) {
    if (error instanceof EvidencePdfReadError || error instanceof EvidencePdfOcrUnavailableError) {
      throw error;
    }
    throw new EvidencePdfReadError();
  } finally {
    await loadingTask?.destroy().catch(() => undefined);
  }
}

export async function extractEvidenceDraft(file: Buffer, mimeType: string): Promise<EvidenceDraft> {
  if (mimeType === "text/csv") {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(file);
    const rows = parseCsvRows(decoded);
    return {
      text: rows.map((row) => row.join(" | ")).join("\n").slice(0, MAX_EXTRACTED_TEXT_CHARS),
      extractionMethod: "csv-text-v1",
    };
  }
  if (mimeType === "application/pdf") {
    return extractPdfDraft(file);
  }
  throw new Error("Upload a PDF or CSV file.");
}
