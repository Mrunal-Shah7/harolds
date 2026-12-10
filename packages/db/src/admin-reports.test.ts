// SPRINT-8 / SPRINT-11: report totals equal stored order cents — fixtures are engine-produced.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
loadDotenv({ path: path.join(rootDir, ".env") });

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { OrderStatus, PaymentStatus } from "@harolds/types";
import { quoteCart, toMenuCatalog } from "@harolds/pricing";
import { prisma } from "./client";
import { salesReport, salesReportToCsv } from "./admin-reports";
import { assertRefundAmount, remainingRefundableCents } from "./admin-orders";
import { applyRefundToOrder } from "./refunds";
import { fetchItemsForQuote } from "./repositories/catalog";
import { getStoreConfig } from "./store-config";

const PREFIX = "s8rep-";
let sequence = 880_000;
let dbAvailable = true;

async function cleanup(): Promise<void> {
  await prisma.order.deleteMany({ where: { clientIdempotencyKey: { startsWith: PREFIX } } });
  await prisma.menuItem.deleteMany({ where: { workbookId: { startsWith: PREFIX } } });
}

function assertOrderMoney(row: { subtotalCents: number; taxCents: number; tipCents: number; totalCents: number; orderNumber?: string | null }) {
  assert.equal(
    row.subtotalCents + row.taxCents + row.tipCents,
    row.totalCents,
    `parts must sum to total${row.orderNumber ? ` (${row.orderNumber})` : ""}`,
  );
}

async function enginePaidOrder(args: { quantity: number; tipCents: number; paidAt: Date; itemId: string; itemName: string }) {
  const rows = await fetchItemsForQuote([args.itemId]);
  const catalog = toMenuCatalog(rows);
  const store = await getStoreConfig();
  const quoted = quoteCart({
    cart: {
      lines: [{ itemId: args.itemId, quantity: args.quantity, selectedOptionIds: [] }],
      tip: args.tipCents > 0 ? { type: "amount", amountCents: args.tipCents } : undefined,
    },
    catalog,
    store: {
      taxRateBps: store.taxRateBps,
      taxAppliedPreDiscount: store.taxAppliedPreDiscount,
      tippingEnabled: store.tippingEnabled,
      tipPresetsBps: store.tipPresetsBps,
      isOpen: true,
      acceptingOrders: true,
      prepMinutes: store.normalPrepMinutes,
      now: args.paidAt,
    },
  });
  assert.equal(quoted.ok, true, quoted.ok ? "" : JSON.stringify(quoted.reasons));
  if (!quoted.ok) throw new Error("quote failed");
  assertOrderMoney({
    subtotalCents: quoted.result.subtotalCents,
    taxCents: quoted.result.taxCents,
    tipCents: quoted.result.tip.tipCents,
    totalCents: quoted.result.totalCents,
  });
  const key = `${PREFIX}${Math.random().toString(16).slice(2)}`;
  const order = await prisma.order.create({
    data: {
      orderNumber: `HC-R-${key.slice(-4)}`,
      orderSequence: sequence++,
      businessDate: new Date("2099-08-15T00:00:00.000Z"),
      customerFirstName: "Pat",
      customerLastName: "Report",
      customerPhone: "+17085550999",
      customerEmail: "s8rep@example.com",
      subtotalCents: quoted.result.subtotalCents,
      taxCents: quoted.result.taxCents,
      tipCents: quoted.result.tip.tipCents,
      totalCents: quoted.result.totalCents,
      refundedCents: 0,
      taxRateBps: quoted.result.taxRateBps,
      taxAppliedPreDiscount: quoted.result.taxAppliedPreDiscount,
      paymentStatus: PaymentStatus.CAPTURED,
      status: OrderStatus.PAID,
      paidAt: args.paidAt,
      lookupToken: key,
      clientIdempotencyKey: key,
      cartFingerprint: key,
      lines: {
        create: quoted.result.lines.map((line) => ({
          quantity: line.snapshot.quantity,
          itemName: line.snapshot.itemName,
          boardLabel: line.snapshot.boardLabel,
          unitPriceCents: line.snapshot.baseUnitPriceCents,
          modifierTotalCents: line.snapshot.modifierTotalCents,
          effectiveUnitPriceCents: line.snapshot.effectiveUnitPriceCents,
          lineTotalCents: line.snapshot.lineTotalCents,
          selectedModifiers: line.snapshot.selectedModifiers,
          customerNote: line.snapshot.customerNote,
        })),
      },
    },
  });
  return order;
}

