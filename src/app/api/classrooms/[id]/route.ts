import { NextResponse } from "next/server";
import { deleteClassroom, updateClassroom } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "รหัสห้องเรียนไม่ถูกต้อง" }, { status: 400 });
    }

    const body = (await request.json()) as {
      grade?: string;
      name?: string;
      studentCount?: number;
    };

    if (body.studentCount !== undefined) {
      const cnt = Number(body.studentCount);
      if (!Number.isFinite(cnt) || cnt < 1 || cnt > 500) {
        return NextResponse.json(
          { error: "จำนวนนักเรียนต้องอยู่ระหว่าง 1–500 คน" },
          { status: 400 }
        );
      }
    }

    const classroom = await updateClassroom(numericId, {
      grade: body.grade,
      name: body.name,
      studentCount:
        body.studentCount !== undefined ? Number(body.studentCount) : undefined,
    });

    if (!classroom) {
      return NextResponse.json({ error: "ไม่พบห้องเรียนที่ต้องการแก้ไข" }, { status: 404 });
    }

    return NextResponse.json({ classroom });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "มีชื่อห้องเรียนนี้อยู่ในระบบแล้ว" },
        { status: 409 }
      );
    }
    console.error("PATCH /api/classrooms/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถแก้ไขข้อมูลห้องเรียนได้" },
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
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "รหัสห้องเรียนไม่ถูกต้อง" }, { status: 400 });
    }

    const deleted = await deleteClassroom(numericId);
    if (!deleted) {
      return NextResponse.json({ error: "ไม่พบห้องเรียนที่ต้องการลบ" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/classrooms/[id] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถลบห้องเรียนได้" },
      { status: 500 }
    );
  }
}
