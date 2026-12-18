import type {
  BindingType,
  ColorMode,
  CostCalculationInput,
  CostCalculationResult,
  PaperSize,
  PricingRates,
  PrintSides,
  ProductionStatus,
  PublicationClassroomSnapshot,
  RoundingMode,
} from "./types";

export const DEFAULT_PRICING_RATES: Omit<PricingRates, "updatedAt"> = {
  bwSingleRate: 0.75,
  bwDoubleRate: 0.55,
  colorSingleRate: 3.5,
  colorDoubleRate: 3.0,
  b5Multiplier: 0.85,
  colorCoverFee: 15,
  bindingStapleFee: 5,
  bindingTapeFee: 15,
  bindingCombFee: 25,
  bindingPerfectFee: 35,
};

export const BINDING_LABELS: Record<
  BindingType,
  { name: string; desc: string; short: string }
> = {
  staple: {
    name: "เย็บมุม / เข้าเล่มธรรมดา",
    desc: "เย็บแม็กมุมหรือสัน เหมาะกับเอกสาร 10–40 หน้า",
    short: "เย็บมุมธรรมดา",
  },
  tape: {
    name: "เย็บสันเทป (แล็กซีน)",
    desc: "เย็บลวดแล้วติดสันเทปแล็กซีน แข็งแรง ราคาย่อมเยา",
    short: "สันเทปแล็กซีน",
  },
  comb: {
    name: "เข้าเล่มสันกระดูกงู",
    desc: "สันห่วงพลาสติก กางอ่านง่าย 180° ยอดนิยมสำหรับชีทเรียน",
    short: "สันกระดูกงู",
  },
  perfect: {
    name: "เข้าเล่มสันกาว",
    desc: "สันกาวเรียบร้อยเหมือนหนังสือเรียน เหมาะกับเอกสารหนามาก",
    short: "สันกาว",
  },
};

export const COLOR_MODE_LABELS: Record<ColorMode, string> = {
  bw: "ขาว-ดำทั้งเล่ม",
  color: "พิมพ์สีทั้งเล่ม",
  mixed: "ผสม (ระบุหน้าสีเอง)",
};

export const PRINT_SIDES_LABELS: Record<PrintSides, string> = {
  single: "พิมพ์ 1 หน้า (หน้าเดียว)",
  double: "พิมพ์ 2 หน้า (หน้า-หลัง)",
};

export const PAPER_SIZE_LABELS: Record<PaperSize, string> = {
  A4: "ขนาด A4 (มาตรฐาน)",
  B5: "ขนาด B5 (พกพาสะดวก)",
};

export const ROUNDING_LABELS: Record<RoundingMode, string> = {
  none: "ไม่ปัดเศษ",
  ceil_1: "ปัดขึ้นจำนวนเต็มบาท",
  ceil_5: "ปัดขึ้นลงท้าย 0 หรือ 5 บาท",
  ceil_10: "ปัดขึ้นลงท้าย 0 บาท",
};

export const STATUS_META: Record<
  ProductionStatus,
  { label: string; short: string; next?: ProductionStatus }
> = {
  waiting: { label: "รอผลิต", short: "รอผลิต", next: "printing" },
  printing: { label: "กำลังพิมพ์", short: "กำลังพิมพ์", next: "ready" },
  ready: { label: "พร้อมรับ", short: "พร้อมรับ" },
};

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function applyRounding(value: number, mode: RoundingMode): number {
  if (!Number.isFinite(value)) return 0;
  switch (mode) {
    case "ceil_1":
      return Math.ceil(value - 1e-9);
    case "ceil_5":
      return Math.ceil((value - 1e-9) / 5) * 5;
    case "ceil_10":
      return Math.ceil((value - 1e-9) / 10) * 10;
    case "none":
    default:
      return round2(value);
  }
}

export function getBindingFee(
  bindingType: BindingType,
  rates: Omit<PricingRates, "updatedAt">
): number {
  switch (bindingType) {
    case "staple":
      return rates.bindingStapleFee;
    case "tape":
      return rates.bindingTapeFee;
    case "comb":
      return rates.bindingCombFee;
    case "perfect":
      return rates.bindingPerfectFee;
  }
}

