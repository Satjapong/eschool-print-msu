"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";
import type { RoleMode } from "@/lib/types";
import { MsuHexLogo } from "./MsuIcons";

interface AppHeaderProps {
  role: RoleMode;
  onRoleChange: (role: RoleMode) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  counts: {
    publications: number;
    waitingQueue: number;
    classrooms: number;
  };
}

export function AppHeader({
  role,
  onRoleChange,
  theme,
  onToggleTheme,
  counts,
}: AppHeaderProps) {
  const tabs: Array<{
    id: RoleMode;
    label: string;
    mobileLabel?: string;
    count?: number;
  }> = [
    {
      id: "teacher",
      label: "สำหรับครูผู้สอน",
      mobileLabel: "ครูผู้สอน",
      count: counts.publications,
    },
    {
      id: "student",
      label: "สำหรับนักเรียน",
      mobileLabel: "นักเรียน",
    },
    {
      id: "admin",
      label: "งานพิมพ์และตั้งค่า",
      mobileLabel: "งานพิมพ์",
      count: counts.waitingQueue > 0 ? counts.waitingQueue : undefined,
    },
  ];

  return (
    <header className="w-full">
      {/* Signature Satit MSU Slanted Yellow / Charcoal Top Banner */}
      <div className="msu-brand-bar relative overflow-hidden">
        <svg
          className="pointer-events-none absolute -left-10 -top-10 h-48 w-48 opacity-[0.07]"
          viewBox="0 0 200 220"
          fill="none"
          aria-hidden="true"
        >
          <polygon
            points="100,8 190,60 190,160 100,212 10,160 10,60"
            stroke="#18181a"
            strokeWidth="16"
          />
        </svg>
        <svg
          className="pointer-events-none absolute -right-10 -top-12 h-48 w-48 opacity-[0.08]"
          viewBox="0 0 200 220"
          fill="none"
          aria-hidden="true"
        >
          <polygon
            points="100,8 190,60 190,160 100,212 10,160 10,60"
            stroke="#ffffff"
            strokeWidth="16"
          />
        </svg>

        <div className="relative mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3.5 sm:px-8 sm:py-4">
          {/* Left: Official eSchool Hex Logo & School Title */}
          <div className="flex items-center gap-3.5 sm:gap-4">
            <div className="shrink-0 drop-shadow-xs">
              <MsuHexLogo size={62} variant="hex" />
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wide text-[#18181a]/75 sm:text-xs">
                โรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)
              </p>
              <h1 className="text-xl font-bold tracking-tight text-[#18181a] sm:text-2xl">
                eSchool Print
              </h1>
              <p className="hidden text-xs text-[#18181a]/75 sm:block">
                ระบบบริหารจัดการสื่อสิ่งพิมพ์และเอกสารประกอบการเรียน
              </p>
            </div>
          </div>

          {/* Right: Quiet Academic Term & Theme Toggle */}
          <div className="flex items-center gap-3">
            <div className="hidden text-right md:block">
              <p className="text-xs font-semibold text-white">
                ปีการศึกษา 2569
              </p>
              <p className="text-[11px] text-[#dededf]/80 tabular-nums">
                ระดับมัธยมศึกษา · {counts.classrooms} ห้องเรียน
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#18181a]/15 bg-[#18181a]/85 text-[#FFCD22] transition hover:bg-[#18181a] md:border-white/15 md:bg-white/10 md:text-white md:hover:bg-white/20"
              aria-label={
                theme === "light" ? "เปลี่ยนเป็นโหมดมืด" : "เปลี่ยนเป็นโหมดสว่าง"
              }
              title={theme === "light" ? "โหมดมืด" : "โหมดสว่าง"}
            >
              {theme === "light" ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4 text-[#FFCD22]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Clean Hairline Navigation Tab Bar */}
      <div
        className="sticky top-0 z-30 border-b"
        style={{
          backgroundColor: "var(--card)",
          borderColor: "var(--line)",
        }}
      >
        <div className="mx-auto flex max-w-[1200px] items-center justify-between px-4 sm:px-8">
          <nav
            className="flex w-full gap-1 sm:w-auto sm:gap-6"
            aria-label="เมนูหลัก"
          >
            {tabs.map((tab) => {
              const active = role === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onRoleChange(tab.id)}
                  className="relative flex flex-1 items-center justify-center gap-2 py-3.5 text-sm transition sm:flex-initial sm:justify-start"
                  style={{
                    color: active ? "var(--ink)" : "var(--soft)",
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  <span className="sm:hidden">
                    {tab.mobileLabel ?? tab.label}
                  </span>
                  <span className="hidden sm:inline">{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className="rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                      style={
                        active
                          ? {
                              backgroundColor: "var(--tint)",
                              color: "var(--on-tint)",
                            }
                          : {
                              backgroundColor: "var(--card-subtle)",
                              color: "var(--soft)",
                            }
                      }
                    >
                      {tab.count}
                    </span>
                  )}
                  {active && (
                    <span
                      className="absolute inset-x-0 bottom-0 h-[3px] rounded-t-full"
                      style={{ backgroundColor: "var(--yellow)" }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <span
            className="hidden text-xs md:inline"
            style={{ color: "var(--muted)" }}
          >
            สลับมุมมองการใช้งานได้ทันที
          </span>
        </div>
      </div>
    </header>
  );
}

export function AppFooter() {
  return (
    <footer className="mt-20 w-full">
      <div className="h-1.5 w-full bg-[#FFCD22]" />
      <div className="bg-[#3a3a3d] text-[#d8d8dc]">
        <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-6 px-4 py-8 sm:px-8 md:flex-row md:items-center">
          <div className="flex items-center gap-3.5">
            <MsuHexLogo size={46} variant="tile" />
            <div>
              <p className="text-sm font-bold text-white">
                โรงเรียนสาธิตมหาวิทยาลัยมหาสารคาม (ฝ่ายมัธยม)
              </p>
              <p className="mt-0.5 text-xs text-[#d8d8dc]/75">
                ตำบลขามเรียง อำเภอกันทรวิชัย จังหวัดมหาสารคาม 44150 · โทร. 043-719872
              </p>
            </div>
          </div>
          <p className="text-xs text-[#d8d8dc]/65">
            © 2569 eSchool Print · satitmsu_sec@satit.msu.ac.th
          </p>
        </div>
      </div>
    </footer>
  );
}
