import { test } from "node:test";
import assert from "node:assert/strict";
import { nextRuns, describe } from "../src/cron.js";

test("module exports the two functions", () => {
  assert.equal(typeof nextRuns, "function");
  assert.equal(typeof describe, "function");
});

test("weekdays at nine, starting on a Friday afternoon", () => {
  assert.deepEqual(nextRuns("0 9 * * 1-5", "2026-03-06T12:00:00Z", 2), [
    "2026-03-09T09:00:00.000Z",
    "2026-03-10T09:00:00.000Z",
  ]);
});

test("star and step every 15 minutes", () => {
  assert.deepEqual(nextRuns("*/15 * * * *", "2026-01-01T00:00:00Z", 3), [
    "2026-01-01T00:15:00.000Z",
    "2026-01-01T00:30:00.000Z",
    "2026-01-01T00:45:00.000Z",
  ]);
});

test("lists of minutes and hours", () => {
  assert.deepEqual(nextRuns("0,30 9,17 * * *", "2026-04-01T09:00:00Z", 3), [
    "2026-04-01T09:30:00.000Z",
    "2026-04-01T17:00:00.000Z",
    "2026-04-01T17:30:00.000Z",
  ]);
});

test("range with a step", () => {
  assert.deepEqual(nextRuns("0 9-17/2 * * *", "2026-04-01T00:00:00Z", 3), [
    "2026-04-01T09:00:00.000Z",
    "2026-04-01T11:00:00.000Z",
    "2026-04-01T13:00:00.000Z",
  ]);
});

test("day of month or day of week", () => {
  // 2026-03-01 is Sunday; 13th is Friday. Both DOM 1 and Friday match.
  const runs = nextRuns("0 0 1 * 5", "2026-02-28T00:00:00Z", 3);
  assert.deepEqual(runs, [
    "2026-03-01T00:00:00.000Z",
    "2026-03-06T00:00:00.000Z",
    "2026-03-13T00:00:00.000Z",
  ]);
});

test("strictly after from, not equal", () => {
  assert.deepEqual(nextRuns("0 9 * * *", "2026-05-01T09:00:00Z", 1), [
    "2026-05-02T09:00:00.000Z",
  ]);
});

test("sunday is both 0 and 7", () => {
  assert.deepEqual(nextRuns("0 12 * * 7", "2026-03-01T00:00:00Z", 1), [
    "2026-03-01T12:00:00.000Z",
  ]);
});

test("invalid line names the problem", () => {
  assert.throws(() => nextRuns("0 9 * *", "2026-01-01T00:00:00Z", 1), /5 fields/);
  assert.throws(() => nextRuns("60 9 * * *", "2026-01-01T00:00:00Z", 1), /minute/);
  assert.throws(() => describe("not a cron"), /5 fields/);
});

test("impossible day of month will not fire", () => {
  assert.throws(() => nextRuns("0 0 31 2 *", "2026-01-01T00:00:00Z", 1), /will not fire/);
});

test("leap day still fires", () => {
  assert.deepEqual(nextRuns("0 0 29 2 *", "2027-01-01T00:00:00Z", 5), [
    "2028-02-29T00:00:00.000Z",
    "2032-02-29T00:00:00.000Z",
    "2036-02-29T00:00:00.000Z",
    "2040-02-29T00:00:00.000Z",
    "2044-02-29T00:00:00.000Z",
  ]);
});

test("sparse leap-day line from 2100 finds 2104 with a full-cycle search", () => {
  assert.deepEqual(nextRuns("0 0 29 2 *", "2100-03-01T00:00:00Z", 1), [
    "2104-02-29T00:00:00.000Z",
  ]);
});

test("a line that never fires still throws after a full cycle", () => {
  assert.throws(() => nextRuns("0 0 31 2 *", "2026-01-01T00:00:00Z", 2), /will not fire/);
});

test("century year 2100 is not a leap day", () => {
  assert.deepEqual(nextRuns("0 0 29 2 *", "2096-03-01T00:00:00Z", 2), [
    "2104-02-29T00:00:00.000Z",
    "2108-02-29T00:00:00.000Z",
  ]);
});

test("a stepped day field that still contains a star is ANDed with the weekday", () => {
  // Day-of-month */2 starts at 1, so odd days. Mondays in March 2026: 9 and 23.
  assert.deepEqual(nextRuns("0 0 */2 * 1", "2026-03-01T00:00:00Z", 2), [
    "2026-03-09T00:00:00.000Z",
    "2026-03-23T00:00:00.000Z",
  ]);
});

