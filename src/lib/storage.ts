import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export const STORAGE_ROOT = process.env.STORAGE_DIR
  ? path.resolve(process.env.STORAGE_DIR)
  : process.env.VERCEL
    ? path.join(os.tmpdir(), "eschool-print-storage")
    : path.join(process.cwd(), "storage");
export const PDF_DIR = path.join(STORAGE_ROOT, "pdfs");
export const COVER_DIR = path.join(STORAGE_ROOT, "covers");
export const DB_PATH = path.join(STORAGE_ROOT, "eschool-print.db");

export function ensureStorageDirs(): void {
  fs.mkdirSync(STORAGE_ROOT, { recursive: true });
  fs.mkdirSync(PDF_DIR, { recursive: true });
  fs.mkdirSync(COVER_DIR, { recursive: true });
}

const SAFE_NAME_RE = /^[a-zA-Z0-9_-]+\.(pdf|png|jpg|jpeg|webp|svg)$/;

export function isSafeStoredName(name: string): boolean {
  return SAFE_NAME_RE.test(name);
}

export function getPdfFilePath(storedName: string): string | null {
  if (!isSafeStoredName(storedName) || !storedName.endsWith(".pdf")) {
    return null;
  }
  return path.join(PDF_DIR, storedName);
}

export function getCoverFilePath(storedName: string): string | null {
  if (!isSafeStoredName(storedName)) {
    return null;
  }
  return path.join(COVER_DIR, storedName);
}

export function removeFileIfExists(filePath: string | null): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function countPdfPages(buffer: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
  return doc.getPageCount();
}

function toWinAnsiSafe(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
}

