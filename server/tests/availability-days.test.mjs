import { test } from "node:test";
import assert from "node:assert/strict";
import { availabilityDayRows, weeklyDaysFromRows, WEEK } from "../services/availability.js";

test("normalizes all weekly hours into one row per weekday", () => {
  const days = Object.fromEntries(WEEK.map((weekday) => [weekday, {
    on: weekday === "Monday",
    start: "09:00",
    end: "17:00",
    breakStart: weekday === "Monday" ? "12:00" : "",
    breakEnd: weekday === "Monday" ? "13:00" : "",
  }]));

  const rows = availabilityDayRows(days);
  assert.equal(rows.length, 7);
  assert.equal(rows[0].weekday, "Monday");
  assert.equal(rows[0].isOpen, 1);
  assert.equal(rows[0].breakStart, "12:00");
  assert.equal(rows[1].isOpen, 0);
  assert.equal(rows[1].breakStart, null);
});

test("maps normalized MySQL TIME values back to the existing API shape", () => {
  const days = weeklyDaysFromRows([
    { weekday: "Monday", is_open: 1, start_time: "09:00:00", end_time: "17:00:00", break_start: "12:00:00", break_end: "13:00:00" },
    { weekday: "Tuesday", is_open: 0, start_time: null, end_time: null, break_start: null, break_end: null },
  ]);

  assert.deepEqual(days.Monday, { on: true, start: "09:00", end: "17:00", breakStart: "12:00", breakEnd: "13:00" });
  assert.deepEqual(days.Tuesday, { on: false, start: "09:00", end: "14:00", breakStart: "", breakEnd: "" });
});
