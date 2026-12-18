import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import {
  countPdfPages,
  ensureStorageDirs,
  getCoverFilePath,
  getPdfFilePath,
} from "@/lib/storage";

export const dynamic = "force-dynamic";

const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request: Request) {
  try {
    ensureStorageDirs();
    const formData = await request.formData();
    const pdfEntry = formData.get("file");

    if (!(pdfEntry instanceof File)) {
      return NextResponse.json(
        { error: "กรุณาเลือกไฟล์ PDF ที่ต้องการอัปโหลด" },
        { status: 400 }
      );
    }

    if (pdfEntry.size === 0 || pdfEntry.size > MAX_PDF_BYTES) {
      return NextResponse.json(
        { error: "ขนาดไฟล์ PDF ต้องไม่ว่างเปล่าและไม่เกิน 50 MB" },
        { status: 400 }
      );
    }

    const pdfBytes = new Uint8Array(await pdfEntry.arrayBuffer());
    // Verify PDF magic bytes (%PDF-)
    const header = new TextDecoder("ascii").decode(pdfBytes.subarray(0, 5));
    if (header !== "%PDF-") {
      return NextResponse.json(
        { error: "ไฟล์ที่อัปโหลดไม่ใช่ไฟล์ PDF ที่ถูกต้อง" },
        { status: 400 }
      );
    }

    let pageCount: number;
    try {
      pageCount = await countPdfPages(pdfBytes);
    } catch {
      return NextResponse.json(
        { error: "ไม่สามารถอ่านจำนวนหน้าจากไฟล์ PDF นี้ได้ กรุณาตรวจสอบว่าไฟล์ไม่เสียหาย" },
        { status: 400 }
      );
    }

    if (!pageCount || pageCount < 1) {
      return NextResponse.json(
        { error: "ไฟล์ PDF ต้องมีอย่างน้อย 1 หน้า" },
        { status: 400 }
      );
    }

    const token = randomUUID().replaceAll("-", "").slice(0, 16);
    const pdfStoredName = `doc_${token}.pdf`;
    const pdfPath = getPdfFilePath(pdfStoredName);
    if (!pdfPath) {
      throw new Error("Invalid generated PDF filename");
    }
    fs.writeFileSync(pdfPath, pdfBytes);

    let coverStoredName: string | null = null;
    const coverEntry = formData.get("cover");
    if (coverEntry instanceof File && coverEntry.size > 0 && coverEntry.size <= MAX_COVER_BYTES) {
      const mime = coverEntry.type.toLowerCase();
      const ext =
        mime === "image/png"
          ? "png"
          : mime === "image/jpeg" || mime === "image/jpg"
            ? "jpg"
            : mime === "image/webp"
              ? "webp"
              : null;

      if (ext) {
        const candidate = `cover_${token}.${ext}`;
        const coverPath = getCoverFilePath(candidate);
        if (coverPath) {
          const coverBytes = new Uint8Array(await coverEntry.arrayBuffer());
          fs.writeFileSync(coverPath, coverBytes);
          coverStoredName = candidate;
        }
      }
    }

    return NextResponse.json({
      pdfFilename: pdfEntry.name || "document.pdf",
      pdfStoredName,
      coverStoredName,
      pageCount,
      fileSizeBytes: pdfEntry.size,
      coverPreviewUrl: coverStoredName ? `/api/covers/${coverStoredName}` : null,
    });
  } catch (err) {
    console.error("POST /api/upload-pdf error:", err);
    return NextResponse.json(
      { error: "เกิดข้อผิดพลาดระหว่างอัปโหลดไฟล์ PDF" },
      { status: 500 }
    );
  }
}
