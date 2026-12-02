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
