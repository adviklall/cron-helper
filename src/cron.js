// Five-field crontab(5) schedule: next fire times and a plain-English sentence.
// Fields: minute hour day-of-month month day-of-week.
// When both day-of-month and day-of-week are restricted, a day matches if either matches (OR).

const FIELD_SPEC = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12 },
  { name: "day of week", min: 0, max: 7 },
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export class CronError extends Error {
  constructor(message) {
    super(message);
    this.name = "CronError";
  }
}

const MONTH_NAMES = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const DOW_NAMES = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function tokenNumber(token, spec) {
  const lower = token.toLowerCase();
  if (spec.name === "month" && Object.prototype.hasOwnProperty.call(MONTH_NAMES, lower)) return MONTH_NAMES[lower];
  if (spec.name === "day of week" && Object.prototype.hasOwnProperty.call(DOW_NAMES, lower)) return DOW_NAMES[lower];
  if (!/^\d+$/.test(token)) throw new CronError(`${spec.name} has a bad value '${token}'`);
  return Number(token);
}

function parseField(raw, spec) {
  const text = String(raw).trim();
  if (!text) throw new CronError(`${spec.name} field is empty`);
  const allowed = new Set();
  for (const part of text.split(",")) {
    if (!part) throw new CronError(`${spec.name} has an empty list item`);
    const stepSplit = part.split("/");
    if (stepSplit.length > 2) throw new CronError(`${spec.name} has a bad step`);
    const base = stepSplit[0];
    let step = 1;
    if (stepSplit.length === 2) {
      if (!/^\d+$/.test(stepSplit[1])) {
        throw new CronError(`${spec.name} step must be a positive integer`);
      }
      step = Number(stepSplit[1]);
      if (step < 1) throw new CronError(`${spec.name} step must be a positive integer`);
    }
    let start;
    let end;
    if (base === "*") {
      start = spec.min;
      end = spec.max === 7 ? 6 : spec.max;
    } else if (base.includes("-")) {
      const [a, b, extra] = base.split("-");
      if (extra !== undefined || a === "" || b === "") {
        throw new CronError(`${spec.name} has a bad range`);
      }
      start = tokenNumber(a, spec);
      end = tokenNumber(b, spec);
    } else {
      start = tokenNumber(base, spec);
      end = start;
      if (stepSplit.length === 2) {
        end = spec.max === 7 ? 6 : spec.max;
      }
    }
    const hi = spec.max === 7 ? 7 : spec.max;
    if (start < spec.min || end > hi || start > end) {
      throw new CronError(`${spec.name} value is out of range`);
    }
    for (let v = start; v <= end; v += step) {
      allowed.add(spec.max === 7 && v === 7 ? 0 : v);
    }
  }
  if (spec.name === "day of week" && allowed.has(7)) {
    allowed.delete(7);
    allowed.add(0);
  }
  return allowed;
}

// Named shortcuts (case-insensitive) expand to their five-field equivalent.
const SHORTCUTS = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

export function parse(expression) {
  if (typeof expression !== "string") throw new CronError("cron line must be text");
  const trimmed = expression.trim();
  if (trimmed.startsWith("@")) {
    const key = trimmed.toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(SHORTCUTS, key)) {
      throw new CronError(`unknown shortcut '${trimmed}'`);
    }
    return parse(SHORTCUTS[key]);
  }
  const fields = trimmed.split(/\s+/);
  if (fields.length !== 5) {
    throw new CronError(`expected 5 fields, got ${fields.length}`);
  }
  const sets = FIELD_SPEC.map((spec, i) => parseField(fields[i], spec));
  return {
    minute: sets[0],
    hour: sets[1],
    dom: sets[2],
    month: sets[3],
    dow: sets[4],
    raw: fields,
    domRestricted: !fields[2].includes("*"),
    dowRestricted: !fields[4].includes("*"),
  };
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function matchesDay(cron, year, month, day) {
  const dim = daysInMonth(year, month);
  const domOk = day <= dim && cron.dom.has(day);
  const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const dowOk = cron.dow.has(dow);
  // Both day fields restricted (neither text contains "*"): either may match.
  // Otherwise both must match. A "*" still fills the set, so "*/2" stays a filter.
  if (cron.domRestricted && cron.dowRestricted) return domOk || dowOk;
  return domOk && dowOk;
}

