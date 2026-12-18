import { NextResponse } from "next/server";
import { getPricingRates, updatePricingRates } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rates = await getPricingRates();
    return NextResponse.json({ rates });
  } catch (err) {
    console.error("GET /api/rates error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดเรทราคาได้" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const fields = [
      "bwSingleRate",
      "bwDoubleRate",
      "colorSingleRate",
      "colorDoubleRate",
      "b5Multiplier",
      "colorCoverFee",
      "bindingStapleFee",
      "bindingTapeFee",
      "bindingCombFee",
      "bindingPerfectFee",
    ] as const;

    const parsed = {} as Record<(typeof fields)[number], number>;
    for (const key of fields) {
      const val = Number(body[key]);
      if (!Number.isFinite(val) || val < 0) {
        return NextResponse.json(
          { error: `ค่า ${key} ไม่ถูกต้อง (ต้องเป็นตัวเลข >= 0)` },
          { status: 400 }
        );
      }
      parsed[key] = val;
    }

    if (parsed.b5Multiplier <= 0 || parsed.b5Multiplier > 2) {
      return NextResponse.json(
        { error: "ตัวคูณขนาดกระดาษ B5 ต้องอยู่ระหว่าง 0.1 – 2.0" },
        { status: 400 }
      );
    }

    const rates = await updatePricingRates(parsed);
    return NextResponse.json({ rates });
  } catch (err) {
    console.error("PUT /api/rates error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถบันทึกเรทราคาได้" },
      { status: 500 }
    );
  }
}
