import { createHash } from "node:crypto";
import { dayKeyInTz, partsInTz, wallTimeToUtcMs } from "@/lib/tz";
import { dayNumOfKey, keyOfDay } from "@/lib/calendar/rrule";

// Harbor 3 · P2b-2 — Google Calendar ⇄ Harbor events, as pure functions (no network, no DB) so
// they can be checked against fixtures. Google lists a calendar with singleEvents=false: a
// repeating event arrives once, as its series (RRULE/EXDATE lines), and each changed or cancelled
// date arrives as its own "instance" naming the series (recurringEventId + originalStartTime).
// All-day dates are read in the FAMILY zone (Google's dates are zone-less) — the old sync read
// them at UTC midnight, which put them a day early in American evenings.

export type GDateTime = { date?: string; dateTime?: string; timeZone?: string };
export type GEvent = {
  id: string;
  status?: string;
  etag?: string;
  summary?: string;
  description?: string;
  location?: string;
  visibility?: string;
  start?: GDateTime;
  end?: GDateTime;
  recurrence?: string[];
  recurringEventId?: string;
  originalStartTime?: GDateTime;
  extendedProperties?: { private?: Record<string, string>; shared?: Record<string, string> };
  eventType?: string;
};

/** One row for calendar_ingest (see migration 0087). */
export type IngestRow = {
  uid: string;
  title: string;
  location: string | null;
  notes: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  tzid: string | null;
  private: boolean;
  etag: string | null;
  hash: string;
  rrule?: string | null;
  exdates?: string[];
  exdates_merge?: boolean;
  harbor_id?: string | null;
  recurrence_id?: string;
  parent_uid?: string;
};
export type Cancel = { uid: string; parent_uid?: string; date?: string };

export function isIana(tz: string | null | undefined): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Google's HTML-ish descriptions → plain text (what Harbor shows and edits). */
export function textOf(html: string | null | undefined, max = 4000): string | null {
  if (typeof html !== "string") return null;
  const t = html
    .replace(/\r/g, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h\d)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return t ? t.slice(0, max) : null;
}

function clip(s: string | null | undefined, max: number): string | null {
  if (typeof s !== "string") return null;
  const t = s.replace(/\r/g, "").trim();
  return t ? t.slice(0, max) : null;
}

/** The zone a timed Google time is meant in: its own, else the calendar's, else the family's. */
function zoneOf(dt: GDateTime | undefined, calendarTz: string | null | undefined, familyTz: string): string {
  if (isIana(dt?.timeZone)) return dt!.timeZone!;
  if (isIana(calendarTz)) return calendarTz!;
  return familyTz;
}

type Timing = { startsMs: number; endsMs: number; allDay: boolean; tzid: string | null };

function timing(e: GEvent, familyTz: string, calendarTz: string | null | undefined): Timing | null {
  if (e.start?.date && /^\d{4}-\d{2}-\d{2}$/.test(e.start.date)) {
    const s = e.start.date;
    const end = e.end?.date && /^\d{4}-\d{2}-\d{2}$/.test(e.end.date) && e.end.date > s ? e.end.date : keyOfDay(dayNumOfKey(s) + 1);
    const startsMs = wallTimeToUtcMs(`${s}T00:00`, familyTz);
    const endsMs = wallTimeToUtcMs(`${end}T00:00`, familyTz);
    if (!Number.isFinite(startsMs) || !Number.isFinite(endsMs)) return null;
    return { startsMs, endsMs, allDay: true, tzid: null };
  }
  if (!e.start?.dateTime) return null;
  const startsMs = Date.parse(e.start.dateTime);
  if (!Number.isFinite(startsMs)) return null;
  let endsMs = e.end?.dateTime ? Date.parse(e.end.dateTime) : NaN;
  if (!(endsMs > startsMs)) endsMs = startsMs + 3_600_000;
  return { startsMs, endsMs, allDay: false, tzid: zoneOf(e.start, calendarTz, familyTz) };
}

/** The RRULE of a Google `recurrence` list (without the "RRULE:" prefix). */
export function rruleOf(lines: string[] | undefined): string | null {
  for (const l of lines ?? []) {
    const m = /^RRULE:(.+)$/i.exec(l.trim());
    if (m) return m[1].trim().toUpperCase();
  }
  return null;
}

/** EXDATE lines → the skipped dates (YYYY-MM-DD in the series' own zone). */
export function exdateKeys(lines: string[] | undefined, zone: string): string[] {
  const out = new Set<string>();
  for (const raw of lines ?? []) {
    const l = raw.trim();
    if (!/^EXDATE[;:]/i.test(l)) continue;
    const colon = l.indexOf(":");
    if (colon < 0) continue;
    const params = l.slice(6, colon);
    const tzm = /;TZID=([^;:]+)/i.exec(params);
    const tzid = tzm && isIana(tzm[1]) ? tzm[1] : null;
    for (const v of l.slice(colon + 1).split(",")) {
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(v.trim());
      if (!m) continue;
      const key = `${m[1]}-${m[2]}-${m[3]}`;
      if (m[4] === undefined) out.add(key);
      else if (m[7]) out.add(dayKeyInTz(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]), zone));
      else if (tzid && tzid !== zone) out.add(dayKeyInTz(wallTimeToUtcMs(`${key}T${m[4]}:${m[5]}`, tzid), zone));
      else out.add(key);
    }
  }
  return [...out].sort();
}

