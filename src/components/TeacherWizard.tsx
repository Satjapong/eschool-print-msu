"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  Lock,
  Minus,
  Plus,
  Sparkles,
} from "lucide-react";
import {
  BINDING_LABELS,
  COLOR_MODE_LABELS,
  PAPER_SIZE_LABELS,
  PRINT_SIDES_LABELS,
  ROUNDING_LABELS,
  calculatePublicationCost,
  formatBaht,
  formatColorPageSpec,
  getBindingFee,
  parseColorPageSpec,
} from "@/lib/pricing";
import { analyzePdfInBrowser } from "@/lib/pdf-client";
import type {
  BindingType,
  Classroom,
  ColorMode,
  MarkupMode,
  PaperSize,
  PricingRates,
  PrintSides,
  Publication,
  RoundingMode,
} from "@/lib/types";

interface TeacherWizardProps {
  classrooms: Classroom[];
  rates: PricingRates;
  onCancel: () => void;
  onPublished: (pub: Publication) => void;
}

const STEPS = [
  { num: 1, title: "อัปโหลดไฟล์ PDF" },
  { num: 2, title: "สเปกและเข้าเล่ม" },
  { num: 3, title: "กำไรและราคาขาย" },
  { num: 4, title: "เลือกห้องเรียน" },
] as const;

