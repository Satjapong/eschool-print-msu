"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import {
  DEFAULT_PRICING_RATES,
  STATUS_META,
  formatBaht,
  formatSpecSummary,
  groupClassroomSnapshotsByGrade,
} from "@/lib/pricing";
import type {
  Classroom,
  PricingRates,
  ProductionStatus,
  Publication,
} from "@/lib/types";
import { StatusBadge } from "./MsuIcons";

interface AdminViewProps {
  publications: Publication[];
  classrooms: Classroom[];
  rates: PricingRates;
  onRefresh: () => Promise<void>;
}

export function AdminView({
  publications,
  classrooms,
  rates,
  onRefresh,
}: AdminViewProps) {
  const [subTab, setSubTab] = useState<"queue" | "settings">("queue");
  const [statusFilter, setStatusFilter] = useState<"all" | ProductionStatus>(
    "all"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [expandedQueueId, setExpandedQueueId] = useState<string | null>(null);

  // Rates editor
  const [rateDraft, setRateDraft] = useState<Omit<PricingRates, "updatedAt">>({
    bwSingleRate: rates.bwSingleRate,
    bwDoubleRate: rates.bwDoubleRate,
    colorSingleRate: rates.colorSingleRate,
    colorDoubleRate: rates.colorDoubleRate,
    b5Multiplier: rates.b5Multiplier,
    colorCoverFee: rates.colorCoverFee,
    bindingStapleFee: rates.bindingStapleFee,
    bindingTapeFee: rates.bindingTapeFee,
    bindingCombFee: rates.bindingCombFee,
    bindingPerfectFee: rates.bindingPerfectFee,
  });
  const [savingRates, setSavingRates] = useState(false);
  const [rateSavedMsg, setRateSavedMsg] = useState<string | null>(null);

  // Classroom CRUD
  const [newGrade, setNewGrade] = useState("ม.4");
  const [newRoomName, setNewRoomName] = useState("");
  const [newStudentCount, setNewStudentCount] = useState(38);
  const [addingRoom, setAddingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [editingRoomCounts, setEditingRoomCounts] = useState<
    Record<number, number>
  >({});
  const [savingRoomId, setSavingRoomId] = useState<number | null>(null);
  const [roomGradeFilter, setRoomGradeFilter] = useState<string>("all");

  useEffect(() => {
    setRateDraft({
      bwSingleRate: rates.bwSingleRate,
      bwDoubleRate: rates.bwDoubleRate,
      colorSingleRate: rates.colorSingleRate,
      colorDoubleRate: rates.colorDoubleRate,
      b5Multiplier: rates.b5Multiplier,
      colorCoverFee: rates.colorCoverFee,
      bindingStapleFee: rates.bindingStapleFee,
      bindingTapeFee: rates.bindingTapeFee,
      bindingCombFee: rates.bindingCombFee,
      bindingPerfectFee: rates.bindingPerfectFee,
    });
  }, [rates]);

  const filteredClassrooms = useMemo(() => {
    if (roomGradeFilter === "all") return classrooms;
    return classrooms.filter((r) => r.grade === roomGradeFilter);
  }, [classrooms, roomGradeFilter]);

  const queueCounts = useMemo(() => {
    return {
      waiting: publications.filter((p) => p.status === "waiting").length,
      printing: publications.filter((p) => p.status === "printing").length,
      ready: publications.filter((p) => p.status === "ready").length,
      totalCopies: publications.reduce((sum, p) => sum + p.totalCopies, 0),
    };
  }, [publications]);

  const filteredPublications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publications.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [
        p.title,
        p.subject,
        p.teacherName,
        p.pdfFilename,
        ...p.classrooms.map((c) => c.classroomName),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [publications, statusFilter, searchQuery]);

  async function handleStatusChange(id: string, status: ProductionStatus) {
    setUpdatingStatusId(id);
    try {
      const res = await fetch(`/api/publications/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) await onRefresh();
    } finally {
      setUpdatingStatusId(null);
    }
  }

  async function handleSaveRates(e: React.FormEvent) {
    e.preventDefault();
    setSavingRates(true);
    setRateSavedMsg(null);
    try {
      const res = await fetch("/api/rates", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rateDraft),
      });
      if (res.ok) {
        await onRefresh();
        setRateSavedMsg("บันทึกเรทราคาเรียบร้อยแล้ว (มีผลกับเอกสารใหม่ทันที)");
      }
    } finally {
      setSavingRates(false);
    }
  }

  async function handleAddClassroom(e: React.FormEvent) {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setAddingRoom(true);
    setRoomError(null);
    try {
      const res = await fetch("/api/classrooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grade: newGrade,
          name: newRoomName.trim(),
          studentCount: newStudentCount,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setRoomError(json.error || "เพิ่มห้องเรียนไม่สำเร็จ");
        return;
      }
      setNewRoomName("");
      await onRefresh();
    } finally {
      setAddingRoom(false);
    }
  }

  async function handleUpdateRoomCount(room: Classroom) {
    const nextVal = editingRoomCounts[room.id] ?? room.studentCount;
    setSavingRoomId(room.id);
    try {
      const res = await fetch(`/api/classrooms/${room.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentCount: nextVal }),
      });
      if (res.ok) {
        setEditingRoomCounts((prev) => {
          const copy = { ...prev };
          delete copy[room.id];
          return copy;
        });
        await onRefresh();
      }
    } finally {
      setSavingRoomId(null);
    }
  }

  async function handleDeleteRoom(room: Classroom) {
    if (!window.confirm(`ต้องการลบห้องเรียน ${room.name} ใช่หรือไม่?`)) return;
    await fetch(`/api/classrooms/${room.id}`, { method: "DELETE" });
    await onRefresh();
  }

  return (
    <div className="space-y-8">
      {/* Clean Page Title + Sub-tab Switcher */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            งานพิมพ์และตั้งค่าระบบ
          </h2>
          <p className="mt-1 text-sm" style={{ color: "var(--soft)" }}>
            จัดการคิวสั่งผลิต ดาวน์โหลดต้นฉบับ PDF ปรับสถานะงาน และกำหนดเรทราคา/ห้องเรียน
          </p>
        </div>

        <div
          className="inline-flex self-start rounded-[10px] border p-1 sm:self-auto"
          style={{
            backgroundColor: "var(--card-subtle)",
            borderColor: "var(--line)",
          }}
        >
          <button
            type="button"
            onClick={() => setSubTab("queue")}
            className="rounded-[8px] px-4 py-1.5 text-xs font-semibold transition sm:text-sm"
            style={
              subTab === "queue"
                ? {
                    backgroundColor: "var(--card)",
                    color: "var(--ink)",
                    fontWeight: 700,
                    boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                  }
                : { color: "var(--soft)" }
            }
          >
            คิวผลิต ({publications.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("settings")}
            className="rounded-[8px] px-4 py-1.5 text-xs font-semibold transition sm:text-sm"
            style={
              subTab === "settings"
                ? {
                    backgroundColor: "var(--card)",
                    color: "var(--ink)",
                    fontWeight: 700,
                    boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                  }
                : { color: "var(--soft)" }
            }
          >
            ตั้งค่าห้อง & เรทราคา
          </button>
        </div>
      </div>

      {/* ===================== SUB-TAB 1: PRINT QUEUE ===================== */}
      {subTab === "queue" && (
        <div className="space-y-6">
          {/* Unified Queue Summary Ledger */}
          <div
            className="msu-card grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0"
            style={{ borderColor: "var(--line)" }}
          >
            <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
              <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
                รอผลิต
              </p>
              <p
                className="mt-1.5 text-2xl font-bold tabular-nums sm:text-[28px]"
                style={{ color: "var(--status-waiting-text)" }}
              >
                {queueCounts.waiting}
              </p>
            </div>
            <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
              <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
                กำลังพิมพ์
              </p>
              <p
                className="mt-1.5 text-2xl font-bold tabular-nums sm:text-[28px]"
                style={{ color: "var(--status-printing-text)" }}
              >
                {queueCounts.printing}
              </p>
            </div>
            <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
              <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
                พร้อมรับแล้ว
              </p>
              <p
                className="mt-1.5 text-2xl font-bold tabular-nums sm:text-[28px]"
                style={{ color: "var(--status-ready-text)" }}
              >
                {queueCounts.ready}
              </p>
            </div>
            <div className="p-5 sm:px-6" style={{ borderColor: "var(--line)" }}>
              <p className="text-xs font-medium" style={{ color: "var(--soft)" }}>
                ยอดผลิตสะสม
              </p>
              <p className="mt-1.5 text-2xl font-bold tabular-nums sm:text-[28px]">
                {queueCounts.totalCopies.toLocaleString("th-TH")}
                <span className="ml-1.5 text-sm font-normal" style={{ color: "var(--muted)" }}>
                  เล่ม
                </span>
              </p>
            </div>
          </div>

          {/* Filters & Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: `ทั้งหมด (${publications.length})` },
                  { id: "waiting", label: `รอผลิต (${queueCounts.waiting})` },
                  { id: "printing", label: `กำลังพิมพ์ (${queueCounts.printing})` },
                  { id: "ready", label: `พร้อมรับ (${queueCounts.ready})` },
                ] as const
              ).map((f) => {
                const active = statusFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className="rounded-lg px-3.5 py-1.5 text-xs font-semibold transition"
                    style={
                      active
                        ? { backgroundColor: "#18181a", color: "#FFCD22" }
                        : {
                            backgroundColor: "var(--card)",
                            border: "1px solid var(--line)",
                            color: "var(--soft)",
                          }
                    }
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
                style={{ color: "var(--muted)" }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาเอกสาร วิชา ครู หรือห้อง..."
                className="msu-input w-full py-2 pl-9 pr-3.5 text-sm"
              />
            </div>
          </div>

          {/* Print Queue List */}
          {filteredPublications.length === 0 ? (
            <div className="msu-card py-14 text-center text-sm" style={{ color: "var(--soft)" }}>
              ไม่พบงานพิมพ์ตามเงื่อนไขที่เลือก
            </div>
          ) : (
            <div
              className="msu-card divide-y overflow-hidden"
              style={{ borderColor: "var(--line)" }}
            >
              {filteredPublications.map((pub) => {
                const gradeGroups = groupClassroomSnapshotsByGrade(
                  pub.classrooms
                );
                const compact = pub.classrooms.length > 6;
                const expanded = expandedQueueId === pub.id;

                return (
                  <div
                    key={pub.id}
                    className="flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-start"
                    style={{ borderColor: "var(--line)" }}
                  >
                    {/* Book Cover */}
                    <div className="book-cover-frame h-[136px] w-[96px] shrink-0 self-start">
                      {pub.coverStoredName ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={`/api/covers/${pub.id}`}
                          alt={`ปก ${pub.title}`}
                          className="h-full w-full object-cover object-top"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#636368]">
                          <FileText className="h-6 w-6" />
                        </div>
                      )}
                    </div>

                    {/* Specs & Room Packing List */}
                    <div className="min-w-0 flex-1 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                        <StatusBadge status={pub.status} subtle />
                        <span style={{ color: "var(--line-strong)" }}>•</span>
                        <span
                          className="font-semibold"
                          style={{ color: "var(--on-tint)" }}
                        >
                          {pub.subject}
                        </span>
                        <span style={{ color: "var(--line-strong)" }}>•</span>
                        <span style={{ color: "var(--soft)" }}>
                          {pub.teacherName}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold leading-snug tracking-tight">
                        {pub.title}
                      </h3>

                      <p
                        className="text-xs font-medium"
                        style={{ color: "var(--soft)" }}
                      >
                        {formatSpecSummary(pub)}
                      </p>

                      {pub.colorMode === "mixed" && pub.colorPageSpec && (
                        <p
                          className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold"
                          style={{
                            backgroundColor: "var(--tint)",
                            borderColor: "var(--focus)",
                            color: "var(--on-tint)",
                          }}
                        >
                          หน้าพิมพ์สี ({pub.colorPages} หน้า): หน้า{" "}
                          {pub.colorPageSpec}
                        </p>
                      )}

                      {/* Packing Breakdown */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 pt-1 text-xs">
                        <span style={{ color: "var(--muted)" }}>จัดชุดส่ง:</span>
                        {!compact || expanded
                          ? pub.classrooms.map((c) => (
                              <span
                                key={`${pub.id}-${c.classroomId}`}
                                className="rounded-md border px-2 py-0.5 font-medium tabular-nums"
                                style={{
                                  backgroundColor: "var(--card-subtle)",
                                  borderColor: "var(--line)",
                                }}
                              >
                                {c.classroomName}: {c.studentCountSnapshot}
                              </span>
                            ))
                          : gradeGroups.map((g) => (
                              <span
                                key={`${pub.id}-${g.grade}`}
                                className="rounded-md border px-2 py-0.5 font-medium tabular-nums"
                                style={{
                                  backgroundColor: "var(--card-subtle)",
                                  borderColor: "var(--line)",
                                }}
                              >
                                {g.grade} ({g.rooms.length} ห้อง ·{" "}
                                {g.totalStudents} เล่ม)
                              </span>
                            ))}
                        {pub.extraCopies > 0 && (
                          <span
                            className="rounded-md px-2 py-0.5 font-medium tabular-nums"
                            style={{
                              backgroundColor: "var(--tint)",
                              color: "var(--on-tint)",
                            }}
                          >
                            สำรอง +{pub.extraCopies}
                          </span>
                        )}
                        {compact && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedQueueId(expanded ? null : pub.id)
                            }
                            className="inline-flex items-center gap-0.5 font-semibold hover:underline"
                            style={{ color: "var(--soft)" }}
                          >
                            {expanded ? (
                              <>
                                ย่อ <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                แยกรายห้อง <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Right Action Column */}
                    <div
                      className="flex w-full shrink-0 flex-col gap-3 border-t pt-4 lg:w-64 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs" style={{ color: "var(--soft)" }}>
                          จำนวนผลิต
                        </span>
                        <span className="text-2xl font-bold tabular-nums">
                          {pub.totalCopies.toLocaleString("th-TH")}{" "}
                          <span className="text-xs font-normal" style={{ color: "var(--muted)" }}>
                            เล่ม
                          </span>
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span style={{ color: "var(--soft)" }}>ต้นทุนพิมพ์รวม</span>
                        <span className="font-semibold tabular-nums">
                          ฿{formatBaht(pub.totalPrintingCost)}
                        </span>
                      </div>

                      <a
                        href={`/api/publications/${pub.id}/pdf`}
                        className="msu-btn-dark inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold"
                      >
                        <Download className="h-3.5 w-3.5" />
                        ดาวน์โหลด PDF ({pub.pageCount} หน้า)
                      </a>

                      <div
                        className="grid grid-cols-3 rounded-[9px] border p-0.5"
                        style={{
                          backgroundColor: "var(--card-subtle)",
                          borderColor: "var(--line)",
                        }}
                      >
                        {(
                          ["waiting", "printing", "ready"] as ProductionStatus[]
                        ).map((st) => {
                          const active = pub.status === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={updatingStatusId === pub.id}
                              onClick={() => void handleStatusChange(pub.id, st)}
                              className="rounded-[7px] py-1.5 text-[11px] font-semibold transition disabled:opacity-50"
                              style={
                                active
                                  ? {
                                      backgroundColor: "var(--yellow)",
                                      color: "#18181a",
                                      fontWeight: 700,
                                    }
                                  : { color: "var(--soft)" }
                              }
                            >
                              {STATUS_META[st].short}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================== SUB-TAB 2: SETTINGS ===================== */}
      {subTab === "settings" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Pricing Rate Sheet */}
          <form
            onSubmit={handleSaveRates}
            className="msu-card space-y-6 p-6 lg:col-span-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">
                  ตารางเรทราคาค่าพิมพ์และเข้าเล่ม
                </h3>
                <p className="mt-0.5 text-xs" style={{ color: "var(--soft)" }}>
                  ใช้คำนวณกับเอกสารที่สร้างใหม่ (ไม่เปลี่ยนยอดเดิมย้อนหลัง)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRateDraft({ ...DEFAULT_PRICING_RATES });
                  setRateSavedMsg(null);
                }}
                className="msu-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                รีเซ็ต
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <p
                  className="mb-2.5 text-xs font-bold uppercase tracking-wide"
                  style={{ color: "var(--soft)" }}
                >
                  ค่าพิมพ์เนื้อใน (ขนาด A4)
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <RateInput
                    label="ขาว-ดำ (1 หน้า)"
                    value={rateDraft.bwSingleRate}
                    step={0.05}
                    suffix="฿/หน้า"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bwSingleRate: v }))
                    }
                  />
                  <RateInput
                    label="ขาว-ดำ (หน้า-หลัง)"
                    value={rateDraft.bwDoubleRate}
                    step={0.05}
                    suffix="฿/หน้า"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bwDoubleRate: v }))
                    }
                  />
                  <RateInput
                    label="พิมพ์สี (1 หน้า)"
                    value={rateDraft.colorSingleRate}
                    step={0.1}
                    suffix="฿/หน้า"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, colorSingleRate: v }))
                    }
                  />
                  <RateInput
                    label="พิมพ์สี (หน้า-หลัง)"
                    value={rateDraft.colorDoubleRate}
                    step={0.1}
                    suffix="฿/หน้า"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, colorDoubleRate: v }))
                    }
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <RateInput
                  label="ตัวคูณขนาดกระดาษ B5"
                  value={rateDraft.b5Multiplier}
                  step={0.05}
                  suffix="เท่า"
                  onChange={(v) =>
                    setRateDraft((d) => ({ ...d, b5Multiplier: v }))
                  }
                />
                <RateInput
                  label="ค่าปกสี + แผ่นใส"
                  value={rateDraft.colorCoverFee}
                  step={1}
                  suffix="฿/เล่ม"
                  onChange={(v) =>
                    setRateDraft((d) => ({ ...d, colorCoverFee: v }))
                  }
                />
              </div>

              <div>
                <p
                  className="mb-2.5 text-xs font-bold uppercase tracking-wide"
                  style={{ color: "var(--soft)" }}
                >
                  ค่าเข้าเล่มตามรูปแบบ
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <RateInput
                    label="เย็บมุม / ธรรมดา"
                    value={rateDraft.bindingStapleFee}
                    step={1}
                    suffix="฿/เล่ม"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bindingStapleFee: v }))
                    }
                  />
                  <RateInput
                    label="เย็บสันเทปแล็กซีน"
                    value={rateDraft.bindingTapeFee}
                    step={1}
                    suffix="฿/เล่ม"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bindingTapeFee: v }))
                    }
                  />
                  <RateInput
                    label="สันกระดูกงู"
                    value={rateDraft.bindingCombFee}
                    step={1}
                    suffix="฿/เล่ม"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bindingCombFee: v }))
                    }
                  />
                  <RateInput
                    label="สันกาว"
                    value={rateDraft.bindingPerfectFee}
                    step={1}
                    suffix="฿/เล่ม"
                    onChange={(v) =>
                      setRateDraft((d) => ({ ...d, bindingPerfectFee: v }))
                    }
                  />
                </div>
              </div>
            </div>

            {rateSavedMsg && (
              <div
                className="flex items-center gap-2 rounded-[10px] px-3.5 py-2.5 text-xs font-medium"
                style={{
                  backgroundColor: "var(--status-ready-bg)",
                  color: "var(--status-ready-text)",
                }}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{rateSavedMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={savingRates}
              className="msu-btn-dark inline-flex w-full items-center justify-center gap-2 py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {savingRates ? "กำลังบันทึก..." : "บันทึกเรทราคา"}
            </button>
          </form>

          {/* Right: Classroom Directory */}
          <div className="msu-card space-y-5 p-6 lg:col-span-6">
            <div>
              <h3 className="text-base font-bold">
                รายชื่อห้องเรียนและจำนวนนักเรียน ({classrooms.length} ห้อง)
              </h3>
              <p className="mt-0.5 text-xs" style={{ color: "var(--soft)" }}>
                ปรับจำนวนนักเรียนรายห้อง หรือเพิ่มห้องเรียนใหม่
              </p>
            </div>

            {/* Add Classroom Row */}
            <form
              onSubmit={handleAddClassroom}
              className="grid gap-2 sm:grid-cols-12"
            >
              <select
                value={newGrade}
                onChange={(e) => setNewGrade(e.target.value)}
                className="msu-input px-2.5 py-2 text-sm font-semibold sm:col-span-3"
              >
                {["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="เช่น ม.4/11"
                className="msu-input px-3 py-2 text-sm sm:col-span-4"
              />
              <input
                type="number"
                min={1}
                max={500}
                value={newStudentCount}
                onChange={(e) =>
                  setNewStudentCount(Math.max(1, Number(e.target.value) || 1))
                }
                className="msu-input px-2.5 py-2 text-sm font-bold tabular-nums sm:col-span-2"
              />
              <button
                type="submit"
                disabled={addingRoom || !newRoomName.trim()}
                className="msu-btn-dark inline-flex items-center justify-center gap-1 py-2 text-xs font-semibold disabled:opacity-40 sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5" />
                เพิ่มห้อง
              </button>
            </form>

            {roomError && (
              <p
                className="rounded-[10px] px-3 py-2 text-xs font-medium"
                style={{
                  backgroundColor: "var(--danger-bg)",
                  color: "var(--danger-text)",
                }}
              >
                {roomError}
              </p>
            )}

            {/* Grade Filter Tabs */}
            <div
              className="flex flex-wrap gap-1 border-b pb-3"
              style={{ borderColor: "var(--line)" }}
            >
              {(["all", "ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"] as const).map(
                (g) => {
                  const active = roomGradeFilter === g;
                  const cnt =
                    g === "all"
                      ? classrooms.length
                      : classrooms.filter((c) => c.grade === g).length;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setRoomGradeFilter(g)}
                      className="rounded-lg px-2.5 py-1 text-xs font-semibold transition tabular-nums"
                      style={
                        active
                          ? { backgroundColor: "#18181a", color: "#FFCD22" }
                          : { color: "var(--soft)" }
                      }
                    >
                      {g === "all" ? `ทั้งหมด (${cnt})` : `${g} (${cnt})`}
                    </button>
                  );
                }
              )}
            </div>

            {/* Clean Hairline Classroom Directory Table */}
            <div
              className="max-h-[420px] divide-y overflow-y-auto pr-1"
              style={{ borderColor: "var(--line)" }}
            >
              {filteredClassrooms.map((room) => {
                const draftCount =
                  editingRoomCounts[room.id] ?? room.studentCount;
                const isDirty = draftCount !== room.studentCount;
                return (
                  <div
                    key={room.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold">{room.name}</span>
                      <span className="text-xs" style={{ color: "var(--muted)" }}>
                        ชั้น {room.grade}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={draftCount}
                        onChange={(e) =>
                          setEditingRoomCounts((prev) => ({
                            ...prev,
                            [room.id]: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="msu-input w-20 px-2.5 py-1 text-right text-sm font-semibold tabular-nums"
                        aria-label={`จำนวนนักเรียนห้อง ${room.name}`}
                      />
                      <span className="text-xs" style={{ color: "var(--muted)" }}>
                        คน
                      </span>

                      {isDirty && (
                        <button
                          type="button"
                          disabled={savingRoomId === room.id}
                          onClick={() => void handleUpdateRoomCount(room)}
                          className="msu-btn-yellow inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold"
                        >
                          <Check className="h-3.5 w-3.5" />
                          บันทึก
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleDeleteRoom(room)}
                        className="msu-btn-ghost p-1.5 hover:!text-[#b42a21]"
                        title={`ลบห้อง ${room.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RateInput({
  label,
  value,
  step,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  suffix: string;
  onChange: (val: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs" style={{ color: "var(--soft)" }}>
        {label}
      </span>
      <div className="relative">
        <input
          type="number"
          min={0}
          step={step}
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className="msu-input w-full py-2 pl-3 pr-14 text-sm font-semibold tabular-nums"
        />
        <span
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs"
          style={{ color: "var(--muted)" }}
        >
          {suffix}
        </span>
      </div>
    </label>
  );
}
