// Change 003 (TR-019): the admin orders list — every paid order, 25 a page, full contacts, items line.
// Fixtures carry a per-run token in last name and email, and every list call searches for it, so other
// orders in the database (and other test files running at the same time) never count.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadDotenv } from "dotenv";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
loadDotenv({ path: path.join(rootDir, ".env") });

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { OrderStatus, PaymentStatus } from "@harolds/types";
import { prisma } from "./client";
import { formatItemsLine, getAdminOrderDetail, listAdminOrders } from "./admin-orders";

const TOKEN = `t${Math.random().toString(36).slice(2, 13)}`;
const PREFIX = `s003-${TOKEN}-`;
let sequence = 970_000 + Math.floor(Math.random() * 20_000);
let dbAvailable = true;
let n = 0;

async function cleanup(): Promise<void> {
  await prisma.order.deleteMany({ where: { clientIdempotencyKey: { startsWith: PREFIX } } });
}

async function fixture(args: {
  status: OrderStatus;
  createdAt: Date;
  paid: boolean;
  lines?: string[];
  attempts?: Array<{ classification: "APPROVED" | "DECLINED"; cardBrand: string; at: Date }>;
}) {
  n += 1;
  const key = `${PREFIX}${n}`;
  return prisma.order.create({
    data: {
      orderNumber: args.paid ? `HC-T${String(n).padStart(3, "0")}` : null,
      orderSequence: sequence++,
      businessDate: new Date(Date.UTC(2099, 2, 1 + (n % 28))),
      customerFirstName: "TEST",
      customerLastName: `TEST-${TOKEN}-${n}`,
      customerPhone: `+1708555${String(1000 + n).slice(-4)}`,
      customerEmail: `${TOKEN}.${n}@example.test`,
      subtotalCents: 1000,
      taxCents: 101,
      tipCents: 0,
      totalCents: 1101,
      refundedCents: 0,
      taxRateBps: 1010,
      taxAppliedPreDiscount: true,
      paymentStatus: args.paid ? PaymentStatus.CAPTURED : PaymentStatus.PENDING,
      status: args.status,
      paidAt: args.paid ? args.createdAt : null,
      createdAt: args.createdAt,
      cardLast4: args.paid ? "4242" : null,
      lookupToken: key,
      clientIdempotencyKey: key,
      cartFingerprint: key,
      lines: {
        create: (args.lines ?? []).map((name, i) => ({
          quantity: i + 1,
          itemName: name,
          unitPriceCents: 100,
          effectiveUnitPriceCents: 100,
          lineTotalCents: 100 * (i + 1),
          selectedModifiers: [],
          createdAt: new Date(args.createdAt.getTime() + i),
        })),
      },
      paymentAttempts: {
        create: (args.attempts ?? []).map((a, i) => ({
          amountCents: 1101,
          gatewayEnvironment: "sandbox",
          gatewayOrigin: "https://sandbox.nmi.com",
          internalReason: `test ${i}`,
          classification: a.classification,
          cardBrand: a.cardBrand,
          createdAt: a.at,
        })),
      },
    },
  });
}

const base = Date.UTC(2099, 2, 10, 18, 0);
const minute = 60_000;
const ids: Record<string, string> = {};

before(async () => {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (err) {
    dbAvailable = false;
    console.warn(`[admin-orders.test] skipping: ${(err as Error).message}`);
    return;
  }
  // 30 paid orders, one minute apart; #5 cancelled and #6 refunded (both paid); lines on a few.
  for (let i = 0; i < 30; i += 1) {
    const status = i === 4 ? OrderStatus.CANCELLED : i === 5 ? OrderStatus.REFUNDED : OrderStatus.PICKED_UP;
    const lines = i === 0 ? [] : i === 1 ? ["A"] : i === 2 ? ["A", "B"] : i === 3 ? ["A", "B", "C"] : ["A", "B", "C", "D", "E"];
    const o = await fixture({ status, createdAt: new Date(base + i * minute), paid: true, lines });
    ids[`paid${i}`] = o.id;
  }
  const abandoned = await fixture({ status: OrderStatus.ABANDONED, createdAt: new Date(base + 40 * minute), paid: false });
  const awaiting = await fixture({ status: OrderStatus.AWAITING_PAYMENT, createdAt: new Date(base + 41 * minute), paid: false });
  const unpaidCancelled = await fixture({ status: OrderStatus.CANCELLED, createdAt: new Date(base + 42 * minute), paid: false });
  ids.abandoned = abandoned.id;
  ids.awaiting = awaiting.id;
  ids.unpaidCancelled = unpaidCancelled.id;
});

after(async () => {
  if (dbAvailable) await cleanup();
});

