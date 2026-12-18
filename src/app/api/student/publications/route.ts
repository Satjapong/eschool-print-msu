import { NextResponse } from "next/server";
import { listClassrooms, listStudentPublicationsByClassroom } from "@/lib/db";
import { round2 } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const classroomIdParam = searchParams.get("classroomId");
    const classroomId = Number(classroomIdParam);

    if (!Number.isInteger(classroomId) || classroomId <= 0) {
      return NextResponse.json(
        { error: "กรุณาระบุห้องเรียนให้ถูกต้อง" },
        { status: 400 }
      );
    }

    const classrooms = await listClassrooms();
    const classroom = classrooms.find((c) => c.id === classroomId) ?? null;
    if (!classroom) {
      return NextResponse.json({ error: "ไม่พบข้อมูลห้องเรียน" }, { status: 404 });
    }

    const items = await listStudentPublicationsByClassroom(classroomId);
    const totalAmount = round2(
      items.reduce((sum, item) => sum + item.sellingPrice, 0)
    );

    return NextResponse.json({
      classroom,
      items,
      summary: {
        totalBooks: items.length,
        totalAmount,
        readyCount: items.filter((i) => i.status === "ready").length,
      },
    });
  } catch (err) {
    console.error("GET /api/student/publications error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายการหนังสือประจำห้องเรียนได้" },
      { status: 500 }
    );
  }
}
