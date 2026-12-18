import { NextResponse } from "next/server";
import { createClassroom, listClassrooms } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const classrooms = await listClassrooms();
    return NextResponse.json({ classrooms });
  } catch (err) {
    console.error("GET /api/classrooms error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลห้องเรียนได้" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      grade?: string;
      name?: string;
      studentCount?: number;
    };

    const grade = String(body.grade ?? "").trim();
    const name = String(body.name ?? "").trim();
    const studentCount = Number(body.studentCount);

    if (!grade || !name) {
      return NextResponse.json(
        { error: "กรุณาระบุระดับชั้นและชื่อห้องเรียน" },
        { status: 400 }
      );
    }
    if (!Number.isFinite(studentCount) || studentCount < 1 || studentCount > 500) {
      return NextResponse.json(
        { error: "จำนวนนักเรียนต้องอยู่ระหว่าง 1–500 คน" },
        { status: 400 }
      );
    }

    const classroom = await createClassroom({ grade, name, studentCount });
    return NextResponse.json({ classroom }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("UNIQUE")) {
      return NextResponse.json(
        { error: "มีชื่อห้องเรียนนี้อยู่ในระบบแล้ว" },
        { status: 409 }
      );
    }
    console.error("POST /api/classrooms error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถเพิ่มห้องเรียนได้" },
      { status: 500 }
    );
  }
}
