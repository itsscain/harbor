"use client";

import { useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, Check, ChevronDown, ListPlus, MoreHorizontal, Share2, Sparkles, Star, Ticket, Trash2 } from "lucide-react";
import type { KidSlipsData, SlipRow } from "@/lib/slips-load";
import {
  FOCUS_MOST,
  PART_LABEL,
  SLIP_LEVELS,
  addDays,
  binOf,
  binWordsShort,
  openSlips,
  repeatSlips,
  slipChoices,
  slipColor,
  slipDay,
  slipLevel,
  slipPatterns,
  slipSummaryText,
  slipWhen,
  spanShort,
  tallyDay,
  type SlipKindCount,
} from "@/lib/slips";
import { dayKeyInTz, formatInTz, formatTimeInTz } from "@/lib/tz";
import { LINE_MAX, LINE_MIN, greatLine, lineHint, scoreWords } from "@/lib/grade";
import { STEPS, STEP_SHORT, consequencesOf, dayCost, minuteWords, slipCostLine, starWords, type Consequence, type Plan } from "@/lib/discipline";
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
import { applyCue, giveBack, giveStep, removeSlip, restoreSlip, saveSlipNote, saveSlipSettings, setSlipFixed, setSlipFocus, takeBack, undoCue, undoGiveBack } from "@/app/app/(parent)/slips/slip-actions";
import { ConsequenceList, LevelTag, ScoreRing, levelTint } from "@/components/app/behavior/parts";
import { ColorChartCard } from "./SchoolColor";
import { cn } from "@/lib/cn";
import { SlipSheet } from "./SlipSheet";
import { BinSheet } from "./BinSheet";
import { CoachBusy, CoachConcern, CoachNextList, CoachNote, CoachSaid, useCoach } from "./Coach";

const slipsWord = (n: number) => `${n} ${n === 1 ? "slip" : "slips"}`;
const starsWord = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
const trim = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

function Title({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex items-center justify-between gap-3 first:mt-0">
      <h2 className="text-title text-fg">{children}</h2>
      {action}
    </div>
  );
}

/** A kid's behavior, for the grown-ups: the day's score, today's slips and what each set off
 *  (with a way to take any of it back, or to give a step by hand), the bin, the slips that keep
 *  happening (and making one a routine step instead), two weeks of notes, and the settings.
 *  Everything counted here is counted by lib/slips.ts, lib/grade.ts and lib/discipline.ts, the
 *  same rules the wall reads.
 *
 *  The page leans the way the evidence does: a star for doing it right sits beside every slip,
 *  it says when slips outnumber praise, a slip that keeps happening is offered a cue rather
 *  than a consequence, and the line it suggests is one the kid meets on most days. */
