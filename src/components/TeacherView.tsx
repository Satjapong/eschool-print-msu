"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  formatBaht,
  formatSpecSummary,
  groupClassroomSnapshotsByGrade,
} from "@/lib/pricing";
import type { Classroom, PricingRates, Publication } from "@/lib/types";
import { StatusBadge } from "./MsuIcons";
import { TeacherWizard } from "./TeacherWizard";

interface TeacherViewProps {
  publications: Publication[];
  classrooms: Classroom[];
  rates: PricingRates;
  onRefresh: () => Promise<void>;
  onOpenStudentRoom: (classroomId: number) => void;
}

export function TeacherView({
  publications,
  classrooms,
  rates,
  onRefresh,
  onOpenStudentRoom,
}: TeacherViewProps) {
  const [showWizard, setShowWizard] = useState(false);
  const [justPublished, setJustPublished] = useState<Publication | null>(null);
  const [expandedRoomsId, setExpandedRoomsId] = useState<string | null>(null);
  const [editingPub, setEditingPub] = useState<Publication | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubject, setEditSubject] = useState("");
  const [editTeacher, setEditTeacher] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    return publications.reduce(
      (acc, p) => {
        acc.totalCopies += p.totalCopies;
        acc.totalCost += p.totalPrintingCost;
        acc.totalRevenue += p.totalStudentRevenue;
        acc.netProfit += p.netTeacherProfit;
        return acc;
      },
      { totalCopies: 0, totalCost: 0, totalRevenue: 0, netProfit: 0 }
    );
  }, [publications]);

  function startEdit(pub: Publication) {
    setEditingPub(pub);
    setEditTitle(pub.title);
    setEditSubject(pub.subject);
    setEditTeacher(pub.teacherName);
    setEditNotes(pub.notes);
  }

  async function saveEdit() {
    if (!editingPub) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/publications/${editingPub.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editTitle,
          subject: editSubject,
          teacherName: editTeacher,
          notes: editNotes,
        }),
      });
      if (res.ok) {
        await onRefresh();
        setEditingPub(null);
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleDelete(pub: Publication) {
    if (!window.confirm(`ต้องการลบรายการ "${pub.title}" ใช่หรือไม่?`)) return;
    setDeletingId(pub.id);
    try {
      const res = await fetch(`/api/publications/${pub.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (justPublished?.id === pub.id) setJustPublished(null);
        await onRefresh();
      }
    } finally {
      setDeletingId(null);
    }
  }

  if (showWizard) {
    return (
      <TeacherWizard
        classrooms={classrooms}
        rates={rates}
        onCancel={() => setShowWizard(false)}
        onPublished={async (pub) => {
          setShowWizard(false);
          setJustPublished(pub);
          await onRefresh();
        }}
      />
    );
  }

  return (
    <div className="space-y-8">
      {/* Clean Page Title Header (No redundant yellow hero box) */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            เอกสารประกอบการสอน
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--soft)" }}>
            อัปโหลดไฟล์ PDF คำนวณต้นทุนการพิมพ์ ตั้งราคาจำหน่าย และกำหนดห้องเรียนที่ใช้งาน
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setJustPublished(null);
            setShowWizard(true);
          }}
          className="msu-btn-dark inline-flex shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold"
        >
          <Plus className="h-4 w-4" />
          สร้างรายการเอกสารใหม่
        </button>
      </div>

      {/* Subtle Published Confirmation Bar */}
      {justPublished && (
        <div
          className="flex flex-wrap items-center justify-between gap-4 rounded-[14px] border px-5 py-4"
          style={{
            backgroundColor: "var(--status-ready-bg)",
            borderColor: "var(--status-ready-dot)",
            color: "var(--status-ready-text)",
          }}
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-bold">
                เผยแพร่ "{justPublished.title}" เรียบร้อยแล้ว
              </p>
              <p className="mt-0.5 text-xs opacity-90">
                สั่งผลิต {justPublished.totalCopies} เล่ม · ราคาขายนักเรียน ฿
                {formatBaht(justPublished.sellingPrice)}/เล่ม · ส่งเข้า{" "}
                {justPublished.classrooms.length} ห้องเรียน
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {justPublished.classrooms[0] && (
              <button
                type="button"
                onClick={() =>
                  onOpenStudentRoom(justPublished.classrooms[0].classroomId)
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181a] px-3.5 py-2 text-xs font-semibold text-[#FFCD22] transition hover:opacity-90"
              >
                ดูหน้านักเรียน ({justPublished.classrooms[0].classroomName})
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setJustPublished(null)}
              className="rounded-lg p-1.5 hover:bg-black/10"
              aria-label="ปิดแจ้งเตือน"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Single Unified Editorial Summary Ledger Strip */}
      <div className="msu-card grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0" style={{ borderColor: "var(--line)" }}>
        <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
          <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
            เอกสารทั้งหมด
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]">
            {publications.length}
            <span className="ml-1.5 text-sm font-normal" style={{ color: "var(--muted)" }}>
              เรื่อง
            </span>
          </p>
        </div>

        <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
          <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
            ยอดผลิตรวม
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]">
            {stats.totalCopies.toLocaleString("th-TH")}
            <span className="ml-1.5 text-sm font-normal" style={{ color: "var(--muted)" }}>
              เล่ม
            </span>
          </p>
        </div>

        <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
          <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
            ต้นทุนพิมพ์รวม
          </p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]">
            ฿{formatBaht(stats.totalCost)}
          </p>
        </div>

        <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
          <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
            กำไรสุทธิรวม
          </p>
          <p
            className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums sm:text-[28px]"
            style={{ color: "var(--status-ready-text)" }}
          >
            +฿{formatBaht(stats.netProfit)}
          </p>
        </div>
      </div>

      {/* Publications Ledger List */}
      <section className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h3 className="text-base font-bold">รายการที่เผยแพร่แล้ว</h3>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            คลิกที่ห้องเรียนเพื่อตรวจดูมุมมองของนักเรียน
          </span>
        </div>

        {publications.length === 0 ? (
          <div className="msu-card flex flex-col items-center justify-center px-6 py-16 text-center">
            <FileText className="h-9 w-9" style={{ color: "var(--muted)" }} />
            <p className="mt-3 text-base font-bold">ยังไม่มีเอกสารในระบบ</p>
            <p className="mt-1 text-sm" style={{ color: "var(--soft)" }}>
              เริ่มสร้างรายการแรกโดยอัปโหลดไฟล์ PDF และกำหนดสเปกการเข้าเล่ม
            </p>
            <button
              type="button"
              onClick={() => setShowWizard(true)}
              className="msu-btn-yellow mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold"
            >
              <Plus className="h-4 w-4" />
              สร้างรายการเอกสารใหม่
            </button>
          </div>
        ) : (
          <div className="msu-card divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
            {publications.map((pub) => {
              const gradeGroups = groupClassroomSnapshotsByGrade(pub.classrooms);
              const showCompactGroups = pub.classrooms.length > 6;
              const isExpanded = expandedRoomsId === pub.id;

              return (
                <article
                  key={pub.id}
                  className="flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-start"
                  style={{ borderColor: "var(--line)" }}
                >
                  {/* Realistic Book Cover */}
                  <div className="book-cover-frame h-[156px] w-[112px] shrink-0 self-start">
                    {pub.coverStoredName ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={`/api/covers/${pub.id}`}
                        alt={`ปก ${pub.title}`}
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center text-[#636368]">
                        <FileText className="h-7 w-7" />
                        <span className="mt-1 text-[11px] font-semibold">
                          {pub.pageCount} หน้า
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Center Editorial Information */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <span
                          className="font-semibold"
                          style={{ color: "var(--on-tint)" }}
                        >
                          {pub.subject}
                        </span>
                        <span style={{ color: "var(--line-strong)" }}>•</span>
                        <StatusBadge status={pub.status} subtle />
                        <span style={{ color: "var(--line-strong)" }}>•</span>
                        <span style={{ color: "var(--soft)" }}>
                          {pub.teacherName}
                        </span>
                      </div>

                      <h4 className="mt-1 text-lg font-bold leading-snug tracking-tight">
                        {pub.title}
                      </h4>

                      <p
                        className="mt-1 text-xs leading-relaxed"
                        style={{ color: "var(--soft)" }}
                      >
                        {formatSpecSummary(pub)}
                        <span className="mx-1.5" style={{ color: "var(--line-strong)" }}>
                          ·
                        </span>
                        <span style={{ color: "var(--muted)" }}>
                          {pub.pdfFilename}
                        </span>
                      </p>
                    </div>

                    {/* Clean Classroom Distribution (Grouped cleanly when >6 rooms!) */}
                    <div className="space-y-2 pt-0.5">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
                        <span
                          className="font-medium"
                          style={{ color: "var(--muted)" }}
                        >
                          ห้องเรียน ({pub.classrooms.length} ห้อง):
                        </span>

                        {!showCompactGroups || isExpanded ? (
                          pub.classrooms.map((c) => (
                            <button
                              key={`${pub.id}-${c.classroomId}`}
                              type="button"
                              onClick={() => onOpenStudentRoom(c.classroomId)}
                              className="rounded-md border px-2 py-0.5 font-medium transition hover:border-[#b98d00]"
                              style={{
                                backgroundColor: "var(--card-subtle)",
                                borderColor: "var(--line)",
                                color: "var(--ink)",
                              }}
                              title="คลิกดูหน้านักเรียนห้องนี้"
                            >
                              {c.classroomName}{" "}
                              <span
                                className="tabular-nums"
                                style={{ color: "var(--muted)" }}
                              >
                                ({c.studentCountSnapshot})
                              </span>
                            </button>
                          ))
                        ) : (
                          gradeGroups.map((g) => (
                            <button
                              key={`${pub.id}-${g.grade}`}
                              type="button"
                              onClick={() =>
                                onOpenStudentRoom(g.rooms[0].classroomId)
                              }
                              className="rounded-md border px-2.5 py-0.5 font-semibold transition hover:border-[#b98d00]"
                              style={{
                                backgroundColor: "var(--card-subtle)",
                                borderColor: "var(--line)",
                                color: "var(--ink)",
                              }}
                              title={`ดูตัวอย่างหน้านักเรียน ${g.rooms[0].classroomName}`}
                            >
                              {g.grade}{" "}
                              <span
                                className="font-normal tabular-nums"
                                style={{ color: "var(--soft)" }}
                              >
                                ({g.rooms.length} ห้อง · {g.totalStudents} คน)
                              </span>
                            </button>
                          ))
                        )}

                        {pub.extraCopies > 0 && (
                          <span
                            className="rounded-md px-2 py-0.5 font-medium tabular-nums"
                            style={{
                              backgroundColor: "var(--tint)",
                              color: "var(--on-tint)",
                            }}
                          >
                            สำรอง +{pub.extraCopies} เล่ม
                          </span>
                        )}

                        {showCompactGroups && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRoomsId(isExpanded ? null : pub.id)
                            }
                            className="inline-flex items-center gap-0.5 font-semibold hover:underline"
                            style={{ color: "var(--soft)" }}
                          >
                            {isExpanded ? (
                              <>
                                ย่อรายการ
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                ดูรายห้อง
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quiet Action Row */}
                    <div className="flex flex-wrap items-center gap-1 pt-1">
                      <a
                        href={`/api/publications/${pub.id}/pdf`}
                        className="msu-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <Download className="h-3.5 w-3.5" />
                        ดาวน์โหลด PDF
                      </a>
                      <button
                        type="button"
                        onClick={() => startEdit(pub)}
                        className="msu-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        แก้ไขรายละเอียด
                      </button>
                      <button
                        type="button"
                        disabled={deletingId === pub.id}
                        onClick={() => void handleDelete(pub)}
                        className="msu-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold hover:!text-[#b42a21]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        ลบ
                      </button>
                    </div>
                  </div>

                  {/* Right Financial Ledger Column (Hairline separated, NOT a nested box!) */}
                  <div
                    className="w-full shrink-0 space-y-2 border-t pt-4 text-sm lg:w-56 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs" style={{ color: "var(--soft)" }}>
                        ราคาขายนักเรียน
                      </span>
                      <span className="text-xl font-bold tabular-nums">
                        ฿{formatBaht(pub.sellingPrice)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs">
                      <span style={{ color: "var(--soft)" }}>ต้นทุน / เล่ม</span>
                      <span className="font-medium tabular-nums">
                        ฿{formatBaht(pub.unitCost)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between text-xs">
                      <span style={{ color: "var(--soft)" }}>ยอดผลิตทั้งหมด</span>
                      <span className="font-medium tabular-nums">
                        {pub.totalCopies.toLocaleString("th-TH")} เล่ม
                      </span>
                    </div>
                    <div
                      className="flex items-baseline justify-between border-t pt-2"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <span className="text-xs font-semibold" style={{ color: "var(--soft)" }}>
                        กำไรสุทธิ
                      </span>
                      <span
                        className="text-base font-bold tabular-nums"
                        style={{ color: "var(--status-ready-text)" }}
                      >
                        +฿{formatBaht(pub.netTeacherProfit)}
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Clean Edit Modal */}
      {editingPub && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setEditingPub(null)}
        >
          <div
            className="msu-card w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-lg font-bold">แก้ไขรายละเอียดเอกสาร</h3>
              <button
                type="button"
                onClick={() => setEditingPub(null)}
                className="msu-btn-ghost p-1.5"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold">
                  ชื่อเอกสาร
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="msu-input w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    รายวิชา
                  </label>
                  <input
                    type="text"
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    className="msu-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    ครูผู้สอน
                  </label>
                  <input
                    type="text"
                    value={editTeacher}
                    onChange={(e) => setEditTeacher(e.target.value)}
                    className="msu-input w-full px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold">
                  หมายเหตุถึงนักเรียน
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="msu-input w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPub(null)}
                className="msu-btn-outline px-4 py-2 text-sm font-medium"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={savingEdit || !editTitle.trim()}
                onClick={() => void saveEdit()}
                className="msu-btn-dark px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {savingEdit ? "กำลังบันทึก..." : "บันทึกการเปลี่ยนแปลง"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
