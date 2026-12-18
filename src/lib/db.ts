import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import {
  DEFAULT_PRICING_RATES,
  calculatePublicationCost,
  BINDING_LABELS,
} from "./pricing";
import {
  DB_PATH,
  ensureStorageDirs,
  generateSampleCoverSvg,
  generateSamplePdf,
  getCoverFilePath,
  getPdfFilePath,
  removeFileIfExists,
} from "./storage";
import type {
  BindingType,
  Classroom,
  ColorMode,
  MarkupMode,
  PaperSize,
  PricingRates,
  PrintSides,
  ProductionStatus,
  Publication,
  PublicationClassroomSnapshot,
  RoundingMode,
  StudentPublicationItem,
} from "./types";

const globalForDb = globalThis as unknown as {
  __eschoolPrintDb?: DatabaseSync;
  __eschoolPrintSeedPromise?: Promise<void>;
};

function getRawDb(): DatabaseSync {
  if (!globalForDb.__eschoolPrintDb) {
    ensureStorageDirs();
    const db = new DatabaseSync(DB_PATH);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    db.exec(`
      CREATE TABLE IF NOT EXISTS classrooms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grade TEXT NOT NULL,
        name TEXT NOT NULL UNIQUE,
        student_count INTEGER NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pricing_rates (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        bw_single_rate REAL NOT NULL,
        bw_double_rate REAL NOT NULL,
        color_single_rate REAL NOT NULL,
        color_double_rate REAL NOT NULL,
        b5_multiplier REAL NOT NULL,
        color_cover_fee REAL NOT NULL,
        binding_staple_fee REAL NOT NULL,
        binding_tape_fee REAL NOT NULL,
        binding_comb_fee REAL NOT NULL,
        binding_perfect_fee REAL NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS publications (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        subject TEXT NOT NULL,
        teacher_name TEXT NOT NULL,
        notes TEXT NOT NULL DEFAULT '',
        pdf_filename TEXT NOT NULL,
        pdf_stored_name TEXT NOT NULL,
        cover_stored_name TEXT,
        page_count INTEGER NOT NULL,
        color_mode TEXT NOT NULL,
        color_pages INTEGER NOT NULL,
        color_page_spec TEXT NOT NULL DEFAULT '',
        print_sides TEXT NOT NULL,
        paper_size TEXT NOT NULL,
        binding_type TEXT NOT NULL,
        include_color_cover INTEGER NOT NULL,
        markup_mode TEXT NOT NULL,
        markup_value REAL NOT NULL,
        rounding_mode TEXT NOT NULL,
        unit_cost REAL NOT NULL,
        selling_price REAL NOT NULL,
        unit_profit REAL NOT NULL,
        student_copies INTEGER NOT NULL,
        extra_copies INTEGER NOT NULL,
        total_copies INTEGER NOT NULL,
        total_printing_cost REAL NOT NULL,
        total_student_revenue REAL NOT NULL,
        net_teacher_profit REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'waiting',
        rates_snapshot_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS publication_classrooms (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        publication_id TEXT NOT NULL REFERENCES publications(id) ON DELETE CASCADE,
        classroom_id INTEGER NOT NULL,
        classroom_name TEXT NOT NULL,
        grade TEXT NOT NULL,
        student_count_snapshot INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_pub_classrooms_pub ON publication_classrooms(publication_id);
      CREATE INDEX IF NOT EXISTS idx_pub_classrooms_room ON publication_classrooms(classroom_id);
    `);

    // Safe non-destructive migration for existing SQLite databases
    const cols = db
      .prepare("PRAGMA table_info(publications)")
      .all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === "color_page_spec")) {
      db.exec(
        "ALTER TABLE publications ADD COLUMN color_page_spec TEXT NOT NULL DEFAULT '';"
      );
    }

    globalForDb.__eschoolPrintDb = db;
  }
  return globalForDb.__eschoolPrintDb;
}

