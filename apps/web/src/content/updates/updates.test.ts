// Change 002 (TR-018): every month file is imported, named by its month, unique and well-formed.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { ALL_UPDATES, LATEST_UPDATE_MONTH, SHOWN_UPDATES } from "./index";
import { isUpdateNew } from "../../lib/updates-seen";

const dir = path.dirname(fileURLToPath(import.meta.url));
const MONTH_FILE = /^(\d{4}-\d{2})\.ts$/;

describe("monthly update files", () => {
  const files = fs.readdirSync(dir).filter((f) => MONTH_FILE.test(f));
  const index = fs.readFileSync(path.join(dir, "index.ts"), "utf8");

  it("has at least one month", () => {
    assert.ok(files.length > 0);
  });

  it("imports every month file in index.ts", () => {
    for (const f of files) {
      const name = f.replace(/\.ts$/, "");
      assert.ok(index.includes(`from "./${name}"`), `${f} is not imported in index.ts`);
    }
  });

  it("names each file after its month, with no month twice", () => {
    const months = ALL_UPDATES.map((m) => m.month);
    assert.equal(new Set(months).size, months.length, "two files claim the same month");
    for (const m of months) assert.ok(files.includes(`${m}.ts`), `month ${m} has no file of that name`);
    assert.equal(ALL_UPDATES.length, files.length);
  });

  it("orders months newest first", () => {
    const months = ALL_UPDATES.map((m) => m.month);
    assert.deepEqual(months, [...months].sort().reverse());
    assert.equal(LATEST_UPDATE_MONTH, SHOWN_UPDATES[0]?.month ?? null);
  });

  it("gives every entry a title, text, a known tag and area", () => {
    for (const m of ALL_UPDATES) {
      assert.match(m.month, /^\d{4}-(0[1-9]|1[0-2])$/);
      for (const e of m.entries) {
        assert.ok(e.title.trim().length > 0, `${m.month}: empty title`);
        assert.ok(e.text.trim().length > 0, `${m.month}: "${e.title}" has no text`);
        assert.ok(["New", "Improved", "Fixed"].includes(e.tag), `${m.month}: "${e.title}" bad tag`);
        assert.ok(["Back office", "Website"].includes(e.area), `${m.month}: "${e.title}" bad area`);
      }
    }
  });
});

describe("isUpdateNew", () => {
  it("is false with no notes", () => {
    assert.equal(isUpdateNew(null, null), false);
    assert.equal(isUpdateNew(null, "2026-12"), false);
  });
  it("is true for an admin who never opened Updates", () => {
    assert.equal(isUpdateNew("2026-12", null), true);
    assert.equal(isUpdateNew("2026-12", undefined), true);
  });
  it("is false once the newest month is seen, and true again for a later month", () => {
    assert.equal(isUpdateNew("2026-12", "2026-12"), false);
    assert.equal(isUpdateNew("2027-01", "2026-12"), true);
    assert.equal(isUpdateNew("2026-12", "2027-01"), false);
  });
});
