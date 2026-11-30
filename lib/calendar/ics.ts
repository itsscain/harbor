import "server-only";
import ICALmod from "ical.js";
import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import http from "node:http";
import https from "node:https";
import { createGunzip, createInflate } from "node:zlib";
import { createHash } from "node:crypto";
import { dayKeyInTz, wallTimeToUtcMs } from "@/lib/tz";
import { dayNumOfKey, keyOfDay } from "./rrule";

// Harbor 3 · P2b — subscribed calendars (Apple iCloud, Outlook, school/team feeds) by link.
// fetchFeed: a careful fetch — only public hosts (every DNS answer checked at connect time, on
// every redirect), 10 s, 5 MB, conditional (ETag / Last-Modified). parseFeed: VEVENTs → rows for
// calendar_ingest (repeats kept as RRULE + skipped dates, moved dates as their own rows), within
// −30 … +400 days, at most 5000.

const ICAL = ((ICALmod as unknown as { default?: typeof ICALmod }).default ?? ICALmod) as typeof ICALmod;

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const MAX_ROWS = 5000;

export type IcsRow = {
  uid: string;
  recurrence_id?: string;
  title: string;
  location?: string | null;
  notes?: string | null;
  starts_at: string;
  ends_at?: string | null;
  all_day: boolean;
  rrule?: string | null;
  exdates?: string[];
  tzid?: string | null;
  private?: boolean;
  hash: string;
};

export class FeedError extends Error {
  constructor(
    message: string,
    /** What a parent should read. */
    readonly hint: string,
  ) {
    super(message);
  }
}

// ── The link ─────────────────────────────────────────────────────────────────
/** webcal:// → https://, trimmed; null when it isn't a web link at all. */
export function normalizeFeedUrl(raw: string): string | null {
  const s = raw.trim().replace(/^webcals?:\/\//i, "https://");
  try {
    const u = new URL(s);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname || u.username || u.password) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Loopback, private, link-local, CGNAT, metadata, multicast — never fetched. */
export function isPrivateAddress(ip: string): boolean {
  const v = ip.toLowerCase();
  if (isIP(v) === 4) {
    const [a, b] = v.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
    );
  }
  if (isIP(v) === 6) {
    if (v === "::" || v === "::1") return true;
    if (v.startsWith("::ffff:")) return isPrivateAddress(v.slice(7));
    return /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith("ff");
  }
  return true;
}

type LookupCb = (err: NodeJS.ErrnoException | null, address?: string | { address: string; family: number }[], family?: number) => void;

/** DNS lookup that refuses private answers — runs at connect time, so a redirect or a
 *  rebinding DNS answer can't slip an internal address through. */
function safeLookup(hostname: string, options: { all?: boolean } | number, cb: LookupCb) {
  dnsLookup(hostname, { all: true }, (err, addrs) => {
    if (err) return cb(err);
    const list = addrs as { address: string; family: number }[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return cb(Object.assign(new Error("blocked_address"), { code: "EBLOCKED" }));
    }
    if (typeof options === "object" && options?.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
}

export type Fetched = { status: "not_modified" } | { status: "ok"; text: string; etag: string | null; lastModified: string | null };

function getOnce(url: URL, headers: Record<string, string>, deadline: number): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }> {
  return new Promise((resolve, reject) => {
    if (isIP(url.hostname) && isPrivateAddress(url.hostname)) return reject(new FeedError("blocked_address", "That link points somewhere private."));
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      { method: "GET", headers, lookup: safeLookup as never, timeout: Math.max(1, deadline - Date.now()) },
      (res) => {
        let stream: NodeJS.ReadableStream = res;
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        if (enc === "gzip") stream = res.pipe(createGunzip());
        else if (enc === "deflate") stream = res.pipe(createInflate());
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > MAX_BYTES) {
            req.destroy();
            reject(new FeedError("too_large", "That calendar is too big to show (over 5 MB)."));
          } else chunks.push(c);
        });
        stream.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks) }));
        stream.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new FeedError("timeout", "The calendar didn't answer in time — we'll keep trying.")));
    req.on("error", (e: Error & { code?: string }) =>
      reject(e instanceof FeedError ? e : e.code === "EBLOCKED" ? new FeedError("blocked_address", "That link points somewhere private.") : new FeedError(e.code ?? "network", "Couldn't reach that calendar — check the link.")),
    );
    req.end();
  });
}