function compareClassroomOrder(
  a: { grade: string; name: string },
  b: { grade: string; name: string }
): number {
  const parseGrade = (g: string) => {
    const m = g.match(/(\d+)/);
    return m ? Number(m[1]) : 999;
  };
  const parseRoom = (n: string) => {
    const m = n.match(/\/(\d+)/);
    return m ? Number(m[1]) : 999;
  };
  const ga = parseGrade(a.grade);
  const gb = parseGrade(b.grade);
  if (ga !== gb) return ga - gb;
  const ra = parseRoom(a.name);
  const rb = parseRoom(b.name);
  if (ra !== rb) return ra - rb;
  return a.name.localeCompare(b.name, "th");
}

export function buildDefaultSatitMsuClassrooms(): Array<[string, string, number]> {
  const juniorCounts = [38, 36, 39, 37, 38, 36, 37, 35];
  const seniorCounts = [40, 38, 42, 39, 38, 37, 36, 38, 36, 35];
  const result: Array<[string, string, number]> = [];

  for (const grade of ["ม.1", "ม.2", "ม.3"]) {
    for (let i = 1; i <= 8; i++) {
      result.push([grade, `${grade}/${i}`, juniorCounts[i - 1]]);
    }
  }
  for (const grade of ["ม.4", "ม.5", "ม.6"]) {
    for (let i = 1; i <= 10; i++) {
      result.push([grade, `${grade}/${i}`, seniorCounts[i - 1]]);
    }
  }
  return result;
}

