// Harbor 3 — repeat rules (the RFC 5545 RRULE subset families actually use), pure and
// date-only: the expander works on local calendar days, so times and DST are applied
// afterwards in the event's zone (lib/calendar/expand.ts). Shared by the wall, the phone,
// the server jobs and scripts/check-calendar.mjs.
//
// Supported: FREQ=DAILY|WEEKLY|MONTHLY|YEARLY · INTERVAL · BYDAY (with ordinals like 2TU, -1FR
// for monthly/yearly) · BYMONTHDAY (incl. negatives) · BYMONTH · BYSETPOS · COUNT · UNTIL · WKST.
// Semantics follow RFC 5545 as the reference libraries read it (ical.js, dateutil, Google): the
// start date is an occurrence only when the rule produces it (RFC 5545 leaves an off-rule start
// "undefined"; Harbor's editor always starts a series on a matching day); COUNT counts real
// occurrences; UNTIL is inclusive; impossible dates (Feb 30) are skipped, never moved.
// scripts/check-calendar.mjs cross-checks hundreds of random rules against ical.js.

export type Freq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
export type ByDay = { wd: number; n?: number }; // wd 0=SU..6=SA; n = ordinal (1..5, -1..-5)
export type RRule = {
  freq: Freq;
  interval: number;
  byDay?: ByDay[];
  byMonthDay?: number[];
  byMonth?: number[];
  bySetPos?: number[];
  count?: number;
  /** "YYYY-MM-DD" for a date-only UNTIL, or the exact UTC instant (ms) for a timed one. */
  until?: { date: string } | { ms: number };
  wkst: number;
};

export const WEEKDAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"] as const;

// ── Civil-day arithmetic (no zones: a "day number" is days since 1970-01-01) ──
export function dayNum(y: number, m: number, d: number): number {
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}
export function dayNumOfKey(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return dayNum(y, m, d);
}
export function civil(n: number): { y: number; m: number; d: number } {
  const dt = new Date(n * 86_400_000);
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
export function keyOfDay(n: number): string {
  const c = civil(n);
  return `${c.y}-${String(c.m).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`;
}
/** 0=Sunday … 6=Saturday (1970-01-01 was a Thursday). */
export function weekdayOf(n: number): number {
  return (((n + 4) % 7) + 7) % 7;
}
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

// ── Parse / format ───────────────────────────────────────────────────────────
function ints(v: string, lo: number, hi: number, allowNeg: boolean): number[] | null {
  const out: number[] = [];
  for (const part of v.split(",")) {
    if (!/^[+-]?\d+$/.test(part.trim())) return null;
    const n = Number(part);
    if (n === 0 || Math.abs(n) > hi || (!allowNeg && n < lo)) return null;
    out.push(n);
  }
  return out.length ? out : null;
}

/** Parse an RRULE ("FREQ=WEEKLY;BYDAY=MO,WE" or with an "RRULE:" prefix). Null = unusable. */
export function parseRRule(text: string | null | undefined): RRule | null {
  if (!text) return null;
  const body = text.trim().replace(/^RRULE:/i, "");
  if (!body) return null;
  const kv = new Map<string, string>();
  for (const seg of body.split(";")) {
    const i = seg.indexOf("=");
    if (i > 0) kv.set(seg.slice(0, i).trim().toUpperCase(), seg.slice(i + 1).trim().toUpperCase());
  }
  const freq = kv.get("FREQ");
  if (freq !== "DAILY" && freq !== "WEEKLY" && freq !== "MONTHLY" && freq !== "YEARLY") return null;
  const rule: RRule = { freq, interval: 1, wkst: 1 };
  const interval = Number(kv.get("INTERVAL") ?? "1");
  rule.interval = Number.isInteger(interval) && interval > 0 && interval <= 1000 ? interval : 1;
  const wkst = WEEKDAY_CODES.indexOf((kv.get("WKST") ?? "MO") as (typeof WEEKDAY_CODES)[number]);
  rule.wkst = wkst >= 0 ? wkst : 1;
  if (kv.has("BYDAY")) {
    const days: ByDay[] = [];
    for (const raw of kv.get("BYDAY")!.split(",")) {
      const m = /^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)$/.exec(raw.trim());
      if (!m) return null;
      const wd = WEEKDAY_CODES.indexOf(m[2] as (typeof WEEKDAY_CODES)[number]);
      const n = m[1] ? Number(m[1]) : undefined;
      if (n !== undefined && (n === 0 || Math.abs(n) > 53)) return null;
      days.push(n === undefined ? { wd } : { wd, n });
    }
    rule.byDay = days;
  }
  if (kv.has("BYMONTHDAY")) {
    const v = ints(kv.get("BYMONTHDAY")!, 1, 31, true);
    if (!v) return null;
    rule.byMonthDay = v;
  }
  if (kv.has("BYMONTH")) {
    const v = ints(kv.get("BYMONTH")!, 1, 12, false);
    if (!v) return null;
    rule.byMonth = v;
  }
  if (kv.has("BYSETPOS")) {
    const v = ints(kv.get("BYSETPOS")!, 1, 366, true);
    if (!v) return null;
    rule.bySetPos = v;
  }
  if (kv.has("COUNT")) {
    const c = Number(kv.get("COUNT"));
    if (Number.isInteger(c) && c > 0) rule.count = Math.min(c, 5000);
  }
  if (kv.has("UNTIL")) {
    const u = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(kv.get("UNTIL")!);
    if (u) {
      if (u[4] === undefined) rule.until = { date: `${u[1]}-${u[2]}-${u[3]}` };
      // A floating (no Z) UNTIL is treated as UTC — close enough for an end-of-series bound.
      else rule.until = { ms: Date.UTC(+u[1], +u[2] - 1, +u[3], +u[4], +u[5], +u[6]) };
    }
  }
  return rule;
}

