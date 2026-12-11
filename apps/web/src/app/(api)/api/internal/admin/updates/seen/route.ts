// Change 002 (TR-018): POST /api/internal/admin/updates/seen — the signed-in admin has opened the Updates page up
// to `month` ("YYYY-MM"). Moves forward only. A preference, not an action on store data, so no audit row.
import { markUpdatesSeen } from "@harolds/db";
import { AdminErrorCode } from "@harolds/types";
import { requireAdmin } from "@/lib/admin-auth";
import { adminAuthError, adminFail, adminOk } from "@/lib/admin-http";
import { readAdminJson } from "@/lib/admin-body";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function POST(request: Request) {
  try {
    const session = await requireAdmin(request);
    const parsed = await readAdminJson(request);
    if (!parsed.ok) return parsed.response;
    const month = String((parsed.value as { month?: unknown }).month ?? "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return adminFail(AdminErrorCode.VALIDATION_ERROR, "Month must look like 2026-12.");
    }
    return adminOk({ updatesSeenMonth: await markUpdatesSeen(session.userId, month) });
  } catch (err) {
    return adminAuthError(err);
  }
}