async function seedIfEmpty(): Promise<void> {
  const db = getRawDb();
  const now = new Date().toISOString();

  // 1. Seed pricing rates if absent
  const rateRow = db
    .prepare("SELECT id FROM pricing_rates WHERE id = 1")
    .get() as { id: number } | undefined;

  if (!rateRow) {
    db.prepare(
      `INSERT INTO pricing_rates (
        id, bw_single_rate, bw_double_rate, color_single_rate, color_double_rate,
        b5_multiplier, color_cover_fee, binding_staple_fee, binding_tape_fee,
        binding_comb_fee, binding_perfect_fee, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      DEFAULT_PRICING_RATES.bwSingleRate,
      DEFAULT_PRICING_RATES.bwDoubleRate,
      DEFAULT_PRICING_RATES.colorSingleRate,
      DEFAULT_PRICING_RATES.colorDoubleRate,
      DEFAULT_PRICING_RATES.b5Multiplier,
      DEFAULT_PRICING_RATES.colorCoverFee,
      DEFAULT_PRICING_RATES.bindingStapleFee,
      DEFAULT_PRICING_RATES.bindingTapeFee,
      DEFAULT_PRICING_RATES.bindingCombFee,
      DEFAULT_PRICING_RATES.bindingPerfectFee,
      now
    );
  }

  // 2. Seed classrooms if empty
  const roomCount = db
    .prepare("SELECT COUNT(*) as cnt FROM classrooms")
    .get() as { cnt: number };

  if (roomCount.cnt === 0) {
    const seedRooms = buildDefaultSatitMsuClassrooms();
    const insertRoom = db.prepare(
      "INSERT INTO classrooms (grade, name, student_count, updated_at) VALUES (?, ?, ?, ?)"
    );
    for (const [grade, name, count] of seedRooms) {
      insertRoom.run(grade, name, count, now);
    }
  }

  // 3. Seed 3 realistic teaching materials if publications table is empty
  const pubCount = db
    .prepare("SELECT COUNT(*) as cnt FROM publications")
    .get() as { cnt: number };

  if (pubCount.cnt === 0) {
    const rooms = db
      .prepare("SELECT id, grade, name, student_count FROM classrooms")
      .all() as Array<{
      id: number;
      grade: string;
      name: string;
      student_count: number;
    }>;
    const roomByName = new Map(rooms.map((r) => [r.name, r]));
    const rates = readPricingRatesRaw(db);

    const samples: Array<{
      id: string;
      title: string;
      subject: string;
      teacherName: string;
      notes: string;
      courseCode: string;
      pdfCourseCode: string;
      englishTitle: string;
      englishSubtitle: string;
      pdfFilename: string;
      pdfStoredName: string;
      coverStoredName: string;
      accentColor: string;
      accentHex: [number, number, number];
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
      extraCopies: number;
      roomNames: string[];
      status: ProductionStatus;
      offsetHours: number;
    }> = [
      {
        id: "seed-calc-m6",
        title: "เอกสารประกอบการเรียน แคลคูลัสเบื้องต้น (ม.6)",
        subject: "คณิตศาสตร์เพิ่มเติม ค33201",
        teacherName: "อ.ดร.สมชาย วิทยาการ",
        notes: "รับเอกสารได้ที่ห้องพักครูคณิตศาสตร์ อาคาร 2 ชั้น 3 ก่อนคาบเรียนแรก",
        courseCode: "ค33201 · ม.6",
        pdfCourseCode: "MATH 33201 - M.6",
        englishTitle: "Introduction to Calculus",
        englishSubtitle: "Advanced Mathematics Workbook - Grade 12 (M.6)",
        pdfFilename: "calculus-m6-sheet-2569.pdf",
        pdfStoredName: "seed-calc-m6.pdf",
        coverStoredName: "seed-calc-m6.svg",
        accentColor: "#2c78d4",
        accentHex: [0.17, 0.47, 0.83],
        pageCount: 84,
        colorMode: "bw",
        colorPages: 0,
        colorPageSpec: "",
        printSides: "double",
        paperSize: "A4",
        bindingType: "comb",
        includeColorCover: true,
        markupMode: "target",
        markupValue: 110,
        roundingMode: "ceil_5",
        extraCopies: 2,
        roomNames: ["ม.6/1", "ม.6/2"],
        status: "ready",
        offsetHours: 36,
      },
      {
        id: "seed-chem-m5",
        title: "คู่มือปฏิบัติการเคมีอินทรีย์และพันธะเคมี",
        subject: "เคมี 2 ว32222",
        teacherName: "อ.สุพัตรา วงศ์เจริญ",
        notes: "ใช้ประกอบการทดลองในห้องปฏิบัติการเคมี ตลอดภาคเรียนที่ 2/2569",
        courseCode: "ว32222 · ม.5",
        pdfCourseCode: "CHEM 32222 - M.5",
        englishTitle: "Organic Chemistry Lab Manual",
        englishSubtitle: "Chemical Bonding & Lab Protocols - Grade 11 (M.5)",
        pdfFilename: "organic-chem-lab-m5.pdf",
        pdfStoredName: "seed-chem-m5.pdf",
        coverStoredName: "seed-chem-m5.svg",
        accentColor: "#2f9e5b",
        accentHex: [0.18, 0.62, 0.36],
        pageCount: 52,
        colorMode: "mixed",
        colorPages: 8,
        colorPageSpec: "1, 10-16",
        printSides: "double",
        paperSize: "A4",
        bindingType: "tape",
        includeColorCover: true,
        markupMode: "fixed",
        markupValue: 15,
        roundingMode: "ceil_5",
        extraCopies: 2,
        roomNames: ["ม.5/1", "ม.5/2"],
        status: "printing",
        offsetHours: 14,
      },
      {
        id: "seed-eng-m4",
        title: "แบบฝึกทักษะภาษาอังกฤษเพื่อการสื่อสาร (Reading & Grammar)",
        subject: "ภาษาอังกฤษพื้นฐาน อ31102",
        teacherName: "อ.ณัฐพล รัตนกุล",
        notes: "หัวหน้าห้องรวบรวมเงินส่งครูประจำวิชาภายในวันศุกร์นี้",
        courseCode: "อ31102 · ม.4–ม.5",
        pdfCourseCode: "ENG 31102 - M.4-M.5",
        englishTitle: "English Reading & Grammar Practice",
        englishSubtitle: "Communicative English Workbook - M.4 & M.5",
        pdfFilename: "english-reading-grammar-m4.pdf",
        pdfStoredName: "seed-eng-m4.pdf",
        coverStoredName: "seed-eng-m4.svg",
        accentColor: "#b98d00",
        accentHex: [0.73, 0.55, 0],
        pageCount: 44,
        colorMode: "bw",
        colorPages: 0,
        colorPageSpec: "",
        printSides: "double",
        paperSize: "B5",
        bindingType: "staple",
        includeColorCover: false,
        markupMode: "percent",
        markupValue: 25,
        roundingMode: "ceil_5",
        extraCopies: 3,
        roomNames: ["ม.4/1", "ม.4/2", "ม.5/1"],
        status: "waiting",
        offsetHours: 3,
      },
    ];

    const insertPub = db.prepare(`
      INSERT INTO publications (
        id, title, subject, teacher_name, notes,
        pdf_filename, pdf_stored_name, cover_stored_name,
        page_count, color_mode, color_pages, color_page_spec, print_sides, paper_size,
        binding_type, include_color_cover, markup_mode, markup_value, rounding_mode,
        unit_cost, selling_price, unit_profit,
        student_copies, extra_copies, total_copies,
        total_printing_cost, total_student_revenue, net_teacher_profit,
        status, rates_snapshot_json, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?
      )
    `);

    const insertPubRoom = db.prepare(`
      INSERT INTO publication_classrooms (
        publication_id, classroom_id, classroom_name, grade, student_count_snapshot
      ) VALUES (?, ?, ?, ?, ?)
    `);

    for (const s of samples) {
      await generateSamplePdf({
        storedName: s.pdfStoredName,
        englishTitle: s.englishTitle,
        englishSubtitle: s.englishSubtitle,
        courseCode: s.pdfCourseCode,
        pageCount: s.pageCount,
        accentHex: s.accentHex,
      });

      generateSampleCoverSvg({
        storedName: s.coverStoredName,
        title: s.title,
        subject: s.subject,
        teacherName: s.teacherName,
        courseCode: s.courseCode,
        pageCount: s.pageCount,
        accentColor: s.accentColor,
        bindingLabel: BINDING_LABELS[s.bindingType].short,
      });

      const targetRooms = s.roomNames
        .map((n) => roomByName.get(n))
        .filter((r): r is NonNullable<typeof r> => Boolean(r));

      const studentCopies = targetRooms.reduce(
        (acc, r) => acc + r.student_count,
        0
      );

      const calc = calculatePublicationCost(
        {
          pageCount: s.pageCount,
          colorMode: s.colorMode,
          colorPages: s.colorPages,
          printSides: s.printSides,
          paperSize: s.paperSize,
          bindingType: s.bindingType,
          includeColorCover: s.includeColorCover,
          markupMode: s.markupMode,
          markupValue: s.markupValue,
          roundingMode: s.roundingMode,
          studentCopies,
          extraCopies: s.extraCopies,
        },
        rates
      );

      const createdAt = new Date(
        Date.now() - s.offsetHours * 3600 * 1000
      ).toISOString();

      insertPub.run(
        s.id,
        s.title,
        s.subject,
        s.teacherName,
        s.notes,
        s.pdfFilename,
        s.pdfStoredName,
        s.coverStoredName,
        calc.pageCount,
        s.colorMode,
        calc.effectiveColorPages,
        s.colorPageSpec,
        s.printSides,
        s.paperSize,
        s.bindingType,
        s.includeColorCover ? 1 : 0,
        s.markupMode,
        s.markupValue,
        s.roundingMode,
        calc.unitCost,
        calc.sellingPrice,
        calc.unitProfit,
        calc.studentCopies,
        calc.extraCopies,
        calc.totalCopies,
        calc.totalPrintingCost,
        calc.totalStudentRevenue,
        calc.netTeacherProfit,
        s.status,
        JSON.stringify(rates),
        createdAt,
        createdAt
      );

      for (const room of targetRooms) {
        insertPubRoom.run(
          s.id,
          room.id,
          room.name,
          room.grade,
          room.student_count
        );
      }
    }
  }
}

export async function getDb(): Promise<DatabaseSync> {
  const db = getRawDb();
  if (!globalForDb.__eschoolPrintSeedPromise) {
    globalForDb.__eschoolPrintSeedPromise = seedIfEmpty().catch((err) => {
      globalForDb.__eschoolPrintSeedPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__eschoolPrintSeedPromise;
  return db;
}

function readPricingRatesRaw(db: DatabaseSync): PricingRates {
  const row = db
    .prepare("SELECT * FROM pricing_rates WHERE id = 1")
    .get() as Record<string, unknown>;
  return {
    bwSingleRate: Number(row.bw_single_rate),
    bwDoubleRate: Number(row.bw_double_rate),
    colorSingleRate: Number(row.color_single_rate),
    colorDoubleRate: Number(row.color_double_rate),
    b5Multiplier: Number(row.b5_multiplier),
    colorCoverFee: Number(row.color_cover_fee),
    bindingStapleFee: Number(row.binding_staple_fee),
    bindingTapeFee: Number(row.binding_tape_fee),
    bindingCombFee: Number(row.binding_comb_fee),
    bindingPerfectFee: Number(row.binding_perfect_fee),
    updatedAt: String(row.updated_at),
  };
}

export async function getPricingRates(): Promise<PricingRates> {
  const db = await getDb();
  return readPricingRatesRaw(db);
}

export async function updatePricingRates(
  patch: Omit<PricingRates, "updatedAt">
): Promise<PricingRates> {
  const db = await getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE pricing_rates SET
      bw_single_rate = ?,
      bw_double_rate = ?,
      color_single_rate = ?,
      color_double_rate = ?,
      b5_multiplier = ?,
      color_cover_fee = ?,
      binding_staple_fee = ?,
      binding_tape_fee = ?,
      binding_comb_fee = ?,
      binding_perfect_fee = ?,
      updated_at = ?
    WHERE id = 1`
  ).run(
    patch.bwSingleRate,
    patch.bwDoubleRate,
    patch.colorSingleRate,
    patch.colorDoubleRate,
    patch.b5Multiplier,
    patch.colorCoverFee,
    patch.bindingStapleFee,
    patch.bindingTapeFee,
    patch.bindingCombFee,
    patch.bindingPerfectFee,
    now
  );
  return readPricingRatesRaw(db);
}

export async function listClassrooms(): Promise<Classroom[]> {
  const db = await getDb();
  const rows = db
    .prepare(
      "SELECT id, grade, name, student_count, updated_at FROM classrooms"
    )
    .all() as Array<Record<string, unknown>>;

  return rows
    .map((r) => ({
      id: Number(r.id),
      grade: String(r.grade),
      name: String(r.name),
      studentCount: Number(r.student_count),
      updatedAt: String(r.updated_at),
    }))
    .sort(compareClassroomOrder);
}

export async function createClassroom(input: {
  grade: string;
  name: string;
  studentCount: number;
}): Promise<Classroom> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare(
      "INSERT INTO classrooms (grade, name, student_count, updated_at) VALUES (?, ?, ?, ?)"
    )
    .run(input.grade.trim(), input.name.trim(), Math.max(1, Math.floor(input.studentCount)), now);

  const id = Number(res.lastInsertRowid);
  return {
    id,
    grade: input.grade.trim(),
    name: input.name.trim(),
    studentCount: Math.max(1, Math.floor(input.studentCount)),
    updatedAt: now,
  };
}

