"use client";

import { useOptimistic, useState, type ReactNode } from "react";
import { Check, ChevronDown, Flame, Lightbulb, MessageCircle, Send } from "lucide-react";
import { Pic } from "@/components/ui/Pic";
import { Stars } from "@/components/ui/Stars";
import { Button } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { assignLesson, removeAssignment } from "@/app/app/(parent)/children/learn-actions";
import type { IslandName, LearnDay, LearnSummary, SubjectSummary, TalkPrompt, VerseRow } from "@/lib/learn/parent";
import type { SubjectId } from "@/lib/learn/types";
import { cn } from "@/lib/cn";

// The phone's report on a kid's Learn, in the order a grown-up asks: how did the week go, what's
// worth practicing (and one tap to send it to the wall), then each subject as one row that opens.

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** A small heading inside a card. */
function Label({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <p className="flex items-baseline justify-between gap-3 text-[13px] font-semibold text-fg-muted">
      {children}
      {note && <span className="font-medium tabular-nums">{note}</span>}
    </p>
  );
}

export function ShowMore({ open, n, what, onToggle }: { open: boolean; n: number; what: string; onToggle: () => void }) {
  return (
    <button type="button" onClick={onToggle} className="flex min-h-11 w-full items-center justify-center gap-1.5 border-t border-line text-sm font-semibold text-accent transition hover:bg-surface-2/50">
      {open ? "Show fewer" : `Show all ${n} ${what}`}
      <ChevronDown className={cn("h-4 w-4 transition-transform duration-300", open && "rotate-180")} aria-hidden />
    </button>
  );
}

// ── The week ─────────────────────────────────────────────────────────────────────────────────

const PLOT = 76;
const FOOT = 26;

/** Seven days of levels against the daily goal. A day's bar says what it was when it's tapped. */
export function LearnWeekCard({ kidName, days, goal, levels, passed, minutes, streak, last }: { kidName: string; days: LearnDay[]; goal: number; levels: number; passed: number; minutes: number; streak: number; last: string | null }) {
  const [sel, setSel] = useState(days.length - 1);
  if (!last)
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <p className="font-semibold text-fg">No levels yet</p>
        <p className="mt-1 text-sm leading-snug text-fg-muted">On the wall, {kidName} opens their own screen and taps Learn. Their week shows up here.</p>
      </section>
    );
  if (!levels)
    return (
      <section className="rounded-2xl border border-line bg-surface p-5">
        <p className="font-semibold text-fg">Nothing in the last 7 days</p>
        <p className="mt-1 text-sm leading-snug text-fg-muted">{kidName}&rsquo;s last level was {last}. A mission from you is the first thing they see on Learn.</p>
      </section>
    );
  const day = days[sel];
  const top = Math.max(goal, 1, ...days.map((d) => d.levels));
  const h = (n: number) => Math.round((n / top) * PLOT);
  const met = day.levels >= goal;
  const left = goal - day.levels;
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-[13px] font-semibold text-fg-muted">The last 7 days</h2>
      <div className="mt-3 grid grid-cols-3 divide-x divide-line">
        <Fact n={levels} label={levels === 1 ? "level" : "levels"} note={passed < levels ? `${passed} passed` : undefined} />
        <Fact n={minutes} label={minutes === 1 ? "minute" : "minutes"} />
        <Fact n={streak} label={streak === 1 ? "day in a row" : "days in a row"} icon={<Flame className="h-5 w-5 text-beacon" strokeWidth={2.2} aria-hidden />} />
      </div>

      <div className="relative mt-5 flex pr-14" role="group" aria-label={`Levels finished each day. The goal is ${goal} a day.`}>
        {days.map((d, i) => {
          const on = i === sel;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => setSel(i)}
              aria-pressed={on}
              aria-label={`${d.name}: ${d.levels ? `${plural(d.levels, "level")}, ${plural(d.minutes, "minute")}` : "no levels"}`}
              className="group flex min-w-0 flex-1 flex-col items-center justify-end"
              style={{ height: PLOT + FOOT + 20 }}
            >
              {on && d.levels > 0 && <span className="mb-1 text-[13px] font-semibold leading-none tabular-nums text-fg">{d.levels}</span>}
              <span className={cn("w-5 rounded-t-[4px] bg-accent transition-opacity duration-200", !on && "opacity-65 group-hover:opacity-80")} style={{ height: h(d.levels) }} aria-hidden />
              <span className={cn("grid w-full place-items-center border-t border-line-strong text-[13px] transition-colors", on ? "font-semibold text-fg" : "text-fg-muted")} style={{ height: FOOT }}>
                {d.short}
              </span>
            </button>
          );
        })}
        {/* What they're aiming for, named where the line ends. */}
        <span className="pointer-events-none absolute inset-x-0 flex items-center gap-1.5" style={{ bottom: FOOT + h(goal) - 9, height: 18 }} aria-hidden>
          <span className="h-0 flex-1 border-t-[1.5px] border-dashed border-fg-muted/70" />
          <span className="w-[50px] text-[13px] leading-none tabular-nums text-fg-muted">Goal {goal}</span>
        </span>
      </div>

      <p className="mt-3 flex items-start gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-sm leading-snug text-fg-muted" aria-live="polite">
        {met && <Check className="mt-px h-4 w-4 shrink-0 text-good" strokeWidth={2.8} aria-hidden />}
        <span>
          <span className="font-semibold text-fg">{day.name}: </span>
          {day.levels ? (
            <>
              {plural(day.levels, "level")} in {plural(day.minutes, "minute")}.{day.subjects.length > 0 && ` ${listOf(day.subjects)}.`}
              {day.today && left > 0 && ` ${left === 1 ? "One more" : `${left} more`} for the goal.`}
            </>
          ) : day.today ? (
            <>nothing yet. Their last level was {last}.</>
          ) : (
            "no levels."
          )}
        </span>
      </p>
    </section>
  );
}

