// What the resting wall says: what's next (always there), and one quiet line at a time about the
// rest of the day. Pure.

import type { KioskState } from "@/lib/kiosk/types";
import type { Member } from "@/lib/members";
import { firstName } from "@/lib/members";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
import { nextBirthday } from "@/lib/kiosk/birthday";
import { familyChoreTotals } from "@/lib/kiosk/choreDay";
import { formatClock } from "@/lib/kiosk/calendar";
import { dayOffOn, daysOffFrom } from "@/lib/kiosk/dayOff";
import { routineBlocks } from "@/lib/kiosk/routineDay";
import { tzOf } from "@/lib/kiosk/time";
import { buildAgenda, untilLabel, wallTitle } from "../wall/TodayView";

export type RestNext = { key: string; name: string; when: string; color: string; on: boolean; who: Member[] };
export type RestLine = { key: string; kind: "dinner" | "today" | "tomorrow" | "count" | "note" | "bell" | "team" | "kind"; text: string };

const KIND_WORDS = [
  "You are kind, capable, and loved.",
  "One thing at a time.",
  "Mistakes are how we learn.",
  "Find one way to help someone today.",
  "Take a slow breath. You've got this.",
  "Starting is the hardest part. Just start.",
  "A kind word can make someone's whole day.",
  "Big feelings always pass.",
  "It's okay to ask for help.",
  "This family is better because you're in it.",
  "Slow is smooth.",
  "Trying counts.",
];

const clock = (min: number) => formatClock(`${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`);

/** The one thing to know: what's happening now, or what's coming up. */
export function restNext(state: KioskState, now: number, members: Member[], byId: Map<string, Member>): RestNext | null {
  const tz = tzOf(state);
  const nowMin = minutesIntoDayInTz(now, tz);
  const agenda = buildAgenda(state.snapshot.events ?? [], dayKeyInTz(now, tz), tz, nowMin, members, byId);
  const things = [
    ...agenda.timed.map((it) => ({ key: it.o.key, name: wallTitle(it.e), start: it.span!.start, end: it.span!.end, who: it.who, color: it.who.length === 1 ? it.who[0].color : it.e.color || "#5cc4dd" })),
    ...routineBlocks(state).map((b) => ({ key: b.key, name: b.name, start: b.start, end: b.end, who: b.kids.map((k) => byId.get(k.childId)).filter((m): m is Member => !!m), color: "#5cc4dd" })),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
  const on = things.filter((t) => t.start <= nowMin && nowMin < t.end).pop();
  const next = things.find((t) => t.start > nowMin);
  const pick = next && (!on || next.start - nowMin <= 45) ? next : on;
  if (!pick) return null;
  const isOn = pick === on;
  const wait = pick.start - nowMin;
  const everyone = pick.who.length === 0 || pick.who.length >= members.length || pick.who.length >= state.snapshot.children.length;
  return {
    key: pick.key,
    name: pick.name,
    when: isOn ? `Now, until ${clock(pick.end)}` : wait <= 180 ? `${clock(pick.start)}, ${untilLabel(wait)}` : `Today at ${clock(pick.start)}`,
    color: pick.color,
    on: isOn,
    who: everyone ? [] : pick.who,
  };
}

/** The rest of the day, one line at a time. Never empty: there's always a kind word. */
export function restLines(state: KioskState, now: number, members: Member[], byId: Map<string, Member>): RestLine[] {
  const tz = tzOf(state);
  const snap = state.snapshot;
  const nowMin = minutesIntoDayInTz(now, tz);
  const today = dayKeyInTz(now, tz);
  const out: RestLine[] = [];

  const off = dayOffOn(daysOffFrom(snap.household.settings as Record<string, unknown> | null), today);
  if (off && nowMin < 15 * 60) out.push({ key: `off:${off.from}`, kind: "today", text: off.label ? `${off.label}: no school today` : "No school today" });

  const dinner = (snap.meals ?? []).find((m) => m.date === today && m.meal_type === "dinner");
  if (dinner && nowMin < 20 * 60) out.push({ key: `dinner:${dinner.id}`, kind: "dinner", text: `Dinner tonight is ${dinner.title}` });

  for (const r of (snap.reminders ?? []).filter((r) => !r.done && r.due_date <= today && (!r.snoozed_until || r.snoozed_until <= today)).slice(0, 2))
    out.push({ key: `bell:${r.id}`, kind: "bell", text: `Don't forget: ${r.title}` });

  for (const it of buildAgenda(snap.events ?? [], today, tz, nowMin, members, byId).allDay.filter((it) => !it.e.is_private).slice(0, 2)) out.push({ key: `today:${it.o.key}`, kind: "today", text: `Today: ${wallTitle(it.e)}` });

  if (nowMin >= 17 * 60) {
    const tomorrow = buildAgenda(snap.events ?? [], dayKeyInTz(now + 86_400_000, tz), tz, null, members, byId);
    const first = [...tomorrow.allDay, ...tomorrow.timed].find((it) => !it.e.is_private);
    if (first) out.push({ key: `tomorrow:${first.o.key}`, kind: "tomorrow", text: `Tomorrow: ${wallTitle(first.e)}${first.span ? `, ${formatTimeInTz(first.o.startMs, tz)}` : ""}` });
  }

  const days = (iso: string) => Math.round((Date.parse(`${dayKeyInTz(Date.parse(iso), tz)}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86_400_000);
  const count = [
    ...(snap.events ?? []).filter((e) => e.is_countdown && !e.deleted_at).map((e) => ({ title: wallTitle(e), days: days(e.starts_at) })),
    ...snap.children.flatMap((c) => {
      const b = nextBirthday(c.birthday);
      return b ? [{ title: `${firstName(c.name)}'s birthday`, days: b.daysUntil }] : [];
    }),
  ]
    .filter((x) => x.days >= 0 && x.days <= 60)
    .sort((a, b) => a.days - b.days)[0];
  if (count) out.push({ key: `count:${count.title}`, kind: "count", text: count.days === 0 ? `${count.title} is today!` : `${count.days} ${count.days === 1 ? "sleep" : "sleeps"} until ${count.title}` });

  const note = (snap.wall_messages ?? [])
    .filter((m) => !m.expires_at || Date.parse(m.expires_at) > now)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || (a.created_at < b.created_at ? 1 : -1))[0];
  if (note) out.push({ key: `note:${note.id}`, kind: "note", text: note.author_label ? `${note.body} (from ${note.author_label})` : note.body });

  const team = familyChoreTotals(state);
  if (team.total > 0 && team.done > 0) out.push({ key: "team", kind: "team", text: team.done >= team.total ? "Every chore is done. Nice work, crew." : `${team.done} of ${team.total} chores done together today` });

  out.push({ key: "kind", kind: "kind", text: KIND_WORDS[Math.floor(now / 3_600_000) % KIND_WORDS.length] });
  return out;
}