export async function updateClassroom(
  id: number,
  input: { grade?: string; name?: string; studentCount?: number }
): Promise<Classroom | null> {
  const db = await getDb();
  const existing = db
    .prepare("SELECT id, grade, name, student_count FROM classrooms WHERE id = ?")
    .get(id) as
    | { id: number; grade: string; name: string; student_count: number }
    | undefined;
  if (!existing) return null;

  const grade = input.grade !== undefined ? input.grade.trim() : existing.grade;
  const name = input.name !== undefined ? input.name.trim() : existing.name;
  const studentCount =
    input.studentCount !== undefined
      ? Math.max(1, Math.floor(input.studentCount))
      : existing.student_count;
  const now = new Date().toISOString();

  db.prepare(
    "UPDATE classrooms SET grade = ?, name = ?, student_count = ?, updated_at = ? WHERE id = ?"
  ).run(grade, name, studentCount, now, id);

  return { id, grade, name, studentCount, updatedAt: now };
}

export async function deleteClassroom(id: number): Promise<boolean> {
  const db = await getDb();
  const res = db.prepare("DELETE FROM classrooms WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

function hydratePublications(
  db: DatabaseSync,
  rows: Array<Record<string, unknown>>
): Publication[] {
  if (rows.length === 0) return [];
  const pubIds = rows.map((r) => String(r.id));
  const placeholders = pubIds.map(() => "?").join(",");
  const roomRows = db
    .prepare(
      `SELECT publication_id, classroom_id, classroom_name, grade, student_count_snapshot
       FROM publication_classrooms
       WHERE publication_id IN (${placeholders})
       ORDER BY grade ASC, classroom_name ASC`
    )
    .all(...pubIds) as Array<Record<string, unknown>>;

  const roomMap = new Map<string, PublicationClassroomSnapshot[]>();
  for (const rr of roomRows) {
    const pid = String(rr.publication_id);
    const list = roomMap.get(pid) ?? [];
    list.push({
      classroomId: Number(rr.classroom_id),
      classroomName: String(rr.classroom_name),
      grade: String(rr.grade),
      studentCountSnapshot: Number(rr.student_count_snapshot),
    });
    roomMap.set(pid, list);
  }

  for (const list of roomMap.values()) {
    list.sort((a, b) =>
      compareClassroomOrder(
        { grade: a.grade, name: a.classroomName },
        { grade: b.grade, name: b.classroomName }
      )
    );
  }

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    subject: String(r.subject),
    teacherName: String(r.teacher_name),
    notes: String(r.notes ?? ""),
    pdfFilename: String(r.pdf_filename),
    pdfStoredName: String(r.pdf_stored_name),
    coverStoredName: r.cover_stored_name ? String(r.cover_stored_name) : null,
    pageCount: Number(r.page_count),
    colorMode: String(r.color_mode) as ColorMode,
    colorPages: Number(r.color_pages),
    colorPageSpec: String(r.color_page_spec ?? ""),
    printSides: String(r.print_sides) as PrintSides,
    paperSize: String(r.paper_size) as PaperSize,
    bindingType: String(r.binding_type) as BindingType,
    includeColorCover: Number(r.include_color_cover) === 1,
    markupMode: String(r.markup_mode) as MarkupMode,
    markupValue: Number(r.markup_value),
    roundingMode: String(r.rounding_mode) as RoundingMode,
    unitCost: Number(r.unit_cost),
    sellingPrice: Number(r.selling_price),
    unitProfit: Number(r.unit_profit),
    studentCopies: Number(r.student_copies),
    extraCopies: Number(r.extra_copies),
    totalCopies: Number(r.total_copies),
    totalPrintingCost: Number(r.total_printing_cost),
    totalStudentRevenue: Number(r.total_student_revenue),
    netTeacherProfit: Number(r.net_teacher_profit),
    status: String(r.status) as ProductionStatus,
    ratesSnapshotJson: String(r.rates_snapshot_json),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
    classrooms: roomMap.get(String(r.id)) ?? [],
  }));
}