/** A minimal order for counting tests: no lines, no money. Unpaid when `paidAt` is omitted. */
async function rawOrder(args: { status: OrderStatus; paidAt?: Date; createdAt?: Date }) {
  const key = `${PREFIX}${Math.random().toString(16).slice(2)}`;
  return prisma.order.create({
    data: {
      orderNumber: args.paidAt ? `HC-R-${key.slice(-6)}` : null,
      orderSequence: sequence++,
      businessDate: new Date("2099-09-01T00:00:00.000Z"),
      customerFirstName: "Pat",
      customerLastName: "Report",
      customerPhone: "+17085550999",
      customerEmail: "s8rep@example.com",
      subtotalCents: 0,
      taxCents: 0,
      tipCents: 0,
      totalCents: 0,
      refundedCents: 0,
      taxRateBps: 0,
      taxAppliedPreDiscount: true,
      paymentStatus: args.paidAt ? PaymentStatus.CAPTURED : PaymentStatus.PENDING,
      status: args.status,
      paidAt: args.paidAt ?? null,
      createdAt: args.createdAt ?? args.paidAt,
      lookupToken: key,
      clientIdempotencyKey: key,
      cartFingerprint: key,
    },
  });
}

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    await cleanup();
  } catch (err) {
    dbAvailable = false;
    console.warn(`[admin-reports.test] skipping: ${(err as Error).message}`);
  }
});

after(async () => {
  if (dbAvailable) await cleanup();
});

