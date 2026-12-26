import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import api, { type ApiError } from "@/app/lib/axios";
import { useAuth } from "@/app/context/AuthContext";
import type { components } from "@/app/types/contracts/document";

type S = components["schemas"];
export type Document = S["Document"];
export type DocumentPage = S["DocumentPage"];
export type Category = S["Category"];
export type DocumentStatus = S["Status"];
export type Download = S["Download"];

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: "EMPLOYMENT_LETTER", label: "Employment letter" },
  { value: "CONTRACT", label: "Contract" },
  { value: "PAYSLIP", label: "Payslip" },
  { value: "CERTIFICATE", label: "Certificate" },
  { value: "POLICY_ACKNOWLEDGEMENT", label: "Policy acknowledgement" },
  { value: "OTHER", label: "Other" },
];

export const categoryLabel = (c: Category) => CATEGORIES.find((x) => x.value === c)?.label ?? c;

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  AVAILABLE: "Available",
  ARCHIVED: "Archived",
  DELETED: "Deleted",
};

/** Document ids are UUIDs; anything else never reaches the API. */
export const isDocumentId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

export const documentsApi = {
  mine: async (page: number, category?: Category) =>
    (await api.get<DocumentPage>("/documents/me", { params: { page, limit: 20, category } })).data,
  detail: async (id: string) => (await api.get<Document>(`/documents/${encodeURIComponent(id)}`)).data,
  /** Same convention as claim receipts: a fresh short-lived signed URL per request, never cached. */
  download: async (id: string) => (await api.get<Download>(`/documents/${encodeURIComponent(id)}/download`)).data,
};

const root = (user?: string) => ["documents", user] as const;

export function useMyDocuments(page: number, category?: Category) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "mine", { page, category }],
    queryFn: () => documentsApi.mine(page, category),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });
}

export function useDocument(id: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...root(user?.id), "detail", id],
    queryFn: () => documentsApi.detail(id),
    enabled: !!user && isDocumentId(id),
    // 404 means missing or not yours: retrying will not change that.
    retry: (count, error) => errorStatus(error) !== 404 && count < 1,
  });
}

/** A mutation, not a query: signed URLs must never be served from a cache. */
export function useDownload() {
  return useMutation({ mutationFn: documentsApi.download });
}

export const errorMessage = (error: unknown) =>
  (error as ApiError)?.message || "The request failed. Please try again.";

export const errorStatus = (error: unknown) => (error as ApiError)?.status;

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const when = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export const day = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