test("a step must be plain decimal digits", () => {
  assert.throws(() => nextRuns("*/0x2 * * * *", "2026-01-01T00:00:00Z", 1), /step/);
  assert.throws(() => nextRuns("*/1e2 * * * *", "2026-01-01T00:00:00Z", 1), /step/);
  assert.throws(() => nextRuns("*/0 * * * *", "2026-01-01T00:00:00Z", 1), /step/);
});

test("a step that does not tile the minute field is listed, not called every N", () => {
  const text = describe("*/7 * * * *");
  assert.equal(text.includes("Every 7 minutes"), false);
  assert.equal(text.startsWith("At minute 0, 7, 14"), true);
});

test("month and weekday names are case insensitive", () => {
  assert.deepEqual(nextRuns("0 9 * JAN MON", "2026-01-01T00:00:00Z", 1), [
    "2026-01-05T09:00:00.000Z",
  ]);
  assert.equal(
    describe("0 9 * jan MON-fri"),
    "At 09:00 in January on Monday through Friday."
  );
});

test("describe weekdays at nine", () => {
  assert.equal(describe("0 9 * * 1-5"), "At 09:00 on Monday through Friday.");
});

test("describe every fifteen minutes", () => {
  assert.equal(describe("*/15 * * * *"), "Every 15 minutes.");
});

// Shortcuts. Expected values worked by hand from 2026-03-06 (a Friday, 12:00 UTC).
test("@daily and @hourly shortcuts", () => {
  assert.deepEqual(nextRuns("@daily", "2026-03-06T12:00:00Z", 2), [
    "2026-03-07T00:00:00.000Z",
    "2026-03-08T00:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("@HOURLY", "2026-03-06T12:00:00Z", 2), [
    "2026-03-06T13:00:00.000Z",
    "2026-03-06T14:00:00.000Z",
  ]);
});

test("@monthly, @yearly and @weekly shortcuts", () => {
  assert.deepEqual(nextRuns("@monthly", "2026-03-06T12:00:00Z", 2), [
    "2026-04-01T00:00:00.000Z",
    "2026-05-01T00:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("@annually", "2026-03-06T12:00:00Z", 1), [
    "2027-01-01T00:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("@weekly", "2026-03-06T12:00:00Z", 1), [
    "2026-03-08T00:00:00.000Z",
  ]);
});

test("an unknown @ shortcut is rejected", () => {
  assert.throws(() => nextRuns("@reboot", "2026-03-06T12:00:00Z", 1), /unknown shortcut/);
  assert.throws(() => describe("@sometimes"), /unknown shortcut/);
});

// Names: case-insensitive, ranges and lists, and Sunday as 0 or 7.
test("day names in any case, and Sunday as 7", () => {
  assert.deepEqual(nextRuns("0 9 * * sun", "2026-03-06T12:00:00Z", 1), [
    "2026-03-08T09:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("0 9 * * 7", "2026-03-06T12:00:00Z", 1), [
    "2026-03-08T09:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("0 9 * * Sun-Tue", "2026-03-06T12:00:00Z", 1), [
    "2026-03-08T09:00:00.000Z",
  ]);
  assert.equal(describe("@daily"), describe("0 0 * * *"));
  assert.equal(describe("@WEEKLY"), describe("0 0 * * 0"));
});

test("@yearly and @midnight match their five-field lines", () => {
  const from = "2026-03-06T12:00:00Z";
  assert.deepEqual(nextRuns("@yearly", from, 1), nextRuns("0 0 1 1 *", from, 1));
  assert.deepEqual(nextRuns("@midnight", from, 2), nextRuns("0 0 * * *", from, 2));
  assert.equal(describe("@yearly"), describe("0 0 1 1 *"));
  assert.equal(describe("@midnight"), describe("0 0 * * *"));
  assert.equal(describe("@MONTHLY"), describe("0 0 1 * *"));
});

test("a weekday name list is the named days only", () => {
  assert.deepEqual(nextRuns("0 9 * * MON,WED", "2026-03-06T12:00:00Z", 2), [
    "2026-03-09T09:00:00.000Z",
    "2026-03-11T09:00:00.000Z",
  ]);
  assert.equal(describe("0 9 * * MON,WED"), "At 09:00 on Monday and Wednesday.");
});

test("month names in lists and ranges, any case", () => {
  // 2026-01-01 is a Thursday, so the weekday range already matches that morning.
  assert.deepEqual(nextRuns("0 9 * JAN,jun MON-fri", "2026-01-01T00:00:00Z", 1), [
    "2026-01-01T09:00:00.000Z",
  ]);
  assert.deepEqual(nextRuns("0 0 1 Mar-Apr *", "2026-03-02T00:00:00Z", 2), [
    "2026-04-01T00:00:00.000Z",
    "2027-03-01T00:00:00.000Z",
  ]);
});
