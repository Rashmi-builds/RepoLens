"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle, Play, RefreshCw } from "lucide-react";

import { runDeterministicAnalysisAction } from "@/app/report/[id]/actions";
import { Button } from "@/components/ui/button";
import type { ReportActionState } from "@/types/actions";

const INITIAL_STATE: ReportActionState = { status: "idle" };

function SubmitButton({ label, retry }: { label: string; retry: boolean }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="sm" variant={retry ? "outline" : "default"} disabled={pending}>
      {pending ? (
        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
      ) : retry ? (
        <RefreshCw aria-hidden="true" className="size-3.5" />
      ) : (
        <Play aria-hidden="true" className="size-3.5" />
      )}
      {pending ? "Running analysis…" : label}
    </Button>
  );
}

export function AnalysisActionForm({
  reportId,
  label,
  retry = false,
}: {
  reportId: string;
  label: string;
  retry?: boolean;
}) {
  const [state, formAction] = useActionState(runDeterministicAnalysisAction, INITIAL_STATE);

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-3">
      <input type="hidden" name="reportId" value={reportId} />
      <SubmitButton label={label} retry={retry} />
      {state.status === "error" ? (
        <p role="alert" className="text-xs leading-5 text-rose-600 dark:text-rose-300">
          {state.message}
        </p>
      ) : state.status === "success" ? (
        <p role="status" className="text-xs leading-5 text-emerald-600 dark:text-emerald-300">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