export function calculatePublicationCost(
  input: CostCalculationInput,
  rates: Omit<PricingRates, "updatedAt">
): CostCalculationResult {
  const pageCount = Math.max(1, Math.floor(input.pageCount || 1));

  let effectiveColorPages = 0;
  if (input.colorMode === "color") {
    effectiveColorPages = pageCount;
  } else if (input.colorMode === "mixed") {
    effectiveColorPages = Math.min(
      pageCount,
      Math.max(0, Math.floor(input.colorPages || 0))
    );
  }
  const bwPages = pageCount - effectiveColorPages;

  const sheetCount =
    input.printSides === "double" ? Math.ceil(pageCount / 2) : pageCount;
  const sizeMultiplier = input.paperSize === "B5" ? rates.b5Multiplier : 1;

  const bwUnitRate =
    input.printSides === "double" ? rates.bwDoubleRate : rates.bwSingleRate;
  const colorUnitRate =
    input.printSides === "double"
      ? rates.colorDoubleRate
      : rates.colorSingleRate;

  const bwCost = round2(bwPages * bwUnitRate * sizeMultiplier);
  const colorCost = round2(effectiveColorPages * colorUnitRate * sizeMultiplier);
  const coverCost = input.includeColorCover ? round2(rates.colorCoverFee) : 0;
  const bindingCost = round2(getBindingFee(input.bindingType, rates));

  const unitCost = round2(bwCost + colorCost + coverCost + bindingCost);

  const safeMarkupValue = Number.isFinite(input.markupValue)
    ? Math.max(0, input.markupValue)
    : 0;

  let rawSellingPrice = unitCost;
  if (input.markupMode === "fixed") {
    rawSellingPrice = round2(unitCost + safeMarkupValue);
  } else if (input.markupMode === "percent") {
    rawSellingPrice = round2(unitCost * (1 + safeMarkupValue / 100));
  } else {
    rawSellingPrice = round2(safeMarkupValue);
  }

  const sellingPrice =
    input.markupMode === "target"
      ? round2(rawSellingPrice)
      : applyRounding(rawSellingPrice, input.roundingMode);

  const unitProfit = round2(sellingPrice - unitCost);
  const profitMarginPercent =
    unitCost > 0 ? round2((unitProfit / unitCost) * 100) : 0;

  const studentCopies = Math.max(0, Math.floor(input.studentCopies || 0));
  const extraCopies = Math.max(0, Math.floor(input.extraCopies || 0));
  const totalCopies = studentCopies + extraCopies;

  const totalPrintingCost = round2(unitCost * totalCopies);
  const extraCopiesCost = round2(unitCost * extraCopies);
  const totalStudentRevenue = round2(sellingPrice * studentCopies);
  const grossStudentProfit = round2(unitProfit * studentCopies);
  const netTeacherProfit = round2(totalStudentRevenue - totalPrintingCost);

  return {
    pageCount,
    bwPages,
    effectiveColorPages,
    sheetCount,
    sizeMultiplier,
    bwUnitRate,
    colorUnitRate,
    bwCost,
    colorCost,
    coverCost,
    bindingCost,
    unitCost,
    rawSellingPrice,
    sellingPrice,
    unitProfit,
    profitMarginPercent,
    studentCopies,
    extraCopies,
    totalCopies,
    totalPrintingCost,
    extraCopiesCost,
    totalStudentRevenue,
    grossStudentProfit,
    netTeacherProfit,
    isBelowCost: sellingPrice < unitCost,
  };
}

export function formatBaht(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  return new Intl.NumberFormat("th-TH", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatSpecSummary(item: {
  pageCount: number;
  paperSize: PaperSize;
  printSides: PrintSides;
  colorMode: ColorMode;
  colorPages: number;
  colorPageSpec?: string;
  bindingType: BindingType;
  includeColorCover: boolean;
}): string {
  const colorLabel =
    item.colorMode === "bw"
      ? "ขาว-ดำ"
      : item.colorMode === "color"
        ? "สีทั้งเล่ม"
        : item.colorPageSpec
          ? `สี ${item.colorPages} หน้า (หน้า ${item.colorPageSpec})`
          : `สี ${item.colorPages} หน้า`;
  const sideLabel = item.printSides === "double" ? "หน้า-หลัง" : "หน้าเดียว";
  const coverLabel = item.includeColorCover ? " + ปกสี/ปกใส" : "";
  return `${item.pageCount} หน้า · ${item.paperSize} · ${sideLabel} · ${colorLabel} · ${BINDING_LABELS[item.bindingType].short}${coverLabel}`;
}

/**
 * Parses printer-style page ranges like "1, 3-5, 12" into sorted unique page numbers within 1..maxPage.
 */
export function parseColorPageSpec(spec: string, maxPage: number): number[] {
  if (!spec || maxPage < 1) return [];
  const selected = new Set<number>();
  const tokens = spec.split(/[,;\s]+/).filter(Boolean);
  for (const token of tokens) {
    const rangeMatch = token.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Math.min(maxPage, Number(rangeMatch[1])));
      const end = Math.max(1, Math.min(maxPage, Number(rangeMatch[2])));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p++) {
        selected.add(p);
      }
    } else if (/^\d+$/.test(token)) {
      const p = Number(token);
      if (p >= 1 && p <= maxPage) {
        selected.add(p);
      }
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}

/**
 * Compresses sorted page numbers like [1, 3, 4, 5, 12] into "1, 3-5, 12".
 */
export function formatColorPageSpec(pages: number[]): string {
  if (pages.length === 0) return "";
  const sorted = Array.from(new Set(pages))
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
  if (sorted.length === 0) return "";

  const parts: string[] = [];
  let start = sorted[0];
  let end = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? `${start}` : `${start}-${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  parts.push(start === end ? `${start}` : `${start}-${end}`);
  return parts.join(", ");
}

export interface GradeClassroomGroup {
  grade: string;
  rooms: PublicationClassroomSnapshot[];
  totalStudents: number;
}

export function groupClassroomSnapshotsByGrade(
  classrooms: PublicationClassroomSnapshot[]
): GradeClassroomGroup[] {
  const map = new Map<string, GradeClassroomGroup>();
  for (const c of classrooms) {
    const existing = map.get(c.grade);
    if (existing) {
      existing.rooms.push(c);
      existing.totalStudents += c.studentCountSnapshot;
    } else {
      map.set(c.grade, {
        grade: c.grade,
        rooms: [c],
        totalStudents: c.studentCountSnapshot,
      });
    }
  }
  return Array.from(map.values());
}