export function nextRuns(expression, from, count = 5) {
  const cron = parse(expression);
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1) throw new CronError("count must be a positive integer");
  const start = new Date(from);
  if (Number.isNaN(start.getTime())) throw new CronError("from is not a valid date");
  const out = [];
  let y = start.getUTCFullYear();
  let mo = start.getUTCMonth() + 1;
  let d = start.getUTCDate();
  let h = start.getUTCHours();
  let mi = start.getUTCMinutes();
  // The Gregorian calendar repeats every 400 years (146097 days), so a real
  // match is never further away than that. A shorter window misses rare days,
  // such as 29 February on a Monday, which can be 27 years apart.
  const guard = start.getTime() + 1000 * 60 * 60 * 24 * 146097;
  let cursor = Date.UTC(y, mo - 1, d, h, mi, 0, 0);
  if (start.getTime() >= cursor) {
    cursor += 60 * 1000;
  }
  let t = new Date(cursor);
  y = t.getUTCFullYear();
  mo = t.getUTCMonth() + 1;
  d = t.getUTCDate();
  h = t.getUTCHours();
  mi = t.getUTCMinutes();

  while (out.length < n) {
    if (Date.UTC(y, mo - 1, d, h, mi) > guard) {
      throw new CronError("this cron line will not fire");
    }
    if (!cron.month.has(mo) || !matchesDay(cron, y, mo, d)) {
      const next = new Date(Date.UTC(y, mo - 1, d) + 24 * 60 * 60 * 1000);
      y = next.getUTCFullYear();
      mo = next.getUTCMonth() + 1;
      d = next.getUTCDate();
      h = 0;
      mi = 0;
      continue;
    }
    if (!cron.hour.has(h)) {
      h += 1;
      mi = 0;
      if (h > 23) {
        const next = new Date(Date.UTC(y, mo - 1, d) + 24 * 60 * 60 * 1000);
        y = next.getUTCFullYear();
        mo = next.getUTCMonth() + 1;
        d = next.getUTCDate();
        h = 0;
      }
      continue;
    }
    if (!cron.minute.has(mi)) {
      mi += 1;
      if (mi > 59) {
        mi = 0;
        h += 1;
        if (h > 23) {
          const next = new Date(Date.UTC(y, mo - 1, d) + 24 * 60 * 60 * 1000);
          y = next.getUTCFullYear();
          mo = next.getUTCMonth() + 1;
          d = next.getUTCDate();
          h = 0;
        }
      }
      continue;
    }
    out.push(new Date(Date.UTC(y, mo - 1, d, h, mi, 0, 0)).toISOString());
    mi += 1;
    if (mi > 59) {
      mi = 0;
      h += 1;
      if (h > 23) {
        const next = new Date(Date.UTC(y, mo - 1, d) + 24 * 60 * 60 * 1000);
        y = next.getUTCFullYear();
        mo = next.getUTCMonth() + 1;
        d = next.getUTCDate();
        h = 0;
      }
    }
  }
  return out;
}

function listPhrase(values, labelOf) {
  const sorted = [...values].sort((a, b) => a - b);
  const names = sorted.map(labelOf);
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function isEvery(set, min, max) {
  if (set.size !== max - min + 1) return false;
  for (let i = min; i <= max; i++) if (!set.has(i)) return false;
  return true;
}

function stepOf(set, min, max) {
  if (!set.has(min)) return null;
  const sorted = [...set].sort((a, b) => a - b);
  if (sorted[0] !== min) return null;
  const step = sorted.length > 1 ? sorted[1] - sorted[0] : null;
  if (!step || step < 2) return null;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i] !== min + i * step) return null;
  }
  const last = min + (sorted.length - 1) * step;
  if (last + step <= max) return null;
  // Only call it "every N" when N tiles the field, so */7 is a list not a step.
  if ((max - min + 1) % step !== 0) return null;
  return step;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

export function describe(expression) {
  const cron = parse(expression);
  let time;
  const everyMinute = isEvery(cron.minute, 0, 59);
  const everyHour = isEvery(cron.hour, 0, 23);
  if (everyMinute && everyHour) time = "Every minute";
  else if (everyMinute && cron.hour.size === 1) time = `Every minute during hour ${[...cron.hour][0]}`;
  else if (everyMinute) time = `Every minute during hours ${listPhrase(cron.hour, String)}`;
  else if (cron.minute.size === 1 && cron.hour.size === 1) {
    time = `At ${pad([...cron.hour][0])}:${pad([...cron.minute][0])}`;
  } else if (cron.hour.size === 1) {
    const step = stepOf(cron.minute, 0, 59);
    if (step) time = `Every ${step} minutes during hour ${[...cron.hour][0]}`;
    else time = `At minute ${listPhrase(cron.minute, String)} past hour ${[...cron.hour][0]}`;
  } else if (everyHour) {
    const step = stepOf(cron.minute, 0, 59);
    if (step) time = `Every ${step} minutes`;
    else time = `At minute ${listPhrase(cron.minute, String)} of every hour`;
  } else {
    time = `At minute ${listPhrase(cron.minute, String)} past hour ${listPhrase(cron.hour, String)}`;
  }

  const bits = [time];
  if (!isEvery(cron.month, 1, 12)) {
    bits.push(`in ${listPhrase(cron.month, (m) => MONTHS[m - 1])}`);
  }
  if (cron.domRestricted && cron.dowRestricted) {
    bits.push(`on day ${listPhrase(cron.dom, String)} of the month or on ${listPhrase(cron.dow, (d) => WEEKDAYS[d])}`);
  } else if (cron.domRestricted) {
    bits.push(`on day ${listPhrase(cron.dom, String)} of the month`);
  } else if (cron.dowRestricted) {
    const days = [...cron.dow].sort((a, b) => a - b);
    const runs = [];
    let start = days[0];
    let prev = days[0];
    for (let i = 1; i <= days.length; i++) {
      if (i < days.length && days[i] === prev + 1) {
        prev = days[i];
      } else {
        runs.push(start === prev ? WEEKDAYS[start] : `${WEEKDAYS[start]} through ${WEEKDAYS[prev]}`);
        if (i < days.length) {
          start = days[i];
          prev = days[i];
        }
      }
    }
    bits.push(`on ${runs.join(" and ")}`);
  }
  return bits.join(" ") + ".";
}
