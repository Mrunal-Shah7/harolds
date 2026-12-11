// SPRINT-8 / SPRINT-18.3 / SPRINT-19 / change 003: admin order listing and detail — full contacts for managers
// (change 003), every paid order paged 25 at a time, full history on detail.
import { DateTime } from "luxon";
import { OrderStatus } from "@harolds/types";
import type { Prisma } from "./generated/prisma";
import { prisma } from "./client";
import { redactPaymentId } from "./admin-redact";
import { AdminValidationError } from "./admin-menu";
import { remainingAfterReservation, reservedRefundCentsByOrderIds } from "./refunds";

/** Change 003: `status` absent means every paid order; a status means every order now in it, paid or not. */
export type AdminOrderListQuery = {
  page: number;
  status?: OrderStatus;
  q?: string;
};

export const ORDERS_PAGE_SIZE = 25;

/** "2× A, 1× B + 3 more": the first two lines of an order, then how many more. */
export function formatItemsLine(lines: ReadonlyArray<{ quantity: number; itemName: string }>): string {
  if (lines.length === 0) return "";
  const shown = lines
    .slice(0, 2)
    .map((line) => `${line.quantity}× ${line.itemName}`)
    .join(", ");
  return lines.length > 2 ? `${shown} + ${lines.length - 2} more` : shown;
}

export function todayRange(timeZone: string, now = new Date()): { from: Date; to: Date } {
  const start = DateTime.fromJSDate(now, { zone: timeZone }).startOf("day");
  return { from: start.toUTC().toJSDate(), to: start.plus({ days: 1 }).toUTC().toJSDate() };
}

/** Today's calendar date (YYYY-MM-DD) where the store is, not where the server or admin is. */
export function storeToday(timeZone: string, now = new Date()): string {
  return DateTime.fromJSDate(now, { zone: timeZone }).toISODate() ?? now.toISOString().slice(0, 10);
}

/** Inclusive store-local calendar dates → the UTC instants [from, to) they cover. */
export function storeDateRange(fromDate: string, toDate: string, timeZone: string): { from: Date; to: Date } {
  const from = DateTime.fromISO(fromDate, { zone: timeZone }).startOf("day");
  const to = DateTime.fromISO(toDate, { zone: timeZone }).startOf("day").plus({ days: 1 });
  if (!from.isValid || !to.isValid || to <= from) {
    throw new AdminValidationError("Invalid date range.");
  }
  return { from: from.toUTC().toJSDate(), to: to.toUTC().toJSDate() };
}

export function formatStoreDateTime(instant: Date, timeZone: string): string {
  return DateTime.fromJSDate(instant, { zone: "utc" }).setZone(timeZone).toFormat("ccc LLL d, yyyy h:mm a ZZZZ");
}