export function KidSlipsView({ data }: { data: KidSlipsData }) {
  const { now, tz, kid, settings } = data;
  const name = firstName(kid.name);
  const { run, pending } = useQuickAction();
  const toast = useToast();
  const [logging, setLogging] = useState(false);
  const [binning, setBinning] = useState(false);
  const [cue, setCue] = useState<SlipKindCount | null>(null);
  const [noteFor, setNoteFor] = useState<SlipRow | null>(null);
  const [detail, setDetail] = useState<SlipRow | null>(null);
  const [showAll, setShowAll] = useState(false);
  const coach = useCoach(kid.id);

  const todayKey = dayKeyInTz(now, tz);
  const today = tallyDay(data.slips, kid.id, todayKey, tz);
  const { score, plan, scoring } = data;
  const line = score?.line ?? data.lineSet ?? 70;
  const hint = data.lineSet != null ? lineHint(data.history, kid.id, todayKey, data.lineSet) : null;
  const kept = data.history.filter((d) => d.day < todayKey);
  const keptGood = new Set(kept.filter((d) => d.pct >= d.line).map((d) => d.day));
  const keptDays = new Set(kept.map((d) => d.day));
  const cost = dayCost(data.consequences, kid.id, todayKey);
  const open = openSlips(data.slips, kid.id, now);
  const todays = data.slips.filter((s) => slipDay(s, tz) === todayKey);
  // Today's, plus older ones still to make right: what a grown-up acts on.
  const live = [...open.filter((s) => slipDay(s, tz) !== todayKey), ...[...todays].reverse()];
  const held = binOf(data.bin, kid.id, { slips: data.slips, now });
  const p = slipPatterns(data.slips, kid.id, now, tz);
  const repeats = repeatSlips(p).filter((r) => r.fixable > 0);
  const named = data.rules.filter((r) => r.kind === "slip");
  const choices = slipChoices(data.rules, settings.focus);
  const most = Math.max(1, ...p.days.map((d) => d.count));
  const landsAt = data.landsAt;

  const share = async () => {
    const text = slipSummaryText(name, p, held, now, tz, kept.length ? { good: keptGood.size, of: kept.length } : null);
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
        <div className="flex items-center gap-3.5">
          {score && <ScoreRing pct={score.grade.pct} line={score.line} size={76} />}
          <div className="min-w-0 flex-1">
            <p className="font-display text-[1.45rem] font-extrabold leading-tight text-fg">{score ? scoreWords(score).head : today.count === 0 ? "No slips today" : `${slipsWord(today.count)} today`}</p>
            <p className="mt-0.5 text-sm font-medium text-fg-muted">{score ? `${score.grade.pct == null ? "Nothing has come due yet" : `${score.grade.pct}% so far`} · their line is ${score.line}%` : "A record. Their day isn't scored."}</p>
          </div>
        </div>
        {score && (
          <dl className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-surface-2/60 px-3 py-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">What they did</dt>
              <dd className="text-[15px] font-semibold text-fg">{score.grade.due > 0 ? `${score.grade.done} of ${score.grade.due} done` : "Nothing due yet"}</dd>
            </div>
            <div className="rounded-xl bg-surface-2/60 px-3 py-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">How it went</dt>
              <dd className="text-[15px] font-semibold text-fg">{score.grade.parts > 0 ? `${trim(score.grade.clean)} of ${score.grade.parts} ${score.grade.parts === 1 ? "part" : "parts"} of the day` : "Not counted yet"}</dd>
            </div>
          </dl>
        )}
        {today.count > 0 && (
          <p className={cn("mt-3 text-sm font-medium", today.open > 0 ? "text-beacon" : "text-fg-muted")}>
            {slipsWord(today.count)} today
            {today.open > 0 ? ` · ${today.open} still to make right` : ""}
            {cost.stars > 0 ? ` · cost ${starWords(cost.stars)}` : ""}
          </p>
        )}
        <p className="mt-3 flex items-start gap-2 text-[13px] leading-relaxed text-fg-muted">
          <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 fill-current text-beacon" aria-hidden />
          {score ? (
            <span>
              {score.landed
                ? score.stars > 0
                  ? `Today was settled at ${minuteWords(landsAt)}: ${score.level === "great" ? "a great day" : "a good day"}, ${starsWord(score.stars)}.`
                  : `Today was settled at ${minuteWords(landsAt)}. Nothing is taken for a day under the line.`
                : scoring.good > 0
                  ? `At ${minuteWords(landsAt)}: ${score.line}% or more gives ${name} ${starsWord(scoring.good)}${scoring.great > scoring.good ? `, ${greatLine(score.line)}% or more gives ${scoring.great}` : ""}.`
                  : "Stars for a good day are off. Good days pay off better than slips cost: set them in Behavior."}
            </span>
          ) : (
            <span>
              Switch on the day&apos;s score in{" "}
              <Link href="/app/behavior" className="font-semibold text-accent">
                Behavior
              </Link>{" "}
              and {name} sees their day as a ring that fills, with stars for a good one.
            </span>
          )}
        </p>
        <Button type="button" onClick={() => setLogging(true)} className="mt-3.5 w-full">
          <Ticket className="h-4 w-4" aria-hidden /> Log a slip
        </Button>
      </section>

      {/* ── To act on ── */}
      {live.length > 0 && (
        <>
          <Title>Today, and still to make right</Title>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {live.map((s) => {
              const fixed = !!s.fixed_at;
              return (
                <li key={s.id} className="px-3.5 py-3">
                  <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={levelTint(slipColor(s))}>
                    <Pic e={s.emoji} className="h-7 w-7" fallback={<Ticket className="h-5 w-5 text-fg-muted" aria-hidden />} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-[15px] font-semibold leading-snug text-fg">{s.label}</span>
                      <LevelTag level={slipLevel(s)} />
                    </span>
                    <span className="block text-[13px] leading-snug text-fg-muted">
                      {slipWhen(s, now, tz)}
                      {fixed ? ` · made right ${formatTimeInTz(Date.parse(s.fixed_at!), tz)}${s.fixed_by === "kid" ? `, ${name} says` : ""}` : s.fix ? ` · ${s.fix}` : ""}
                    </span>
                    {slipCostLine(data.consequences, s.id) && <span className="mt-0.5 block text-[13px] font-medium leading-snug text-fg">{slipCostLine(data.consequences, s.id)}</span>}
                    {s.note && <span className="mt-0.5 block text-[13px] italic leading-snug text-fg-subtle">{s.note}</span>}
                  </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-end gap-1.5">
                  <button type="button" onClick={() => setDetail(s)} aria-label={`${s.label}: what it set off, and giving a step`} className="tap inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-semibold text-fg-muted transition hover:bg-surface-2">
                    <MoreHorizontal className="h-4 w-4" aria-hidden /> Steps
                  </button>
                  {fixed ? (
                    <button type="button" disabled={pending} onClick={() => run(() => setSlipFixed(s.id, false), { undo: () => setSlipFixed(s.id, true) })} className="tap min-h-11 shrink-0 rounded-xl px-2.5 text-sm font-semibold text-accent transition hover:bg-surface-2 disabled:opacity-60" aria-label={`Not yet: send "${s.label}" back to ${name}`}>
                      Not yet
                    </button>
                  ) : (
                    <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => run(() => setSlipFixed(s.id, true), { undo: () => setSlipFixed(s.id, false) })} className="h-11 shrink-0" aria-label={`Mark "${s.label}" made right`}>
                      <Check className="h-4 w-4 text-good" strokeWidth={2.6} aria-hidden /> Made right
                    </Button>
                  )}
                  </div>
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

      {/* ── The school color chart ── */}
      <Title>School color chart</Title>
      <ColorChartCard kid={{ id: kid.id, name }} chart={data.chart} rows={data.dayColors} todayKey={data.todayKey} />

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
                  <span className={cn("w-full rounded-t-[5px]", d.count === 0 ? "bg-surface-2" : keptGood.has(d.key) ? "bg-accent/70" : keptDays.has(d.key) ? "bg-beacon/80" : "bg-fg-subtle/45")} style={{ height: d.count === 0 ? 3 : `${Math.max(12, (d.count / most) * 100)}%` }} />
                  <span className={cn("text-[10px] font-semibold leading-none", d.today ? "text-fg" : "text-fg-subtle")} aria-hidden>
                    {d.letter}
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm leading-relaxed text-fg-muted">
              <span className="font-semibold text-fg">{slipsWord(p.total)}</span> in two weeks: {p.thisWeek} in the last 7 days, {p.lastWeek} in the 7 before.
              {kept.length > 0 ? ` Good days: ${keptGood.size} of ${kept.length} kept.` : ""}
              {p.fixable > 0 ? ` Made right: ${p.fixed} of ${p.fixable}${p.usualFixMin != null ? `, usually within ${spanShort(p.usualFixMin)}` : ""}.` : ""}
            </p>
            {p.thisWeek > data.praise && (
              <p className="mt-2.5 rounded-xl bg-beacon/10 px-3 py-2.5 text-sm leading-relaxed text-fg">
                This week: {slipsWord(p.thisWeek)} logged, and stars given by hand {data.praise === 0 ? "not once" : data.praise === 1 ? "once" : `${data.praise} times`}. The +1 beside every slip is for the times it goes right.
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
        {scoring.live && (
          <div className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-fg">Good-day line</p>
                <p className="text-sm text-fg-muted">{data.lineSet == null ? `Harbor sets it from ${name}'s own last two weeks. Now: ${line}%.` : `Set by you. A great day starts at ${greatLine(line)}%.`}</p>
              </div>
              <Stepper label="Good-day line, percent" value={line} min={LINE_MIN} max={LINE_MAX} step={5} suffix="%" onChange={(n) => run(() => saveSlipSettings(kid.id, { line: n }), { success: `Good-day line: ${n}%` })} />
            </div>
            {data.lineSet != null && (
              <button type="button" disabled={pending} onClick={() => run(() => saveSlipSettings(kid.id, { line: null }), { success: "Harbor sets the line", undo: () => saveSlipSettings(kid.id, { line: data.lineSet }) })} className="tap mt-1 min-h-11 text-sm font-semibold text-accent">
                Let Harbor set it
              </button>
            )}
            {hint && (
              <div className="mt-2 rounded-xl bg-accent/[0.07] px-3 py-2.5">
                <p className="text-sm leading-relaxed text-fg">
                  {hint.why === "ease"
                    ? `${name} reached the line on ${hint.met} of the last ${hint.of} days. A line that's met on most days is what keeps it working: ${hint.to}% would fit.`
                    : `${name} reached the line on ${hint.met} of the last ${hint.of} days. It can go up a step, to ${hint.to}%.`}
                </p>
                <button type="button" disabled={pending} onClick={() => run(() => saveSlipSettings(kid.id, { line: hint.to }), { undo: () => saveSlipSettings(kid.id, { line: data.lineSet }) })} className="tap mt-1 min-h-11 text-sm font-semibold text-accent">
                  Set it to {hint.to}%
                </button>
              </div>
            )}
          </div>
        )}
        <Link href="/app/behavior" className="tap flex min-h-12 items-center justify-between gap-3 p-4 text-[15px] font-medium text-fg transition hover:bg-surface-2/50">
          <span className="min-w-0">
            What a slip brings
            <span className="block text-sm font-normal text-fg-muted">{plan.on ? "Your family's plan, the same for every kid." : "Nothing by itself. Choose a plan in Behavior."}</span>
          </span>
          <span className="shrink-0 text-sm text-accent">{plan.on ? "Change" : "Choose"}</span>
        </Link>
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

      <SlipSheet open={logging} onClose={() => setLogging(false)} kid={{ id: kid.id, name }} choices={choices} today={today.count} allowed={data.allowed} coach={data.coach} plan={plan} />
      <BinSheet open={binning} onClose={() => setBinning(false)} kid={{ id: kid.id, name }} things={settings.things} toFix={open.length} now={now} tz={tz} />
      {detail && <SlipDetail key={detail.id} slip={detail} when={slipWhen(detail, now, tz)} consequences={data.consequences} plan={plan} onClose={() => setDetail(null)} />}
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

/** One slip, for a grown-up: what it set off (each can be taken back), and one short step
 *  given by hand. The database gives the step, so the same limits hold as when the plan does
 *  it: one make-up job a day, one clock in the bin, nothing past the next morning. */
function SlipDetail({ slip, when, consequences, plan, onClose }: { slip: SlipRow; when: string; consequences: Consequence[]; plan: Plan; onClose: () => void }) {
  const { run, pending } = useQuickAction();
  const mine = consequencesOf(consequences, slip.id);
  return (
    <Sheet open onClose={onClose} title={slip.label} description={`${SLIP_LEVELS[slipLevel(slip) - 1].name} · ${when}`}>
      <div className="space-y-5">
        <section>
          <h3 className="mb-2 text-[15px] font-semibold text-fg">What it set off</h3>
          {mine.length > 0 ? (
            <ConsequenceList items={mine} pending={pending} onTakeBack={(c) => run(() => takeBack(c.id))} />
          ) : (
            <p className="text-sm leading-relaxed text-fg-muted">{plan.on ? "Nothing: at this level, making it right is the consequence." : "Nothing. Your family has no plan switched on, so a slip is a record."}</p>
          )}
        </section>
        <section>
          <h3 className="text-[15px] font-semibold text-fg">Give a step</h3>
          <p className="mb-2.5 text-sm leading-relaxed text-fg-muted">One short step, by hand. It&apos;s over by the next morning, and their screen shows how to end it sooner.</p>
          <div className="grid grid-cols-2 gap-2">
            {STEPS.map((step) => (
              <Button key={step} type="button" variant="secondary" disabled={pending} onClick={() => run(() => giveStep(slip.id, step))}>
                {STEP_SHORT[step]}
              </Button>
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  );
}
