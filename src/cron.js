// Cron logic for the page. Not written yet.

/**
 * The next times a cron line fires, strictly after `from`, in UTC.
 * @param {string} expression  a five-field cron line, e.g. "0 9 * * 1-5"
 * @param {string} from        an ISO date-time, e.g. "2026-03-06T12:00:00Z"
 * @param {number} count       how many run times to return
 * @returns {string[]}         ISO strings, e.g. "2026-03-09T09:00:00.000Z"
 */
export function nextRuns(expression, from, count) {
  throw new Error("not implemented yet");
}

/**
 * A plain-English sentence for a cron line, e.g. "At 09:00 on Monday through Friday".
 * @param {string} expression
 * @returns {string}
 */
export function describe(expression) {
  throw new Error("not implemented yet");
}
