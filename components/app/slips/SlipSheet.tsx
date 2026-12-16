"use client";

import { useState } from "react";
import { ChevronDown, Sparkles, Star, Ticket, Wind } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { ChipGroup } from "@/components/ui/Chips";
import { Toggle } from "@/components/ui/Toggle";
import { Pic } from "@/components/ui/Pic";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { calmBreath, giveStars } from "@/app/app/(parent)/quick-actions";
import { caughtRight, giveStep, logSlip, nameSlip, removeSlip, type SlipAsk } from "@/app/app/(parent)/slips/slip-actions";
import { SLIP_AREAS, SLIP_COLOR, SLIP_DAY_MOST, SLIP_HARD_DAY, SLIP_LEVELS, SLIP_YOUNGEST, type SlipChoice, type SlipLevel } from "@/lib/slips";
import { STEP_NAME, nth, starWords, type Plan } from "@/lib/discipline";
import { LevelTag, levelTint } from "@/components/app/behavior/parts";
import { cn } from "@/lib/cn";
import { CoachBusy, CoachConcern, CoachNextList, CoachNote, CoachSaid, READING, useCoach, type CoachWriteUp } from "./Coach";

export type SlipKid = { id: string; name: string };

const LEVELS = SLIP_LEVELS.map((l) => ({ value: String(l.level), label: l.name }));

/** What logging this will cost, said before the tap (the family's plan; the database does it). */
function costHint(plan: Plan | undefined, level: SlipLevel): string | null {
  if (!plan?.on) return null;
  if (level === 2 && plan.stars.rule > 0) return `costs ${starWords(plan.stars.rule)}`;
  if (level === 3) return [plan.stars.serious > 0 ? `costs ${starWords(plan.stars.serious)}` : null, plan.serious ? STEP_NAME[plan.serious].toLowerCase() : null].filter(Boolean).join(", ") || null;
  return null;
}

const WHEN = [
  { value: "0", label: "Just now" },
  { value: "15", label: "15 min ago" },
  { value: "60", label: "1 hour ago" },
  { value: "120", label: "2 hours ago" },
];

/** Log a slip for one kid, in one tap: the family's named slips (what this kid is working on
 *  first), then the house rules. Each row has its other half right beside it: a star for
 *  catching them doing it right, as easy to give as the slip.
 *
 *  Something that isn't on the list: say what happened in your own words and Harbor's helper
 *  writes it up (a short blame-free name, what makes it right, a guess at why, what to say and
 *  what to set up so it goes better next time). You read it and change what you like before
 *  anything is logged. Without the helper: two short boxes.
 *
 *  What a slip sets off is the family's plan. The rows say what a tap will cost before it's
 *  tapped, the toast says what Harbor did, and when the plan names a step for this many slips
 *  in a day and the family decides each time, the sheet asks before it closes. */