/** Fetch a feed (following up to 3 redirects, each re-checked). */
export async function fetchFeed(rawUrl: string, prev: { etag?: string | null; lastModified?: string | null } = {}): Promise<Fetched> {
  const first = normalizeFeedUrl(rawUrl);
  if (!first) throw new FeedError("bad_url", "That doesn't look like a calendar link.");
  const deadline = Date.now() + TIMEOUT_MS;
  let url = new URL(first);
  for (let hop = 0; hop < 4; hop++) {
    const headers: Record<string, string> = {
      "user-agent": "Harbor-Calendar/1.0",
      accept: "text/calendar, text/plain;q=0.8, */*;q=0.5",
      "accept-encoding": "gzip, deflate",
    };
    if (hop === 0 && prev.etag) headers["if-none-match"] = prev.etag;
    if (hop === 0 && prev.lastModified) headers["if-modified-since"] = prev.lastModified;
    const res = await getOnce(url, headers, deadline);
    if (res.status === 304) return { status: "not_modified" };
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      const next = normalizeFeedUrl(new URL(String(res.headers.location), url).toString());
      if (!next) throw new FeedError("bad_redirect", "That calendar link redirects somewhere we can't follow.");
      url = new URL(next);
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new FeedError(`http_${res.status}`, "That calendar is private — use its public or secret sharing link.");
    if (res.status === 404 || res.status === 410) throw new FeedError(`http_${res.status}`, "That calendar link no longer works.");
    if (res.status !== 200) throw new FeedError(`http_${res.status}`, "The calendar's server had a problem — we'll keep trying.");
    const text = res.body.toString("utf8");
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2048))) throw new FeedError("not_ics", "That link isn't a calendar feed (look for an .ics or webcal link).");
    const etag = res.headers.etag ? String(res.headers.etag) : null;
    const lastModified = res.headers["last-modified"] ? String(res.headers["last-modified"]) : null;
    return { status: "ok", text, etag, lastModified };
  }
  throw new FeedError("too_many_redirects", "That calendar link redirects too many times.");
}

// ── Parsing ──────────────────────────────────────────────────────────────────
type ICALTime = InstanceType<typeof ICAL.Time>;
const pad = (n: number) => String(n).padStart(2, "0");

