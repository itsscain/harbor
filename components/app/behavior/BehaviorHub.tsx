"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, ScrollText, SlidersHorizontal, Star, Ticket } from "lucide-react";
import type { BehaviorData, BehaviorKid } from "@/lib/behavior-load";
import { MiniAvatar } from "@/components/ui/Chips";
import { Button } from "@/components/ui/primitives";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { giveStars } from "@/app/app/(parent)/quick-actions";
import { saveScore, takeBack } from "@/app/app/(parent)/slips/slip-actions";
import { SlipSheet } from "@/components/app/slips/SlipSheet";
import { NOT_FOR, PRESETS, planLines, presetOf, starWords } from "@/lib/discipline";
import { LEVEL_NAME, greatLine } from "@/lib/grade";
import { slipChoices } from "@/lib/slips";
import { firstName } from "@/lib/members";
import { cn } from "@/lib/cn";
import { ConsequenceList, ScoreRing } from "./parts";
import { PlanSheet } from "./PlanSheet";

function Title({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 mt-7 flex min-h-11 items-center justify-between gap-3 first:mt-0">
      <h2 className="text-title text-fg">{children}</h2>
      {action}
    </div>
  );
}

const slipsWord = (n: number) => (n === 0 ? "No slips today" : n === 1 ? "1 slip today" : `${n} slips today`);

/** Behavior, for the grown-ups: every kid's day in one list (the score, today's slips, what
 *  they set off, with a way to take any of it back), the family's plan, and the day's score.
 *
 *  The page leans the way the evidence does: a star for doing it right sits beside every slip
 *  button, it says when slips outnumber praise, it says when a plan looks like too much for one
 *  kid, and nothing on it can be made long. */