describe("sales report", () => {
  it("sums stored totals, tax, tips, and refunds without recomputing", async () => {
    if (!dbAvailable) return;
    const category = await prisma.category.findFirstOrThrow();
    const stamp = Math.random().toString(16).slice(2);
    const item = await prisma.menuItem.create({
      data: {
        workbookId: `${PREFIX}item-${stamp}`,
        categoryId: category.id,
        name: "S8 Report Dinner",
        slug: `${PREFIX}dinner-${stamp}`,
        basePriceCents: 879,
        isActive: true,
        isSoldOut: false,
        sortOrder: 9999,
      },
    });
    const paidAt = new Date("2099-08-15T18:00:00.000Z");
    const a = await enginePaidOrder({ quantity: 2, tipCents: 200, paidAt, itemId: item.id, itemName: item.name });
    const b = await enginePaidOrder({ quantity: 1, tipCents: 0, paidAt, itemId: item.id, itemName: item.name });
    await applyRefundToOrder({ orderId: b.id, addRefundedCents: 200 });
    const bAfter = await prisma.order.findUniqueOrThrow({ where: { id: b.id } });

    assertOrderMoney(a);
    assertOrderMoney(bAfter);

    const report = await salesReport({
      fromDate: "2099-08-15",
      toDate: "2099-08-15",
      timeZone: "America/Chicago",
    });
    // Gross is food + tax and EXCLUDES tips; net is gross - tax, i.e. the food subtotal.
    // Tips and refunds live only in their own buckets and never move gross or net.
    const expectedSubtotal = a.subtotalCents + bAfter.subtotalCents;
    const expectedTax = a.taxCents + bAfter.taxCents;
    const expectedGross = expectedSubtotal + expectedTax;
    const expectedTip = a.tipCents + bAfter.tipCents;
    const expectedRefunds = bAfter.refundedCents;
    assert.equal(report.totals.grossSalesCents, expectedGross);
    assert.equal(report.totals.taxCollectedCents, expectedTax);
    assert.equal(report.totals.tipsCollectedCents, expectedTip);
    assert.equal(report.totals.refundsIssuedCents, expectedRefunds);
    assert.equal(report.totals.netCents, expectedSubtotal);
    assert.equal(report.totals.netCents, expectedGross - expectedTax);
    // The defect this replaces: with no refunds, gross and net printed the same number.
    assert.notEqual(report.totals.grossSalesCents, report.totals.netCents);
    const mixed = report.items.find((i) => i.itemName === item.name);
    assert.equal(mixed?.quantity, 3);
    const csv = salesReportToCsv(report);
    assert.match(csv, /gross_sales_cents/);
    assert.match(csv, new RegExp(item.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  });

  it("every paid order in the development database has parts that sum to total", async () => {
    if (!dbAvailable) return;
    const orders = await prisma.order.findMany({
      where: { paidAt: { not: null } },
      select: { orderNumber: true, subtotalCents: true, taxCents: true, tipCents: true, totalCents: true },
    });
    for (const order of orders) {
      assertOrderMoney(order);
    }
  });

  // Change 004 / TR-021: the Orders tile is labelled "paid in range", so unpaid checkouts
  // (awaiting payment, abandoned, cancelled before payment) must not be counted.
  it("counts only paid orders", async () => {
    if (!dbAvailable) return;
    const day = "2099-09-10";
    await rawOrder({ status: OrderStatus.PAID, paidAt: new Date(`${day}T18:00:00.000Z`) });
    await rawOrder({ status: OrderStatus.AWAITING_PAYMENT, createdAt: new Date(`${day}T18:05:00.000Z`) });
    await rawOrder({ status: OrderStatus.ABANDONED, createdAt: new Date(`${day}T18:10:00.000Z`) });
    await rawOrder({ status: OrderStatus.CANCELLED, createdAt: new Date(`${day}T18:15:00.000Z`) });
    const report = await salesReport({ fromDate: day, toDate: day, timeZone: "America/Chicago" });
    assert.equal(report.totals.orderCount, 1);
    assert.equal(report.totals.countsByStatus[OrderStatus.PAID], 1);
    assert.equal(report.totals.countsByStatus[OrderStatus.AWAITING_PAYMENT], 0);
    assert.equal(report.totals.countsByStatus[OrderStatus.ABANDONED], 0);
    assert.equal(report.totals.countsByStatus[OrderStatus.CANCELLED], 0);
    assert.match(salesReportToCsv(report), new RegExp(`${day},1,`));
  });

  it("attributes an order paid at 23:30 store time to that store day", async () => {
    if (!dbAvailable) return;
    // 2099-09-12T04:30Z is 23:30 on 2099-09-11 in Chicago (CDT, UTC-5).
    await rawOrder({ status: OrderStatus.PAID, paidAt: new Date("2099-09-12T04:30:00.000Z") });
    const report = await salesReport({ fromDate: "2099-09-11", toDate: "2099-09-12", timeZone: "America/Chicago" });
    assert.equal(report.days.find((d) => d.date === "2099-09-11")?.orderCount, 1);
    assert.equal(report.days.find((d) => d.date === "2099-09-12")?.orderCount, 0);
  });

  it("totals equal the sum of the days over seven days", async () => {
    if (!dbAvailable) return;
    await rawOrder({ status: OrderStatus.PAID, paidAt: new Date("2099-09-20T17:00:00.000Z") });
    await rawOrder({ status: OrderStatus.PAID, paidAt: new Date("2099-09-22T17:00:00.000Z") });
    await rawOrder({ status: OrderStatus.ABANDONED, createdAt: new Date("2099-09-22T17:30:00.000Z") });
    const report = await salesReport({ fromDate: "2099-09-20", toDate: "2099-09-26", timeZone: "America/Chicago" });
    assert.equal(report.days.length, 7);
    assert.equal(report.totals.orderCount, 2);
    assert.equal(
      report.days.reduce((sum, d) => sum + d.orderCount, 0),
      report.totals.orderCount,
    );
  });

  it("rejects a refund above the remaining ceiling", () => {
    assert.throws(() => assertRefundAmount(500, 400), /exceeds remaining/);
    assertRefundAmount(400, 400);
    assert.equal(remainingRefundableCents(1000, 250, 400), 350);
    assert.equal(remainingRefundableCents(1000, 1000, 0), 0);
  });
});
