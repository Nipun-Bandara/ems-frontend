import { STATUS, type LetterStatus } from "./api";

const TONE: Record<LetterStatus, string> = {
  REQUESTED: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
  REJECTED: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
  APPROVED_FOR_GENERATION: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  GENERATING: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  DRAFT_READY: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  ISSUED: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  CANCELLED: "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  GENERATION_FAILED: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200",
};

export function LetterStatusBadge({ status }: { status: LetterStatus }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${TONE[status]}`}>{STATUS[status].label}</span>;
}