export function BehaviorHub({ data }: { data: BehaviorData }) {
  const { run, pending } = useQuickAction();
  // (A sheet keeps who it was for while it slides away.)
  const [slipKid, setSlipKid] = useState<BehaviorKid | null>(null);
  const [slipOpen, setSlipOpen] = useState(false);
  const [planKey, setPlanKey] = useState(0);
  const [planOpen, setPlanOpen] = useState(false);
  const setSlipFor = (k: BehaviorKid) => {
    setSlipKid(k);
    setSlipOpen(true);
  };
  const { plan, scoring } = data;
  const which = presetOf(plan, data.step);
  const planName = which === "own" ? "Your own plan" : PRESETS.find((p) => p.key === which)!.name;
  const lines = planLines(plan, { age: null, hasThings: true, checkAt: 19 * 60 }, "grownup");
  // (Opened fresh each time, so a change that wasn't saved doesn't linger.)
  const openPlan = () => {
    setPlanKey((n) => n + 1);
    setPlanOpen(true);
  };

  return (
    <div>
      {/* ── Every kid, today ── */}
      {data.kids.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface px-4 py-4 text-[15px] leading-relaxed text-fg-muted">Add a kid in Family first. Their day shows here.</p>
      ) : (
        <ul className="space-y-3">
          {data.kids.map((k) => {
            const name = firstName(k.name);
            const s = k.score;
            return (
              <li key={k.id} className="rounded-2xl border border-line bg-surface p-3.5">
                <Link href={`/app/children/${k.id}?tab=slips`} className="tap flex items-center gap-3 rounded-xl">
                  {s ? <ScoreRing pct={s.pct} line={s.line} size={56} color={k.color} /> : <MiniAvatar kid={k} size={48} />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[16px] font-semibold text-fg">{k.name}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
                    </span>
                    <span className="block text-sm leading-snug text-fg-muted">
                      {s ? (s.pct == null ? "No score yet today" : `${s.level ? `${LEVEL_NAME[s.level]} so far` : `${Math.max(0, s.line - s.pct)} to a good day`}${s.doing ? ` · ${s.doing} done` : ""}`) : k.allowed ? "Their day isn't scored" : "Too young for slips"}
                    </span>
                    <span className={cn("block text-sm leading-snug", k.slips.open > 0 ? "font-medium text-beacon" : "text-fg-muted")}>
                      {slipsWord(k.slips.today)}
                      {k.slips.open > 0 ? ` · ${k.slips.open} to make right` : ""}
                    </span>
                  </span>
                </Link>
                  {k.allowed && (
                    <div className="mt-3 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => run(() => giveStars({ childId: k.id, delta: 1, reason: "Caught doing it right" }), { undo: () => giveStars({ childId: k.id, delta: -1, reason: "Undo", celebrate: false }) })}
                        aria-label={`One star for ${name}: caught doing it right`}
                        className="tap flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-beacon/45 bg-beacon/10 px-2.5 text-sm font-bold text-fg transition hover:bg-beacon/20 active:scale-[0.97] disabled:opacity-60"
                      >
                        +1 <Star className="h-4 w-4 fill-current text-beacon" aria-hidden /> Did it right
                      </button>
                      <Button type="button" size="sm" className="h-11 flex-1 px-3.5" onClick={() => setSlipFor(k)} aria-label={`Log a slip for ${name}`}>
                        <Ticket className="h-4 w-4" aria-hidden /> Slip
                      </Button>
                    </div>
                  )}
                {k.slips.bin && <p className="mt-2 text-sm leading-snug text-fg-muted">{k.slips.bin}</p>}
                <ConsequenceList className="mt-2.5" items={k.consequences} pending={pending} onTakeBack={(c) => run(() => takeBack(c.id))} />
                {k.signs.map((sign) => (
                  <p key={sign.kind} className="mt-2.5 rounded-xl bg-beacon/10 px-3 py-2.5 text-sm leading-relaxed text-fg">
                    {sign.text}
                  </p>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {data.week.slips > 0 && (
        <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">
          This week, the whole family: {data.week.slips} {data.week.slips === 1 ? "slip" : "slips"} logged, and stars given by hand {data.week.praise === 0 ? "not once" : data.week.praise === 1 ? "once" : `${data.week.praise} times`}. The +1 is for the times it goes right.
        </p>
      )}

      {/* ── The plan ── */}
      <Title
        action={
          <Button type="button" variant="secondary" size="sm" onClick={openPlan}>
            <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden /> {plan.on ? "Change" : "Choose a plan"}
          </Button>
        }
      >
        What a slip brings
      </Title>
      <section className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-[15px] font-semibold text-fg">{planName}</p>
        {plan.on ? (
          <ul className="mt-2 space-y-1.5">
            {lines.map((l) => (
              <li key={l} className="text-sm leading-relaxed text-fg-muted">
                {l}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm leading-relaxed text-fg-muted">A slip is written down and made right, and nothing else happens by itself. Choose a plan and Harbor does the same thing every time: a few stars for a broken rule, and a short step when slips pile up.</p>
        )}
        {plan.on && <p className="mt-3 text-[13px] leading-relaxed text-fg-subtle">Each kid sees this on their own screen, in their own words, with only what applies to them. Everything is over by the next morning, and you can take any of it back.</p>}
      </section>

      {/* ── The day's score ── */}
      <Title>The day&apos;s score</Title>
      <section className="divide-y divide-line rounded-2xl border border-line bg-surface">
        <div className="p-4">
          <Toggle
            checked={scoring.live}
            onChange={(on) => run(() => saveScore({ on }), { undo: () => saveScore({ on: !on }) })}
            label="Score each kid's day"
            hint="A ring on their own screen that fills as the day is earned: what they did, and how each part of the day went."
          />
        </div>
        {scoring.live && (
          <>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-fg">Stars for a good day</p>
                <p className="text-sm text-fg-muted">At or over their own line, given the same evening.</p>
              </div>
              <Stepper label="Stars for a good day" value={scoring.good} min={0} max={50} onChange={(n) => run(() => saveScore({ good: n, great: Math.max(n, scoring.great) }), { success: n > 0 ? `${starWords(n)} for a good day` : "No stars for a good day" })} />
            </div>
            <div className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-[15px] font-medium text-fg">Stars for a great day</p>
                <p className="text-sm text-fg-muted">Halfway from their line to 100 (a line of 70 makes it {greatLine(70)}).</p>
              </div>
              <Stepper label="Stars for a great day" value={scoring.great} min={scoring.good} max={50} onChange={(n) => run(() => saveScore({ great: n }), { success: `${starWords(n)} for a great day` })} />
            </div>
            <div className="p-4">
              <Toggle checked={scoring.number} onChange={(on) => run(() => saveScore({ number: on }), { undo: () => saveScore({ number: !on }) })} label="Kids see the number" hint="Off: they see the ring fill and what the day is called, never a percentage." />
            </div>
          </>
        )}
        <p className="p-4 text-[13px] leading-relaxed text-fg-muted">
          60% is what they did: steps and chores done, of those that came due. 40% is how it went: each part of the day that passes without a slip earns its share, a slip takes some of its own part, and making it right gives half back. Every kid has their own good-day line, set from their own last two weeks; change it on their page.
        </p>
      </section>

      <Title>More</Title>
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
        <li>
          <Link href="/app/rules" className="tap flex min-h-14 items-center gap-3 px-4 py-2.5 transition hover:bg-surface-2/50">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent">
              <ScrollText className="h-5 w-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-fg">The list of slips</span>
              <span className="block text-sm text-fg-muted">What can be logged, what makes each right, and its level.</span>
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
          </Link>
        </li>
      </ul>

      <p className="mt-6 text-[13px] leading-relaxed text-fg-subtle">
        {data.onBoard ? "Slips and scores show on each kid's own screen, and a count on the wall's Today." : "Slips and scores show only on each kid's own screen."} These are your family&apos;s own tallies, not a measurement of a child. {NOT_FOR}
      </p>

      {slipKid && (
        <SlipSheet
          key={slipKid.id}
          open={slipOpen}
          onClose={() => setSlipOpen(false)}
          kid={{ id: slipKid.id, name: firstName(slipKid.name) }}
          choices={slipChoices(data.rules, slipKid.slips.focus)}
          today={slipKid.slips.today}
          allowed={slipKid.allowed}
          coach={data.coach}
          plan={plan}
        />
      )}
      {planKey > 0 && <PlanSheet key={planKey} open={planOpen} onClose={() => setPlanOpen(false)} plan={plan} step={data.step} />}
    </div>
  );
}