/** Serialize back to RRULE text (no prefix), in a stable order. */
export function formatRRule(r: RRule): string {
  const parts = [`FREQ=${r.freq}`];
  if (r.interval > 1) parts.push(`INTERVAL=${r.interval}`);
  if (r.byMonth?.length) parts.push(`BYMONTH=${r.byMonth.join(",")}`);
  if (r.byMonthDay?.length) parts.push(`BYMONTHDAY=${r.byMonthDay.join(",")}`);
  if (r.byDay?.length) parts.push(`BYDAY=${r.byDay.map((d) => `${d.n ?? ""}${WEEKDAY_CODES[d.wd]}`).join(",")}`);
  if (r.bySetPos?.length) parts.push(`BYSETPOS=${r.bySetPos.join(",")}`);
  if (r.count) parts.push(`COUNT=${r.count}`);
  if (r.until) {
    if ("date" in r.until) parts.push(`UNTIL=${r.until.date.replace(/-/g, "")}`);
    else {
      const d = new Date(r.until.ms);
      const p = (n: number) => String(n).padStart(2, "0");
      parts.push(
        `UNTIL=${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`,
      );
    }
  }
  if (r.wkst !== 1 && r.freq === "WEEKLY" && r.interval > 1) parts.push(`WKST=${WEEKDAY_CODES[r.wkst]}`);
  return parts.join(";");
}

/** The words the first wall understood → a rule ("weekly:0,2" = Sun + Tue). */
export function legacyToRRule(legacy: string | null | undefined): RRule | null {
  const s = (legacy ?? "").trim().toLowerCase();
  if (!s) return null;
  if (s === "daily") return { freq: "DAILY", interval: 1, wkst: 1 };
  if (s === "weekdays") return { freq: "WEEKLY", interval: 1, wkst: 1, byDay: [1, 2, 3, 4, 5].map((wd) => ({ wd })) };
  if (s === "weekly") return { freq: "WEEKLY", interval: 1, wkst: 1 };
  if (s === "monthly") return { freq: "MONTHLY", interval: 1, wkst: 1 };
  if (s === "yearly") return { freq: "YEARLY", interval: 1, wkst: 1 };
  if (s.startsWith("weekly:")) {
    const days = s
      .slice(7)
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
    if (days.length) return { freq: "WEEKLY", interval: 1, wkst: 1, byDay: [...new Set(days)].sort().map((wd) => ({ wd })) };
  }
  return null;
}

// ── Expansion ────────────────────────────────────────────────────────────────
/** Nth weekday (n>0) or nth-from-last (n<0) of a month → day of month, or null. */
function nthWeekdayOfMonth(y: number, m: number, wd: number, n: number): number | null {
  const dim = daysInMonth(y, m);
  if (n > 0) {
    const first = weekdayOf(dayNum(y, m, 1));
    const d = 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
    return d <= dim ? d : null;
  }
  const last = weekdayOf(dayNum(y, m, dim));
  const d = dim - ((last - wd + 7) % 7) + (n + 1) * 7;
  return d >= 1 ? d : null;
}

function applySetPos(sorted: number[], setPos: number[] | undefined): number[] {
  if (!setPos?.length) return sorted;
  const out: number[] = [];
  for (const p of setPos) {
    const v = p > 0 ? sorted[p - 1] : sorted[sorted.length + p];
    if (v !== undefined && !out.includes(v)) out.push(v);
  }
  return out.sort((a, b) => a - b);
}

