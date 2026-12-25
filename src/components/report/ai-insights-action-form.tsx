"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle, Play, RefreshCw } from "lucide-react";

import { generateAiInsightsAction } from "@/app/report/[id]/actions";
import { Button } from "@/components/ui/button";
import type { ReportActionState } from "@/types/actions";

const INITIAL_STATE: ReportActionState = { status: "idle" };

function SubmitButton({ label, regenerate }: { label: string; regenerate: boolean }) {
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="sm" variant={regenerate ? "outline" : "default"} disabled={pending}>
      {pending ? (
        <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
      ) : regenerate ? (
        <RefreshCw aria-hidden="true" className="size-3.5" />
      ) : (
        <Play aria-hidden="true" className="size-3.5" />
      )}
      {pending ? "Generating explanations…" : label}
    </Button>
  );
}

export function AiInsightsActionForm({
  reportId,
  label,
  regenerate = false,
}: {
  reportId: string;
  label: string;
  regenerate?: boolean;
}) {
  const [state, formAction] = useActionState(generateAiInsightsAction, INITIAL_STATE);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <form action={formAction}>
        <input type="hidden" name="reportId" value={reportId} />
        <SubmitButton label={label} regenerate={regenerate} />
      </form>
      {state.status === "error" ? (
        <p role="alert" className="text-xs leading-5 text-rose-600 dark:text-rose-300">
          {state.message}
        </p>
      ) : state.status === "success" ? (
        <p role="status" className="text-xs leading-5 text-emerald-600 dark:text-emerald-300">
          {state.message}
        </p>
      ) : null}
    </div>
  );
}
