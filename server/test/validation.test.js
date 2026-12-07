const test = require("node:test");
const assert = require("node:assert/strict");
const { validateReading, isValidDate, SLOTS } = require("../src/validation");
const { getReportRanges } = require("../src/reporting");

test("reading validation accepts valid data and reports required/value errors", () => {
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(validateReading({ date: today, slot: SLOTS[0], value: "100" }), null);
  assert.equal(validateReading({ date: today, slot: SLOTS[0], value: "" }), "Please enter a glucose value.");
  assert.equal(validateReading({ date: today, slot: SLOTS[0], value: 39 }), "Value must be between 40 and 600 mg/dl.");
  assert.equal(validateReading({ date: today, slot: SLOTS[0], value: 600.5 }), "Value must be between 40 and 600 mg/dl.");
});

test("date validation rejects impossible dates and future dates", () => {
  assert.equal(isValidDate("2026-02-30"), false);
  assert.equal(validateReading({
    date: "2026-10-15",
    slot: "Afternoon snack",
    value: 100,
  }), "Please choose a valid time slot.");
  const future = new Date();
  future.setUTCDate(future.getUTCDate() + 1);
  const futureDate = future.toISOString().slice(0, 10);
  assert.equal(validateReading({ date: futureDate, slot: SLOTS[0], value: 100 }), "Date cannot be in the future.");
});

test("daily range uses the selected date while month-to-date uses today", () => {
  assert.deepEqual(getReportRanges("2026-10-15", "2026-10-20"), {
    daily: { start: "2026-10-15", end: "2026-10-15" },
    monthToDate: { start: "2026-10-01", end: "2026-10-20" },
    monthly: { start: "2026-09-01", end: "2026-09-30" },
  });
});

test("month-to-date stays in the current month regardless of selected report date", () => {
  assert.deepEqual(getReportRanges("2026-11-15", "2026-12-07"), {
    daily: { start: "2026-11-15", end: "2026-11-15" },
    monthToDate: { start: "2026-12-01", end: "2026-12-07" },
    monthly: { start: "2026-11-01", end: "2026-11-30" },
  });
});

test("previous month crosses the year boundary using UTC calendar dates", () => {
  assert.deepEqual(getReportRanges("2026-01-07", "2026-01-07").monthly, {
    start: "2025-12-01",
    end: "2025-12-31",
  });
});