function Fact({ n, label, note, icon }: { n: number; label: string; note?: string; icon?: ReactNode }) {
  return (
    <div className="min-w-0 px-3 first:pl-1 last:pr-0">
      <p className="flex items-center gap-1.5 text-[26px] font-bold leading-none tabular-nums text-fg">
        {n}
        {icon}
      </p>
      <p className="mt-1.5 text-[13px] leading-snug text-fg-muted">
        {label}
        {note && <span className="block">{note}</span>}
      </p>
    </div>
  );
}

// ── What's worth practicing ──────────────────────────────────────────────────────────────────

export type PracticeRow = { subject: SubjectId; title: string; emoji: string; color: string; skills: string[]; sent: boolean };

/** The skills that keep slipping, by subject, each with one tap that puts a practice level made of
 *  them first on the wall. */
export function PracticeCard({ kidId, kidName, rows }: { kidId: string; kidName: string; rows: PracticeRow[] }) {
  const { run, pending } = useQuickAction();
  const [sent, mark] = useOptimistic<SubjectId[], SubjectId>(
    rows.filter((r) => r.sent).map((r) => r.subject),
    (cur, s) => [...cur, s],
  );
  const send = (r: PracticeRow) => {
    let id: string | undefined;
    run(
      async () => {
        const res = await assignLesson(kidId, `practice:${r.subject}`, null);
        if (res.ok) id = res.id;
        return res;
      },
      {
        optimistic: () => mark(r.subject),
        success: `${r.title} practice is first on ${kidName}'s wall`,
        undo: () => (id ? removeAssignment(id) : Promise.resolve({ ok: false as const, error: "Couldn't undo that." })),
      },
    );
  };
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {rows.map((r) => (
          <li key={r.subject} className="flex items-center gap-3 px-4 py-3">
            <SubjectMark emoji={r.emoji} color={r.color} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-fg">{r.title}</span>
              <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-fg-muted">{r.skills.join(", ")}</span>
            </span>
            {sent.includes(r.subject) ? (
              <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-good">
                <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden /> On the wall
              </span>
            ) : (
              <Button size="sm" variant="secondary" disabled={pending} onClick={() => send(r)} aria-label={`Send ${r.title} practice to ${kidName}'s wall`}>
                <Send className="h-4 w-4" aria-hidden /> Send
              </Button>
            )}
          </li>
        ))}
      </ul>
      <p className="border-t border-line px-4 py-2.5 text-[13px] leading-snug text-fg-muted">Harbor brings these back in review by itself. Sending one puts it first.</p>
    </section>
  );
}

// ── The subjects ─────────────────────────────────────────────────────────────────────────────

function SubjectMark({ emoji, color }: { emoji: string; color: string }) {
  return (
    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: `${color}22` }} aria-hidden>
      <Pic e={emoji} className="h-7 w-7" />
    </span>
  );
}