export function TeacherWizard({
  classrooms,
  rates,
  onCancel,
  onPublished,
}: TeacherWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Step 1
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [pdfFilename, setPdfFilename] = useState("");
  const [pdfStoredName, setPdfStoredName] = useState("");
  const [coverStoredName, setCoverStoredName] = useState<string | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);

  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [teacherName, setTeacherName] = useState("");
  const [notes, setNotes] = useState("");

  // Step 2
  const [colorMode, setColorMode] = useState<ColorMode>("bw");
  const [colorPageSpecInput, setColorPageSpecInput] = useState<string>("");
  const [printSides, setPrintSides] = useState<PrintSides>("double");
  const [paperSize, setPaperSize] = useState<PaperSize>("A4");
  const [bindingType, setBindingType] = useState<BindingType>("comb");
  const [includeColorCover, setIncludeColorCover] = useState<boolean>(true);

  // Step 3 (Default: ตั้งราคาขายเอง)
  const [markupMode, setMarkupMode] = useState<MarkupMode>("target");
  const [markupValue, setMarkupValue] = useState<number>(0);
  const [hasManualTargetPrice, setHasManualTargetPrice] =
    useState<boolean>(false);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>("ceil_5");

  // Step 4
  const [selectedRoomIds, setSelectedRoomIds] = useState<number[]>([]);
  const [extraCopies, setExtraCopies] = useState<number>(2);

  // Submit
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const roomsByGrade = useMemo(() => {
    const map = new Map<string, Classroom[]>();
    for (const room of classrooms) {
      const list = map.get(room.grade) ?? [];
      list.push(room);
      map.set(room.grade, list);
    }
    return Array.from(map.entries());
  }, [classrooms]);

  const selectedRooms = useMemo(
    () => classrooms.filter((r) => selectedRoomIds.includes(r.id)),
    [classrooms, selectedRoomIds]
  );

  const studentCopies = useMemo(
    () => selectedRooms.reduce((sum, r) => sum + r.studentCount, 0),
    [selectedRooms]
  );

  const selectedColorPages = useMemo(
    () => parseColorPageSpec(colorPageSpecInput, pageCount || 1),
    [colorPageSpecInput, pageCount]
  );

  const selectedColorPageSet = useMemo(
    () => new Set(selectedColorPages),
    [selectedColorPages]
  );

  const normalizedColorPageSpec = useMemo(
    () => formatColorPageSpec(selectedColorPages),
    [selectedColorPages]
  );

  const effectiveColorPagesCount =
    colorMode === "mixed" ? selectedColorPages.length : 0;

  // Base unit cost calculation for auto-suggesting default target price
  const baseUnitCost = useMemo(() => {
    const preview = calculatePublicationCost(
      {
        pageCount: pageCount || 1,
        colorMode,
        colorPages: effectiveColorPagesCount,
        printSides,
        paperSize,
        bindingType,
        includeColorCover,
        markupMode: "fixed",
        markupValue: 0,
        roundingMode: "none",
        studentCopies: 0,
        extraCopies: 0,
      },
      rates
    );
    return preview.unitCost;
  }, [
    pageCount,
    colorMode,
    effectiveColorPagesCount,
    printSides,
    paperSize,
    bindingType,
    includeColorCover,
    rates,
  ]);

  // Keep default target price sensible & above cost until user customizes it
  useEffect(() => {
    if (markupMode === "target" && !hasManualTargetPrice && pageCount > 0) {
      const suggested = Math.ceil((baseUnitCost + 15) / 5) * 5;
      setMarkupValue(suggested);
    }
  }, [baseUnitCost, markupMode, hasManualTargetPrice, pageCount]);

  const calc = useMemo(
    () =>
      calculatePublicationCost(
        {
          pageCount: pageCount || 1,
          colorMode,
          colorPages: effectiveColorPagesCount,
          printSides,
          paperSize,
          bindingType,
          includeColorCover,
          markupMode,
          markupValue,
          roundingMode,
          studentCopies,
          extraCopies,
        },
        rates
      ),
    [
      pageCount,
      colorMode,
      effectiveColorPagesCount,
      printSides,
      paperSize,
      bindingType,
      includeColorCover,
      markupMode,
      markupValue,
      roundingMode,
      studentCopies,
      extraCopies,
      rates,
    ]
  );

  // Reusable crisp option card style (high visibility in both Dark & Light modes)
  function optionCardStyle(active: boolean): React.CSSProperties {
    return active
      ? {
          backgroundColor: "var(--tint)",
          borderColor: "var(--focus)",
          boxShadow: "inset 0 0 0 1px var(--focus)",
        }
      : {
          backgroundColor: "var(--card)",
          borderColor: "var(--line-strong)",
        };
  }

  function toggleColorPage(pageNum: number) {
    const next = new Set(selectedColorPages);
    if (next.has(pageNum)) {
      next.delete(pageNum);
    } else {
      next.add(pageNum);
    }
    setColorPageSpecInput(formatColorPageSpec(Array.from(next)));
  }

  function applyColorPagePreset(preset: "first" | "odd" | "even" | "clear") {
    if (preset === "clear") {
      setColorPageSpecInput("");
      return;
    }
    if (preset === "first") {
      setColorPageSpecInput("1");
      return;
    }
    const pages: number[] = [];
    for (let p = 1; p <= pageCount; p++) {
      if (preset === "odd" && p % 2 === 1) pages.push(p);
      if (preset === "even" && p % 2 === 0) pages.push(p);
    }
    setColorPageSpecInput(formatColorPageSpec(pages));
  }

  async function processPdfFile(file: File, presetTitle?: string) {
    if (
      !file.name.toLowerCase().endsWith(".pdf") &&
      file.type !== "application/pdf"
    ) {
      setUploadError("กรุณาเลือกไฟล์นามสกุล .pdf เท่านั้น");
      return;
    }

    setUploading(true);
    setUploadError(null);

    try {
      let localCoverBlob: Blob | null = null;
      let localCoverDataUrl: string | null = null;
      try {
        const analysis = await analyzePdfInBrowser(file);
        localCoverBlob = analysis.coverBlob;
        localCoverDataUrl = analysis.coverDataUrl;
      } catch (err) {
        console.warn("Browser PDF preview failed:", err);
      }

      const formData = new FormData();
      formData.append("file", file);
      if (localCoverBlob) {
        formData.append("cover", localCoverBlob, "cover.png");
      }

      const res = await fetch("/api/upload-pdf", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        error?: string;
        pdfFilename?: string;
        pdfStoredName?: string;
        coverStoredName?: string | null;
        pageCount?: number;
        fileSizeBytes?: number;
        coverPreviewUrl?: string | null;
      };

      if (!res.ok || !data.pdfStoredName || !data.pageCount) {
        throw new Error(data.error || "อัปโหลดไฟล์ PDF ไม่สำเร็จ");
      }

      setPdfFilename(data.pdfFilename || file.name);
      setPdfStoredName(data.pdfStoredName);
      setCoverStoredName(data.coverStoredName ?? null);
      setCoverPreviewUrl(localCoverDataUrl || data.coverPreviewUrl || null);
      setPageCount(data.pageCount);
      setFileSizeBytes(data.fileSizeBytes ?? file.size);
      setColorPageSpecInput(data.pageCount >= 4 ? "1, 2-4" : "1");
      setHasManualTargetPrice(false);

      if (!presetTitle && !title.trim()) {
        const cleanName = file.name
          .replace(/\.pdf$/i, "")
          .replace(/[_-]+/g, " ")
          .trim();
        setTitle(cleanName);
      }
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการอัปโหลด PDF"
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerateDemoPdf() {
    setUploading(true);
    setUploadError(null);
    try {
      const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
      const doc = await PDFDocument.create();
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const regular = await doc.embedFont(StandardFonts.Helvetica);

      const totalPages = 36;
      const p1 = doc.addPage([595.28, 841.89]);
      p1.drawRectangle({
        x: 0,
        y: 0,
        width: 595.28,
        height: 841.89,
        color: rgb(0.965, 0.96, 0.945),
      });
      p1.drawRectangle({
        x: 0,
        y: 600,
        width: 595.28,
        height: 242,
        color: rgb(1, 0.804, 0.133),
      });
      p1.drawRectangle({
        x: 0,
        y: 586,
        width: 595.28,
        height: 14,
        color: rgb(0.227, 0.227, 0.239),
      });
      p1.drawText("SATIT MSU eSchool Print", {
        x: 48,
        y: 780,
        size: 14,
        font: bold,
        color: rgb(0.1, 0.1, 0.11),
      });
      p1.drawText("Physics Mechanics & Motion", {
        x: 48,
        y: 700,
        size: 28,
        font: bold,
        color: rgb(0.1, 0.1, 0.11),
      });
      p1.drawText("Worksheet & Summary (36 Pages)", {
        x: 48,
        y: 650,
        size: 16,
        font: regular,
        color: rgb(0.23, 0.23, 0.24),
      });

      for (let i = 2; i <= totalPages; i++) {
        const p = doc.addPage([595.28, 841.89]);
        p.drawText(`Physics Mechanics & Motion - Page ${i} / ${totalPages}`, {
          x: 48,
          y: 785,
          size: 12,
          font: bold,
          color: rgb(0.3, 0.3, 0.32),
        });
      }

      const bytes = await doc.save();
      const safeBuffer = new Uint8Array(bytes).buffer;
      const demoFile = new File([safeBuffer], "ฟิสิกส์กลศาสตร์-ม4-36หน้า.pdf", {
        type: "application/pdf",
      });

      const demoTitle = "ชีทสรุปและโจทย์ฟิสิกส์ กลศาสตร์และการเคลื่อนที่";
      if (!title.trim()) setTitle(demoTitle);
      if (!subject.trim()) setSubject("ฟิสิกส์ 1 ว31201");
      if (!teacherName.trim()) setTeacherName("อ.กิตติพงษ์ ศรีมหาสารคาม");
      if (!notes.trim())
        setNotes("รับชีทได้ที่โต๊ะหน้าห้องพักครูวิทยาศาสตร์ อาคาร 3");

      await processPdfFile(demoFile, title.trim() || demoTitle);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "สร้างไฟล์ตัวอย่างไม่สำเร็จ"
      );
      setUploading(false);
    }
  }

  function handleMarkupModeSwitch(nextMode: MarkupMode) {
    setMarkupMode(nextMode);
    if (nextMode === "target") {
      setMarkupValue(Math.ceil((baseUnitCost + 15) / 5) * 5);
      setHasManualTargetPrice(false);
    } else if (nextMode === "percent") {
      setMarkupValue(25);
    } else {
      setMarkupValue(15);
    }
  }

  function toggleRoom(id: number) {
    setSelectedRoomIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleGrade(rooms: Classroom[]) {
    const ids = rooms.map((r) => r.id);
    const allSelected = ids.every((id) => selectedRoomIds.includes(id));
    if (allSelected) {
      setSelectedRoomIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedRoomIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  }

  const canProceedStep1 =
    Boolean(pdfStoredName) &&
    pageCount > 0 &&
    title.trim().length > 0 &&
    subject.trim().length > 0 &&
    teacherName.trim().length > 0;
  const canProceedStep2 = pageCount > 0;
  const canProceedStep3 = !calc.isBelowCost && calc.sellingPrice > 0;
  const canSubmitStep4 =
    canProceedStep1 && canProceedStep3 && selectedRoomIds.length > 0;

  async function handlePublish() {
    if (!canSubmitStep4) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/publications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subject,
          teacherName,
          notes,
          pdfFilename,
          pdfStoredName,
          coverStoredName,
          pageCount,
          colorMode,
          colorPages: colorMode === "mixed" ? effectiveColorPagesCount : 0,
          colorPageSpec: colorMode === "mixed" ? normalizedColorPageSpec : "",
          printSides,
          paperSize,
          bindingType,
          includeColorCover,
          markupMode,
          markupValue,
          roundingMode,
          extraCopies,
          classroomIds: selectedRoomIds,
        }),
      });
      const data = (await res.json()) as {
        publication?: Publication;
        error?: string;
      };
      if (!res.ok || !data.publication) {
        throw new Error(data.error || "ไม่สามารถบันทึกและเผยแพร่ได้");
      }
      onPublished(data.publication);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการบันทึก"
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Clean Back Navigation & Header */}
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-xs font-semibold transition hover:underline"
          style={{ color: "var(--soft)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          กลับไปรายการเอกสาร
        </button>
        <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-[26px]">
          สร้างรายการเอกสารใหม่
        </h2>
      </div>

      {/* Sleek Step Progress Rail */}
      <div className="msu-card overflow-hidden">
        <div
          className="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-x sm:divide-y-0"
          style={{ borderColor: "var(--line)" }}
        >
          {STEPS.map((s) => {
            const isCurrent = step === s.num;
            const isDone = step > s.num;
            const canJump =
              s.num === 1 ||
              (s.num === 2 && canProceedStep1) ||
              (s.num === 3 && canProceedStep1 && canProceedStep2) ||
              (s.num === 4 &&
                canProceedStep1 &&
                canProceedStep2 &&
                canProceedStep3);

            return (
              <button
                key={s.num}
                type="button"
                disabled={!canJump}
                onClick={() => canJump && setStep(s.num)}
                className="relative flex items-center gap-3 px-4 py-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-45"
                style={{
                  borderColor: "var(--line)",
                  backgroundColor: isCurrent
                    ? "var(--card)"
                    : "var(--card-subtle)",
                }}
              >
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums"
                  style={
                    isCurrent
                      ? { backgroundColor: "var(--yellow)", color: "#18181a" }
                      : isDone
                        ? { backgroundColor: "#18181a", color: "#FFCD22" }
                        : {
                            border: "1px solid var(--line-strong)",
                            color: "var(--soft)",
                          }
                  }
                >
                  {isDone ? <Check className="h-3.5 w-3.5" /> : s.num}
                </span>
                <span
                  className="truncate text-xs sm:text-sm"
                  style={{
                    color: isCurrent ? "var(--ink)" : "var(--soft)",
                    fontWeight: isCurrent ? 700 : 500,
                  }}
                >
                  {s.title}
                </span>
                {isCurrent && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[3px]"
                    style={{ backgroundColor: "var(--yellow)" }}
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Minimal Running Totals Strip */}
        {pageCount > 0 && (
          <div
            className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-2.5 text-xs"
            style={{
              backgroundColor: "var(--card-subtle)",
              borderColor: "var(--line)",
            }}
          >
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <span>
                <span style={{ color: "var(--soft)" }}>ไฟล์: </span>
                <strong className="tabular-nums">{pageCount} หน้า</strong>
              </span>
              <span>
                <span style={{ color: "var(--soft)" }}>ต้นทุน/เล่ม: </span>
                <strong className="tabular-nums">
                  ฿{formatBaht(calc.unitCost)}
                </strong>
              </span>
              <span>
                <span style={{ color: "var(--soft)" }}>ราคาขาย: </span>
                <strong className="tabular-nums">
                  ฿{formatBaht(calc.sellingPrice)}
                </strong>
              </span>
              {selectedRoomIds.length > 0 && (
                <span>
                  <span style={{ color: "var(--soft)" }}>ยอดผลิต: </span>
                  <strong className="tabular-nums">
                    {calc.totalCopies} เล่ม ({selectedRoomIds.length} ห้อง)
                  </strong>
                </span>
              )}
            </div>
            <span
              className="font-semibold tabular-nums"
              style={{
                color:
                  calc.unitProfit >= 0
                    ? "var(--status-ready-text)"
                    : "var(--danger-text)",
              }}
            >
              กำไรต่อเล่ม {calc.unitProfit >= 0 ? "+" : ""}฿
              {formatBaht(calc.unitProfit)}
            </span>
          </div>
        )}
      </div>

      {/* ================= STEP 1: PDF & Metadata ================= */}
      {step === 1 && (
        <div className="msu-card p-6 sm:p-8">
          <div className="mb-6">
            <h3 className="text-lg font-bold">อัปโหลดไฟล์ PDF และข้อมูลเอกสาร</h3>
            <p className="mt-0.5 text-sm" style={{ color: "var(--soft)" }}>
              ระบบจะนับจำนวนหน้าและสร้างภาพหน้าปกให้อัตโนมัติจากหน้าแรกของไฟล์
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Upload Zone */}
            <div className="lg:col-span-5">
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void processPdfFile(f);
                  e.target.value = "";
                }}
              />

              {!pdfStoredName ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const f = e.dataTransfer.files?.[0];
                    if (f) void processPdfFile(f);
                  }}
                  onClick={() => !uploading && fileInputRef.current?.click()}
                  className="flex min-h-[260px] cursor-pointer flex-col items-center justify-center rounded-[14px] border-2 border-dashed p-6 text-center transition hover:border-[#ffcd22]"
                  style={{
                    borderColor: "var(--line-strong)",
                    backgroundColor: "var(--card-subtle)",
                  }}
                >
                  {uploading ? (
                    <>
                      <Loader2
                        className="h-8 w-8 animate-spin"
                        style={{ color: "var(--focus)" }}
                      />
                      <p className="mt-3 text-sm font-semibold">
                        กำลังอ่านจำนวนหน้าและสร้างภาพหน้าปก...
                      </p>
                    </>
                  ) : (
                    <>
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full border"
                        style={{
                          backgroundColor: "var(--card)",
                          borderColor: "var(--line-strong)",
                        }}
                      >
                        <FileUp className="h-5 w-5" />
                      </div>
                      <p className="mt-4 text-sm font-bold">
                        วางไฟล์ PDF ที่นี่ หรือคลิกเพื่อเลือกไฟล์
                      </p>
                      <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                        รองรับไฟล์ .pdf ขนาดไม่เกิน 50 MB
                      </p>
                    </>
                  )}
                </div>
              ) : (
                <div
                  className="flex items-start gap-4 rounded-[14px] border p-4"
                  style={{
                    backgroundColor: "var(--card-subtle)",
                    borderColor: "var(--line-strong)",
                  }}
                >
                  <div className="book-cover-frame h-[160px] w-[114px] shrink-0">
                    {coverPreviewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverPreviewUrl}
                        alt="พรีวิวหน้าปก PDF"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#636368]">
                        <FileText className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <p
                      className="inline-flex items-center gap-1.5 text-xs font-semibold"
                      style={{ color: "var(--status-ready-text)" }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      อัปโหลดและนับหน้าสำเร็จ
                    </p>
                    <p className="break-all text-sm font-bold">{pdfFilename}</p>
                    <p className="text-xs tabular-nums" style={{ color: "var(--soft)" }}>
                      จำนวน <strong>{pageCount} หน้า</strong> ·{" "}
                      {(fileSizeBytes / 1024).toFixed(0)} KB
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="msu-btn-outline mt-1 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium"
                    >
                      <FileUp className="h-3.5 w-3.5" />
                      เปลี่ยนไฟล์
                    </button>
                  </div>
                </div>
              )}

              {!pdfStoredName && (
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span style={{ color: "var(--muted)" }}>
                    ต้องการทดลองโดยไม่มีไฟล์ในเครื่อง?
                  </span>
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => void handleGenerateDemoPdf()}
                    className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
                    style={{ color: "var(--on-tint)" }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    ใช้ไฟล์ PDF ทดสอบ (36 หน้า)
                  </button>
                </div>
              )}

              {uploadError && (
                <div
                  className="mt-3 flex items-center gap-2 rounded-[10px] px-3.5 py-2.5 text-xs font-medium"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    color: "var(--danger-text)",
                  }}
                >
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Metadata Inputs */}
            <div className="space-y-4 lg:col-span-7">
              <div>
                <label className="mb-1.5 block text-xs font-semibold">
                  ชื่อเอกสาร / หนังสือเรียน <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น เอกสารประกอบการเรียน ฟิสิกส์ กลศาสตร์ (ม.4)"
                  className="msu-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    รายวิชา / รหัสวิชา <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="เช่น ฟิสิกส์ 1 ว31201"
                    className="msu-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    ชื่อครูผู้สอน <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="เช่น อ.สมชาย วิทยาการ"
                    className="msu-input w-full px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold">
                  หมายเหตุถึงนักเรียน / สถานที่รับเอกสาร
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ระบุจุดรับเอกสารหรือกำหนดส่งเงิน (ไม่บังคับ)"
                  className="msu-input w-full px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>

          <div
            className="mt-8 flex justify-end border-t pt-5"
            style={{ borderColor: "var(--line)" }}
          >
            <button
              type="button"
              disabled={!canProceedStep1}
              onClick={() => setStep(2)}
              className="msu-btn-dark inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              ถัดไป: สเปกและเข้าเล่ม
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 2: Print Specs & Binding ================= */}
      {step === 2 && (
        <div className="msu-card p-6 sm:p-8">
          <div className="mb-6">
            <h3 className="text-lg font-bold">กำหนดสเปกการพิมพ์และรูปแบบเข้าเล่ม</h3>
            <p className="mt-0.5 text-sm" style={{ color: "var(--soft)" }}>
              คำนวณจากเอกสารจำนวน{" "}
              <strong className="tabular-nums">{pageCount} หน้า</strong>{" "}
              ตามเรทราคาปัจจุบันของโรงเรียน
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left: Options */}
            <div className="space-y-6 lg:col-span-8">
              {/* Binding Type */}
              <div>
                <label
                  className="mb-2.5 block text-xs font-bold uppercase tracking-wide"
                  style={{ color: "var(--soft)" }}
                >
                  รูปแบบการเข้าเล่ม
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {(["staple", "tape", "comb", "perfect"] as BindingType[]).map(
                    (bt) => {
                      const active = bindingType === bt;
                      const fee = getBindingFee(bt, rates);
                      return (
                        <button
                          key={bt}
                          type="button"
                          onClick={() => setBindingType(bt)}
                          className="flex items-start justify-between gap-3 rounded-[12px] border p-4 text-left transition"
                          style={optionCardStyle(active)}
                        >
                          <div>
                            <p className="text-sm font-bold">
                              {BINDING_LABELS[bt].name}
                            </p>
                            <p
                              className="mt-1 text-xs leading-relaxed"
                              style={{ color: "var(--soft)" }}
                            >
                              {BINDING_LABELS[bt].desc}
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-bold tabular-nums">
                            +฿{formatBaht(fee)}
                          </span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Color Mode + Specific Color Page Picker */}
              <div>
                <label
                  className="mb-2.5 block text-xs font-bold uppercase tracking-wide"
                  style={{ color: "var(--soft)" }}
                >
                  โหมดสีเนื้อใน
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {(["bw", "color", "mixed"] as ColorMode[]).map((cm) => {
                    const active = colorMode === cm;
                    return (
                      <button
                        key={cm}
                        type="button"
                        onClick={() => {
                          setColorMode(cm);
                          if (cm === "mixed" && !colorPageSpecInput.trim()) {
                            setColorPageSpecInput(
                              pageCount >= 4 ? "1, 2-4" : "1"
                            );
                          }
                        }}
                        className="rounded-[10px] border px-3.5 py-2.5 text-left text-sm font-semibold transition"
                        style={optionCardStyle(active)}
                      >
                        {COLOR_MODE_LABELS[cm]}
                      </button>
                    );
                  })}
                </div>

                {colorMode === "mixed" && (
                  <div
                    className="mt-3 space-y-4 rounded-[12px] border p-4"
                    style={{
                      backgroundColor: "var(--card-subtle)",
                      borderColor: "var(--line-strong)",
                    }}
                  >
                    {/* Range text input + presets */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="color-page-spec"
                          className="text-xs font-bold"
                        >
                          ระบุเลขหน้าที่ต้องการพิมพ์สี (จากทั้งหมด {pageCount} หน้า)
                        </label>
                        <span
                          className="text-xs font-semibold tabular-nums"
                          style={{ color: "var(--on-tint)" }}
                        >
                          สี {selectedColorPages.length} หน้า · ขาว-ดำ{" "}
                          {Math.max(0, pageCount - selectedColorPages.length)}{" "}
                          หน้า
                        </span>
                      </div>

                      <input
                        id="color-page-spec"
                        type="text"
                        value={colorPageSpecInput}
                        onChange={(e) => setColorPageSpecInput(e.target.value)}
                        onBlur={() => {
                          if (normalizedColorPageSpec) {
                            setColorPageSpecInput(normalizedColorPageSpec);
                          }
                        }}
                        placeholder="เช่น 1, 3-5, 12, 20-24"
                        className="msu-input w-full px-3.5 py-2 text-sm font-semibold tabular-nums"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span
                          className="text-[11px]"
                          style={{ color: "var(--muted)" }}
                        >
                          พิมพ์เลขหน้าหรือช่วงหน้า (เช่น 1, 5-8) หรือคลิกเลือกด้านล่าง
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => applyColorPagePreset("first")}
                            className="msu-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                          >
                            เฉพาะหน้า 1
                          </button>
                          <button
                            type="button"
                            onClick={() => applyColorPagePreset("odd")}
                            className="msu-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                          >
                            หน้าคี่
                          </button>
                          <button
                            type="button"
                            onClick={() => applyColorPagePreset("even")}
                            className="msu-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                          >
                            หน้าคู่
                          </button>
                          <button
                            type="button"
                            onClick={() => applyColorPagePreset("clear")}
                            className="msu-btn-outline px-2.5 py-1 text-[11px] font-semibold"
                          >
                            ล้างทั้งหมด
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Interactive Clickable Page Number Grid */}
                    <div>
                      <p
                        className="mb-2 text-[11px] font-semibold"
                        style={{ color: "var(--soft)" }}
                      >
                        คลิกเลือกทีละหน้า (สีเหลือง = พิมพ์สี)
                      </p>
                      <div className="grid max-h-40 grid-cols-6 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-9 md:grid-cols-12">
                        {Array.from({ length: pageCount }, (_, i) => i + 1).map(
                          (p) => {
                            const isColor = selectedColorPageSet.has(p);
                            return (
                              <button
                                key={p}
                                type="button"
                                onClick={() => toggleColorPage(p)}
                                className="flex h-8 items-center justify-center rounded-[7px] border text-xs font-bold tabular-nums transition"
                                style={
                                  isColor
                                    ? {
                                        backgroundColor: "var(--yellow)",
                                        borderColor: "var(--yellow)",
                                        color: "#18181a",
                                      }
                                    : {
                                        backgroundColor: "var(--card)",
                                        borderColor: "var(--line-strong)",
                                        color: "var(--soft)",
                                      }
                                }
                                title={`หน้า ${p}: ${isColor ? "พิมพ์สี" : "ขาว-ดำ"}`}
                              >
                                {p}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    {normalizedColorPageSpec && (
                      <p
                        className="border-t pt-2.5 text-xs"
                        style={{
                          borderColor: "var(--line)",
                          color: "var(--soft)",
                        }}
                      >
                        สรุปส่งร้านพิมพ์:{" "}
                        <strong style={{ color: "var(--ink)" }}>
                          พิมพ์สีหน้า {normalizedColorPageSpec}
                        </strong>{" "}
                        ({selectedColorPages.length} หน้า)
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Print Sides + Paper Size + Cover */}
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label
                    className="mb-2 block text-xs font-bold uppercase tracking-wide"
                    style={{ color: "var(--soft)" }}
                  >
                    รูปแบบหน้าพิมพ์
                  </label>
                  <div className="space-y-2">
                    {(["double", "single"] as PrintSides[]).map((ps) => {
                      const active = printSides === ps;
                      return (
                        <button
                          key={ps}
                          type="button"
                          onClick={() => setPrintSides(ps)}
                          className="w-full rounded-[10px] border px-3.5 py-2.5 text-left transition"
                          style={optionCardStyle(active)}
                        >
                          <p className="text-xs font-bold">
                            {PRINT_SIDES_LABELS[ps]}
                          </p>
                          <p
                            className="text-[11px] tabular-nums"
                            style={{ color: "var(--soft)" }}
                          >
                            ใช้กระดาษ{" "}
                            {ps === "double"
                              ? Math.ceil(pageCount / 2)
                              : pageCount}{" "}
                            แผ่น
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    className="mb-2 block text-xs font-bold uppercase tracking-wide"
                    style={{ color: "var(--soft)" }}
                  >
                    ขนาดกระดาษ
                  </label>
                  <div className="space-y-2">
                    {(["A4", "B5"] as PaperSize[]).map((sz) => {
                      const active = paperSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setPaperSize(sz)}
                          className="w-full rounded-[10px] border px-3.5 py-2.5 text-left transition"
                          style={optionCardStyle(active)}
                          title={PAPER_SIZE_LABELS[sz]}
                        >
                          <p className="text-xs font-bold">
                            {PAPER_SIZE_LABELS[sz]}
                          </p>
                          <p
                            className="text-[11px]"
                            style={{ color: "var(--soft)" }}
                          >
                            {sz === "B5" && rates.b5Multiplier < 1
                              ? `ประหยัดค่าพิมพ์ ${Math.round((1 - rates.b5Multiplier) * 100)}%`
                              : "อัตรามาตรฐาน"}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    className="mb-2 block text-xs font-bold uppercase tracking-wide"
                    style={{ color: "var(--soft)" }}
                  >
                    ปกหน้าและปกหลัง
                  </label>
                  <button
                    type="button"
                    onClick={() => setIncludeColorCover((v) => !v)}
                    className="flex h-[calc(100%-24px)] w-full flex-col justify-between rounded-[10px] border p-3.5 text-left transition"
                    style={optionCardStyle(includeColorCover)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold">ปกสี + แผ่นใส</span>
                      <span
                        className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                        style={
                          includeColorCover
                            ? {
                                backgroundColor: "var(--yellow)",
                                borderColor: "var(--yellow)",
                                color: "#18181a",
                              }
                            : { borderColor: "var(--line-strong)" }
                        }
                      >
                        {includeColorCover && <Check className="h-3 w-3" />}
                      </span>
                    </div>
                    <p
                      className="mt-2 text-xs font-semibold tabular-nums"
                      style={{ color: "var(--soft)" }}
                    >
                      +฿{formatBaht(rates.colorCoverFee)} / เล่ม
                    </p>
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Clean Itemized Unit Cost Sheet */}
            <div className="lg:col-span-4">
              <div
                className="rounded-[14px] border p-5"
                style={{
                  backgroundColor: "var(--card-subtle)",
                  borderColor: "var(--line-strong)",
                }}
              >
                <h4 className="text-sm font-bold">ใบแจงต้นทุนต่อเล่ม</h4>
                <p className="mt-0.5 text-xs" style={{ color: "var(--muted)" }}>
                  กระดาษ {calc.sheetCount} แผ่น · ขนาด {paperSize}
                </p>

                <dl
                  className="mt-4 divide-y border-y text-sm"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex justify-between py-2.5">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      พิมพ์ขาว-ดำ ({calc.bwPages} หน้า)
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.bwCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      พิมพ์สี ({calc.effectiveColorPages} หน้า)
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.colorCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      ปกสี + แผ่นใส
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.coverCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      เข้าเล่ม ({BINDING_LABELS[bindingType].short})
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.bindingCost)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 flex items-baseline justify-between">
                  <span className="text-sm font-bold">ต้นทุนสุทธิ</span>
                  <span className="text-2xl font-bold tabular-nums">
                    ฿{formatBaht(calc.unitCost)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div
            className="mt-8 flex items-center justify-between border-t pt-5"
            style={{ borderColor: "var(--line)" }}
          >
            <button
              type="button"
              onClick={() => setStep(1)}
              className="msu-btn-outline inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
            >
              <ArrowLeft className="h-4 w-4" />
              ย้อนกลับ
            </button>
            <button
              type="button"
              disabled={!canProceedStep2}
              onClick={() => setStep(3)}
              className="msu-btn-dark inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold"
            >
              ถัดไป: กำไรและราคาขาย
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 3: Markup & Selling Price ================= */}
      {step === 3 && (
        <div className="msu-card p-6 sm:p-8">
          <div className="mb-6">
            <h3 className="text-lg font-bold">บวกกำไรและตั้งราคาขายต่อเล่ม</h3>
            <p className="mt-0.5 text-sm" style={{ color: "var(--soft)" }}>
              ฝั่งนักเรียนจะเห็นเฉพาะราคาขายสุทธิ โดยไม่แสดงข้อมูลต้นทุนและส่วนต่างกำไร
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div>
                <label
                  className="mb-2 block text-xs font-bold uppercase tracking-wide"
                  style={{ color: "var(--soft)" }}
                >
                  วิธีตั้งราคา
                </label>
                {/* ตั้งราคาขายเอง FIRST */}
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      { id: "target", title: "ตั้งราคาขายเอง", sub: "คำนวณกำไรกลับ" },
                      { id: "fixed", title: "บวกเป็นบาท", sub: "บาท / เล่ม" },
                      { id: "percent", title: "บวกเป็น %", sub: "จากต้นทุน" },
                    ] as const
                  ).map((m) => {
                    const active = markupMode === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleMarkupModeSwitch(m.id)}
                        className="rounded-[10px] border p-3.5 text-left transition"
                        style={optionCardStyle(active)}
                      >
                        <p className="text-sm font-bold">{m.title}</p>
                        <p
                          className="mt-0.5 text-xs"
                          style={{ color: "var(--soft)" }}
                        >
                          {m.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold">
                  {markupMode === "target" &&
                    "ราคาขายที่ต้องการขายให้นักเรียน (บาท/เล่ม)"}
                  {markupMode === "fixed" &&
                    "กำไรที่ต้องการบวกเพิ่ม (บาท/เล่ม)"}
                  {markupMode === "percent" &&
                    "เปอร์เซ็นต์กำไรที่ต้องการบวกเพิ่ม (%)"}
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={markupValue}
                    onChange={(e) => {
                      if (markupMode === "target") {
                        setHasManualTargetPrice(true);
                      }
                      setMarkupValue(Math.max(0, Number(e.target.value) || 0));
                    }}
                    className="msu-input no-spinners w-40 px-4 py-2.5 text-lg font-bold tabular-nums"
                  />
                  <span className="text-sm" style={{ color: "var(--soft)" }}>
                    {markupMode === "percent" ? "% จากต้นทุน" : "บาท / เล่ม"}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {markupMode === "target" &&
                    [5, 10, 15, 20, 30].map((delta) => {
                      const targetVal =
                        Math.ceil((calc.unitCost + delta) / 5) * 5;
                      const active = markupValue === targetVal;
                      return (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => {
                            setHasManualTargetPrice(true);
                            setMarkupValue(targetVal);
                          }}
                          className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--yellow)",
                                  borderColor: "var(--yellow)",
                                  color: "#18181a",
                                }
                              : {
                                  backgroundColor: "var(--card-subtle)",
                                  borderColor: "var(--line-strong)",
                                  color: "var(--ink)",
                                }
                          }
                        >
                          ฿{targetVal}
                        </button>
                      );
                    })}
                  {markupMode === "fixed" &&
                    [0, 10, 15, 20, 30, 50].map((v) => {
                      const active = markupValue === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setMarkupValue(v)}
                          className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--yellow)",
                                  borderColor: "var(--yellow)",
                                  color: "#18181a",
                                }
                              : {
                                  backgroundColor: "var(--card-subtle)",
                                  borderColor: "var(--line-strong)",
                                  color: "var(--ink)",
                                }
                          }
                        >
                          {v === 0 ? "ราคาทุน" : `+฿${v}`}
                        </button>
                      );
                    })}
                  {markupMode === "percent" &&
                    [0, 10, 15, 20, 25, 30].map((v) => {
                      const active = markupValue === v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setMarkupValue(v)}
                          className="rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                          style={
                            active
                              ? {
                                  backgroundColor: "var(--yellow)",
                                  borderColor: "var(--yellow)",
                                  color: "#18181a",
                                }
                              : {
                                  backgroundColor: "var(--card-subtle)",
                                  borderColor: "var(--line-strong)",
                                  color: "var(--ink)",
                                }
                          }
                        >
                          +{v}%
                        </button>
                      );
                    })}
                </div>
              </div>

              {markupMode !== "target" && (
                <div>
                  <label
                    className="mb-2 block text-xs font-bold uppercase tracking-wide"
                    style={{ color: "var(--soft)" }}
                  >
                    การปัดเศษราคาขาย
                  </label>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      ["ceil_5", "ceil_1", "ceil_10", "none"] as RoundingMode[]
                    ).map((rm) => {
                      const active = roundingMode === rm;
                      return (
                        <button
                          key={rm}
                          type="button"
                          onClick={() => setRoundingMode(rm)}
                          className="rounded-[10px] border px-3.5 py-2.5 text-left text-xs font-semibold transition"
                          style={optionCardStyle(active)}
                        >
                          {ROUNDING_LABELS[rm]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Pricing Summary Card */}
            <div className="space-y-4 lg:col-span-5">
              <div
                className="rounded-[14px] border border-l-4 p-5"
                style={{
                  backgroundColor: "var(--card-subtle)",
                  borderColor: "var(--line-strong)",
                  borderLeftColor: "var(--yellow)",
                }}
              >
                <p className="text-xs font-semibold" style={{ color: "var(--soft)" }}>
                  ราคาขายที่แสดงฝั่งนักเรียน
                </p>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="text-4xl font-bold tracking-tight tabular-nums">
                    ฿{formatBaht(calc.sellingPrice)}
                  </span>
                  <span className="text-sm" style={{ color: "var(--soft)" }}>
                    / เล่ม
                  </span>
                </div>
                {markupMode !== "target" &&
                  calc.sellingPrice !== calc.rawSellingPrice && (
                    <p
                      className="mt-1 text-xs tabular-nums"
                      style={{ color: "var(--muted)" }}
                    >
                      ปัดเศษขึ้นจาก ฿{formatBaht(calc.rawSellingPrice)}
                    </p>
                  )}

                <dl
                  className="mt-4 space-y-2 border-t pt-4 text-sm"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex justify-between">
                    <dt style={{ color: "var(--soft)" }}>ต้นทุนการพิมพ์ต่อเล่ม</dt>
                    <dd className="font-semibold tabular-nums">
                      ฿{formatBaht(calc.unitCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt style={{ color: "var(--soft)" }}>กำไรต่อเล่ม</dt>
                    <dd
                      className="font-bold tabular-nums"
                      style={{
                        color: calc.isBelowCost
                          ? "var(--danger-text)"
                          : "var(--status-ready-text)",
                      }}
                    >
                      {calc.unitProfit >= 0 ? "+" : ""}฿
                      {formatBaht(calc.unitProfit)} ({calc.profitMarginPercent}%)
                    </dd>
                  </div>
                </dl>

                <p
                  className="mt-4 flex items-center gap-1.5 text-[11px]"
                  style={{ color: "var(--muted)" }}
                >
                  <Lock className="h-3 w-3 shrink-0" />
                  ต้นทุนและกำไรจะถูกซ่อนจากฝั่งนักเรียนโดยอัตโนมัติ
                </p>
              </div>

              {calc.isBelowCost && (
                <div
                  className="flex items-start gap-2 rounded-[10px] p-3.5 text-xs font-semibold"
                  style={{
                    backgroundColor: "var(--danger-bg)",
                    color: "var(--danger-text)",
                  }}
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    ราคาขายต่ำกว่าต้นทุนการพิมพ์ (฿{formatBaht(calc.unitCost)})
                    กรุณาปรับราคาขายเพิ่มขึ้น
                  </span>
                </div>
              )}
            </div>
          </div>

          <div
            className="mt-8 flex items-center justify-between border-t pt-5"
            style={{ borderColor: "var(--line)" }}
          >
            <button
              type="button"
              onClick={() => setStep(2)}
              className="msu-btn-outline inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
            >
              <ArrowLeft className="h-4 w-4" />
              ย้อนกลับ
            </button>
            <button
              type="button"
              disabled={!canProceedStep3}
              onClick={() => setStep(4)}
              className="msu-btn-dark inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              ถัดไป: เลือกห้องเรียน
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ================= STEP 4: Classrooms & Confirm ================= */}
      {step === 4 && (
        <div className="msu-card p-6 sm:p-8">
          <div className="mb-6">
            <h3 className="text-lg font-bold">เลือกห้องเรียนและยืนยันเผยแพร่</h3>
            <p className="mt-0.5 text-sm" style={{ color: "var(--soft)" }}>
              เลือกห้องเรียนที่ใช้งานเอกสารนี้ ระบบจะคูณจำนวนนักเรียนให้อัตโนมัติ
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Classroom Grid */}
            <div className="space-y-4 lg:col-span-7">
              {roomsByGrade.map(([grade, rooms]) => {
                const allSelected = rooms.every((r) =>
                  selectedRoomIds.includes(r.id)
                );
                const selectedInGrade = rooms.filter((r) =>
                  selectedRoomIds.includes(r.id)
                ).length;

                return (
                  <div
                    key={grade}
                    className="rounded-[12px] border p-4"
                    style={{
                      backgroundColor: "var(--card-subtle)",
                      borderColor: "var(--line-strong)",
                    }}
                  >
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold">ชั้น {grade}</span>
                        <span
                          className="text-xs tabular-nums"
                          style={{
                            color:
                              selectedInGrade > 0
                                ? "var(--on-tint)"
                                : "var(--muted)",
                            fontWeight: selectedInGrade > 0 ? 600 : 400,
                          }}
                        >
                          {selectedInGrade > 0
                            ? `เลือกแล้ว ${selectedInGrade}/${rooms.length} ห้อง`
                            : `${rooms.length} ห้อง`}
                        </span>
                      </div>

                      {/* Boxed Select All Grade Button */}
                      <button
                        type="button"
                        onClick={() => toggleGrade(rooms)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-xs font-semibold transition"
                        style={
                          allSelected
                            ? {
                                backgroundColor: "var(--yellow)",
                                borderColor: "var(--yellow)",
                                color: "#18181a",
                              }
                            : {
                                backgroundColor: "var(--card)",
                                borderColor: "var(--line-strong)",
                                color: "var(--ink)",
                              }
                        }
                      >
                        {allSelected && <Check className="h-3.5 w-3.5" />}
                        <span>
                          {allSelected ? "ยกเลิกทั้งชั้น" : "เลือกทั้งชั้น"}
                        </span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                      {rooms.map((room) => {
                        const active = selectedRoomIds.includes(room.id);
                        return (
                          <button
                            key={room.id}
                            type="button"
                            onClick={() => toggleRoom(room.id)}
                            className="flex items-center justify-between rounded-[8px] border px-2.5 py-2 text-left transition"
                            style={
                              active
                                ? {
                                    backgroundColor: "var(--yellow)",
                                    borderColor: "var(--yellow)",
                                    color: "#18181a",
                                  }
                                : {
                                    backgroundColor: "var(--card)",
                                    borderColor: "var(--line-strong)",
                                  }
                            }
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold">{room.name}</p>
                              <p
                                className="text-[11px] tabular-nums"
                                style={{
                                  color: active ? "#18181a" : "var(--muted)",
                                }}
                              >
                                {room.studentCount} คน
                              </p>
                            </div>
                            {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Extra Copies (with perfectly centered number input) */}
              <div
                className="flex flex-wrap items-center justify-between gap-4 rounded-[12px] border px-4 py-3.5"
                style={{
                  backgroundColor: "var(--card)",
                  borderColor: "var(--line-strong)",
                }}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    เล่มสำรอง / เล่มครูผู้สอน
                  </p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    นับรวมในยอดผลิตและต้นทุนรวม โดยไม่กระทบราคาขายต่อเล่มของนักเรียน
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setExtraCopies((v) => Math.max(0, v - 1))}
                    className="msu-btn-outline flex h-9 w-9 items-center justify-center"
                    aria-label="ลดเล่มสำรอง"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={extraCopies}
                    onChange={(e) =>
                      setExtraCopies(
                        Math.max(0, Math.floor(Number(e.target.value) || 0))
                      )
                    }
                    className="msu-input no-spinners h-9 w-16 px-2 text-center text-sm font-bold tabular-nums"
                    aria-label="จำนวนเล่มสำรอง"
                  />
                  <button
                    type="button"
                    onClick={() => setExtraCopies((v) => v + 1)}
                    className="msu-btn-outline flex h-9 w-9 items-center justify-center"
                    aria-label="เพิ่มเล่มสำรอง"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Print Order Receipt */}
            <div className="lg:col-span-5">
              <div
                className="sticky top-20 space-y-4 rounded-[14px] border p-5"
                style={{
                  backgroundColor: "var(--card-subtle)",
                  borderColor: "var(--line-strong)",
                }}
              >
                <div>
                  <p
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: "var(--muted)" }}
                  >
                    ใบสรุปคำสั่งผลิต
                  </p>
                  <p className="mt-1 text-base font-bold leading-snug">{title}</p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--soft)" }}>
                    {subject} · {teacherName}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                    {pageCount} หน้า · {paperSize} ·{" "}
                    {printSides === "double" ? "หน้า-หลัง" : "หน้าเดียว"} ·{" "}
                    {BINDING_LABELS[bindingType].short}
                  </p>
                  {colorMode === "mixed" && normalizedColorPageSpec && (
                    <p
                      className="mt-1 text-xs font-semibold"
                      style={{ color: "var(--on-tint)" }}
                    >
                      หน้าพิมพ์สี: หน้า {normalizedColorPageSpec} (
                      {selectedColorPages.length} หน้า)
                    </p>
                  )}
                </div>

                <dl
                  className="space-y-2 border-t pt-4 text-sm"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex justify-between">
                    <dt style={{ color: "var(--soft)" }}>
                      ห้องเรียนที่เลือก ({selectedRooms.length} ห้อง)
                    </dt>
                    <dd className="font-semibold tabular-nums">
                      {calc.studentCopies.toLocaleString("th-TH")} เล่ม
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt style={{ color: "var(--soft)" }}>เล่มสำรอง / เล่มครู</dt>
                    <dd className="font-semibold tabular-nums">
                      +{calc.extraCopies} เล่ม
                    </dd>
                  </div>
                  <div
                    className="flex justify-between border-t pt-2 font-bold"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <dt>ยอดสั่งผลิตรวม</dt>
                    <dd className="tabular-nums">
                      {calc.totalCopies.toLocaleString("th-TH")} เล่ม
                    </dd>
                  </div>
                </dl>

                <dl
                  className="space-y-2 border-t pt-4 text-sm"
                  style={{ borderColor: "var(--line)" }}
                >
                  <div className="flex justify-between">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      ต้นทุนผลิตรวม ({calc.totalCopies} × ฿{formatBaht(calc.unitCost)})
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.totalPrintingCost)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-xs" style={{ color: "var(--soft)" }}>
                      ยอดขายนักเรียน ({calc.studentCopies} × ฿
                      {formatBaht(calc.sellingPrice)})
                    </dt>
                    <dd className="font-medium tabular-nums">
                      ฿{formatBaht(calc.totalStudentRevenue)}
                    </dd>
                  </div>
                  <div
                    className="flex items-baseline justify-between border-t pt-3"
                    style={{ borderColor: "var(--line)" }}
                  >
                    <dt className="font-bold">กำไรสุทธิของครู</dt>
                    <dd
                      className="text-xl font-bold tabular-nums"
                      style={{
                        color:
                          calc.netTeacherProfit >= 0
                            ? "var(--status-ready-text)"
                            : "var(--danger-text)",
                      }}
                    >
                      {calc.netTeacherProfit >= 0 ? "+" : ""}฿
                      {formatBaht(calc.netTeacherProfit)}
                    </dd>
                  </div>
                </dl>

                {submitError && (
                  <div
                    className="flex items-center gap-2 rounded-[10px] p-3 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--danger-bg)",
                      color: "var(--danger-text)",
                    }}
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canSubmitStep4 || submitting}
                  onClick={() => void handlePublish()}
                  className="msu-btn-yellow flex w-full items-center justify-center gap-2 py-3 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      กำลังบันทึกและเผยแพร่...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      ยืนยันและเผยแพร่ให้นักเรียน
                    </>
                  )}
                </button>

                <p
                  className="text-[11px] leading-relaxed"
                  style={{ color: "var(--muted)" }}
                >
                  ยอดจำนวนนักเรียนและเรทราคาจะถูกล็อกเป็น Snapshot ณ เวลาที่เผยแพร่
                </p>
              </div>
            </div>
          </div>

          <div
            className="mt-8 flex justify-start border-t pt-5"
            style={{ borderColor: "var(--line)" }}
          >
            <button
              type="button"
              onClick={() => setStep(3)}
              className="msu-btn-outline inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium"
            >
              <ArrowLeft className="h-4 w-4" />
              ย้อนกลับ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
