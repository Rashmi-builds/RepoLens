import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ReportDashboard } from "@/components/report/report-dashboard";
import { ReportPageShell } from "@/components/report/report-page-shell";
import { getExistingSessionId, isUuid } from "@/server/http/session";
import { getReportPageData } from "@/server/services/report";

export const instant = false;

export const metadata: Metadata = {
  title: "Repository report",
};

type ReportPageProps = {
  params: Promise<{ id: string }>;
};

export default async function ReportPage({ params }: ReportPageProps) {
  const { id } = await params;

  if (!isUuid(id)) notFound();

  const sessionId = await getExistingSessionId();
  if (!sessionId) notFound();

  const data = await getReportPageData(id, sessionId);
  if (!data) notFound();

  return (
    <ReportPageShell>
      <ReportDashboard data={data} />
    </ReportPageShell>
  );
}