export async function generateSamplePdf(params: {
  storedName: string;
  englishTitle: string;
  englishSubtitle: string;
  courseCode: string;
  pageCount: number;
  accentHex: [number, number, number];
}): Promise<void> {
  ensureStorageDirs();
  const target = getPdfFilePath(params.storedName);
  if (!target || fs.existsSync(target)) return;

  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const [r, g, b] = params.accentHex;
  const safeCode = toWinAnsiSafe(params.courseCode);
  const safeTitle = toWinAnsiSafe(params.englishTitle);
  const safeSubtitle = toWinAnsiSafe(params.englishSubtitle);

  // Cover page (Page 1)
  const cover = pdfDoc.addPage([595.28, 841.89]); // A4
  cover.drawRectangle({
    x: 0,
    y: 0,
    width: 595.28,
    height: 841.89,
    color: rgb(0.965, 0.961, 0.945),
  });
  cover.drawRectangle({
    x: 0,
    y: 590,
    width: 595.28,
    height: 251.89,
    color: rgb(1, 0.804, 0.133), // #FFCD22
  });
  cover.drawRectangle({
    x: 0,
    y: 576,
    width: 595.28,
    height: 14,
    color: rgb(0.227, 0.227, 0.239), // #3a3a3d
  });
  cover.drawText("SATIT MSU eSchool Print", {
    x: 48,
    y: 785,
    size: 13,
    font: fontBold,
    color: rgb(0.106, 0.106, 0.11),
  });
  cover.drawText(safeCode, {
    x: 48,
    y: 745,
    size: 15,
    font: fontBold,
    color: rgb(0.227, 0.227, 0.239),
  });
  cover.drawText(safeTitle, {
    x: 48,
    y: 685,
    size: 26,
    font: fontBold,
    color: rgb(0.106, 0.106, 0.11),
    maxWidth: 495,
  });
  cover.drawText(safeSubtitle, {
    x: 48,
    y: 632,
    size: 14,
    font: fontRegular,
    color: rgb(0.227, 0.227, 0.239),
    maxWidth: 495,
  });
  cover.drawRectangle({
    x: 48,
    y: 460,
    width: 499,
    height: 76,
    color: rgb(r, g, b),
    opacity: 0.14,
  });
  cover.drawText(
    `Sample Teaching Material PDF (${params.pageCount} pages) - Demonstration File`,
    {
      x: 68,
      y: 492,
      size: 12,
      font: fontBold,
      color: rgb(0.15, 0.15, 0.16),
    }
  );
  cover.drawText(
    "Demonstration School of Mahasarakham University (Secondary)",
    {
      x: 48,
      y: 58,
      size: 11,
      font: fontRegular,
      color: rgb(0.35, 0.35, 0.37),
    }
  );

  // Remaining pages
  for (let i = 2; i <= params.pageCount; i++) {
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawText(`${safeCode} - ${safeTitle}`, {
      x: 48,
      y: 795,
      size: 10,
      font: fontBold,
      color: rgb(0.45, 0.45, 0.48),
    });
    page.drawLine({
      start: { x: 48, y: 785 },
      end: { x: 547, y: 785 },
      thickness: 1,
      color: rgb(0.88, 0.87, 0.84),
    });
    page.drawText(`Lesson Sheet / Practice Page ${i} of ${params.pageCount}`, {
      x: 48,
      y: 740,
      size: 15,
      font: fontBold,
      color: rgb(0.12, 0.12, 0.13),
    });
    page.drawText(
      "Generated sample PDF page for Satit MSU eSchool Print MVP demonstration.",
      {
        x: 48,
        y: 710,
        size: 11,
        font: fontRegular,
        color: rgb(0.35, 0.35, 0.38),
      }
    );
    page.drawText(`Page ${i}`, {
      x: 276,
      y: 36,
      size: 10,
      font: fontRegular,
      color: rgb(0.45, 0.45, 0.48),
    });
  }

  const bytes = await pdfDoc.save();
  fs.writeFileSync(target, bytes);
}

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapThaiText(text: string, maxChars: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxChars) {
      current = (current + " " + w).trim();
    } else {
      if (current) lines.push(current);
      if (w.length > maxChars) {
        for (let i = 0; i < w.length; i += maxChars) {
          lines.push(w.slice(i, i + maxChars));
        }
        current = "";
      } else {
        current = w;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

export function generateSampleCoverSvg(params: {
  storedName: string;
  title: string;
  subject: string;
  teacherName: string;
  courseCode: string;
  pageCount: number;
  accentColor: string;
  bindingLabel: string;
}): void {
  ensureStorageDirs();
  const target = getCoverFilePath(params.storedName);
  if (!target || fs.existsSync(target)) return;

  const titleLines = wrapThaiText(params.title, 20);
  const titleSvg = titleLines
    .map(
      (line, idx) =>
        `<text x="40" y="${238 + idx * 36}" font-family="'Noto Sans Thai', sans-serif" font-size="26" font-weight="700" fill="#1b1b1c">${escapeXml(line)}</text>`
    )
    .join("\n");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="420" height="594" viewBox="0 0 420 594">
  <rect width="420" height="594" fill="#f6f5f1"/>
  <rect width="420" height="176" fill="#FFCD22"/>
  <polygon points="270,0 420,0 420,176 220,176" fill="#3a3a3d"/>
  <polygon points="256,0 272,0 222,176 206,176" fill="#ffffff"/>
  <polygon points="348,38 386,60 386,104 348,126 310,104 310,60" fill="none" stroke="#FFCD22" stroke-width="5" opacity="0.5"/>
  <text x="40" y="54" font-family="'Noto Sans Thai', sans-serif" font-size="13" font-weight="700" fill="#1b1b1c">eSchool Print · สาธิต มมส.</text>
  <rect x="40" y="76" width="144" height="32" rx="16" fill="#1b1b1c"/>
  <text x="112" y="97" text-anchor="middle" font-family="'Noto Sans Thai', sans-serif" font-size="13" font-weight="700" fill="#FFCD22">${escapeXml(params.courseCode)}</text>
  <text x="40" y="144" font-family="'Noto Sans Thai', sans-serif" font-size="15" font-weight="600" fill="#1b1b1c">${escapeXml(params.subject)}</text>
  <rect x="40" y="198" width="56" height="6" rx="3" fill="${escapeXml(params.accentColor)}"/>
  ${titleSvg}
  <rect x="40" y="388" width="340" height="104" rx="16" fill="#ffffff" stroke="#e4e2db" stroke-width="1.5"/>
  <text x="60" y="422" font-family="'Noto Sans Thai', sans-serif" font-size="13" font-weight="600" fill="#5a5a5e">ครูผู้สอน</text>
  <text x="60" y="446" font-family="'Noto Sans Thai', sans-serif" font-size="17" font-weight="700" fill="#1b1b1c">${escapeXml(params.teacherName)}</text>
  <text x="60" y="474" font-family="'Noto Sans Thai', sans-serif" font-size="13" font-weight="600" fill="#644c00">${escapeXml(params.pageCount + " หน้า · " + params.bindingLabel)}</text>
  <rect x="0" y="544" width="420" height="50" fill="#3a3a3d"/>
  <rect x="0" y="538" width="420" height="6" fill="#FFCD22"/>
  <text x="40" y="574" font-family="'Noto Sans Thai', sans-serif" font-size="12" font-weight="600" fill="#f3f3f1">โรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)</text>
</svg>`;

  fs.writeFileSync(target, svg, "utf8");
}
