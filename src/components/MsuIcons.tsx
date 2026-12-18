"use client";

import React from "react";
import type { ProductionStatus } from "@/lib/types";
import { STATUS_META } from "@/lib/pricing";

export function MsuHexLogo({
  size = 64,
  variant = "hex",
}: {
  size?: number;
  variant?: "hex" | "tile";
}) {
  if (variant === "tile") {
    return (
      <div
        className="inline-flex shrink-0 items-center justify-center rounded-[14px] bg-white p-1.5"
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/eschool-logo.png"
          alt="eSchool โรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  const width = size;
  const height = Math.round(size * 1.12);

  return (
    <div
      className="hex-clip inline-flex shrink-0 items-center justify-center bg-white"
      style={{
        width,
        height,
        padding: `${Math.round(size * 0.14)}px ${Math.round(size * 0.12)}px`,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/eschool-logo.png"
        alt="eSchool โรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)"
        className="h-full w-full object-contain"
      />
    </div>
  );
}

export function StatusBadge({
  status,
  subtle = false,
}: {
  status: ProductionStatus;
  subtle?: boolean;
}) {
  const styleMap: Record<
    ProductionStatus,
    { bg: string; text: string }
  > = {
    waiting: {
      bg: "var(--status-waiting-bg)",
      text: "var(--status-waiting-text)",
    },
    printing: {
      bg: "var(--status-printing-bg)",
      text: "var(--status-printing-text)",
    },
    ready: {
      bg: "var(--status-ready-bg)",
      text: "var(--status-ready-text)",
    },
  };

  const s = styleMap[status];

  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${subtle ? "" : ""}`}
      style={{ backgroundColor: s.bg, color: s.text }}
    >
      {STATUS_META[status].label}
    </span>
  );
}
