"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/app/components/ui/Button";
import { errorMessage } from "../vacancies/shared";
import { STATUS_LABELS, type Download, type ReferralStatus } from "./api";

export function ReferralStatusLabel({ status }: { status: ReferralStatus }) {
  return (
    <span className="rounded-full border border-borderPrimary px-2 py-0.5 text-xs font-medium text-textPrimary">
      {STATUS_LABELS[status]}
    </span>
  );
}

export const when = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Asks for a short-lived signed link only when the user wants the file. */
export function CvLink({ fetchLink, filename }: { fetchLink: () => Promise<Download>; filename: string }) {
  const [link, setLink] = useState<Download | null>(null);
  const request = useMutation({ mutationFn: fetchLink, onSuccess: setLink });
  return (
    <div className="space-y-1">
      <Button type="button" disabled={request.isPending} onClick={() => request.mutate()}>
        {request.isPending ? "Preparing link…" : `Get CV link (${filename})`}
      </Button>
      {request.error && <p role="alert" className="text-red-600">{errorMessage(request.error)}</p>}
      {link && (
        <p className="text-sm">
          <a className="underline" href={link.url} target="_blank" rel="noopener noreferrer">Open CV</a>{" "}
          · link expires at {new Date(link.expiresAt).toLocaleTimeString()}
        </p>
      )}
    </div>
  );
}
