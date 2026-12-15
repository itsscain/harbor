"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Check, ChevronDown, ListPlus, Share2, Sparkles, Star, Ticket, Trash2 } from "lucide-react";
import type { KidSlipsData, SlipRow } from "@/lib/slips-load";
import {
  FOCUS_MOST,
  PART_LABEL,
  SLIP_CLEAR_BONUS,
  SLIP_GOAL_MOST,
  addDays,
  binOf,
  binWordsShort,
  isGoodDay,
  openSlips,
  repeatSlips,
  slipChoices,
  slipDay,
  slipPatterns,
  slipSummaryText,
  slipWhen,
  spanShort,
  suggestGoal,
  tallyDay,
  type SlipKindCount,
} from "@/lib/slips";
import { dayKeyInTz, formatInTz, formatTimeInTz } from "@/lib/tz";
import { formatClock } from "@/lib/kiosk/calendar";
import { firstName } from "@/lib/members";
import { Button, Field, Input } from "@/components/ui/primitives";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup } from "@/components/ui/Chips";
import { Stepper } from "@/components/ui/Stepper";
import { Pic } from "@/components/ui/Pic";
import { useToast } from "@/components/ui/Toast";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { applyCue, giveBack, removeSlip, restoreSlip, saveSlipNote, saveSlipSettings, setSlipFixed, setSlipFocus, undoCue, undoGiveBack } from "@/app/app/(parent)/slips/slip-actions";
import { cn } from "@/lib/cn";
import { SlipSheet } from "./SlipSheet";
import { BinSheet } from "./BinSheet";
import { CoachBusy, CoachConcern, CoachNextList, CoachNote, CoachSaid, useCoach } from "./Coach";

const slipsWord = (n: number) => `${n} ${n === 1 ? "slip" : "slips"}`;
const starsWord = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
const clock = (minute: number) => formatClock(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);

function Title({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-center justify-between gap-3 first:mt-0">
      <h2 className="text-title text-fg">{children}</h2>
      {action}
    </div>
  );
}

/** A kid's slips, for the grown-ups: today against the good-day line, what's still to make
 *  right, the bin, the slips that keep happening (and making one a routine step instead), two
 *  weeks of notes, and the settings. Everything counted here is counted by lib/slips.ts, the
 *  same rules the wall reads.
 *
 *  The page leans the way the evidence does: a star for doing it right sits beside every slip,
 *  it says when slips outnumber praise, a slip that keeps happening is offered a cue rather
 *  than a consequence, and the goal it suggests is one the kid meets on most days. */
