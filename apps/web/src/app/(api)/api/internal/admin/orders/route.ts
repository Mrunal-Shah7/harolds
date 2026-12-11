// SPRINT-8 / change 003: GET /api/internal/admin/orders — every paid order, newest first, 25 a page.
// `?page=&status=&q=` (parseOrdersQuery); the old `from`, `to` and `paymentStatus` parameters are gone.
import { getStoreConfig, listAdminOrders } from "@harolds/db";
import { requireAdmin } from "@/lib/admin-auth";
import { adminAuthError, adminOk } from "@/lib/admin-http";
import { parseOrdersQuery } from "@/lib/admin-orders-query";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const store = await getStoreConfig();
    const query = parseOrdersQuery(new URL(request.url).searchParams);
    const result = await listAdminOrders(query);
    return adminOk({ timezone: store.timezone, ...result });
  } catch (err) {
    return adminAuthError(err);
  }
}
