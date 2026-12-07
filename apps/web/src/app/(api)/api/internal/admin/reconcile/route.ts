// SPRINT-8: GET /api/internal/admin/reconcile — Sprint 4 script, read-only.
import { redactPaymentId, runReconciliation, todayRange, getStoreConfig, storeDateRange } from "@harolds/db";
import { getPayment } from "@harolds/payments";
import { requireAdmin } from "@/lib/admin-auth";
import { adminAuthError, adminOk } from "@/lib/admin-http";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const store = await getStoreConfig();
    const url = new URL(request.url);
    // fromDate/toDate are store-local calendar days (the Reports screen's pickers); from/to are
    // raw instants for older callers. Either way the default is today where the store is.
    const fromDate = url.searchParams.get("fromDate");
    const range = fromDate
      ? storeDateRange(fromDate, url.searchParams.get("toDate") ?? fromDate, store.timezone)
      : todayRange(store.timezone);
    const since = url.searchParams.get("from") ? new Date(url.searchParams.get("from")!) : range.from;
    const until = url.searchParams.get("to") ? new Date(url.searchParams.get("to")!) : range.to;
    const findings = await runReconciliation({
      since,
      until,
      enqueueAlerts: false,
      probePayment: async (paymentId) => {
        const payment = await getPayment(paymentId);
        if (!payment) return null;
        return { status: payment.status, amountCents: payment.amountCents };
      },
    });
    return adminOk({
      since: since.toISOString(),
      until: until.toISOString(),
      readOnly: true,
      findings: findings.map((f) => ({
        ...f,
        processorPaymentId: f.processorPaymentId ? redactPaymentId(f.processorPaymentId) : null,
      })),
    });
  } catch (err) {
    return adminAuthError(err);
  }
}