function hashOf(r: Omit<IngestRow, "hash">): string {
  return createHash("sha1").update(JSON.stringify(r)).digest("hex").slice(0, 20);
}

/** The date (YYYY-MM-DD) an instance originally fell on, in its series' zone. */
function originalKey(e: GEvent, seriesZone: string): string | null {
  const o = e.originalStartTime;
  if (o?.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date)) return o.date;
  if (o?.dateTime) {
    const ms = Date.parse(o.dateTime);
    if (Number.isFinite(ms)) return dayKeyInTz(ms, isIana(o.timeZone) ? o.timeZone! : seriesZone);
  }
  return null;
}

/**
 * A page-set of Google events → ingest rows + cancellations.
 * `full`: this is the whole calendar (cancelled dates fold into their series' skipped dates, and
 * the caller sweeps what's missing); otherwise it's an incremental change set (skipped dates
 * merge with the ones Harbor already knows, cancellations are sent one by one).
 */
export function googleToRows(
  items: GEvent[],
  opts: { familyTz: string; calendarTz?: string | null; full: boolean },
): { rows: IngestRow[]; cancels: Cancel[]; seen: string[] } {
  const { familyTz, calendarTz, full } = opts;
  const masters = new Map<string, Omit<IngestRow, "hash">>();
  const overrides: IngestRow[] = [];
  const cancels: Cancel[] = [];
  const cancelledDates = new Map<string, string[]>();
  const seriesZone = new Map<string, string>();

  for (const e of items) {
    if (e?.id && !e.recurringEventId && e.start) seriesZone.set(e.id, e.start.date ? familyTz : zoneOf(e.start, calendarTz, familyTz));
  }

  for (const e of items) {
    if (!e?.id || e.eventType === "workingLocation") continue;
    const priv = e.visibility === "private" || e.visibility === "confidential";

    if (e.recurringEventId) {
      const parent = e.recurringEventId;
      const key = originalKey(e, seriesZone.get(parent) ?? zoneOf(e.originalStartTime, calendarTz, familyTz));
      if (!key) continue;
      if (e.status === "cancelled") {
        if (full) cancelledDates.set(parent, [...(cancelledDates.get(parent) ?? []), key]);
        else cancels.push({ uid: e.id, parent_uid: parent, date: key });
        continue;
      }
      const t = timing(e, familyTz, calendarTz);
      if (!t) continue;
      const row: Omit<IngestRow, "hash"> = {
        uid: e.id,
        parent_uid: parent,
        recurrence_id: key,
        title: clip(e.summary, 200) ?? "Busy",
        location: clip(e.location, 300),
        notes: textOf(e.description),
        starts_at: new Date(t.startsMs).toISOString(),
        ends_at: new Date(t.endsMs).toISOString(),
        all_day: t.allDay,
        tzid: t.tzid,
        private: priv,
        etag: e.etag ?? null,
      };
      overrides.push({ ...row, hash: hashOf(row) });
      continue;
    }

    if (e.status === "cancelled") {
      cancels.push({ uid: e.id });
      continue;
    }
    const t = timing(e, familyTz, calendarTz);
    if (!t) continue;
    const rrule = rruleOf(e.recurrence);
    const harborId = e.extendedProperties?.private?.harborId ?? null;
    masters.set(e.id, {
      uid: e.id,
      title: clip(e.summary, 200) ?? "Busy",
      location: clip(e.location, 300),
      notes: textOf(e.description),
      starts_at: new Date(t.startsMs).toISOString(),
      ends_at: new Date(t.endsMs).toISOString(),
      all_day: t.allDay,
      tzid: t.tzid,
      private: priv,
      etag: e.etag ?? null,
      rrule,
      exdates: rrule ? exdateKeys(e.recurrence, t.tzid ?? familyTz) : [],
      ...(full ? {} : { exdates_merge: true }),
      ...(harborId ? { harbor_id: harborId } : {}),
    });
  }

  if (full) {
    for (const [parent, dates] of cancelledDates) {
      const m = masters.get(parent);
      if (m?.rrule) m.exdates = [...new Set([...(m.exdates ?? []), ...dates])].sort();
    }
  }
  const rows: IngestRow[] = [...[...masters.values()].map((m) => ({ ...m, hash: hashOf(m) })), ...overrides];
  return { rows, cancels, seen: rows.map((r) => r.uid) };
}

