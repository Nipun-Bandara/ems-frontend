"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/app/components/ui/Button";
import { useFileUpload } from "@/app/hooks/useFileUpload";
import { field, errorMessage } from "../vacancies/shared";
import type { Vacancy } from "../vacancies/api";
import { MAX_CV_SIZE, referralsApi, type Cv } from "./api";

const schema = z.object({
  candidateName: z.string().trim().min(1, "Enter the candidate's name").max(200),
  candidateEmail: z.string().trim().max(254).email("Enter a valid email address"),
  consentConfirmed: z.literal(true, { message: "Confirm the candidate agreed to be referred" }),
});
type Values = z.infer<typeof schema>;

export function ReferralForm({ vacancy }: { vacancy: Vacancy }) {
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [cv, setCv] = useState<Cv | null>(null);
  const [notice, setNotice] = useState("");
  const [done, setDone] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { candidateName: "", candidateEmail: "" } });
  const upload = useFileUpload<Cv>({
    uploadUrlEndpoint: referralsApi.cvIntentPath(vacancy.id),
    callbackEndpoint: referralsApi.cvFinalizePath,
    receiptIntent: true,
    allowedTypes: ["application/pdf"],
    maxSize: MAX_CV_SIZE,
    validationMessage: "Choose a PDF CV of at most 10 MiB.",
    onComplete: setCv,
  });
  const submit = useMutation({
    mutationFn: (values: Values) =>
      referralsApi.submit({ ...values, vacancyId: vacancy.id, cvId: cv!.id }),
    onSuccess: () => {
      setDone(true);
      client.invalidateQueries({ queryKey: ["referrals"] });
      toast.success("Referral submitted");
    },
    onError: (error) => setNotice(errorMessage(error)),
  });

  if (done)
    return (
      <p role="status">
        Thank you. HR will review your referral. Follow it under <Link className="underline" href="/referrals">My referrals</Link>.
      </p>
    );

  const errors = form.formState.errors;
  return (
    <form
      noValidate
      aria-label="Refer a candidate"
      className="space-y-3 text-sm"
      onSubmit={form.handleSubmit((values) => {
        setNotice("");
        if (!cv) return setNotice("Upload the candidate's CV first.");
        submit.mutate(values);
      })}
    >
      <h3 className="text-lg font-semibold">Refer a candidate</h3>
      <p className="text-textSecondary">Only HR and you can see the candidate&apos;s details and CV.</p>
      {notice && <p role="alert" className="text-red-600">{notice}</p>}
      <fieldset disabled={submit.isPending} className="space-y-3">
        <label className="block">Candidate name<input className={field} maxLength={200} {...form.register("candidateName")} />
          {errors.candidateName && <span role="alert" className="block text-red-600">{errors.candidateName.message}</span>}</label>
        <label className="block">Candidate email<input className={field} type="email" maxLength={254} {...form.register("candidateEmail")} />
          {errors.candidateEmail && <span role="alert" className="block text-red-600">{errors.candidateEmail.message}</span>}</label>
        <div className="space-y-2 rounded-lg border border-borderPrimary p-3">
          <label className="block">CV (PDF, at most 10 MiB)
            <input className="mt-1 block" type="file" accept="application/pdf" disabled={upload.isUploading}
              onChange={(e) => { setFile(e.target.files?.[0] ?? null); setCv(null); }} />
          </label>
          {cv ? <p role="status">Uploaded {cv.filename}</p> : (
            <Button type="button" disabled={!file || upload.isUploading} onClick={() => file && upload.upload(file)}>
              {upload.isUploading ? "Uploading…" : upload.error ? "Retry upload" : "Upload CV"}
            </Button>
          )}
          {upload.isUploading && <progress aria-label="CV upload progress" max={100} value={upload.progress} />}
          {upload.error && <p role="alert" className="text-red-600">{upload.error}</p>}
        </div>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" {...form.register("consentConfirmed")} />
          <span>The candidate agreed to be referred and to HR storing their name, email and CV for this vacancy.</span>
        </label>
        {errors.consentConfirmed && <p role="alert" className="text-red-600">{errors.consentConfirmed.message}</p>}
        <Button type="submit" disabled={!cv}>{submit.isPending ? "Submitting…" : "Submit referral"}</Button>
      </fieldset>
    </form>
  );
}
