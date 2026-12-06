// Order statuses and payment-method labels shared by admin and customer views.
// Pure module (no imports) so scripts/test-order-pricing.mjs can run it.

/** The only statuses an admin can set. "cancelled" is final. */
export const ADMIN_SETTABLE_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export type AdminOrderStatus = (typeof ADMIN_SETTABLE_STATUSES)[number];

const STATUS_LABELS: Record<string, string> = {
  pending: "অপেক্ষমাণ",
  confirmed: "কনফার্মড",
  cancelled: "বাতিল",
  // Legacy values that may still exist in old rows. Display only.
  shipped: "শিপড",
  delivered: "ডেলিভারড",
};

/** Never throws: unknown/legacy values fall back to the raw string. */
export function orderStatusLabel(status: unknown): string {
  if (typeof status !== "string" || !status) return "—";
  return STATUS_LABELS[status] ?? status;
}

export function isAdminSettableStatus(status: unknown): status is AdminOrderStatus {
  return typeof status === "string" && (ADMIN_SETTABLE_STATUSES as readonly string[]).includes(status);
}

/** Tailwind classes for a status badge. */
export function orderStatusBadgeClass(status: unknown): string {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200";
    case "confirmed":
      return "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-200";
    case "cancelled":
      return "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200";
    default:
      return "bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200";
  }
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  manual_confirmation: "ফোনে কনফার্মেশন",
  // Old rows from before the manual-confirmation flow.
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
};

export function paymentMethodLabel(method: unknown): string {
  if (typeof method !== "string" || !method) return "—";
  return PAYMENT_METHOD_LABELS[method] ?? method;
}
