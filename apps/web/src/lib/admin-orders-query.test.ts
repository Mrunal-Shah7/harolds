// Change 003 (TR-019): the orders list's address is parsed and written one canonical way.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ORDER_STATUS_FILTERS, ordersQueryToSearch, parseOrdersQuery } from "./admin-orders-query";

const q = (s: string) => parseOrdersQuery(new URLSearchParams(s));

describe("parseOrdersQuery", () => {
  it("defaults to page 1, all paid, no search", () => {
    assert.deepEqual(q(""), { page: 1 });
  });

  it("reads page, keeping it at 1 or more", () => {
    assert.equal(q("page=3").page, 3);
    assert.equal(q("page=0").page, 1);
    assert.equal(q("page=-3").page, 1);
    assert.equal(q("page=abc").page, 1);
    assert.equal(q("page=2.7").page, 2);
  });

  it("upper-cases the status and ignores unknown ones", () => {
    assert.equal(q("status=refunded").status, "REFUNDED");
    assert.equal(q("status=awaiting_payment").status, "AWAITING_PAYMENT");
    assert.equal(q("status=PICKED_UP").status, "PICKED_UP");
    assert.equal(q("status=bogus").status, undefined);
  });

  it("trims the search and cuts it to 100 characters", () => {
    assert.equal(q("q=%20%20smith%20").q, "smith");
    assert.equal(q(`q=${"x".repeat(150)}`).q?.length, 100);
    assert.equal(q("q=%20%20").q, undefined);
  });
});

describe("ordersQueryToSearch", () => {
  it("writes the canonical address", () => {
    assert.equal(ordersQueryToSearch({ page: 1 }), "");
    assert.equal(ordersQueryToSearch({ page: 2, status: "REFUNDED", q: "smith" }), "page=2&status=refunded&q=smith");
  });

  it("round-trips every filter value", () => {
    for (const f of ORDER_STATUS_FILTERS) {
      const parsed = q(f.value ? `status=${f.value}` : "");
      assert.equal(ordersQueryToSearch(parsed), f.value ? `status=${f.value}` : "");
    }
  });
});