/** The days of one month matching BYMONTHDAY / BYDAY (unordered set, sorted). */
function monthDays(y: number, m: number, rule: RRule, defaultDom: number): number[] {
  const dim = daysInMonth(y, m);
  let doms: number[] | null = null;
  if (rule.byMonthDay?.length) {
    doms = rule.byMonthDay.map((d) => (d > 0 ? d : dim + d + 1)).filter((d) => d >= 1 && d <= dim);
  }
  let byDayDoms: number[] | null = null;
  if (rule.byDay?.length) {
    byDayDoms = [];
    for (const bd of rule.byDay) {
      if (bd.n !== undefined) {
        const d = nthWeekdayOfMonth(y, m, bd.wd, bd.n);
        if (d) byDayDoms.push(d);
      } else {
        const first = weekdayOf(dayNum(y, m, 1));
        for (let d = 1 + ((bd.wd - first + 7) % 7); d <= dim; d += 7) byDayDoms.push(d);
      }
    }
  }
  let days: number[];
  if (doms && byDayDoms) days = doms.filter((d) => byDayDoms!.includes(d));
  else if (doms) days = doms;
  else if (byDayDoms) days = byDayDoms;
  else days = defaultDom <= dim ? [defaultDom] : [];
  return [...new Set(days)].sort((a, b) => a - b).map((d) => dayNum(y, m, d));
}

export type ExpandOpts = {
  /** Inclusive range of day numbers to return. */
  from: number;
  to: number;
  /** The last day (number) allowed by UNTIL, computed by the caller in the event's zone. */
  untilDay?: number | null;
  /** Hard cap on generated candidates (safety for odd rules). */
  maxCandidates?: number;
};

/** Occurrence days of a series that starts on `start` (always its first occurrence). */
export function expandDays(rule: RRule, start: number, opts: ExpandOpts): number[] {
  const out: number[] = [];
  const cap = opts.maxCandidates ?? 20_000;
  const limit = Math.min(opts.to, opts.untilDay ?? Number.POSITIVE_INFINITY);
  if (start > limit) return out;
  const count = rule.count ?? Number.POSITIVE_INFINITY;
  let produced = 0; // occurrences so far (for COUNT)
  let candidates = 0;

  const accept = (d: number): boolean => {
    // true = keep going
    if (d < start) return true;
    if (d > limit || produced >= count) return false;
    produced++;
    if (d >= opts.from) out.push(d);
    return true;
  };

  const sc = civil(start);
  const inMonths = (m: number) => !rule.byMonth?.length || rule.byMonth.includes(m);
  const emit = accept;

  const canSkip = rule.count === undefined; // without COUNT we may jump straight to the range

  if (rule.freq === "DAILY") {
    let k = 0;
    if (canSkip && opts.from > start) k = Math.floor((opts.from - start) / rule.interval);
    for (; ; k++) {
      const d = start + k * rule.interval;
      if (d > limit || ++candidates > cap) break;
      const c = civil(d);
      if (!inMonths(c.m)) continue;
      if (rule.byMonthDay?.length) {
        const dim = daysInMonth(c.y, c.m);
        if (!rule.byMonthDay.some((x) => (x > 0 ? x : dim + x + 1) === c.d)) continue;
      }
      if (rule.byDay?.length && !rule.byDay.some((b) => b.wd === weekdayOf(d))) continue;
      if (!emit(d)) break;
    }
  } else if (rule.freq === "WEEKLY") {
    const weekStart0 = start - ((weekdayOf(start) - rule.wkst + 7) % 7);
    const wds = rule.byDay?.length ? [...new Set(rule.byDay.map((b) => b.wd))] : [weekdayOf(start)];
    const offsets = wds.map((wd) => (wd - rule.wkst + 7) % 7).sort((a, b) => a - b);
    let k = 0;
    if (canSkip && opts.from > weekStart0 + 7) k = Math.max(0, Math.floor((opts.from - weekStart0) / (7 * rule.interval)) - 1);
    outer: for (; ; k++) {
      const ws = weekStart0 + k * 7 * rule.interval;
      if (ws > limit) break;
      for (const off of offsets) {
        const d = ws + off;
        if (++candidates > cap) break outer;
        if (!inMonths(civil(d).m)) continue;
        if (!emit(d)) break outer;
      }
    }
  } else if (rule.freq === "MONTHLY") {
    for (let k = 0; ; k++) {
      const mi = sc.m - 1 + k * rule.interval;
      const y = sc.y + Math.floor(mi / 12);
      const m = (mi % 12) + 1;
      if (dayNum(y, m, 1) > limit || ++candidates > cap) break;
      if (!inMonths(m)) continue;
      const days = applySetPos(monthDays(y, m, rule, sc.d), rule.bySetPos);
      let stop = false;
      for (const d of days) {
        if (!emit(d)) {
          stop = true;
          break;
        }
      }
      if (stop) break;
    }
  } else {
    // YEARLY
    const months = rule.byMonth?.length ? [...rule.byMonth].sort((a, b) => a - b) : [sc.m];
    for (let k = 0; ; k++) {
      const y = sc.y + k * rule.interval;
      if (dayNum(y, 1, 1) > limit || ++candidates > cap) break;
      let days: number[] = [];
      for (const m of months) {
        // Without BYMONTHDAY/BYDAY a yearly rule repeats the start's day of month.
        days.push(...monthDays(y, m, rule, sc.d));
      }
      days = applySetPos([...new Set(days)].sort((a, b) => a - b), rule.bySetPos);
      let stop = false;
      for (const d of days) {
        if (!emit(d)) {
          stop = true;
          break;
        }
      }
      if (stop) break;
    }
  }
  return out;
}

