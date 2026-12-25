import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import api, { type ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import type { components } from "./contract";

type S = components["schemas"];
export type LetterRequest = S["LetterRequest"];
export type LetterPage = S["LetterPage"];
export type LetterType = S["LetterType"];
export type LetterStatus = S["LetterStatus"];
export type FactSnapshot = S["FactSnapshot"];
export type Permissions = S["LetterPermissions"];
export type CreateLetter = S["CreateLetterRequest"];
export type GenerationOverview = S["GenerationOverview"];
export type LetterDraft = S["LetterDraft"];
export type GenerationJob = S["GenerationJob"];
export type GeneratorKind = S["GeneratorKind"];

export const TYPE_LABEL: Record<LetterType, string> = {
  EMPLOYMENT_CONFIRMATION: "Employment confirmation",
  SERVICE_LETTER: "Service letter",
};

/** What each status means for the employee, including the ones later generation work will use. */
export const STATUS: Record<LetterStatus, { label: string; explain: string; later?: boolean }> = {
  REQUESTED: { label: "Waiting for HR review", explain: "HR will check the details and approve or reject the request." },
  REJECTED: { label: "Rejected", explain: "HR rejected this request. The reason is shown below." },
  APPROVED_FOR_GENERATION: {
    label: "Approved – waiting for a draft",
    explain: "HR approved the request with the facts shown. HR will prepare a draft of the letter next.",
  },
  GENERATING: { label: "Draft being prepared", explain: "A draft of the letter is being prepared for HR to check." },
  DRAFT_READY: { label: "Draft ready for HR", explain: "A draft is ready for HR to check and approve. Issuing the letter comes after that.", later: true },
  ISSUED: { label: "Issued", explain: "The letter has been issued.", later: true },
  CANCELLED: { label: "Cancelled", explain: "This request was cancelled." },
  GENERATION_FAILED: { label: "Draft failed", explain: "The draft could not be prepared. HR will try again." },
};

export const FACT_LABEL: Record<string, string> = {
  "employee.fullName": "Full name",
  "employee.firstName": "First name",
  "employee.lastName": "Last name",
  "employee.joinDate": "Join date",
  "employee.employmentStatus": "Employment status",
  "employee.email": "Work email",
  "employee.designationId": "Designation (id)",
  "employee.departmentId": "Department (id)",
};

export const factLabel = (name: string) => FACT_LABEL[name] ?? name;

export const isLetterId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export const lettersApi = {
  permissions: async () => (await api.get<Permissions>("/documents/letters/permissions")).data,
  create: async (body: CreateLetter) => (await api.post<LetterRequest>("/documents/letters", body)).data,
  mine: async (page: number) => (await api.get<LetterPage>("/documents/letters/me", { params: { page, limit: 20 } })).data,
  detail: async (id: string) => (await api.get<LetterRequest>(`/documents/letters/${encodeURIComponent(id)}`)).data,
  cancel: async ({ id, version }: { id: string; version: number }) =>
    (await api.post<LetterRequest>(`/documents/letters/${encodeURIComponent(id)}/cancel`, { version })).data,
  queue: async (status: LetterStatus, page: number) =>
    (await api.get<LetterPage>("/documents/letters/review", { params: { status, page, limit: 20 } })).data,
  approve: async ({ id, version }: { id: string; version: number }) =>
    (await api.post<LetterRequest>(`/documents/letters/review/${encodeURIComponent(id)}/approve`, { version })).data,
  reject: async ({ id, version, reason }: { id: string; version: number; reason: string }) =>
    (await api.post<LetterRequest>(`/documents/letters/review/${encodeURIComponent(id)}/reject`, { version, reason })).data,
  generation: async (id: string) =>
    (await api.get<GenerationOverview>(`/documents/letters/review/${encodeURIComponent(id)}/generation`)).data,
  generate: async ({ id, version, generator }: { id: string; version: number; generator: GeneratorKind }) =>
    (await api.post<GenerationOverview>(`/documents/letters/review/${encodeURIComponent(id)}/generate`, { version, generator })).data,
  editDraft: async ({ id, draftId, version, body }: { id: string; draftId: string; version: number; body: string }) =>
    (await api.post<GenerationOverview>(
      `/documents/letters/review/${encodeURIComponent(id)}/drafts/${encodeURIComponent(draftId)}/edit`, { version, body })).data,
  approveDraft: async ({ id, draftId, version }: { id: string; draftId: string; version: number }) =>
    (await api.post<GenerationOverview>(
      `/documents/letters/review/${encodeURIComponent(id)}/drafts/${encodeURIComponent(draftId)}/approve`, { version })).data,
};

const root = (user?: string) => ["letters", user] as const;

export function usePermissions() {
  const { user } = useAuth();
  return useQuery({ queryKey: [...root(user?.id), "permissions"], queryFn: lettersApi.permissions, enabled: !!user });
}

export function useMyLetters(page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "mine", page],
    queryFn: () => lettersApi.mine(page),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });
}

export function useLetter(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "detail", id],
    queryFn: () => lettersApi.detail(id),
    enabled: !!user && isLetterId(id),
    retry: (count, error) => errorStatus(error) !== 404 && count < 1,
  });
}

export function useReviewQueue(status: LetterStatus, page: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "queue", status, page],
    queryFn: () => lettersApi.queue(status, page),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });
}

/** HR only. Polls while a draft job is queued or running. */
export function useGeneration(id: string, enabled: boolean) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "generation", id],
    queryFn: () => lettersApi.generation(id),
    enabled: !!user && enabled && isLetterId(id),
    refetchInterval: (q) => (q.state.data?.activeJob || q.state.data?.status === "GENERATING" ? 2000 : false),
  });
}

/** Any change refreshes every letter query: lists, detail, review queue and drafts. */
export function useLetterMutation<T, R = LetterRequest>(fn: (input: T) => Promise<R>) {
  const { user } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => client.invalidateQueries({ queryKey: root(user?.id) }),
  });
}

export const errorMessage = (error: unknown) =>
  (error as ApiError)?.message || "The request failed. Please try again.";

export const errorStatus = (error: unknown) => (error as ApiError)?.status;

export const when = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