// ── Harbor → Google ───────────────────────────────────────────────────────────
export type PushRow = {
  id: string;
  title: string;
  notes: string | null;
  location: string | null;
  starts_at: string;
  ends_at: string | null;
  all_day: boolean;
  rrule: string | null;
  exdates: string[] | null;
  tzid: string | null;
  is_private: boolean | null;
  origin?: string | null;
  recurrence_parent_id: string | null;
};

export type GoogleBody = {
  summary: string;
  location: string;
  description: string;
  visibility: "private" | "default";
  start: GDateTime;
  end: GDateTime;
  recurrence?: string[];
  status?: "confirmed";
  extendedProperties?: { private: Record<string, string> };
};

/** A Harbor event as Google wants it. All-day dates are the family's; timed events carry their
 *  zone so a repeat stays at the same wall-clock time across daylight saving. */
export function harborToGoogle(e: PushRow, familyTz: string): GoogleBody {
  const zone = isIana(e.tzid) ? e.tzid! : familyTz;
  const startMs = Date.parse(e.starts_at);
  let endMs = e.ends_at ? Date.parse(e.ends_at) : NaN;
  let start: GDateTime;
  let end: GDateTime;
  if (e.all_day) {
    const s = dayKeyInTz(startMs, familyTz);
    let eKey = Number.isFinite(endMs) ? dayKeyInTz(endMs, familyTz) : s;
    if (eKey <= s) eKey = keyOfDay(dayNumOfKey(s) + 1);
    start = { date: s };
    end = { date: eKey };
  } else {
    if (!(endMs > startMs)) endMs = startMs + 3_600_000;
    start = { dateTime: new Date(startMs).toISOString(), timeZone: zone };
    end = { dateTime: new Date(endMs).toISOString(), timeZone: zone };
  }
  const body: GoogleBody = {
    summary: e.title,
    location: e.location ?? "",
    description: e.notes ?? "",
    visibility: e.is_private ? "private" : "default",
    start,
    end,
  };
  if (!e.recurrence_parent_id) {
    const lines: string[] = [];
    if (e.rrule) {
      lines.push(`RRULE:${e.rrule.replace(/^RRULE:/i, "")}`);
      const ex = (e.exdates ?? []).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
      if (ex.length) {
        if (e.all_day) lines.push(`EXDATE;VALUE=DATE:${ex.map((d) => d.replace(/-/g, "")).join(",")}`);
        else {
          const p = partsInTz(startMs, zone);
          const hms = `${pad(p.hour)}${pad(p.minute)}00`;
          lines.push(`EXDATE;TZID=${zone}:${ex.map((d) => `${d.replace(/-/g, "")}T${hms}`).join(",")}`);
        }
      }
    }
    body.recurrence = lines;
  }
  return body;
}

function sameWhen(a: GDateTime | undefined, b: GDateTime | undefined): boolean {
  if (!a || !b) return false;
  if (a.date || b.date) return a.date === b.date;
  return Date.parse(a.dateTime ?? "") === Date.parse(b.dateTime ?? "") && (a.timeZone ?? null) === (b.timeZone ?? null);
}

function recurrenceKey(lines: string[] | undefined, zone: string): string {
  const r = rruleOf(lines);
  return r ? `${r}|${exdateKeys(lines, zone).join(",")}` : "";
}

/**
 * Only what actually differs between what Harbor wants and what Google has — so an edit of the
 * time never flattens a rich Google description, and an unchanged event isn't written at all.
 * `{}` means nothing to send.
 */
export function diffForGoogle(want: GoogleBody, have: GEvent, familyTz: string): Partial<GoogleBody> {
  const out: Partial<GoogleBody> = {};
  if ((have.summary ?? "") !== want.summary) out.summary = want.summary;
  if ((have.location ?? "") !== want.location) out.location = want.location;
  if ((textOf(have.description) ?? "") !== (textOf(want.description) ?? "")) out.description = want.description;
  const haveVis = have.visibility === "private" || have.visibility === "confidential" ? "private" : "default";
  if (haveVis !== want.visibility) out.visibility = want.visibility;
  // A timed event without its zone on Google's side compares by instant only.
  const wantStart = have.start?.timeZone ? want.start : { ...want.start, timeZone: undefined };
  const wantEnd = have.end?.timeZone ? want.end : { ...want.end, timeZone: undefined };
  if (!sameWhen(have.start, wantStart) || !sameWhen(have.end, wantEnd)) {
    out.start = want.start;
    out.end = want.end;
  }
  if (want.recurrence) {
    const zone = isIana(want.start.timeZone) ? want.start.timeZone! : familyTz;
    if (recurrenceKey(have.recurrence, zone) !== recurrenceKey(want.recurrence, zone)) {
      out.recurrence = want.recurrence;
      // Google wants the start alongside a changed rule.
      out.start = want.start;
      out.end = want.end;
    }
  }
  if (have.status === "cancelled") out.status = "confirmed";
  return out;
}