export function KidSlipsView({ data }: { data: KidSlipsData }) {
  const { now, tz, kid, settings } = data;
  const name = firstName(kid.name);
  const { run, pending } = useQuickAction();
  const toast = useToast();
  const [logging, setLogging] = useState(false);
  const [binning, setBinning] = useState(false);
  const [cue, setCue] = useState<SlipKindCount | null>(null);
  const [noteFor, setNoteFor] = useState<SlipRow | null>(null);
  const [showAll, setShowAll] = useState(false);
  const coach = useCoach(kid.id);

  const todayKey = dayKeyInTz(now, tz);
  const today = tallyDay(data.slips, kid.id, todayKey, tz, settings.goal);
  const open = openSlips(data.slips, kid.id, now);
  const todays = data.slips.filter((s) => slipDay(s, tz) === todayKey);
  // Today's, plus older ones still to make right: what a grown-up acts on.
  const live = [...open.filter((s) => slipDay(s, tz) !== todayKey), ...[...todays].reverse()];
  const held = binOf(data.bin, kid.id, { slips: data.slips, now });
  const p = slipPatterns(data.slips, kid.id, now, tz, settings.goal);
  const repeats = repeatSlips(p).filter((r) => r.fixable > 0);
  const hint = suggestGoal(p, settings.goal);
  const named = data.rules.filter((r) => r.kind === "slip");
  const choices = slipChoices(data.rules, settings.focus);
  const most = Math.max(1, ...p.days.map((d) => d.count));
  const landsAt = data.landsAt;

  const share = async () => {
    const text = slipSummaryText(name, p, held, now, tz);
    try {
      if (typeof navigator.share === "function") await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        toast.success("Copied. Paste it into a message or an email.");
      }
    } catch {
      /* closed the share sheet */
    }
  };

  if (!data.allowed) {
    return <p className="rounded-2xl border border-line bg-surface px-4 py-4 text-[15px] leading-relaxed text-fg-muted">Slips aren&apos;t for kids this young. At this age a reminder in the moment, and a star when it goes right, do more than a record.</p>;
  }

  return (
    <div>
      {/* ── Today ── */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-display text-[1.6rem] font-extrabold leading-tight text-fg">{today.count === 0 ? "No slips today" : `${slipsWord(today.count)} today`}</p>
            <p className={cn("mt-0.5 text-sm font-medium", today.state === "over" ? "text-beacon" : "text-fg-muted")}>
              {today.state === "over" ? `Past the good-day line of ${settings.goal}. Tomorrow starts fresh.` : `A good day is ${settings.goal} or fewer.`}
              {today.open > 0 ? ` ${today.open} still to make right.` : ""}
            </p>
          </div>
          <Button type="button" onClick={() => setLogging(true)} className="shrink-0">
            <Ticket className="h-4 w-4" aria-hidden /> Log a slip
          </Button>
        </div>
        <p className="mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-fg-muted">
          <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-current text-beacon" aria-hidden />
          {settings.stars > 0 ? (
            <span>
              A good day gives {name} {starsWord(settings.stars)} at {clock(landsAt)}, the same evening ({settings.stars + SLIP_CLEAR_BONUS} for a day with none). A slip never takes a star away.
            </span>
          ) : (
            <span>Stars for a good day are off. Good days pay off better than slips cost: switch them on below.</span>
          )}
        </p>
      </section>

      {/* ── To act on ── */}
      {live.length > 0 && (
        <>
          <Title>Today, and still to make right</Title>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {live.map((s) => {
              const fixed = !!s.fixed_at;
              return (
                <li key={s.id} className="flex items-center gap-3 px-3.5 py-3">
                  <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", fixed ? "bg-good/12" : "bg-beacon/12")}>
                    <Pic e={s.emoji} className="h-7 w-7" fallback={<Ticket className={cn("h-5 w-5", fixed ? "text-good" : "text-beacon")} aria-hidden />} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-snug text-fg">{s.label}</span>
                    <span className="block text-[13px] leading-snug text-fg-muted">
                      {slipWhen(s, now, tz)}
                      {fixed ? ` · made right ${formatTimeInTz(Date.parse(s.fixed_at!), tz)}${s.fixed_by === "kid" ? `, ${name} says` : ""}` : s.fix ? ` · ${s.fix}` : ""}
                    </span>
                    {s.note && <span className="mt-0.5 block text-[13px] italic leading-snug text-fg-subtle">{s.note}</span>}
                  </span>
                  {fixed ? (
                    <button type="button" disabled={pending} onClick={() => run(() => setSlipFixed(s.id, false), { undo: () => setSlipFixed(s.id, true) })} className="tap min-h-11 shrink-0 rounded-xl px-2.5 text-sm font-semibold text-accent transition hover:bg-surface-2 disabled:opacity-60" aria-label={`Not yet: send "${s.label}" back to ${name}`}>
                      Not yet
                    </button>
                  ) : (
                    <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => run(() => setSlipFixed(s.id, true), { undo: () => setSlipFixed(s.id, false) })} className="h-11 shrink-0" aria-label={`Mark "${s.label}" made right`}>
                      <Check className="h-4 w-4 text-good" strokeWidth={2.6} aria-hidden /> Made right
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* ── The bin ── */}
      <Title
        action={
          held.length === 0 ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => setBinning(true)}>
              <Archive className="h-4 w-4 text-accent" aria-hidden /> Put something in
            </Button>
          ) : undefined
        }
      >
        The bin
      </Title>
      {held.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-3.5 text-sm leading-relaxed text-fg-muted">Empty. A thing goes in until an exact time, short and clear, and {name}&apos;s screen shows when it&apos;s back.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {held.map((b) => (
            <li key={b.item.id} className="flex items-center gap-3 px-3.5 py-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2">
                <Pic e={b.item.emoji} className="h-7 w-7" fallback={<Archive className="h-5 w-5 text-accent" aria-hidden />} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug text-fg">{b.item.name}</span>
                <span className="block text-[13px] leading-snug text-fg-muted">{binWordsShort(b, now, tz)}</span>
                {b.item.reason && <span className="mt-0.5 block text-[13px] italic leading-snug text-fg-subtle">{b.item.reason}</span>}
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={pending}
                className="h-11 shrink-0"
                onClick={() => {
                  let ids = "";
                  run(
                    async () => {
                      const r = await giveBack(kid.id, b.item.id);
                      if (r.ok) ids = r.id ?? "";
                      return r;
                    },
                    { undo: () => undoGiveBack(kid.id, ids) },
                  );
                }}
              >
                <ArchiveRestore className="h-4 w-4 text-accent" aria-hidden /> Give back
              </Button>
            </li>
          ))}
        </ul>
      )}

      {/* ── Keeps slipping: a cue, not another slip ── */}
      {repeats.length > 0 && data.routines.length > 0 && (
        <>
          <Title>Keeps slipping</Title>
          <ul className="space-y-2.5">
            {repeats.slice(0, 3).map((r) => (
              <li key={r.key} className="rounded-2xl border border-line bg-surface p-3.5">
                <p className="text-[15px] font-semibold leading-snug text-fg">
                  {r.label} · {r.week} times this week
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">A kid who forgets does better with a reminder where it happens than with another slip. Make it a step on one of {name}&apos;s routines.</p>
                <Button type="button" variant="secondary" size="sm" className="mt-2.5" onClick={() => setCue(r)}>
                  <ListPlus className="h-4 w-4 text-accent" aria-hidden /> Make it a routine step
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}

      {/* ── The helper ── */}
      {data.coach && (
        <>
          <Title>Ask Harbor</Title>
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            {!coach.plan && !coach.concern && (
              <>
                <p className="text-sm leading-relaxed text-fg-muted">Harbor&apos;s helper reads {name}&apos;s last two weeks of slips and says what it sees, and what to try first.</p>
                <Button type="button" variant="secondary" disabled={coach.busy || p.total < 3} onClick={() => coach.ask("plan")}>
                  <Sparkles className="h-4 w-4 text-accent" aria-hidden /> {p.total < 3 ? "Needs a few slips first" : "Read these two weeks"}
                </Button>
              </>
            )}
            {coach.busy && <CoachBusy what="Reading two weeks of notes" />}
            {coach.error && <p className="text-sm font-medium text-danger">{coach.error}</p>}
            {coach.concern && <CoachConcern text={coach.concern} />}
            {coach.plan && (
              <div className="row-settle space-y-4">
                <p className="text-[15px] leading-relaxed text-fg">{coach.plan.summary}</p>
                {coach.plan.patterns.length > 0 && (
                  <ul className="space-y-1.5">
                    {coach.plan.patterns.map((x, i) => (
                      <li key={i} className="text-sm leading-relaxed text-fg-muted">
                        <span className="font-semibold text-fg">{x.what}.</span> {x.detail}
                      </li>
                    ))}
                  </ul>
                )}
                {coach.plan.next.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">What to try, in this order</p>
                    <CoachNextList kidId={kid.id} items={coach.plan.next} />
                  </div>
                )}
                {coach.plan.goal && (
                  <div className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-3">
                    <p className="text-[15px] font-semibold text-fg">A goal of {coach.plan.goal.suggest} or fewer</p>
                    <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">{coach.plan.goal.why}</p>
                    <Button type="button" variant="secondary" size="sm" disabled={pending} className="mt-2.5" onClick={() => run(() => saveSlipSettings(kid.id, { goal: coach.plan!.goal!.suggest }), { undo: () => saveSlipSettings(kid.id, { goal: settings.goal }) })}>
                      Set it to {coach.plan.goal.suggest}
                    </Button>
                  </div>
                )}
                {coach.plan.praise && <CoachSaid label="Catch them doing it right">{coach.plan.praise}</CoachSaid>}
                {coach.plan.talk && <CoachSaid label="What to say about the week">{coach.plan.talk}</CoachSaid>}
                <div className="flex items-center justify-between gap-3">
                  <CoachNote />
                  <button type="button" onClick={() => coach.ask("plan")} className="tap min-h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-accent transition hover:bg-surface-2">
                    Ask again
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* ── Two weeks ── */}
      <Title
        action={
          p.total > 0 ? (
            <button type="button" onClick={share} className="tap inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-accent transition hover:bg-surface-2">
              <Share2 className="h-4 w-4" aria-hidden /> Share the notes
            </button>
          ) : undefined
        }
      >
        Two weeks
      </Title>
      <section className="rounded-2xl border border-line bg-surface p-4">
        {p.total === 0 ? (
          <p className="text-sm leading-relaxed text-fg-muted">Nothing logged in the last two weeks.</p>
        ) : (
          <>
            <ol className="flex h-20 items-end gap-1" aria-label="Slips a day, the last two weeks">
              {p.days.map((d) => (
                <li key={d.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${formatInTz(Date.parse(`${d.key}T12:00:00Z`), "UTC", { weekday: "short", month: "short", day: "numeric" })}: ${d.count}`}>
                  <span className={cn("w-full rounded-t-[5px]", d.count === 0 ? "bg-surface-2" : isGoodDay(d) ? "bg-accent/70" : "bg-beacon/80")} style={{ height: d.count === 0 ? 3 : `${Math.max(12, (d.count / most) * 100)}%` }} />
                  <span className={cn("text-[10px] font-semibold leading-none", d.today ? "text-fg" : "text-fg-subtle")} aria-hidden>
                    {d.letter}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">
              <span className="font-semibold text-fg">{slipsWord(p.total)}</span> in two weeks: {p.thisWeek} in the last 7 days, {p.lastWeek} in the 7 before.
              {p.countedDays > 0 ? ` Good days: ${p.goodDays} of ${p.countedDays}.` : ""}
              {p.fixable > 0 ? ` Made right: ${p.fixed} of ${p.fixable}${p.usualFixMin != null ? `, usually within ${spanShort(p.usualFixMin)}` : ""}.` : ""}
            </p>
            {p.thisWeek > data.praise && (
              <p className="mt-2.5 rounded-xl bg-beacon/10 px-3 py-2.5 text-sm leading-relaxed text-fg">
                This week: {slipsWord(p.thisWeek)} logged, {starsWord(data.praise)} given by hand. The +1 beside every slip is for the times it goes right.
              </p>
            )}
            <ul className="mt-3 space-y-1.5">
              {p.top.slice(0, 5).map((t) => (
                <li key={t.key} className="flex items-center gap-2.5 text-sm">
                  <Pic e={t.emoji} className="h-5 w-5 shrink-0" fallback={<Ticket className="h-4 w-4 text-fg-subtle" aria-hidden />} />
                  <span className="min-w-0 flex-1 truncate font-medium text-fg">{t.label}</span>
                  <span className="shrink-0 tabular-nums text-fg-muted">{t.count}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">
              {p.parts
                .filter((x) => x.count > 0)
                .map((x) => `${PART_LABEL[x.part]} ${x.count}`)
                .join(" · ")}
            </p>
          </>
        )}
      </section>

      {/* ── Settings ── */}
      <Title>How it works for {name}</Title>
      <section className="divide-y divide-line rounded-2xl border border-line bg-surface">
        <div className="p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[15px] font-medium text-fg">A good day is this many or fewer</p>
              <p className="text-sm text-fg-muted">Set it where {name} gets there on most days.</p>
            </div>
            <Stepper label="A good day is this many slips or fewer" value={settings.goal} min={0} max={SLIP_GOAL_MOST} onChange={(n) => run(() => saveSlipSettings(kid.id, { goal: n }), { success: `A good day: ${n} or fewer` })} />
          </div>
          {hint && (
            <div className="mt-3 rounded-xl bg-accent/[0.07] px-3 py-2.5">
              <p className="text-sm leading-relaxed text-fg">
                {hint.why === "ease"
                  ? `${name} has been past the line on most days. A goal of ${hint.goal} would have been met on ${hint.met} of the last ${hint.of}: a goal they reach is what keeps it working.`
                  : `${name} has been well under the line. ${hint.goal} or fewer would have been met on ${hint.met} of the last ${hint.of} days.`}
              </p>
              <button type="button" disabled={pending} onClick={() => run(() => saveSlipSettings(kid.id, { goal: hint.goal }), { undo: () => saveSlipSettings(kid.id, { goal: settings.goal }) })} className="tap mt-1 min-h-11 text-sm font-semibold text-accent disabled:opacity-60">
                Set it to {hint.goal}
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-[15px] font-medium text-fg">Stars for a good day</p>
            <p className="text-sm text-fg-muted">
              Given at {clock(landsAt)}, the same evening. {settings.stars > 0 ? `${settings.stars + SLIP_CLEAR_BONUS} for a day with none.` : "0 is none."}
            </p>
          </div>
          <Stepper label="Stars for a good day" value={settings.stars} min={0} max={10} onChange={(n) => run(() => saveSlipSettings(kid.id, { stars: n }), { success: n > 0 ? `${starsWord(n)} for a good day` : "No stars for a good day" })} />
        </div>
        {named.length > 0 && (
          <div className="p-4">
            <p className="text-[15px] font-medium text-fg">Working on</p>
            <p className="mb-2.5 text-sm text-fg-muted">
              Up to {FOCUS_MOST}. They lead your list, and what makes each right shows on {name}&apos;s screen as a reminder. A few named things work better than a long list.
            </p>
            <ChipGroup
              multiple
              value={settings.focus}
              ariaLabel={`What ${name} is working on`}
              onChange={(v) => (v.length > FOCUS_MOST ? toast.error(`${FOCUS_MOST} at the most.`) : run(() => setSlipFocus(kid.id, v), { success: v.length ? "Saved" : "Nothing picked" }))}
              options={named.map((r) => ({ value: r.id, label: r.title }))}
            />
          </div>
        )}
        <Link href="/app/rules" className="tap flex min-h-12 items-center justify-between gap-3 p-4 text-[15px] font-medium text-fg transition hover:bg-surface-2/50">
          The family&apos;s list of slips
          <span className="text-sm text-accent">Change</span>
        </Link>
      </section>

      {/* ── The record ── */}
      {data.slips.length > 0 && (
        <>
          <button type="button" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll} className="tap mt-6 flex min-h-11 w-full items-center justify-between rounded-xl text-left">
            <span className="text-title text-fg">Every slip, two weeks</span>
            <ChevronDown className={cn("h-4 w-4 text-fg-subtle transition-transform duration-300", showAll && "rotate-180")} aria-hidden />
          </button>
          {showAll && <Record slips={data.slips} now={now} tz={tz} todayKey={todayKey} pending={pending} onNote={setNoteFor} onRemove={(s) => run(() => removeSlip(s.id), { undo: () => restoreSlip(s.id) })} />}
        </>
      )}

      <p className="mt-6 text-[13px] leading-relaxed text-fg-subtle">
        Slips show only on {name}&apos;s own screen{data.onBoard ? ", and how many are still to make right shows on the wall's Today" : ""}. These are your family&apos;s notes, not a measurement.{" "}
        <Link href="/app/help?open=slips" className="font-semibold text-accent">
          How slips work
        </Link>
      </p>

      <SlipSheet open={logging} onClose={() => setLogging(false)} kid={{ id: kid.id, name }} choices={choices} today={today.count} goal={settings.goal} allowed={data.allowed} coach={data.coach} />
      <BinSheet open={binning} onClose={() => setBinning(false)} kid={{ id: kid.id, name }} things={settings.things} toFix={open.length} now={now} tz={tz} />
      {cue && <CueSheet key={cue.key} kid={{ id: kid.id, name }} slip={cue} routines={data.routines} onClose={() => setCue(null)} />}
      {noteFor && (
        <Sheet open onClose={() => setNoteFor(null)} title="Note" description={`${noteFor.label} · ${slipWhen(noteFor, now, tz)}. Only grown-ups see this.`}>
          <ActionForm action={saveSlipNote.bind(null, noteFor.id)} className="space-y-4">
            <Field label="Note" htmlFor="slip-note">
              <Input id="slip-note" name="note" maxLength={300} defaultValue={noteFor.note ?? ""} placeholder="After being asked twice" />
            </Field>
            <FormError />
            <SheetActions>
              <SubmitButton>Save</SubmitButton>
            </SheetActions>
          </ActionForm>
        </Sheet>
      )}
    </div>
  );
}

/** Every slip of the two weeks, by day, with its note. Removing one is soft (Undo). */
function Record({ slips, now, tz, todayKey, pending, onNote, onRemove }: { slips: SlipRow[]; now: number; tz: string; todayKey: string; pending: boolean; onNote: (s: SlipRow) => void; onRemove: (s: SlipRow) => void }) {
  const days = new Map<string, SlipRow[]>();
  for (const s of slips) {
    const key = slipDay(s, tz);
    if (!days.has(key)) days.set(key, []);
    days.get(key)!.push(s);
  }
  const dayWords = (key: string) => (key === todayKey ? "Today" : key === addDays(todayKey, -1) ? "Yesterday" : formatInTz(Date.parse(`${key}T12:00:00Z`), "UTC", { weekday: "long", month: "short", day: "numeric" }));
  return (
    <div className="row-settle mt-2 space-y-4">
      {[...days.entries()].map(([key, list]) => (
        <section key={key}>
          <h3 className="mb-1.5 text-sm font-semibold text-fg-muted">
            {dayWords(key)} · {list.length}
          </h3>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {list.map((s) => (
              <li key={s.id} className="flex items-start gap-3 px-3.5 py-2.5">
                <span className="mt-0.5 w-[4.6rem] shrink-0 text-[13px] font-medium tabular-nums text-fg-muted">{formatTimeInTz(Date.parse(s.happened_at), tz)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-medium leading-snug text-fg">{s.label}</span>
                  <span className="block text-[13px] leading-snug text-fg-muted">
                    {s.fixed_at ? `Made right ${slipWhen({ ...s, happened_at: s.fixed_at }, now, tz)}` : s.fix ? "Not made right" : "Nothing to fix"}
                    {s.via === "wall" ? " · logged at the wall" : ""}
                  </span>
                  {s.note && <span className="mt-0.5 block text-[13px] italic leading-snug text-fg-subtle">{s.note}</span>}
                </span>
                <button type="button" onClick={() => onNote(s)} className="tap min-h-11 shrink-0 rounded-xl px-2 text-sm font-semibold text-accent transition hover:bg-surface-2">
                  {s.note ? "Edit note" : "Note"}
                </button>
                <button type="button" disabled={pending} onClick={() => onRemove(s)} aria-label={`Remove this slip: ${s.label}`} className="tap grid min-h-11 w-9 shrink-0 place-items-center rounded-xl text-fg-subtle transition hover:bg-surface-2 hover:text-fg disabled:opacity-60">
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Turn a slip that keeps happening into a step on one of the kid's routines: the reminder
 *  sits where the day already is, with a timer they can see if it helps. */
function CueSheet({ kid, slip, routines, onClose }: { kid: { id: string; name: string }; slip: SlipKindCount; routines: { id: string; name: string }[]; onClose: () => void }) {
  const { run, pending } = useQuickAction();
  const [routine, setRoutine] = useState(routines[0]?.id ?? "");
  const [label, setLabel] = useState((slip.fix ?? slip.label).replace(/\.$/, ""));
  const [minutes, setMinutes] = useState(0);
  const add = () => {
    let id = "";
    run(
      async () => {
        const r = await applyCue(kid.id, { kind: "new_step", routineId: routine, label, minutes });
        if (r.ok) id = r.id ?? "";
        return r;
      },
      { undo: async () => (id ? undoCue(kid.id, id, { added: true }) : { ok: true }), onDone: onClose },
    );
  };
  return (
    <Sheet open onClose={onClose} title="Make it a routine step" description={`"${slip.label}" has happened ${slip.week} times this week. A step puts the reminder where ${kid.name}'s day already is.`}>
      <div className="space-y-5">
        <Field label="Which routine?">
          <ChipGroup value={routine} onChange={(v) => setRoutine(v[0] ?? routine)} options={routines.map((r) => ({ value: r.id, label: r.name }))} />
        </Field>
        <Field label="The step" htmlFor="cue-label" hint="Say what to do, starting with the doing word.">
          <Input id="cue-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
        </Field>
        <Field label="A timer they can see (optional)">
          <Stepper label="Minutes on the timer" value={minutes} min={0} max={45} suffix="min" presets={[0, 5, 10, 15]} onChange={setMinutes} />
        </Field>
        <SheetActions>
          <Button type="button" disabled={pending || !routine || label.trim().length < 2} onClick={add}>
            Add the step
          </Button>
        </SheetActions>
      </div>
    </Sheet>
  );
}