describe("listAdminOrders (change 003)", () => {
  it("lists every paid order newest first, 25 a page, and leaves unpaid checkouts out", async () => {
    if (!dbAvailable) return;
    const p1 = await listAdminOrders({ page: 1, q: TOKEN });
    assert.equal(p1.total, 30);
    assert.equal(p1.pageSize, 25);
    assert.equal(p1.pageCount, 2);
    assert.equal(p1.orders.length, 25);
    assert.equal(p1.orders[0]?.id, ids.paid29);
    const times = p1.orders.map((o) => o.createdAt);
    assert.deepEqual(times, [...times].sort().reverse());
    const listed = new Set(p1.orders.map((o) => o.id));
    for (const id of [ids.abandoned, ids.awaiting, ids.unpaidCancelled]) assert.equal(listed.has(id!), false);
    const p2 = await listAdminOrders({ page: 2, q: TOKEN });
    assert.equal(p2.orders.length, 5);
    assert.equal(p2.orders.at(-1)?.id, ids.paid0);
    const all = new Set([...p1.orders, ...p2.orders].map((o) => o.id));
    assert.ok(all.has(ids.paid4!), "paid cancelled order is listed");
    assert.ok(all.has(ids.paid5!), "refunded order is listed");
  });

  it("clamps the page number", async () => {
    if (!dbAvailable) return;
    assert.equal((await listAdminOrders({ page: 99, q: TOKEN })).page, 2);
    assert.equal((await listAdminOrders({ page: 0, q: TOKEN })).page, 1);
    assert.equal((await listAdminOrders({ page: -3, q: TOKEN })).page, 1);
  });

  it("filters by status, paid or not", async () => {
    if (!dbAvailable) return;
    const ab = await listAdminOrders({ page: 1, q: TOKEN, status: OrderStatus.ABANDONED });
    assert.deepEqual(ab.orders.map((o) => o.id), [ids.abandoned]);
    const aw = await listAdminOrders({ page: 1, q: TOKEN, status: OrderStatus.AWAITING_PAYMENT });
    assert.deepEqual(aw.orders.map((o) => o.id), [ids.awaiting]);
    const cancelled = await listAdminOrders({ page: 1, q: TOKEN, status: OrderStatus.CANCELLED });
    assert.deepEqual(new Set(cancelled.orders.map((o) => o.id)), new Set([ids.paid4, ids.unpaidCancelled]));
    assert.equal(cancelled.orders.find((o) => o.id === ids.unpaidCancelled)?.paidAt, null);
  });

  it("searches by email, part of the last name, phone digits and order number", async () => {
    if (!dbAvailable) return;
    const byEmail = await listAdminOrders({ page: 1, q: `${TOKEN}.7@EXAMPLE.TEST` });
    assert.deepEqual(byEmail.orders.map((o) => o.id), [ids.paid6]);
    const byName = await listAdminOrders({ page: 1, q: `test-${TOKEN}-12` });
    assert.deepEqual(byName.orders.map((o) => o.id), [ids.paid11]);
    const target = await prisma.order.findUniqueOrThrow({ where: { id: ids.paid20! } });
    const byPhone = await listAdminOrders({ page: 1, q: target.customerPhone.slice(-7) });
    assert.ok(byPhone.orders.some((o) => o.id === ids.paid20));
    const byNumber = await listAdminOrders({ page: 1, q: target.orderNumber! });
    assert.ok(byNumber.orders.some((o) => o.id === ids.paid20));
  });

  it("returns full contacts and the items line, no redacted fields", async () => {
    if (!dbAvailable) return;
    const { orders } = await listAdminOrders({ page: 2, q: TOKEN });
    const row = orders.find((o) => o.id === ids.paid3)!;
    assert.match(row.customerLastName, new RegExp(`^TEST-${TOKEN}-4$`));
    assert.match(row.customerEmail, /@example\.test$/);
    assert.match(row.customerPhone, /^\+1708555/);
    assert.equal(row.itemsLine, "1× A, 2× B + 1 more");
    assert.equal("customerPhoneRedacted" in row, false);
    assert.equal("customerLastInitial" in row, false);
  });
});

describe("formatItemsLine", () => {
  const l = (...names: string[]) => names.map((itemName, i) => ({ quantity: i + 1, itemName }));
  it("shows the first two lines, then how many more", () => {
    assert.equal(formatItemsLine([]), "");
    assert.equal(formatItemsLine(l("A")), "1× A");
    assert.equal(formatItemsLine(l("A", "B")), "1× A, 2× B");
    assert.equal(formatItemsLine(l("A", "B", "C")), "1× A, 2× B + 1 more");
    assert.equal(formatItemsLine(l("A", "B", "C", "D", "E")), "1× A, 2× B + 3 more");
  });
});

describe("getAdminOrderDetail (change 003)", () => {
  it("returns full contacts and the brand of the latest approved card attempt", async () => {
    if (!dbAvailable) return;
    const o = await fixture({
      status: OrderStatus.PICKED_UP,
      createdAt: new Date(base + 50 * minute),
      paid: true,
      attempts: [
        { classification: "APPROVED", cardBrand: "visa", at: new Date(base + 50 * minute) },
        { classification: "DECLINED", cardBrand: "mastercard", at: new Date(base + 51 * minute) },
      ],
    });
    const d = await getAdminOrderDetail(o.id, "America/Chicago");
    assert.ok(d);
    assert.equal(d.customerPhone, o.customerPhone);
    assert.equal(d.customerEmail, o.customerEmail);
    assert.equal(d.cardBrand, "visa");
    assert.equal(d.cardLast4, "4242");
    assert.equal("customerPhoneRedacted" in d, false);
    assert.equal("customerEmailRedacted" in d, false);
  });

  it("has no card brand without an approved attempt", async () => {
    if (!dbAvailable) return;
    const o = await fixture({ status: OrderStatus.ABANDONED, createdAt: new Date(base + 60 * minute), paid: false });
    const d = await getAdminOrderDetail(o.id, "America/Chicago");
    assert.equal(d?.cardBrand, null);
  });
});
