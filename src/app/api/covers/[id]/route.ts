import fs from "node:fs";
import { NextResponse } from "next/server";
import { getPublicationById } from "@/lib/db";
import { getCoverFilePath, isSafeStoredName } from "@/lib/storage";

export const dynamic = "force-dynamic";

function contentTypeForCover(name: string): string {
  if (name.endsWith(".svg")) return "image/svg+xml; charset=utf-8";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".jpg") || name.endsWith(".jpeg")) return "image/jpeg";
  if (name.endsWith(".webp")) return "image/webp";
  return "application/octet-stream";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    let storedName: string | null = null;

    if (isSafeStoredName(id) && !id.endsWith(".pdf")) {
      storedName = id;
    } else {
      const pub = await getPublicationById(id);
      storedName = pub?.coverStoredName ?? null;
    }

    if (!storedName) {
      return NextResponse.json({ error: "ไม่พบภาพหน้าปก" }, { status: 404 });
    }

    const filePath = getCoverFilePath(storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      return NextResponse.json({ error: "ไม่พบไฟล์ภาพหน้าปก" }, { status: 404 });
    }

    const buffer = fs.readFileSync(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentTypeForCover(storedName),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch (err) {
    console.error("GET /api/covers/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดภาพหน้าปกได้" },
      { status: 500 }
    );
  }
}