/** Every subject as one row (where they are on its voyage); tap one for what's solid and what isn't. */
export function SubjectRows({ kidName, subjects }: { kidName: string; subjects: SubjectSummary[] }) {
  const [open, setOpen] = useState<SubjectId | null>(null);
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {subjects.map((s) => {
        const on = open === s.subject;
        const i = s.island;
        const pct = i ? Math.round((i.done / Math.max(1, i.total)) * 100) : 100;
        return (
          <li key={s.subject}>
            <button type="button" onClick={() => setOpen(on ? null : s.subject)} aria-expanded={on} className="tap flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2/50">
              <SubjectMark emoji={s.emoji} color={s.color} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="truncate font-semibold text-fg">{s.title}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-fg-muted">{s.lessonsDone ? plural(s.lessonsDone, "level") : "Not started"}</span>
                </span>
                <span className="block truncate text-sm leading-snug text-fg-muted">{i ? `Island ${i.n}: ${i.title}` : "Every island finished"}</span>
                {/* (A subject nobody has opened yet has nothing to measure.) */}
                {s.lessonsDone > 0 && (
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={i ? `${i.title}: ${i.done} of ${i.total} levels` : s.title} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                    <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: s.color }} />
                  </span>
                )}
              </span>
              <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-300", on && "rotate-180")} aria-hidden />
            </button>
            {on && <SubjectDetail kidName={kidName} s={s} />}
          </li>
        );
      })}
    </ul>
  );
}

function SubjectDetail({ kidName, s }: { kidName: string; s: SubjectSummary }) {
  return (
    <div className="row-settle space-y-4 px-4 pb-5 pt-1">
      {s.next && s.island && (
        <div>
          <Label note={`${s.island.done} of ${s.island.total} on this island`}>Up next</Label>
          <p className="mt-1 text-[15px] text-fg">{s.next}</p>
        </div>
      )}
      {s.practiced === 0 ? (
        <p className="text-sm leading-snug text-fg-muted">Once {kidName} has tried a level or two, this says what they have down and what they&rsquo;re still working on.</p>
      ) : (
        <>
          <Skills label="Has down" note={`${s.mastered} mastered of ${s.practiced}`} items={s.strong.map((k) => ({ id: k.skill, label: k.label, done: k.mastered }))} empty="Building up" />
          <Skills label="Still working on" items={s.shaky.map((k) => ({ id: k.skill, label: k.label, done: false }))} tone="work" empty="Nothing right now" />
        </>
      )}
      {s.letters && (
        <div>
          <Label note={`${s.letters.length} of 26`}>Letter sounds</Label>
          <div className="mt-2 grid grid-cols-9 gap-1 sm:grid-cols-[repeat(13,minmax(0,1fr))]">
            {"abcdefghijklmnopqrstuvwxyz".split("").map((l) => {
              const known = s.letters!.includes(l);
              return (
                <span key={l} role="img" aria-label={known ? `${l}: learned` : `${l}: not yet`} className={cn("grid aspect-square place-items-center rounded-lg text-sm font-semibold", known ? "bg-accent/20 text-fg" : "bg-surface-2 text-fg-subtle")}>
                  {l}
                </span>
              );
            })}
          </div>
        </div>
      )}
      <Islands s={s} />
    </div>
  );
}

