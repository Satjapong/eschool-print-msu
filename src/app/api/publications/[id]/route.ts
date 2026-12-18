import { NextResponse } from "next/server";
import {
  deletePublication,
  getPublicationById,
  updatePublicationMetadata,
  updatePublicationStatus,
} from "@/lib/db";
import type { ProductionStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set<ProductionStatus>([
  "waiting",
  "printing",
  "ready",
]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const publication = await getPublicationById(id);
    if (!publication) {
      return NextResponse.json({ error: "ไม่พบรายการเอกสาร" }, { status: 404 });
    }
    return NextResponse.json({ publication });
  } catch (err) {
    console.error("GET /api/publications/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลเอกสารได้" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      status?: ProductionStatus;
      title?: string;
      subject?: string;
      teacherName?: string;
      notes?: string;
    };

    let updated = null;
    if (body.status !== undefined) {
      if (!VALID_STATUSES.has(body.status)) {
        return NextResponse.json(
          { error: "สถานะการผลิตไม่ถูกต้อง" },
          { status: 400 }
        );
      }
      updated = await updatePublicationStatus(id, body.status);
    }

    if (
      body.title !== undefined ||
      body.subject !== undefined ||
      body.teacherName !== undefined ||
      body.notes !== undefined
    ) {
      updated = await updatePublicationMetadata(id, {
        title: body.title,
        subject: body.subject,
        teacherName: body.teacherName,
        notes: body.notes,
      });
    }

    if (!updated) {
      return NextResponse.json(
        { error: "ไม่พบรายการเอกสารที่ต้องการอัปเดต" },
        { status: 404 }
      );
    }

    return NextResponse.json({ publication: updated });
  } catch (err) {
    console.error("PATCH /api/publications/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถอัปเดตข้อมูลเอกสารได้" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const deleted = await deletePublication(id);
    if (!deleted) {
      return NextResponse.json(
        { error: "ไม่พบรายการเอกสารที่ต้องการลบ" },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/publications/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบรายการเอกสารได้" },
      { status: 500 }
    );
  }
}
