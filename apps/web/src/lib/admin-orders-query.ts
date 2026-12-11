// Change 003 (TR-019): the admin orders list's address (`?page=&status=&q=`), parsed one way for the route
// and the screen, so the list is defined by the address and refresh/Back return to the same view.
import { OrderStatus } from "@harolds/types";

export type OrdersQuery = { page: number; status?: OrderStatus; q?: string };

/** Search text is cut, not refused, at this length. */
export const ORDERS_QUERY_MAX_Q = 100;

/** Filter options in the spec's order. "" (All paid) means no `status` in the address. */
export const ORDER_STATUS_FILTERS: ReadonlyArray<{ value: string; label: string }> = [
  { value: "", label: "All paid" },
  { value: "paid", label: "Paid" },
  { value: "printed", label: "Printed" },
  { value: "in_progress", label: "In progress" },
  { value: "ready", label: "Ready" },
  { value: "picked_up", label: "Picked up" },
  { value: "cancelled", label: "Cancelled" },
  { value: "refunded", label: "Refunded" },
  { value: "awaiting_payment", label: "Awaiting payment" },
  { value: "abandoned", label: "Abandoned" },
];

const STATUSES = new Set<string>(Object.values(OrderStatus));

type Params = { get(name: string): string | null };

/** `page` NaN/missing/below 1 → 1 (the server clamps the top); unknown `status` → none; `q` trimmed and cut. */
export function parseOrdersQuery(params: Params): OrdersQuery {
  const rawPage = Number.parseInt(params.get("page") ?? "", 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const rawStatus = (params.get("status") ?? "").trim().toUpperCase();
  const status = STATUSES.has(rawStatus) ? (rawStatus as OrderStatus) : undefined;
  const q = (params.get("q") ?? "").trim().slice(0, ORDERS_QUERY_MAX_Q);
  return { page, ...(status ? { status } : {}), ...(q ? { q } : {}) };
}

/** The canonical address search string: `page` left out when 1, `status` lower-case, `q` left out when empty. */
export function ordersQueryToSearch(query: OrdersQuery): string {
  const p = new URLSearchParams();
  if (query.page > 1) p.set("page", String(query.page));
  if (query.status) p.set("status", query.status.toLowerCase());
  if (query.q) p.set("q", query.q);
  return p.toString();
}
