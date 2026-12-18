"use client";

import React, { useCallback, useEffect, useState } from "react";
import type {
  Classroom,
  PricingRates,
  Publication,
  RoleMode,
} from "@/lib/types";
import { AppFooter, AppHeader } from "./AppHeader";
import { TeacherView } from "./TeacherView";
import { StudentView } from "./StudentView";
import { AdminView } from "./AdminView";

interface AppShellProps {
  initialClassrooms: Classroom[];
  initialRates: PricingRates;
  initialPublications: Publication[];
}

export function AppShell({
  initialClassrooms,
  initialRates,
  initialPublications,
}: AppShellProps) {
  const [role, setRole] = useState<RoleMode>("teacher");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [classrooms, setClassrooms] = useState<Classroom[]>(initialClassrooms);
  const [rates, setRates] = useState<PricingRates>(initialRates);
  const [publications, setPublications] =
    useState<Publication[]>(initialPublications);
  const [selectedStudentRoomId, setSelectedStudentRoomId] = useState<
    number | null
  >(() => {
    const m5 = initialClassrooms.find((c) => c.name === "ม.5/1");
    return m5?.id ?? initialClassrooms[0]?.id ?? null;
  });
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Sync persisted theme preference (defaults to Light per user choice)
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("eschool-print-theme");
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
        document.documentElement.setAttribute("data-theme", saved);
      } else {
        document.documentElement.setAttribute("data-theme", "light");
      }
    } catch {
      document.documentElement.setAttribute("data-theme", "light");
    }
  }, []);

  function handleToggleTheme() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("eschool-print-theme", next);
    } catch {
      // ignore storage errors
    }
  }

  const refreshAll = useCallback(async () => {
    const [roomsRes, ratesRes, pubsRes] = await Promise.all([
      fetch("/api/classrooms", { cache: "no-store" }),
      fetch("/api/rates", { cache: "no-store" }),
      fetch("/api/publications", { cache: "no-store" }),
    ]);

    if (roomsRes.ok) {
      const d = (await roomsRes.json()) as { classrooms: Classroom[] };
      setClassrooms(d.classrooms);
    }
    if (ratesRes.ok) {
      const d = (await ratesRes.json()) as { rates: PricingRates };
      setRates(d.rates);
    }
    if (pubsRes.ok) {
      const d = (await pubsRes.json()) as { publications: Publication[] };
      setPublications(d.publications);
    }
    setRefreshNonce((n) => n + 1);
  }, []);

  function handleOpenStudentRoom(classroomId: number) {
    setSelectedStudentRoomId(classroomId);
    setRole("student");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const waitingQueue = publications.filter((p) => p.status === "waiting").length;

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader
        role={role}
        onRoleChange={(next) => {
          setRole(next);
          void refreshAll();
        }}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        counts={{
          publications: publications.length,
          waitingQueue,
          classrooms: classrooms.length,
        }}
      />

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pt-7 sm:px-8 sm:pt-9">
        {role === "teacher" && (
          <TeacherView
            publications={publications}
            classrooms={classrooms}
            rates={rates}
            onRefresh={refreshAll}
            onOpenStudentRoom={handleOpenStudentRoom}
          />
        )}

        {role === "student" && (
          <StudentView
            classrooms={classrooms}
            selectedClassroomId={selectedStudentRoomId}
            onSelectClassroom={setSelectedStudentRoomId}
            refreshNonce={refreshNonce}
          />
        )}

        {role === "admin" && (
          <AdminView
            publications={publications}
            classrooms={classrooms}
            rates={rates}
            onRefresh={refreshAll}
          />
        )}
      </main>

      <AppFooter />
    </div>
  );
}
