export type RoleMode = "teacher" | "student" | "admin";

export type ColorMode = "bw" | "color" | "mixed";
export type PrintSides = "single" | "double";
export type PaperSize = "A4" | "B5";
export type BindingType = "staple" | "tape" | "comb" | "perfect";
export type MarkupMode = "fixed" | "percent" | "target";
export type RoundingMode = "none" | "ceil_1" | "ceil_5" | "ceil_10";
export type ProductionStatus = "waiting" | "printing" | "ready";

export interface Classroom {
  id: number;
  grade: string; // e.g. "ม.4"
  name: string; // e.g. "ม.4/1"
  studentCount: number;
  updatedAt: string;
}

export interface PricingRates {
  bwSingleRate: number;
  bwDoubleRate: number;
  colorSingleRate: number;
  colorDoubleRate: number;
  b5Multiplier: number;
  colorCoverFee: number;
  bindingStapleFee: number;
  bindingTapeFee: number;
  bindingCombFee: number;
  bindingPerfectFee: number;
  updatedAt: string;
}

export interface PublicationClassroomSnapshot {
  classroomId: number;
  classroomName: string;
  grade: string;
  studentCountSnapshot: number;
}

export interface Publication {
  id: string;
  title: string;
  subject: string;
  teacherName: string;
  notes: string;
  pdfFilename: string;
  pdfStoredName: string;
  coverStoredName: string | null;
  pageCount: number;
  colorMode: ColorMode;
  colorPages: number;
  colorPageSpec: string;
  printSides: PrintSides;
  paperSize: PaperSize;
  bindingType: BindingType;
  includeColorCover: boolean;
  markupMode: MarkupMode;
  markupValue: number;
  roundingMode: RoundingMode;
  unitCost: number;
  sellingPrice: number;
  unitProfit: number;
  studentCopies: number;
  extraCopies: number;
  totalCopies: number;
  totalPrintingCost: number;
  totalStudentRevenue: number;
  netTeacherProfit: number;
  status: ProductionStatus;
  ratesSnapshotJson: string;
  createdAt: string;
  updatedAt: string;
  classrooms: PublicationClassroomSnapshot[];
}

/**
 * Strictly sanitized projection sent to the Student view.
 * NEVER includes printing cost, profit margin, markup, or original PDF file path.
 */
export interface StudentPublicationItem {
  id: string;
  title: string;
  subject: string;
  teacherName: string;
  notes: string;
  hasCover: boolean;
  pageCount: number;
  colorMode: ColorMode;
  colorPages: number;
  colorPageSpec: string;
  printSides: PrintSides;
  paperSize: PaperSize;
  bindingType: BindingType;
  includeColorCover: boolean;
  sellingPrice: number;
  status: ProductionStatus;
  createdAt: string;
}

export interface CostCalculationInput {
  pageCount: number;
  colorMode: ColorMode;
  colorPages: number;
  printSides: PrintSides;
  paperSize: PaperSize;
  bindingType: BindingType;
  includeColorCover: boolean;
  markupMode: MarkupMode;
  markupValue: number;
  roundingMode: RoundingMode;
  studentCopies: number;
  extraCopies: number;
}

export interface CostCalculationResult {
  pageCount: number;
  bwPages: number;
  effectiveColorPages: number;
  sheetCount: number;
  sizeMultiplier: number;
  bwUnitRate: number;
  colorUnitRate: number;
  bwCost: number;
  colorCost: number;
  coverCost: number;
  bindingCost: number;
  unitCost: number;
  rawSellingPrice: number;
  sellingPrice: number;
  unitProfit: number;
  profitMarginPercent: number;
  studentCopies: number;
  extraCopies: number;
  totalCopies: number;
  totalPrintingCost: number;
  extraCopiesCost: number;
  totalStudentRevenue: number;
  grossStudentProfit: number;
  netTeacherProfit: number;
  isBelowCost: boolean;
}