// ── Human words ──────────────────────────────────────────────────────────────
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ORD = (n: number) => (n === -1 ? "last" : n === -2 ? "second-to-last" : ["", "first", "second", "third", "fourth", "fifth"][n] ?? `${n}th`);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dom = (d: number) => {
  if (d < 0) return d === -1 ? "the last day" : `${-d} days before the end`;
  const s = d % 10 === 1 && d !== 11 ? "st" : d % 10 === 2 && d !== 12 ? "nd" : d % 10 === 3 && d !== 13 ? "rd" : "th";
  return `the ${d}${s}`;
};

/** "Every other week on Mon, Wed until Jun 1" — the repeat in plain words. */
export function describeRRule(r: RRule, startKey?: string): string {
  const every = (unit: string) => (r.interval === 1 ? `Every ${unit}` : r.interval === 2 ? `Every other ${unit}` : `Every ${r.interval} ${unit}s`);
  let s: string;
  const days = r.byDay ?? [];
  if (r.freq === "DAILY") s = r.interval === 1 ? "Every day" : every("day");
  else if (r.freq === "WEEKLY") {
    const plain = days.filter((d) => d.n === undefined).map((d) => d.wd);
    if (plain.length === 5 && [1, 2, 3, 4, 5].every((d) => plain.includes(d)) && r.interval === 1) s = "Every weekday";
    else if (plain.length === 2 && plain.includes(0) && plain.includes(6) && r.interval === 1) s = "Every weekend";
    else if (plain.length) s = `${every("week")} on ${plain.sort().map((d) => SHORT_DAYS[d]).join(", ")}`;
    else s = startKey ? `${every("week")} on ${DAY_NAMES[weekdayOf(dayNumOfKey(startKey))]}` : every("week");
  } else if (r.freq === "MONTHLY") {
    const ord = days.find((d) => d.n !== undefined);
    if (ord) s = `${every("month")} on the ${ORD(ord.n!)} ${DAY_NAMES[ord.wd]}`;
    else if (days.length && r.bySetPos?.length) s = `${every("month")} on the ${ORD(r.bySetPos[0])} ${days.length === 5 ? "weekday" : DAY_NAMES[days[0].wd]}`;
    else if (r.byMonthDay?.length) s = `${every("month")} on ${dom(r.byMonthDay[0])}`;
    else s = startKey ? `${every("month")} on ${dom(civil(dayNumOfKey(startKey)).d)}` : every("month");
  } else {
    const m = r.byMonth?.[0] ?? (startKey ? civil(dayNumOfKey(startKey)).m : null);
    const ord = days.find((d) => d.n !== undefined);
    if (ord && m) s = `${every("year")} on the ${ORD(ord.n!)} ${DAY_NAMES[ord.wd]} of ${MONTHS[m - 1]}`;
    else if (m) {
      const d = r.byMonthDay?.[0] ?? (startKey ? civil(dayNumOfKey(startKey)).d : null);
      s = `${every("year")} on ${MONTHS[m - 1]}${d ? ` ${d}` : ""}`;
    } else s = every("year");
  }
  if (r.count) s += `, ${r.count} time${r.count === 1 ? "" : "s"}`;
  if (r.until) {
    const key = "date" in r.until ? r.until.date : new Date(r.until.ms).toISOString().slice(0, 10);
    const c = civil(dayNumOfKey(key));
    s += ` until ${MONTHS[c.m - 1].slice(0, 3)} ${c.d}`;
  }
  return s;
}
