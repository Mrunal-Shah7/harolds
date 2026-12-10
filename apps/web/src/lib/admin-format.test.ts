// SPRINT-8: timestamps render in the store zone, not the browser zone.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatStoreDateTime, storeLastNDays } from "./admin-format";
import { parseCurrencyInput } from "@harolds/db";

describe("formatStoreDateTime", () => {
  it("formats a known UTC instant in America/Chicago", () => {
    const text = formatStoreDateTime("2026-08-15T18:00:00.000Z", "America/Chicago");
    assert.match(text, /Aug/);
    assert.match(text, /2026/);
    assert.match(text, /1:00/);
    assert.equal(text.includes("Z"), false);
  });
});

// Change 004: the Reports graph covers the last 7 store days.
describe("storeLastNDays", () => {
  it("ends on the store's today, not the UTC date", () => {
    // 03:00 UTC on Dec 11 is still Dec 10 in Chicago.
    const r = storeLastNDays("America/Chicago", 7, new Date("2026-12-11T03:00:00.000Z"));
    assert.deepEqual(r.dates, [
      "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10",
    ]);
    assert.equal(r.from, "2026-12-04");
    assert.equal(r.to, "2026-12-10");
  });

  it("crosses a month and year end", () => {
    const r = storeLastNDays("America/Chicago", 7, new Date("2027-01-03T18:00:00.000Z"));
    assert.equal(r.from, "2026-12-28");
    assert.equal(r.dates.length, 7);
    assert.equal(r.to, "2027-01-03");
  });

  it("gives seven distinct days across the autumn clock change", () => {
    // US clocks fall back on 2026-11-01.
    const r = storeLastNDays("America/Chicago", 7, new Date("2026-11-04T18:00:00.000Z"));
    assert.deepEqual(r.dates, [
      "2026-10-29", "2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04",
    ]);
  });
});

describe("admin currency conversion", () => {
  it("stores .29 .49 .79 .99 as exact cents", () => {
    assert.equal(parseCurrencyInput("8.29"), 829);
    assert.equal(parseCurrencyInput("8.49"), 849);
    assert.equal(parseCurrencyInput("8.79"), 879);
    assert.equal(parseCurrencyInput("8.99"), 899);
  });
});