function isIana(tz: string | undefined | null): tz is string {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The zone a time was written in: a feed-defined or IANA TZID, else null (floating/UTC). */
function zoneOf(t: ICALTime, tzidParam: string | null): string | null {
  const tzid = (t.zone as unknown as { tzid?: string } | null)?.tzid;
  if (tzid && tzid !== "floating" && tzid !== "UTC" && isIana(tzid)) return tzid;
  if (tzidParam && isIana(tzidParam)) return tzidParam;
  return null;
}

/** An ICAL time → a real instant. A UTC time or one in a zone ical.js knows (the feed defined it)
 *  converts directly; a floating time — or a TZID nobody defined — is read as wall time in that
 *  TZID when it's a real IANA zone, else in `fallbackTz` (the family's). */
function instant(t: ICALTime, tzidParam: string | null, fallbackTz: string): number {
  const tzid = (t.zone as unknown as { tzid?: string } | null)?.tzid;
  if (tzid && tzid !== "floating") return t.toJSDate().getTime();
  const zone = tzidParam && isIana(tzidParam) ? tzidParam : fallbackTz;
  return wallTimeToUtcMs(`${t.year}-${pad(t.month)}-${pad(t.day)}T${pad(t.hour)}:${pad(t.minute)}`, zone);
}

const dateKey = (t: ICALTime) => `${t.year}-${pad(t.month)}-${pad(t.day)}`;

function hashRow(r: Omit<IcsRow, "hash">): string {
  return createHash("sha1").update(JSON.stringify(r)).digest("hex").slice(0, 20);
}

function clean(s: unknown, max: number): string | null {
  if (typeof s !== "string") return null;
  const t = s.replace(/\r/g, "").trim();
  return t ? t.slice(0, max) : null;
}

/** VEVENTs → ingest rows, in the family zone for all-day and floating times. */
export function parseFeed(text: string, familyTz: string, nowMs: number = Date.now()): IcsRow[] {
  const fromKey = dayKeyInTz(nowMs - 30 * 86_400_000, familyTz);
  const toKey = dayKeyInTz(nowMs + 400 * 86_400_000, familyTz);
  let root: InstanceType<typeof ICAL.Component>;
  try {
    root = new ICAL.Component(ICAL.parse(text));
  } catch {
    throw new FeedError("parse", "That calendar couldn't be read.");
  }
  // Zones defined by the feed itself (Outlook/iCloud ship them) — used for this parse only.
  const registered: string[] = [];
  for (const vtz of root.getAllSubcomponents("vtimezone")) {
    try {
      const tz = new ICAL.Timezone(vtz);
      if (tz.tzid && !ICAL.TimezoneService.has(tz.tzid)) {
        ICAL.TimezoneService.register(tz);
        registered.push(tz.tzid);
      }
    } catch {
      /* a broken zone — times fall back to their TZID name or the family zone */
    }
  }
  try {
    const masters = new Map<string, IcsRow>();
    const moved: IcsRow[] = [];
    const cancelled: { uid: string; key: string }[] = [];

    for (const ve of root.getAllSubcomponents("vevent")) {
      if (masters.size + moved.length >= MAX_ROWS) break;
      const ev = new ICAL.Event(ve);
      const uid = clean(ev.uid, 500);
      const start = ev.startDate as ICALTime | null;
      if (!uid || !start) continue;
      const startProp = ve.getFirstProperty("dtstart");
      const tzParam = (startProp?.getParameter("tzid") as string | undefined) ?? null;
      const status = String(ve.getFirstPropertyValue("status") ?? "").toUpperCase();
      const recurrence = ev.recurrenceId as ICALTime | null;
      const zone = start.isDate ? null : zoneOf(start, tzParam);
      const recKey = recurrence
        ? recurrence.isDate
          ? dateKey(recurrence)
          : dayKeyInTz(instant(recurrence, (ve.getFirstProperty("recurrence-id")?.getParameter("tzid") as string | undefined) ?? tzParam, familyTz), zone ?? familyTz)
        : null;
      if (status === "CANCELLED") {
        if (recKey) cancelled.push({ uid, key: recKey });
        continue;
      }

      let startsMs: number;
      let endsMs: number | null;
      const allDay = !!start.isDate;
      const end = ev.endDate as ICALTime | null;
      if (allDay) {
        const s = dateKey(start);
        const e = end && end.isDate ? dateKey(end) : keyOfDay(dayNumOfKey(s) + 1);
        startsMs = wallTimeToUtcMs(`${s}T00:00`, familyTz);
        endsMs = wallTimeToUtcMs(`${e > s ? e : keyOfDay(dayNumOfKey(s) + 1)}T00:00`, familyTz);
      } else {
        startsMs = instant(start, tzParam, familyTz);
        const endTz = (ve.getFirstProperty("dtend")?.getParameter("tzid") as string | undefined) ?? tzParam;
        endsMs = end ? instant(end, endTz, familyTz) : startsMs + 3_600_000;
        if (!(endsMs > startsMs)) endsMs = startsMs + 3_600_000;
      }
      if (!Number.isFinite(startsMs)) continue;

      const rruleVal = ve.getFirstPropertyValue("rrule") as { toString(): string } | null;
      const rrule = !recurrence && rruleVal ? rruleVal.toString() : null;
      const exdates: string[] = [];
      if (rrule) {
        for (const p of ve.getAllProperties("exdate")) {
          const exTz = (p.getParameter("tzid") as string | undefined) ?? tzParam;
          for (const v of p.getValues() as ICALTime[]) {
            exdates.push(v.isDate ? dateKey(v) : dayKeyInTz(instant(v, exTz, familyTz), zone ?? familyTz));
          }
        }
      }

      // Window: one-offs that touch −30…+400 days; series that can still reach it.
      const startKey = dayKeyInTz(startsMs, familyTz);
      const endKey = dayKeyInTz(Math.max(startsMs, (endsMs ?? startsMs) - 1), familyTz);
      if (rrule) {
        const until = /UNTIL=(\d{4})(\d{2})(\d{2})/.exec(rrule);
        if (until && `${until[1]}-${until[2]}-${until[3]}` < fromKey) continue;
        if (startKey > toKey) continue;
      } else if (endKey < fromKey || startKey > toKey) continue;

      const cls = String(ve.getFirstPropertyValue("class") ?? "").toUpperCase();
      const base = {
        uid,
        title: clean(ev.summary, 200) ?? "Busy",
        location: clean(ev.location, 300),
        notes: clean(ev.description, 4000),
        starts_at: new Date(startsMs).toISOString(),
        ends_at: endsMs ? new Date(endsMs).toISOString() : null,
        all_day: allDay,
        tzid: zone,
        private: cls === "PRIVATE" || cls === "CONFIDENTIAL",
      };
      if (recKey) {
        const row = { ...base, recurrence_id: recKey };
        moved.push({ ...row, hash: hashRow(row) });
      } else {
        const row = { ...base, rrule, exdates: [...new Set(exdates)].sort() };
        masters.set(uid, { ...row, hash: "" });
      }
    }

    // Cancelled single dates become skipped dates of their series.
    for (const c of cancelled) {
      const m = masters.get(c.uid);
      if (m?.rrule) m.exdates = [...new Set([...(m.exdates ?? []), c.key])].sort();
    }
    const out: IcsRow[] = [];
    for (const m of masters.values()) {
      const { hash: _h, ...row } = m;
      void _h;
      out.push({ ...row, hash: hashRow(row) });
    }
    // Moved dates only for series we kept.
    for (const r of moved) if (masters.has(r.uid)) out.push(r);
    return out.slice(0, MAX_ROWS);
  } finally {
    for (const tzid of registered) {
      try {
        ICAL.TimezoneService.remove(tzid);
      } catch {
        /* ignore */
      }
    }
  }
}

/** A stable fingerprint of a feed's body (skip re-ingesting an unchanged feed). */
export function contentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
