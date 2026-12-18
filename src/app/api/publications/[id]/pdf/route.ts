import fs from "node:fs";
import { NextResponse } from "next/server";
import { getPublicationById } from "@/lib/db";
import { getPdfFilePath } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const pub = await getPublicationById(id);
    if (!pub) {
      return NextResponse.json({ error: "ไม่พบรายการเอกสาร" }, { status: 404 });
    }

    const filePath = getPdfFilePath(pub.pdfStoredName);
    if (!filePath || !fs.existsSync(filePath)) {
      return NextResponse.json({ error: "ไม่พบไฟล์ PDF ต้นฉบับ" }, { status: 404 });
    }

    const buffer = fs.readFileSync(filePath);
    const encodedFilename = encodeURIComponent(pub.pdfFilename || `${pub.id}.pdf`);

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="document.pdf"; filename*=UTF-8''${encodedFilename}`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch (err) {
    console.error("GET /api/publications/[id]/pdf error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถดาวน์โหลดไฟล์ PDF ได้" },
      { status: 500 }
    );
  }
}
