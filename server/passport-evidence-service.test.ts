// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";
import { createCanvas } from "@napi-rs/canvas";
import { deflateSync } from "node:zlib";
import {
  decryptEvidenceBytes,
  encryptEvidenceBytes,
  EvidenceEncryptionUnavailableError,
  extractEvidenceDraft,
  passportFinancialProfileSchema,
  validatePassportFinancialProfilePeriod,
} from "./passport-evidence-service";

const originalKey = process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY;

function createPdf(content: string): Buffer {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(content, "binary")} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "binary"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "binary");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "binary");
}

function createScannedTextPdf(): Buffer {
  const width = 1_200;
  const height = 300;
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#000000";
  context.font = "bold 100px sans-serif";
  context.fillText("TOTAL 250.00", 35, 190);
  const rgba = context.getImageData(0, 0, width, height).data;
  const rgb = Buffer.alloc(width * height * 3);
  for (let pixel = 0, target = 0; pixel < rgba.length; pixel += 4) {
    rgb[target++] = rgba[pixel];
    rgb[target++] = rgba[pixel + 1];
    rgb[target++] = rgba[pixel + 2];
  }
  const compressedImage = deflateSync(rgb);
  const content = Buffer.from("q 550 0 0 137 31 80 cm /Im1 Do Q", "ascii");
  const imageStream = Buffer.concat([
    Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${compressedImage.length} >>\nstream\n`, "ascii"),
    compressedImage,
    Buffer.from("\nendstream", "ascii"),
  ]);
  const objects = [
    Buffer.from("<< /Type /Catalog /Pages 2 0 R >>", "ascii"),
    Buffer.from("<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "ascii"),
    Buffer.from("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 300] /Resources << /XObject << /Im1 5 0 R >> >> /Contents 4 0 R >>", "ascii"),
    Buffer.concat([
      Buffer.from(`<< /Length ${content.length} >>\nstream\n`, "ascii"),
      content,
      Buffer.from("\nendstream", "ascii"),
    ]),
    imageStream,
  ];
  const parts = [Buffer.from("%PDF-1.4\n", "ascii")];
  const offsets: number[] = [];
  let length = parts[0].length;
  objects.forEach((object, index) => {
    offsets.push(length);
    const prefix = Buffer.from(`${index + 1} 0 obj\n`, "ascii");
    const suffix = Buffer.from("\nendobj\n", "ascii");
    parts.push(prefix, object, suffix);
    length += prefix.length + object.length + suffix.length;
  });
  const xrefOffset = length;
  const xref = [
    `xref\n0 ${objects.length + 1}\n`,
    "0000000000 65535 f \n",
    ...offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`,
  ].join("");
  parts.push(Buffer.from(xref, "ascii"));
  return Buffer.concat(parts);
}

afterEach(() => {
  if (originalKey === undefined) delete process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY;
  else process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY = originalKey;
});

describe("Passport evidence intake safeguards", () => {
  it("encrypts stored content and rejects ciphertext tampering", () => {
    process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const plain = Buffer.from("private statement content", "utf8");
    const encrypted = encryptEvidenceBytes(plain);
    expect(encrypted).not.toContain(plain.toString("utf8"));
    expect(decryptEvidenceBytes(encrypted).toString("utf8")).toBe("private statement content");
    const [version, iv, tag, ciphertext] = encrypted.split(".");
    const changedTag = `${tag[0] === "A" ? "B" : "A"}${tag.slice(1)}`;
    expect(() => decryptEvidenceBytes([version, iv, changedTag, ciphertext].join("."))).toThrow();
  });

  it("fails closed when the encryption key is missing", () => {
    delete process.env.PASSPORT_EVIDENCE_ENCRYPTION_KEY;
    expect(() => encryptEvidenceBytes(Buffer.from("private"))).toThrow(EvidenceEncryptionUnavailableError);
  });

  it("extracts CSV text as an editable draft and rejects malformed UTF-8", () => {
    const csv = Buffer.from('month,description,amount\n2026-10,"Salary, October",2500\n', "utf8");
    return expect(extractEvidenceDraft(csv, "text/csv")).resolves.toMatchObject({
      text: expect.stringContaining("Salary, October"),
      extractionMethod: "csv-text-v1",
    }).then(() => expect(extractEvidenceDraft(Buffer.from([0xff, 0xfe]), "text/csv")).rejects.toThrow());
  });

  it("extracts real PDF text with PDF.js and marks it as an unverified draft", async () => {
    const result = await extractEvidenceDraft(
      createPdf(`BT /F1 12 Tf 72 720 Td (${("Statement total, account activity, and available balance. ").repeat(8)}) Tj ET`),
      "application/pdf",
    );
    expect(result).toMatchObject({
      text: expect.stringContaining("Statement total"),
      extractionMethod: "pdfjs-text-v1",
    });
    await expect(extractEvidenceDraft(Buffer.from("not a pdf"), "application/pdf"))
      .rejects.toThrow(/valid PDF/);
  });

  it("runs local OCR when a valid PDF has no text layer", async () => {
    const result = await extractEvidenceDraft(createPdf("q Q"), "application/pdf");
    expect(result.extractionMethod).toBe("pdfjs-no-text-v1");
  });

  it("reads text baked into a scanned PDF page with local OCR", async () => {
    const result = await extractEvidenceDraft(createScannedTextPdf(), "application/pdf");
    expect(result.extractionMethod).toBe("pdfjs-ocr-v1");
    expect(result.text).toMatch(/TOTAL\s*250[.,]00/i);
  }, 20_000);

  it("accepts valid currencies even when scoring conversion is not yet approved", () => {
    expect(passportFinancialProfileSchema.parse({
      countryCode: "GB",
      currencyCode: "EUR",
      incomeAmount: "",
      housingCost: "",
      savingsAmount: "",
      commitmentsAmount: "",
      financialHistorySummary: "",
      financialHistory: [],
    }).currencyCode).toBe("EUR");
    expect(() => passportFinancialProfileSchema.parse({
      countryCode: "GB",
      currencyCode: "FOO",
      incomeAmount: "",
      housingCost: "",
      savingsAmount: "",
      commitmentsAmount: "",
      financialHistorySummary: "",
      financialHistory: [],
    })).toThrow();
  });

  it("keeps Post-Arrival history from predating the confirmed arrival month", () => {
    const profile = passportFinancialProfileSchema.parse({
      countryCode: "GB",
      currencyCode: "GBP",
      incomeAmount: "",
      housingCost: "",
      savingsAmount: "",
      commitmentsAmount: "",
      financialHistorySummary: "",
      financialHistory: [{
        id: "7dcf2e87-c8b9-4eae-8d31-3c7454e173a8",
        month: "2026-03",
        label: "Income",
        countryCode: "GB",
        currencyCode: "GBP",
        incomeAmount: "2000",
        incomeFrequency: "monthly",
        incomeCategory: "salary",
        recurring: true,
        variable: false,
        savingsAmount: "",
        savingsLabel: "",
        expensesAmount: "",
        completeCashFlow: false,
      }],
    });

    expect(validatePassportFinancialProfilePeriod(profile, "pre_arrival", null)).toBeNull();
    expect(validatePassportFinancialProfilePeriod(profile, "post_arrival", null)).toBe("arrival_required");
    expect(validatePassportFinancialProfilePeriod(profile, "post_arrival", "2026-04-20"))
      .toBe("history_before_arrival");
    expect(validatePassportFinancialProfilePeriod(profile, "post_arrival", "2026-03-15")).toBeNull();
  });
});