function Skills({ label, note, items, tone = "good", empty }: { label: string; note?: string; items: { id: string; label: string; done: boolean }[]; tone?: "good" | "work"; empty: string }) {
  return (
    <div>
      <Label note={note}>{label}</Label>
      {items.length === 0 ? (
        <p className="mt-1 text-sm text-fg-muted">{empty}</p>
      ) : (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {items.slice(0, 6).map((k) => (
            <span key={k.id} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[13px] font-medium text-fg", tone === "good" ? "border-good/30 bg-good/10" : "border-beacon/45 bg-beacon/12")}>
              {k.done && <Check className="h-3.5 w-3.5 text-good" strokeWidth={2.8} aria-label="Mastered" />}
              {k.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Where the voyage has been and where it's going, as two quiet lines. */
function Islands({ s }: { s: SubjectSummary }) {
  if (!s.finished.length && !s.ahead.length) return null;
  const line = (xs: IslandName[]) =>
    xs.map((u, k) => (
      <span key={u.title} className="inline-flex items-center gap-1.5">
        <Pic e={u.emoji} className="h-[18px] w-[18px]" />
        {u.title}
        {k < xs.length - 1 && <span className="sr-only">, </span>}
      </span>
    ));
  return (
    <div className="space-y-3">
      {s.finished.length > 0 && (
        <div>
          <Label note={s.island ? `${s.finished.length} of ${s.island.of}` : undefined}>Islands finished</Label>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg">
            {line(s.finished.slice(-6))}
            {s.finished.length > 6 && <span className="text-fg-muted">and {s.finished.length - 6} more</span>}
          </p>
        </div>
      )}
      {s.ahead.length > 0 && (
        <div>
          <Label>Coming up</Label>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-fg-muted">{line(s.ahead)}</p>
        </div>
      )}
    </div>
  );
}

// ── Talk about it ────────────────────────────────────────────────────────────────────────────

export type TalkRow = TalkPrompt & { course: string };

/** Questions worth asking at dinner, from the islands they sailed lately. One island open at a time. */
export function TalkCard({ kidName, rows }: { kidName: string; rows: TalkRow[] }) {
  const [open, setOpen] = useState<string | null>(rows[0]?.unit ?? null);
  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-surface">
      <p className="border-b border-line px-4 py-3 text-sm leading-snug text-fg-muted">From what {kidName} did this week. Having a kid explain something back is one of the better ways to help it stick.</p>
      <ul className="divide-y divide-line">
        {rows.map((t) => {
          const on = open === t.unit;
          return (
            <li key={t.unit}>
              <button type="button" onClick={() => setOpen(on ? null : t.unit)} aria-expanded={on} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2/50">
                <Pic e={t.emoji} className="h-7 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold text-fg">{t.title}</span>
                  <span className="block truncate text-[13px] text-fg-muted">{t.course}</span>
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-300", on && "rotate-180")} aria-hidden />
              </button>
              {on && (
                <ul className="row-settle space-y-2.5 px-4 pb-4 pt-0.5 text-[15px] leading-snug text-fg">
                  {t.questions.map((q) => (
                    <li key={q} className="flex gap-3">
                      <MessageCircle className="ml-1 mt-[3px] h-4 w-4 shrink-0 text-accent" aria-hidden />
                      {q}
                    </li>
                  ))}
                  {t.challenge && (
                    <li className="flex gap-3">
                      <Lightbulb className="ml-1 mt-[3px] h-4 w-4 shrink-0 text-accent" aria-hidden />
                      <span>
                        <span className="text-fg-muted">Something to try: </span>
                        {t.challenge}
                      </span>
                    </li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ── Memory verses ────────────────────────────────────────────────────────────────────────────

/** Verses they're learning, each with how well it's sticking; tap one to read it. */
export function VerseList({ verses }: { verses: VerseRow[] }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const shown = all ? verses : verses.slice(0, 4);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {shown.map((v) => {
          const on = open === v.id;
          return (
            <li key={v.id}>
              <button type="button" onClick={() => setOpen(on ? null : v.id)} aria-expanded={on} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2/50">
                <Pic e={v.pic} className="h-6 w-6" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-fg">{v.ref}</span>
                  {!on && <span className="block truncate text-sm text-fg-muted">{v.text}</span>}
                </span>
                {v.mastered ? (
                  <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-good">
                    <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden /> Memorized
                  </span>
                ) : (
                  <span className="shrink-0 text-[13px] tabular-nums text-fg-muted">{v.strength}% there</span>
                )}
              </button>
              {on && (
                <div className="row-settle px-4 pb-4 pl-[52px]">
                  <p className="text-[15px] leading-relaxed text-fg">{v.text}</p>
                  <p className="mt-1.5 text-sm leading-snug text-fg-muted">{v.meaning}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {verses.length > 4 && <ShowMore open={all} n={verses.length} what="verses" onToggle={() => setAll((a) => !a)} />}
    </div>
  );
}

// ── What they did lately ─────────────────────────────────────────────────────────────────────

export type RecentRow = Pick<LearnSummary["recent"][number], "id" | "title" | "label" | "emoji" | "stars" | "passed" | "practice" | "minutes" | "score"> & { when: string };

export function RecentLevels({ rows }: { rows: RecentRow[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, 4);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {shown.map((r) => (
          <li key={r.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <Pic e={r.emoji} className="h-7 w-7" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold text-fg">
                {r.label && !r.practice ? <span className="mr-1.5 font-medium tabular-nums text-fg-muted">{r.label}</span> : null}
                {r.title}
              </span>
              <span className="block text-[13px] leading-snug text-fg-muted">
                {[r.when.charAt(0).toUpperCase() + r.when.slice(1), `${r.minutes} min`, r.passed ? r.score && `${r.score} first try` : "not passed yet"].filter(Boolean).join(" · ")}
              </span>
            </span>
            <Stars value={r.stars} />
          </li>
        ))}
      </ul>
      {rows.length > 4 && <ShowMore open={all} n={rows.length} what="levels" onToggle={() => setAll((a) => !a)} />}
    </div>
  );
}
