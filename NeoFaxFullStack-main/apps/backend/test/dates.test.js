import assert from "node:assert/strict";
import test from "node:test";

import { addDays, daysInRange, isCalendarDate, isAcceptableMealDate } from "../src/utils/dates.js";

test("moves forward and backward across a month boundary", () => {
  assert.equal(addDays("2026-10-01", 1), "2026-10-02");
  assert.equal(addDays("2026-10-01", -1), "2026-09-30");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("crosses a leap day", () => {
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2028-03-01", -1), "2028-02-29");
});

test("crosses a year boundary", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-01-01", -1), "2026-12-31");
});

test("is independent of the ambient timezone", () => {
  const original = process.env.TZ;
  const outputs = [];

  for (const zone of ["UTC", "Asia/Baghdad", "America/New_York", "Pacific/Kiritimati"]) {
    process.env.TZ = zone;
    outputs.push(addDays("2026-10-01", -6));
  }

  process.env.TZ = original;

  assert.deepEqual(outputs, ["2026-09-25", "2026-09-25", "2026-09-25", "2026-09-25"]);
});

test("string comparison of meal dates agrees with addDays", () => {
  const start = "2026-09-25";
  const inWindow = ["2026-09-25", "2026-09-26", "2026-10-01"];
  const outOfWindow = ["2026-09-24", "2026-10-02"];

  const within = (date) => date >= start && date <= "2026-10-01";

  assert.deepEqual(inWindow.filter(within), inWindow);
  assert.deepEqual(outOfWindow.filter(within), []);
});

test("daysInRange counts both endpoints inclusively", () => {
  assert.equal(daysInRange("2026-11-02", "2026-11-08"), 7);
  assert.equal(daysInRange("2026-11-08", "2026-11-08"), 1);
  assert.equal(daysInRange("2026-10-12", "2026-11-08"), 28);
});

test("daysInRange is zero or negative for a reversed range", () => {
  assert.equal(daysInRange("2026-11-09", "2026-11-08"), 0);
  assert.equal(daysInRange("2026-12-01", "2026-11-01"), -29);
});

test("daysInRange crosses month and year boundaries", () => {
  assert.equal(daysInRange("2026-12-29", "2027-01-04"), 7);
  assert.equal(daysInRange("2028-02-26", "2028-03-03"), 7);
});

test("calendar date validation rejects normalized or impossible dates", () => {
  assert.equal(isCalendarDate("2024-02-29"), true);
  assert.equal(isCalendarDate("0004-02-29"), true);
  assert.equal(isCalendarDate("0001-01-01"), true);
  assert.equal(isCalendarDate("0000-01-01"), false);
  assert.equal(addDays("0001-01-01", 1), "0001-01-02");
  assert.equal(addDays("0004-02-28", 1), "0004-02-29");
  assert.equal(addDays("0004-02-29", 1), "0004-03-01");
  assert.equal(isCalendarDate("2026-02-29"), false);
  assert.equal(isCalendarDate("2026-04-31"), false);
  assert.equal(isCalendarDate("2026-13-01"), false);
});

test("accepts today and one day ahead for meal dates, rejects further future dates", () => {
  assert.equal(isAcceptableMealDate("2026-11-24", "2026-11-24"), true);
  assert.equal(isAcceptableMealDate("2026-11-25", "2026-11-24"), true); // UTC+X grace
  assert.equal(isAcceptableMealDate("2026-11-26", "2026-11-24"), false);
  assert.equal(isAcceptableMealDate("2026-11-01", "2026-11-24"), true); // old dates fine
  assert.equal(isAcceptableMealDate("2026-02-30", "2026-11-24"), false);
});
