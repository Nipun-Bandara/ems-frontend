import { STATUS_LABEL, type DocumentStatus } from "./api";

const STYLE: Record<DocumentStatus, string> = {
  AVAILABLE: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200",
  ARCHIVED: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200",
  DELETED: "bg-gray-200 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}