export async function listAdminOrders(query: AdminOrderListQuery) {
  const q = query.q?.trim();
  const where: Prisma.OrderWhereInput = {
    // Change 003: no status → every paid order; a status → every order now in it (an admin Cancel on an unpaid
    // checkout makes an unpaid CANCELLED order, which the owner wants listed under "Cancelled").
    ...(query.status ? { status: query.status } : { paidAt: { not: null } }),
    ...(q
      ? {
          OR: [
            { orderNumber: { contains: q, mode: "insensitive" } },
            { customerFirstName: { contains: q, mode: "insensitive" } },
            { customerLastName: { contains: q, mode: "insensitive" } },
            { customerPhone: { contains: q } },
            { customerEmail: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  // Count first, so the page can be clamped before `skip` (a batch transaction fixes `skip` up front).
  const total = await prisma.order.count({ where });
  const pageCount = Math.max(1, Math.ceil(total / ORDERS_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(query.page) || 1), pageCount);
  const rows = await prisma.order.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * ORDERS_PAGE_SIZE,
    take: ORDERS_PAGE_SIZE,
    select: {
      id: true,
      orderNumber: true,
      customerFirstName: true,
      customerLastName: true,
      customerPhone: true,
      customerEmail: true,
      status: true,
      paymentStatus: true,
      totalCents: true,
      refundedCents: true,
      createdAt: true,
      paidAt: true,
      lines: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { quantity: true, itemName: true },
      },
    },
  });

  const reservedByOrder = await reservedRefundCentsByOrderIds(rows.map((row) => row.id));
  const orders = rows.map((row) => {
    const reservedCents = reservedByOrder.get(row.id) ?? 0;
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      customerFirstName: row.customerFirstName,
      customerLastName: row.customerLastName,
      customerPhone: row.customerPhone,
      customerEmail: row.customerEmail,
      itemsLine: formatItemsLine(row.lines),
      status: row.status,
      paymentStatus: row.paymentStatus,
      totalCents: row.totalCents,
      refundedCents: row.refundedCents,
      reservedRefundCents: reservedCents,
      remainingRefundableCents: remainingAfterReservation(row.totalCents, row.refundedCents, reservedCents),
      createdAt: row.createdAt.toISOString(),
      paidAt: row.paidAt?.toISOString() ?? null,
    };
  });
  return { orders, page, pageSize: ORDERS_PAGE_SIZE, total, pageCount };
}

export async function getAdminOrderDetail(id: string, timeZone: string) {
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      lines: { orderBy: { createdAt: "asc" } },
      printJobs: { orderBy: { createdAt: "asc" } },
      refunds: {
        orderBy: { createdAt: "asc" },
        include: { actedBy: { select: { id: true, displayName: true, role: true } } },
      },
      statusEvents: { orderBy: { createdAt: "asc" } },
      paymentAttempts: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!order) return null;

  const notifyJobs = await prisma.backgroundJob.findMany({
    where: { payload: { path: ["orderId"], equals: id } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      type: true,
      status: true,
      attemptCount: true,
      lastError: true,
      result: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const actorIds = [...new Set(order.statusEvents.map((e) => e.userId).filter((v): v is string => Boolean(v)))];
  const actors =
    actorIds.length === 0
      ? []
      : await prisma.adminUser.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, displayName: true, role: true },
        });
  const actorById = new Map(actors.map((a) => [a.id, a]));
  const reservedCents = order.refunds
    .filter((r) => r.status === "PENDING" || r.status === "UNKNOWN")
    .reduce((sum, r) => sum + r.amountCents, 0);

  return {
    id: order.id,
    orderNumber: order.orderNumber,
    customerFirstName: order.customerFirstName,
    customerLastName: order.customerLastName,
    // Change 003: full contacts for managers and owners (both routes already require MANAGER).
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    status: order.status,
    paymentStatus: order.paymentStatus,
    processorPaymentIdRedacted: redactPaymentId(order.processorPaymentId),
    cardLast4: order.cardLast4,
    // The brand of the latest approved attempt (attempts are ordered by createdAt ascending).
    cardBrand: [...order.paymentAttempts].reverse().find((a) => a.classification === "APPROVED")?.cardBrand ?? null,
    subtotalCents: order.subtotalCents,
    taxCents: order.taxCents,
    tipCents: order.tipCents,
    totalCents: order.totalCents,
    refundedCents: order.refundedCents,
    reservedRefundCents: reservedCents,
    remainingRefundableCents: remainingAfterReservation(order.totalCents, order.refundedCents, reservedCents),
    taxRateBps: order.taxRateBps,
    customerNote: order.customerNote,
    staffNote: order.staffNote,
    createdAt: order.createdAt.toISOString(),
    createdAtLocal: formatStoreDateTime(order.createdAt, timeZone),
    paidAt: order.paidAt?.toISOString() ?? null,
    paidAtLocal: order.paidAt ? formatStoreDateTime(order.paidAt, timeZone) : null,
    printedAt: order.printedAt?.toISOString() ?? null,
    readyAt: order.readyAt?.toISOString() ?? null,
    pickedUpAt: order.pickedUpAt?.toISOString() ?? null,
    cancelledAt: order.cancelledAt?.toISOString() ?? null,
    estimatedReadyAt: order.estimatedReadyAt?.toISOString() ?? null,
    lines: order.lines.map((line) => ({
      id: line.id,
      quantity: line.quantity,
      itemName: line.itemName,
      boardLabel: line.boardLabel,
      unitPriceCents: line.unitPriceCents,
      modifierTotalCents: line.modifierTotalCents,
      effectiveUnitPriceCents: line.effectiveUnitPriceCents,
      lineTotalCents: line.lineTotalCents,
      selectedModifiers: line.selectedModifiers,
      customerNote: line.customerNote,
    })),
    refunds: order.refunds.map((r) => ({
      id: r.id,
      amountCents: r.amountCents,
      status: r.status,
      processorRefundIdRedacted: redactPaymentId(r.processorRefundId),
      actedBy: r.actedBy ? { displayName: r.actedBy.displayName, role: r.actedBy.role } : null,
      createdAt: r.createdAt.toISOString(),
      createdAtLocal: formatStoreDateTime(r.createdAt, timeZone),
    })),
    printJobs: order.printJobs.map((j) => ({
      id: j.id,
      target: j.target,
      status: j.status,
      isReprint: j.isReprint,
      attemptCount: j.attemptCount,
      lastError: j.lastError,
      createdAt: j.createdAt.toISOString(),
      sentAt: j.sentAt?.toISOString() ?? null,
      acknowledgedAt: j.acknowledgedAt?.toISOString() ?? null,
    })),
    notifyJobs: notifyJobs.map((j) => ({
      id: j.id,
      type: j.type,
      status: j.status,
      attemptCount: j.attemptCount,
      lastError: j.lastError,
      result: j.result,
      createdAt: j.createdAt.toISOString(),
      updatedAt: j.updatedAt.toISOString(),
    })),
    statusEvents: order.statusEvents.map((e) => ({
      id: e.id,
      fromStatus: e.fromStatus,
      toStatus: e.toStatus,
      source: e.source,
      reason: e.reason,
      user: e.userId ? (actorById.get(e.userId) ?? null) : null,
      createdAt: e.createdAt.toISOString(),
      createdAtLocal: formatStoreDateTime(e.createdAt, timeZone),
    })),
    // SPRINT-18.3: every sale attempt and what the gateway said — enough to diagnose a decline
    // without the gateway portal. The transaction id is shown redacted like every other payment
    // id on this screen; the full id is on the row and in the payment.outcome log line.
    paymentAttempts: order.paymentAttempts.map((a) => ({
      id: a.id,
      createdAt: a.createdAt.toISOString(),
      createdAtLocal: formatStoreDateTime(a.createdAt, timeZone),
      amountCents: a.amountCents,
      gatewayEnvironment: a.gatewayEnvironment,
      gatewayOrigin: a.gatewayOrigin,
      classification: a.classification,
      internalReason: a.internalReason,
      gatewayResponse: a.gatewayResponse,
      gatewayResponseCode: a.gatewayResponseCode,
      gatewayResponseText: a.gatewayResponseText,
      avsResponse: a.avsResponse,
      cvvResponse: a.cvvResponse,
      authCode: a.authCode,
      gatewayTransactionIdRedacted: redactPaymentId(a.gatewayTransactionId),
      httpStatus: a.httpStatus,
      // SPRINT-19: how the token was produced, and the brand Collect.js reported.
      paymentMethod: a.paymentMethod,
      cardBrand: a.cardBrand,
    })),
  };
}

export function remainingRefundableCents(
  totalCents: number,
  refundedCents: number,
  reservedCents = 0,
): number {
  return remainingAfterReservation(totalCents, refundedCents, reservedCents);
}

export function assertRefundAmount(amountCents: number, remaining: number): void {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new AdminValidationError("Refund amount must be a positive number of cents.");
  }
  if (amountCents > remaining) {
    throw new AdminValidationError(`Refund exceeds remaining refundable amount (${remaining} cents).`);
  }
}
