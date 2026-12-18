import fs from "node:fs";
import { NextResponse } from "next/server";
import { createPublication, listPublications } from "@/lib/db";
import { formatColorPageSpec, parseColorPageSpec } from "@/lib/pricing";
import { countPdfPages, getPdfFilePath, isSafeStoredName } from "@/lib/storage";
import type {
  BindingType,
  ColorMode,
  MarkupMode,
  PaperSize,
  PrintSides,
  RoundingMode,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const COLOR_MODES = new Set<ColorMode>(["bw", "color", "mixed"]);
const PRINT_SIDES = new Set<PrintSides>(["single", "double"]);
const PAPER_SIZES = new Set<PaperSize>(["A4", "B5"]);
const BINDING_TYPES = new Set<BindingType>(["staple", "tape", "comb", "perfect"]);
const MARKUP_MODES = new Set<MarkupMode>(["fixed", "percent", "target"]);
const ROUNDING_MODES = new Set<RoundingMode>(["none", "ceil_1", "ceil_5", "ceil_10"]);

export async function GET() {
  try {
    const publications = await listPublications();
    return NextResponse.json({ publications });
  } catch (err) {
    console.error("GET /api/publications error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการเอกสารได้" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;

    const title = String(body.title ?? "").trim();
    const subject = String(body.subject ?? "").trim();
    const teacherName = String(body.teacherName ?? "").trim();
    const notes = String(body.notes ?? "").trim();
    const pdfFilename = String(body.pdfFilename ?? "").trim();
    const pdfStoredName = String(body.pdfStoredName ?? "").trim();
    const coverStoredName = body.coverStoredName
      ? String(body.coverStoredName).trim()
      : null;

    if (!title || !subject || !teacherName) {
      return NextResponse.json(
        { error: "กรุณากรอกชื่อเอกสาร วิชา และชื่อครูผู้สอนให้ครบถ้วน" },
        { status: 400 }
      );
    }

    const pdfPath = getPdfFilePath(pdfStoredName);
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      return NextResponse.json(
        { error: "ไม่พบไฟล์ PDF ที่อัปโหลด กรุณาอัปโหลดไฟล์ใหม่อีกครั้ง" },
        { status: 400 }
      );
    }

    if (coverStoredName && !isSafeStoredName(coverStoredName)) {
      return NextResponse.json(
        { error: "ชื่อไฟล์ภาพหน้าปกไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    // Re-verify authoritative page count directly from stored PDF
    const pdfBytes = fs.readFileSync(pdfPath);
    const verifiedPageCount = await countPdfPages(new Uint8Array(pdfBytes));

    const colorMode = String(body.colorMode ?? "bw") as ColorMode;
    const printSides = String(body.printSides ?? "double") as PrintSides;
    const paperSize = String(body.paperSize ?? "A4") as PaperSize;
    const bindingType = String(body.bindingType ?? "comb") as BindingType;
    const markupMode = String(body.markupMode ?? "fixed") as MarkupMode;
    const roundingMode = String(body.roundingMode ?? "ceil_5") as RoundingMode;

    if (
      !COLOR_MODES.has(colorMode) ||
      !PRINT_SIDES.has(printSides) ||
      !PAPER_SIZES.has(paperSize) ||
      !BINDING_TYPES.has(bindingType) ||
      !MARKUP_MODES.has(markupMode) ||
      !ROUNDING_MODES.has(roundingMode)
    ) {
      return NextResponse.json(
        { error: "ข้อมูลสเปกการพิมพ์หรือรูปแบบการตั้งราคาไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const rawColorPageSpec = String(body.colorPageSpec ?? "").trim();
    const parsedColorPages =
      colorMode === "mixed" && rawColorPageSpec
        ? parseColorPageSpec(rawColorPageSpec, verifiedPageCount)
        : [];
    const normalizedColorPageSpec =
      colorMode === "mixed" && parsedColorPages.length > 0
        ? formatColorPageSpec(parsedColorPages)
        : "";
    const colorPages =
      colorMode === "mixed" && parsedColorPages.length > 0
        ? parsedColorPages.length
        : Math.min(
            verifiedPageCount,
            Math.max(0, Math.floor(Number(body.colorPages ?? 0) || 0))
          );
    const includeColorCover = Boolean(body.includeColorCover);
    const markupValue = Number(body.markupValue ?? 0);
    const extraCopies = Math.max(0, Math.floor(Number(body.extraCopies ?? 0) || 0));

    if (!Number.isFinite(markupValue) || markupValue < 0) {
      return NextResponse.json(
        { error: "ค่ากำไรหรือราคาขายต้องเป็นตัวเลขที่ไม่ติดลบ" },
        { status: 400 }
      );
    }

    const rawRoomIds = Array.isArray(body.classroomIds) ? body.classroomIds : [];
    const classroomIds = rawRoomIds
      .map((x) => Number(x))
      .filter((x) => Number.isInteger(x) && x > 0);

    if (classroomIds.length === 0) {
      return NextResponse.json(
        { error: "กรุณาเลือกห้องเรียนอย่างน้อย 1 ห้อง" },
        { status: 400 }
      );
    }

    const publication = await createPublication({
      title,
      subject,
      teacherName,
      notes,
      pdfFilename: pdfFilename || pdfStoredName,
      pdfStoredName,
      coverStoredName,
      pageCount: verifiedPageCount,
      colorMode,
      colorPages,
      colorPageSpec: normalizedColorPageSpec,
      printSides,
      paperSize,
      bindingType,
      includeColorCover,
      markupMode,
      markupValue,
      roundingMode,
      extraCopies,
      classroomIds,
    });

    return NextResponse.json({ publication }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "ไม่สามารถบันทึกรายการเอกสารได้";
    console.error("POST /api/publications error:", err);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
