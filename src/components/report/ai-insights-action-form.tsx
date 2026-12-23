"use client";

import { LoaderCircle, Play, RefreshCw } from "lucide-react";
import { useFormStatus } from "react-dom";

import { generateAiInsightsAction } from "@/app/report/[id]/actions";
import { Button } from "@/components/ui/button";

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
  return (
    <form action={generateAiInsightsAction}>
      <input type="hidden" name="reportId" value={reportId} />
      <SubmitButton label={label} regenerate={regenerate} />
    </form>
  );
}
