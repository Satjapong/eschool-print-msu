import React from "react";
import { getPricingRates, listClassrooms, listPublications } from "@/lib/db";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [classrooms, rates, publications] = await Promise.all([
    listClassrooms(),
    getPricingRates(),
    listPublications(),
  ]);

  return (
    <AppShell
      initialClassrooms={classrooms}
      initialRates={rates}
      initialPublications={publications}
    />
  );
}