export function SlipSheet({
  open,
  onClose,
  kid,
  choices,
  today,
  allowed = true,
  coach = false,
  plan,
}: {
  open: boolean;
  onClose: () => void;
  kid: SlipKid;
  choices: SlipChoice[];
  /** Slips logged for them so far today. */
  today: number;
  /** Old enough for slips. */
  allowed?: boolean;
  /** The AI helper is set up. */
  coach?: boolean;
  /** What a slip sets off in this family. */
  plan?: Plan;
}) {
  const { run, pending } = useQuickAction();
  const [note, setNote] = useState("");
  const [ago, setAgo] = useState("0");
  const [extra, setExtra] = useState(false);
  const [text, setText] = useState("");
  const [own, setOwn] = useState(!coach);
  const [label, setLabel] = useState("");
  const [fix, setFix] = useState("");
  const [level, setLevel] = useState("1");
  const [ask, setAsk] = useState<SlipAsk | null>(null);
  const [more, setMore] = useState(false);
  const ai = useCoach(kid.id);
  const full = today >= SLIP_DAY_MOST;
  // The family's own first, then Harbor's list by area (a few areas at first), then the rules.
  const mine = choices.filter((c) => !c.rule && !c.area);
  const areas = SLIP_AREAS.map((a) => ({ name: a.name, list: choices.filter((c) => c.area === a.key) })).filter((g) => g.list.length > 0);
  const groups: { name: string | null; list: SlipChoice[] }[] = [
    { name: null, list: mine },
    ...(more ? areas : areas.slice(0, 1)),
    { name: mine.length || areas.length ? "House rules" : null, list: choices.filter((c) => c.rule) },
  ].filter((g) => g.list.length > 0);

  const close = () => {
    ai.clear();
    setAsk(null);
    onClose();
  };
  const log = (what: { ruleId?: string | null; label?: string | null; emoji?: string | null; fix?: string | null; note?: string | null; keep?: boolean; level?: number }) => {
    let id: string | undefined;
    run(
      async () => {
        let ruleId = what.ruleId ?? null;
        if (what.keep && what.label) {
          const named = await nameSlip({ title: what.label, fix: what.fix ?? "", emoji: what.emoji, level: what.level });
          if (!named.ok) return named;
          ruleId = named.id ?? null;
        }
        const r = await logSlip({ childId: kid.id, ruleId, label: what.label, emoji: what.emoji, fix: what.fix, level: what.level, note: what.note ?? (note.trim() || null), minutesAgo: Number(ago) });
        if (r.ok) id = r.id;
        return r;
      },
      {
        undo: async () => (id ? removeSlip(id) : { ok: true }),
        onDone: (r) => {
          setNote("");
          setAgo("0");
          setText("");
          setLabel("");
          setFix("");
          setLevel("1");
          // The plan names a step for this many in a day, and this family decides each time.
          if (r.ask) {
            ai.clear();
            setAsk(r.ask);
          } else close();
        },
      },
    );
  };
  const caught = (c: SlipChoice) =>
    run(() => caughtRight({ childId: kid.id, what: c.rule ? c.label : c.fix.replace(/\.$/, ""), emoji: c.emoji }), {
      undo: () => giveStars({ childId: kid.id, delta: -1, reason: "Undo", celebrate: false }),
      onDone: close,
    });

  return (
    <Sheet open={open} onClose={close} title={`A slip for ${kid.name}`} description={allowed ? `Tap what happened. It shows on ${kid.name}'s own screen, with what makes it right.` : undefined}>
      {!allowed ? (
        <p className="rounded-xl border border-line bg-surface-2/50 px-3.5 py-3 text-[15px] leading-relaxed text-fg-muted">
          Slips aren&apos;t for kids under {SLIP_YOUNGEST}. At that age a reminder in the moment, and a star when it goes right, do more than a record.
        </p>
      ) : ask ? (
        <div className="row-settle space-y-4">
          <div className="rounded-2xl border border-beacon/45 bg-beacon/10 px-4 py-3.5">
            <p className="text-[15px] font-semibold text-fg">That&apos;s the {nth(ask.at)} slip today</p>
            <p className="mt-1 text-sm leading-relaxed text-fg-muted">
              Your plan&apos;s next step for {kid.name}: <span className="font-semibold text-fg">{STEP_NAME[ask.step].toLowerCase()}</span>. It&apos;s yours to give or to leave. Either way it&apos;s over by the morning, and {kid.name} can see how to end it sooner.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={() => run(() => giveStep(ask.slipId, ask.step), { onDone: close })}>
              Give it
            </Button>
            <Button type="button" variant="secondary" disabled={pending} onClick={close}>
              Not this time
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {full ? (
            <p className="rounded-xl border border-beacon/45 bg-beacon/10 px-3.5 py-3 text-[15px] leading-relaxed text-fg">
              That&apos;s {SLIP_DAY_MOST} today, the most Harbor counts in a day. Tomorrow starts fresh.
            </p>
          ) : today >= SLIP_HARD_DAY ? (
            <div className="rounded-xl border border-beacon/45 bg-beacon/10 px-3.5 py-3">
              <p className="text-[15px] font-semibold text-fg">That&apos;s {today} today</p>
              <p className="mt-0.5 text-sm leading-relaxed text-fg-muted">It may be a hard day. A calm break, or an early night, can do more than another slip.</p>
              <Button type="button" variant="secondary" size="sm" disabled={pending} className="mt-2.5" onClick={() => run(() => calmBreath({ childId: kid.id }), { success: `Calm breath started on ${kid.name}'s wall`, onDone: close })}>
                <Wind className="h-4 w-4 text-accent" aria-hidden /> Start a calm breath
              </Button>
            </div>
          ) : (
            <p className="text-sm font-medium text-fg-muted">
              {today === 0 ? "None today" : today === 1 ? "1 today" : `${today} today`}
              {plan?.on ? " · your plan does the rest, the same every time" : " · a record: nothing else happens by itself"}
            </p>
          )}

          {groups.map((g) => (
          <div key={g.name ?? "own"} className="space-y-2">
          {g.name && <h3 className="text-xs font-semibold uppercase tracking-wide text-fg-subtle">{g.name}</h3>}
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {g.list.map((c) => (
              <li key={c.key} className="flex items-center gap-3 px-3 py-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={levelTint(SLIP_COLOR[c.level])}>
                  <Pic e={c.emoji} className="h-7 w-7" fallback={<Ticket className="h-5 w-5 text-accent" aria-hidden />} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="text-[15px] font-semibold leading-snug text-fg">{c.label}</span>
                    <LevelTag level={c.level} />
                  </span>
                  <span className="block text-[13px] leading-snug text-fg-muted">
                    {c.rule ? "A house rule" : c.fix}
                    {costHint(plan, c.level) ? ` · ${costHint(plan, c.level)}` : ""}
                  </span>
                </span>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => caught(c)}
                  aria-label={`Caught doing it right: ${c.label}. One star for ${kid.name}.`}
                  className="tap flex h-11 shrink-0 items-center gap-1 rounded-xl border border-beacon/45 bg-beacon/10 px-2.5 text-sm font-bold tabular-nums text-fg transition hover:bg-beacon/20 active:scale-[0.97] disabled:opacity-60"
                >
                  +1 <Star className="h-4 w-4 fill-current text-beacon" aria-hidden />
                </button>
                <Button type="button" size="sm" disabled={pending || full} onClick={() => log({ ruleId: c.rule_id, label: c.label, emoji: c.emoji, fix: c.rule ? null : c.fix, level: c.level })} className="h-11 shrink-0 px-3.5" aria-label={`Log a slip: ${c.label}`}>
                  Slip
                </Button>
              </li>
            ))}
          </ul>
          </div>
          ))}
          {areas.length > 1 && (
            <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="tap -mt-2 flex min-h-11 w-full items-center justify-between rounded-xl text-left text-[15px] font-semibold text-accent">
              {more ? "Fewer" : "More: routines, listening, kindness, screens, honesty, safety"}
              <ChevronDown className={cn("h-4 w-4 transition-transform duration-300", more && "rotate-180")} aria-hidden />
            </button>
          )}
          <p className="-mt-2 text-xs leading-relaxed text-fg-subtle">The star is for catching them doing it right. It&apos;s said on their wall.</p>

          <div>
            <button type="button" onClick={() => setExtra((v) => !v)} aria-expanded={extra} className="tap flex min-h-11 w-full items-center justify-between rounded-xl text-left text-[15px] font-semibold text-fg">
              A note, or an earlier time
              <ChevronDown className={cn("h-4 w-4 text-fg-subtle transition-transform duration-300", extra && "rotate-180")} aria-hidden />
            </button>
            {extra && (
              <div className="row-settle space-y-4 pt-1">
                <Field label="Note" htmlFor={`sn-${kid.id}`} hint="Only grown-ups see this. It goes with the next slip you tap.">
                  <Input id={`sn-${kid.id}`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="After being asked twice" />
                </Field>
                <Field label="When">
                  <ChipGroup value={ago} onChange={(v) => setAgo(v[0] ?? "0")} options={WHEN} ariaLabel="When it happened" />
                </Field>
              </div>
            )}
          </div>

          <section className="space-y-3 border-t border-line pt-4">
            <h3 className="text-[15px] font-semibold text-fg">Something else</h3>
            {!own ? (
              <>
                <Field htmlFor={`st-${kid.id}`} hint="Say it the way you'd tell another grown-up. Harbor's helper writes it up for you to check.">
                  <Textarea id={`st-${kid.id}`} value={text} onChange={(e) => setText(e.target.value)} maxLength={1200} rows={3} placeholder="What happened, in your own words" />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" disabled={ai.busy || text.trim().length < 8 || full} onClick={() => ai.ask("write", text)}>
                    <Sparkles className="h-4 w-4" aria-hidden /> Write it up
                  </Button>
                  <button type="button" onClick={() => setOwn(true)} className="tap min-h-11 rounded-xl px-3 text-sm font-semibold text-accent transition hover:bg-surface-2">
                    Write it myself
                  </button>
                </div>
                {ai.busy && <CoachBusy />}
                {ai.error && <p className="text-sm font-medium text-danger">{ai.error}</p>}
                {ai.concern && <CoachConcern text={ai.concern} />}
                {ai.write && <WriteUp key={`${ai.write.label}|${ai.write.fix}`} kid={kid} w={ai.write} plan={plan} pending={pending || full} onLog={(v) => log({ ...v, note: note.trim() || text.trim().slice(0, 300) })} />}
              </>
            ) : (
              <>
                <Field label="What happened" htmlFor={`sl-${kid.id}`} hint={`${kid.name} sees these words. Say what happened, not what they are.`}>
                  <Input id={`sl-${kid.id}`} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} placeholder="Shower time not used for washing" />
                </Field>
                <Field label="What makes it right" htmlFor={`sf-${kid.id}`} hint="One thing they can do now.">
                  <Input id={`sf-${kid.id}`} value={fix} onChange={(e) => setFix(e.target.value)} maxLength={120} placeholder="Wash now: five minutes" />
                </Field>
                <Field label="How big" hint={SLIP_LEVELS[Number(level) - 1].hint + (costHint(plan, Number(level) as SlipLevel) ? `. With your plan it ${costHint(plan, Number(level) as SlipLevel)}.` : ".")}>
                  <ChipGroup value={level} onChange={(v) => setLevel(v[0] ?? "1")} options={LEVELS} ariaLabel="How big a slip" />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" disabled={pending || full || label.trim().length < 2} onClick={() => log({ label, fix: fix.trim() || null, level: Number(level) })}>
                    Log this slip
                  </Button>
                  {coach && (
                    <button type="button" onClick={() => setOwn(false)} className="tap min-h-11 rounded-xl px-3 text-sm font-semibold text-accent transition hover:bg-surface-2">
                      Have Harbor write it up
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}

/** What the helper wrote, for the grown-up to check: the two lines the kid will see (both can
 *  be changed), then what's for the grown-up only. */
function WriteUp({ kid, w, plan, pending, onLog }: { kid: SlipKid; w: CoachWriteUp; plan?: Plan; pending: boolean; onLog: (v: { label: string; fix: string; emoji: string; keep: boolean; level: number }) => void }) {
  const [label, setLabel] = useState(w.label);
  const [fix, setFix] = useState(w.fix);
  const [keep, setKeep] = useState(false);
  const [level, setLevel] = useState(String(w.level ?? 1));
  const cost = costHint(plan, Number(level) as SlipLevel);
  return (
    <div className="row-settle space-y-4 rounded-2xl border border-accent/35 bg-accent/[0.06] p-3.5">
      <div className="flex items-start gap-3">
        <span className="mt-6 grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2">
          <Pic e={w.emoji} className="h-8 w-8" />
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <Field label={`On ${kid.name}'s screen`} htmlFor={`wl-${kid.id}`}>
            <Input id={`wl-${kid.id}`} value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} />
          </Field>
          <Field label="What makes it right" htmlFor={`wf-${kid.id}`}>
            <Input id={`wf-${kid.id}`} value={fix} onChange={(e) => setFix(e.target.value)} maxLength={120} />
          </Field>
        </div>
      </div>
      <Field label="How big" hint={SLIP_LEVELS[Number(level) - 1].hint + (cost ? `. With your plan it ${cost}.` : ".")}>
        <ChipGroup value={level} onChange={(v) => setLevel(v[0] ?? "1")} options={LEVELS} ariaLabel="How big a slip" />
      </Field>
      {w.reading && <CoachSaid label={READING[w.kind]}>{w.reading}</CoachSaid>}
      {w.say && <CoachSaid label="What to say">{w.say}</CoachSaid>}
      {w.next.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">So it goes better next time</p>
          <CoachNextList kidId={kid.id} items={w.next} />
        </div>
      )}
      {w.praise && <CoachSaid label="Catch them doing it right">{w.praise}</CoachSaid>}
      <Toggle checked={keep} onChange={setKeep} label="Keep it on my list" hint="Next time it's one tap." />
      <Button type="button" disabled={pending || label.trim().length < 2} onClick={() => onLog({ label: label.trim(), fix: fix.trim(), emoji: w.emoji, keep, level: Number(level) })} className="w-full">
        Log this slip
      </Button>
      <CoachNote />
    </div>
  );
}