export async function listPublications(): Promise<Publication[]> {
  const db = await getDb();
  const rows = db
    .prepare("SELECT * FROM publications ORDER BY created_at DESC")
    .all() as Array<Record<string, unknown>>;
  return hydratePublications(db, rows);
}

export async function getPublicationById(
  id: string
): Promise<Publication | null> {
  const db = await getDb();
  const row = db
    .prepare("SELECT * FROM publications WHERE id = ?")
    .get(id) as Record<string, unknown> | undefined;
  if (!row) return null;
  return hydratePublications(db, [row])[0] ?? null;
}

export async function listStudentPublicationsByClassroom(
  classroomId: number
): Promise<StudentPublicationItem[]> {
  const db = await getDb();
  const rows = db
    .prepare(
      `SELECT
        p.id, p.title, p.subject, p.teacher_name, p.notes,
        p.cover_stored_name, p.page_count, p.color_mode, p.color_pages, p.color_page_spec,
        p.print_sides, p.paper_size, p.binding_type, p.include_color_cover,
        p.selling_price, p.status, p.created_at
      FROM publications p
      INNER JOIN publication_classrooms pc ON pc.publication_id = p.id
      WHERE pc.classroom_id = ?
      ORDER BY p.created_at DESC`
    )
    .all(classroomId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    subject: String(r.subject),
    teacherName: String(r.teacher_name),
    notes: String(r.notes ?? ""),
    hasCover: Boolean(r.cover_stored_name),
    pageCount: Number(r.page_count),
    colorMode: String(r.color_mode) as ColorMode,
    colorPages: Number(r.color_pages),
    colorPageSpec: String(r.color_page_spec ?? ""),
    printSides: String(r.print_sides) as PrintSides,
    paperSize: String(r.paper_size) as PaperSize,
    bindingType: String(r.binding_type) as BindingType,
    includeColorCover: Number(r.include_color_cover) === 1,
    sellingPrice: Number(r.selling_price),
    status: String(r.status) as ProductionStatus,
    createdAt: String(r.created_at),
  }));
}

