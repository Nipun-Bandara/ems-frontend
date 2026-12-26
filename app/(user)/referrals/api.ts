import api from "@/app/lib/axios";
import type { components } from "@/app/types/contracts/recruitment";

type S = components["schemas"];
export type Cv = S["Cv"];
export type Download = S["Download"];
export type ReferralInput = S["ReferralInput"];
export type OwnerReferral = S["OwnerReferral"];
export type HrReferral = S["HrReferral"];
export type ReferralPage = S["ReferralPage"];
export type HrReferralPage = S["HrReferralPage"];
export type ReferralStatus = S["ReferralStatus"];
export type ReviewInput = S["ReviewInput"];
export type ReferralPermissions = S["ReferralPermissions"];

export const MAX_CV_SIZE = 10 * 1024 * 1024;

export const referralsApi = {
  permissions: async () => (await api.get<ReferralPermissions>("/recruitment/referrals/permissions")).data,
  cvIntentPath: (vacancyId: string) => `/recruitment/vacancies/${vacancyId}/referral-cvs`,
  cvFinalizePath: (intentId: string) => `/recruitment/referral-cvs/${intentId}/finalize`,
  submit: async (input: ReferralInput) => (await api.post<OwnerReferral>("/recruitment/referrals", input)).data,
  mine: async (page: number) => (await api.get<ReferralPage>("/recruitment/referrals/me", { params: { page, limit: 20 } })).data,
  get: async (id: string) => (await api.get<OwnerReferral>(`/recruitment/referrals/${id}`)).data,
  cv: async (id: string) => (await api.get<Download>(`/recruitment/referrals/${id}/cv`)).data,
  review: async (params: { status?: ReferralStatus; vacancyId?: string; page: number }) =>
    (await api.get<HrReferralPage>("/recruitment/admin/referrals", { params: { ...params, limit: 20 } })).data,
  reviewDetail: async (id: string) => (await api.get<HrReferral>(`/recruitment/admin/referrals/${id}`)).data,
  decide: async (id: string, input: ReviewInput) =>
    (await api.post<HrReferral>(`/recruitment/admin/referrals/${id}/status`, input)).data,
  reviewCv: async (id: string) => (await api.get<Download>(`/recruitment/admin/referrals/${id}/cv`)).data,
};

export const STATUS_LABELS: Record<ReferralStatus, string> = {
  SUBMITTED: "Submitted",
  IN_REVIEW: "In review",
  ACCEPTED: "Accepted",
  REJECTED: "Rejected",
};

/** The moves HR may make from each state; mirrors the service, which enforces them. */
export const NEXT_STATUSES: Record<ReferralStatus, ReferralStatus[]> = {
  SUBMITTED: ["IN_REVIEW", "REJECTED"],
  IN_REVIEW: ["ACCEPTED", "REJECTED"],
  ACCEPTED: [],
  REJECTED: [],
};
