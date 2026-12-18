"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Eye,
  FileText,
  Loader2,
  Lock,
  X,
} from "lucide-react";
import {
  BINDING_LABELS,
  COLOR_MODE_LABELS,
  PAPER_SIZE_LABELS,
  PRINT_SIDES_LABELS,
  formatBaht,
} from "@/lib/pricing";
import type { Classroom, StudentPublicationItem } from "@/lib/types";
import { StatusBadge } from "./MsuIcons";

interface StudentViewProps {
  classrooms: Classroom[];
  selectedClassroomId: number | null;
  onSelectClassroom: (id: number) => void;
  refreshNonce: number;
}

interface StudentApiResponse {
  classroom: Classroom;
  items: StudentPublicationItem[];
  summary: {
    totalBooks: number;
    totalAmount: number;
    readyCount: number;
  };
}

export function StudentView({
  classrooms,
  selectedClassroomId,
  onSelectClassroom,
  refreshNonce,
}: StudentViewProps) {
  const [data, setData] = useState<StudentApiResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] =
    useState<StudentPublicationItem | null>(null);
  const [selectedGrade, setSelectedGrade] = useState<string>("ม.5");

  const activeRoomId = useMemo(() => {
    if (
      selectedClassroomId &&
      classrooms.some((c) => c.id === selectedClassroomId)
    ) {
      return selectedClassroomId;
    }
    const defaultM5 = classrooms.find((c) => c.name === "ม.5/1");
    return defaultM5?.id ?? classrooms[0]?.id ?? null;
  }, [classrooms, selectedClassroomId]);

  const roomsByGrade = useMemo(() => {
    const map = new Map<string, Classroom[]>();
    for (const room of classrooms) {
      const list = map.get(room.grade) ?? [];
      list.push(room);
      map.set(room.grade, list);
    }
    return Array.from(map.entries());
  }, [classrooms]);

  useEffect(() => {
    const room = classrooms.find((c) => c.id === activeRoomId);
    if (room) setSelectedGrade(room.grade);
  }, [activeRoomId, classrooms]);

  const roomsInSelectedGrade = useMemo(() => {
    return (
      roomsByGrade.find(([g]) => g === selectedGrade)?.[1] ??
      roomsByGrade[0]?.[1] ??
      []
    );
  }, [roomsByGrade, selectedGrade]);

  useEffect(() => {
    if (!activeRoomId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/student/publications?classroomId=${activeRoomId}`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as StudentApiResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "ไม่สามารถโหลดรายการหนังสือได้");
        }
        if (!cancelled) setData(json);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRoomId, refreshNonce]);

  return (
    <div className="space-y-8">
      {/* Page Title & Quick Room Selector */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            รายการเอกสารประกอบการเรียน
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--soft)" }}>
            เลือกชั้นเรียนและห้องเรียน เพื่อตรวจสอบรายการหนังสือและราคาที่ต้องชำระ
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="student-room-select"
            className="text-xs font-medium"
            style={{ color: "var(--soft)" }}
          >
            เลือกห้อง:
          </label>
          <select
            id="student-room-select"
            value={activeRoomId ?? ""}
            onChange={(e) => onSelectClassroom(Number(e.target.value))}
            className="msu-input px-3 py-2 text-sm font-semibold"
          >
            {roomsByGrade.map(([grade, rooms]) => (
              <optgroup key={grade} label={`ระดับชั้น ${grade}`}>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    ห้อง {r.name} ({r.studentCount} คน)
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      </div>

      {/* Clean Grade + Room Navigation Card */}
      <div className="msu-card overflow-hidden">
        {/* Grade Tabs Row */}
        <div
          className="flex overflow-x-auto border-b px-3 sm:px-5"
          style={{ borderColor: "var(--line)" }}
        >
          {roomsByGrade.map(([grade, rooms]) => {
            const isGradeActive = grade === selectedGrade;
            return (
              <button
                key={grade}
                type="button"
                onClick={() => {
                  setSelectedGrade(grade);
                  if (rooms[0] && !rooms.some((r) => r.id === activeRoomId)) {
                    onSelectClassroom(rooms[0].id);
                  }
                }}
                className="relative shrink-0 px-4 py-3 text-sm transition"
                style={{
                  color: isGradeActive ? "var(--ink)" : "var(--soft)",
                  fontWeight: isGradeActive ? 700 : 500,
                }}
              >
                {grade}
                <span
                  className="ml-1 text-xs tabular-nums"
                  style={{ color: "var(--muted)" }}
                >
                  ({rooms.length})
                </span>
                {isGradeActive && (
                  <span
                    className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-t-full"
                    style={{ backgroundColor: "var(--yellow)" }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Rooms Grid Strip */}
        <div
          className="flex flex-wrap gap-1.5 p-3.5 sm:px-5"
          style={{ backgroundColor: "var(--card-subtle)" }}
        >
          {roomsInSelectedGrade.map((room) => {
            const active = room.id === activeRoomId;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => onSelectClassroom(room.id)}
                className="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm"
                style={
                  active
                    ? {
                        backgroundColor: "var(--yellow)",
                        color: "#18181a",
                        fontWeight: 700,
                      }
                    : {
                        backgroundColor: "var(--card)",
                        color: "var(--ink)",
                        border: "1px solid var(--line)",
                      }
                }
              >
                {room.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content */}
      {loading && !data ? (
        <div className="msu-card flex items-center justify-center gap-3 py-14">
          <Loader2
            className="h-5 w-5 animate-spin"
            style={{ color: "var(--focus)" }}
          />
          <span className="text-sm" style={{ color: "var(--soft)" }}>
            กำลังโหลดรายการห้องเรียน...
          </span>
        </div>
      ) : error ? (
        <div
          className="rounded-[12px] p-4 text-sm font-medium"
          style={{
            backgroundColor: "var(--danger-bg)",
            color: "var(--danger-text)",
          }}
        >
          {error}
        </div>
      ) : data ? (
        <div className="space-y-5">
          {/* Restrained Room Summary Header with MSU Gold Left Stripe */}
          <div
            className="msu-card flex flex-col justify-between gap-4 border-l-4 p-5 sm:flex-row sm:items-center sm:px-6"
            style={{ borderLeftColor: "var(--yellow)" }}
          >
            <div>
              <p className="text-xs font-semibold" style={{ color: "var(--soft)" }}>
                ห้องเรียน {data.classroom.name} · นักเรียน{" "}
                {data.classroom.studentCount} คน
              </p>
              <h3 className="mt-0.5 text-lg font-bold sm:text-xl">
                รายการที่ต้องซื้อทั้งหมด{" "}
                <span className="tabular-nums">{data.summary.totalBooks}</span>{" "}
                เล่ม
                {data.summary.readyCount > 0 && (
                  <span
                    className="ml-2 text-sm font-medium"
                    style={{ color: "var(--status-ready-text)" }}
                  >
                    (พร้อมรับแล้ว {data.summary.readyCount} เล่ม)
                  </span>
                )}
              </h3>
            </div>

            <div className="sm:text-right">
              <p className="text-xs" style={{ color: "var(--soft)" }}>
                ยอดรวมสุทธิต่อนักเรียน 1 คน
              </p>
              <p className="mt-0.5 text-3xl font-bold tracking-tight tabular-nums">
                ฿{formatBaht(data.summary.totalAmount)}
              </p>
            </div>
          </div>

          {/* Editorial Booklist */}
          {data.items.length === 0 ? (
            <div className="msu-card flex flex-col items-center justify-center px-6 py-16 text-center">
              <BookOpen className="h-9 w-9" style={{ color: "var(--muted)" }} />
              <p className="mt-3 text-base font-bold">
                ห้อง {data.classroom.name} ยังไม่มีรายการเอกสารในขณะนี้
              </p>
              <p className="mt-1 text-sm" style={{ color: "var(--soft)" }}>
                เมื่อครูผู้สอนเผยแพร่เอกสารประจำห้อง รายการและราคาจะปรากฏที่นี่ทันที
              </p>
            </div>
          ) : (
            <div className="msu-card divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
              {data.items.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-6"
                  style={{ borderColor: "var(--line)" }}
                >
                  {/* Realistic Book Cover */}
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    className="book-cover-frame group h-[148px] w-[106px] shrink-0 self-start text-left"
                    title="คลิกดูภาพหน้าปกและรายละเอียด"
                  >
                    {item.hasCover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/covers/${item.id}`}
                        alt={`ปก ${item.title}`}
                        className="h-full w-full object-cover object-top transition duration-200 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[#636368]">
                        <FileText className="h-7 w-7" />
                        <span className="mt-1 text-[11px] font-semibold">
                          {item.pageCount} หน้า
                        </span>
                      </div>
                    )}
                    <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-[#18181a]/75 py-1 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                      <Eye className="h-3 w-3 text-[#FFCD22]" />
                      ดูหน้าปก
                    </span>
                  </button>

                  {/* Book Details */}
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span
                        className="font-semibold"
                        style={{ color: "var(--on-tint)" }}
                      >
                        {item.subject}
                      </span>
                      <span style={{ color: "var(--line-strong)" }}>•</span>
                      <StatusBadge status={item.status} subtle />
                    </div>

                    <h4 className="text-lg font-bold leading-snug tracking-tight">
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        className="text-left hover:underline"
                      >
                        {item.title}
                      </button>
                    </h4>

                    <p className="text-xs" style={{ color: "var(--soft)" }}>
                      ครูผู้สอน: {item.teacherName}
                    </p>

                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      {item.pageCount} หน้า · {BINDING_LABELS[item.bindingType].name} ·{" "}
                      {item.paperSize}{" "}
                      {item.printSides === "double" ? "หน้า-หลัง" : "หน้าเดียว"}
                      {item.includeColorCover ? " · ปกสีพร้อมแผ่นใส" : ""}
                    </p>

                    {item.notes && (
                      <p
                        className="mt-2 border-l-2 pl-3 text-xs leading-relaxed"
                        style={{
                          borderColor: "var(--line-strong)",
                          color: "var(--soft)",
                        }}
                      >
                        {item.notes}
                      </p>
                    )}
                  </div>

                  {/* Right Price Column */}
                  <div className="flex shrink-0 items-center justify-between border-t pt-3 sm:flex-col sm:items-end sm:justify-start sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="text-[11px]" style={{ color: "var(--muted)" }}>
                        ราคาสุทธิ
                      </p>
                      <p className="text-2xl font-bold tracking-tight tabular-nums">
                        ฿{formatBaht(item.sellingPrice)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewItem(item)}
                      className="msu-btn-outline mt-0 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium sm:mt-3"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      ดูตัวอย่างปก
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Clean Cover Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-[2px]"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="msu-card grid max-h-[90vh] w-full max-w-2xl overflow-y-auto md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-center p-6 md:col-span-6"
              style={{ backgroundColor: "var(--card-subtle)" }}
            >
              {previewItem.hasCover ? (
                <div className="book-cover-frame max-h-[420px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/covers/${previewItem.id}`}
                    alt={`ภาพหน้าปก ${previewItem.title}`}
                    className="max-h-[420px] w-auto object-contain"
                  />
                </div>
              ) : (
                <div className="flex h-64 w-48 flex-col items-center justify-center rounded-lg border bg-white text-[#636368]">
                  <FileText className="h-10 w-10" />
                  <span className="mt-2 text-xs">ไม่มีภาพหน้าปก</span>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between p-6 md:col-span-6">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <StatusBadge status={previewItem.status} />
                  <button
                    type="button"
                    onClick={() => setPreviewItem(null)}
                    className="msu-btn-ghost p-1"
                    aria-label="ปิดหน้าต่าง"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <p
                    className="text-xs font-semibold"
                    style={{ color: "var(--on-tint)" }}
                  >
                    {previewItem.subject}
                  </p>
                  <h3 className="mt-1 text-lg font-bold leading-snug">
                    {previewItem.title}
                  </h3>
                  <p className="mt-1 text-xs" style={{ color: "var(--soft)" }}>
                    {previewItem.teacherName}
                  </p>
                </div>

                <dl
                  className="divide-y border-y text-xs"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>จำนวนหน้า</dt>
                    <dd className="font-semibold tabular-nums">
                      {previewItem.pageCount} หน้า
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>รูปแบบเข้าเล่ม</dt>
                    <dd className="font-semibold">
                      {BINDING_LABELS[previewItem.bindingType].name}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>การพิมพ์</dt>
                    <dd className="font-semibold">
                      {PRINT_SIDES_LABELS[previewItem.printSides]}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>โหมดสี</dt>
                    <dd className="text-right font-semibold">
                      {previewItem.colorMode === "mixed"
                        ? previewItem.colorPageSpec
                          ? `ผสม (${previewItem.colorPages} หน้า: หน้า ${previewItem.colorPageSpec})`
                          : `ผสม (หน้าสี ${previewItem.colorPages} หน้า)`
                        : COLOR_MODE_LABELS[previewItem.colorMode]}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>ขนาดกระดาษ</dt>
                    <dd className="font-semibold">
                      {PAPER_SIZE_LABELS[previewItem.paperSize]}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt style={{ color: "var(--soft)" }}>ปกหน้า-ปกหลัง</dt>
                    <dd className="font-semibold">
                      {previewItem.includeColorCover ? "ปกสี + แผ่นใส" : "ปกธรรมดา"}
                    </dd>
                  </div>
                </dl>

                {previewItem.notes && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: "var(--soft)" }}
                  >
                    <strong style={{ color: "var(--ink)" }}>หมายเหตุ:</strong>{" "}
                    {previewItem.notes}
                  </p>
                )}
              </div>

              <div
                className="mt-6 space-y-2 border-t pt-4"
                style={{ borderColor: "var(--line)" }}
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-xs" style={{ color: "var(--soft)" }}>
                    ราคาสุทธิต่อเล่ม
                  </span>
                  <span className="text-2xl font-bold tabular-nums">
                    ฿{formatBaht(previewItem.sellingPrice)}
                  </span>
                </div>
                <p
                  className="flex items-center gap-1.5 text-[11px]"
                  style={{ color: "var(--muted)" }}
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  แสดงเฉพาะภาพปกและรายละเอียดเอกสาร
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