export interface CreatePublicationInput {
  title: string;
  subject: string;
  teacherName: string;
  notes?: string;
  pdfFilename: string;
  pdfStoredName: string;
  coverStoredName?: string | null;
  pageCount: number;
  colorMode: ColorMode;
  colorPages: number;
  colorPageSpec?: string;
  printSides: PrintSides;
  paperSize: PaperSize;
  bindingType: BindingType;
  includeColorCover: boolean;
  markupMode: MarkupMode;
  markupValue: number;
  roundingMode: RoundingMode;
  extraCopies: number;
  classroomIds: number[];
}

export async function createPublication(
  input: CreatePublicationInput
): Promise<Publication> {
  const db = await getDb();
  const rates = readPricingRatesRaw(db);

  const uniqueRoomIds = Array.from(new Set(input.classroomIds)).filter(
    (n) => Number.isInteger(n) && n > 0
  );
  if (uniqueRoomIds.length === 0) {
    throw new Error("กรุณาเลือกห้องเรียนอย่างน้อย 1 ห้อง");
  }

  const placeholders = uniqueRoomIds.map(() => "?").join(",");
  const selectedRooms = (
    db
      .prepare(
        `SELECT id, grade, name, student_count FROM classrooms WHERE id IN (${placeholders})`
      )
      .all(...uniqueRoomIds) as Array<{
      id: number;
      grade: string;
      name: string;
      student_count: number;
    }>
  ).sort(compareClassroomOrder);

  if (selectedRooms.length === 0) {
    throw new Error("ไม่พบข้อมูลห้องเรียนที่เลือก");
  }

  const studentCopies = selectedRooms.reduce(
    (sum, r) => sum + r.student_count,
    0
  );

  const calc = calculatePublicationCost(
    {
      pageCount: input.pageCount,
      colorMode: input.colorMode,
      colorPages: input.colorPages,
      printSides: input.printSides,
      paperSize: input.paperSize,
      bindingType: input.bindingType,
      includeColorCover: input.includeColorCover,
      markupMode: input.markupMode,
      markupValue: input.markupValue,
      roundingMode: input.roundingMode,
      studentCopies,
      extraCopies: input.extraCopies,
    },
    rates
  );

  if (calc.isBelowCost) {
    throw new Error("ราคาขายต่อเล่มต้องไม่ต่ำกว่าต้นทุนการพิมพ์");
  }

  const id = `pub-${randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.exec("BEGIN");
  try {
    db.prepare(
      `INSERT INTO publications (
        id, title, subject, teacher_name, notes,
        pdf_filename, pdf_stored_name, cover_stored_name,
        page_count, color_mode, color_pages, color_page_spec, print_sides, paper_size,
        binding_type, include_color_cover, markup_mode, markup_value, rounding_mode,
        unit_cost, selling_price, unit_profit,
        student_copies, extra_copies, total_copies,
        total_printing_cost, total_student_revenue, net_teacher_profit,
        status, rates_snapshot_json, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?,
        'waiting', ?, ?, ?
      )`
    ).run(
      id,
      input.title.trim(),
      input.subject.trim(),
      input.teacherName.trim(),
      (input.notes ?? "").trim(),
      input.pdfFilename.trim(),
      input.pdfStoredName,
      input.coverStoredName ?? null,
      calc.pageCount,
      input.colorMode,
      calc.effectiveColorPages,
      input.colorMode === "mixed" ? (input.colorPageSpec ?? "").trim() : "",
      input.printSides,
      input.paperSize,
      input.bindingType,
      input.includeColorCover ? 1 : 0,
      input.markupMode,
      input.markupValue,
      input.roundingMode,
      calc.unitCost,
      calc.sellingPrice,
      calc.unitProfit,
      calc.studentCopies,
      calc.extraCopies,
      calc.totalCopies,
      calc.totalPrintingCost,
      calc.totalStudentRevenue,
      calc.netTeacherProfit,
      JSON.stringify(rates),
      now,
      now
    );

    const insertRoom = db.prepare(
      `INSERT INTO publication_classrooms (
        publication_id, classroom_id, classroom_name, grade, student_count_snapshot
      ) VALUES (?, ?, ?, ?, ?)`
    );
    for (const room of selectedRooms) {
      insertRoom.run(id, room.id, room.name, room.grade, room.student_count);
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }

  const created = await getPublicationById(id);
  if (!created) throw new Error("ไม่สามารถอ่านข้อมูลเอกสารที่เพิ่งบันทึกได้");
  return created;
}

export async function updatePublicationStatus(
  id: string,
  status: ProductionStatus
): Promise<Publication | null> {
  const db = await getDb();
  const now = new Date().toISOString();
  const res = db
    .prepare("UPDATE publications SET status = ?, updated_at = ? WHERE id = ?")
    .run(status, now, id);
  if (Number(res.changes) === 0) return null;
  return getPublicationById(id);
}

export async function updatePublicationMetadata(
  id: string,
  patch: { title?: string; subject?: string; teacherName?: string; notes?: string }
): Promise<Publication | null> {
  const db = await getDb();
  const existing = await getPublicationById(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE publications SET
      title = ?, subject = ?, teacher_name = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.subject !== undefined ? patch.subject.trim() : existing.subject,
    patch.teacherName !== undefined ? patch.teacherName.trim() : existing.teacherName,
    patch.notes !== undefined ? patch.notes.trim() : existing.notes,
    now,
    id
  );
  return getPublicationById(id);
}

export async function deletePublication(id: string): Promise<boolean> {
  const db = await getDb();
  const existing = await getPublicationById(id);
  if (!existing) return false;

  const res = db.prepare("DELETE FROM publications WHERE id = ?").run(id);
  if (Number(res.changes) > 0) {
    // Keep seeded files safe only if needed, or clean up user-uploaded files
    if (!existing.id.startsWith("seed-")) {
      removeFileIfExists(getPdfFilePath(existing.pdfStoredName));
      if (existing.coverStoredName) {
        removeFileIfExists(getCoverFilePath(existing.coverStoredName));
      }
    }
    return true;
  }
  return false;
}
