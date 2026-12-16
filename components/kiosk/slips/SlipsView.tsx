"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Lock, Star, Volume2 } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { SLIP_ALL_FIXED, SLIP_FIXED, SLIP_OPEN, pickLine, type AgeBand } from "@/lib/kiosk/coach";
import { trustedNow, tzOf } from "@/lib/kiosk/time";
import { feedback, speak, speakAfter } from "@/lib/kiosk/feedback";
import { kidDayScore, kidScoreWeek, scoring } from "@/lib/kiosk/dayScore";
import { firstName } from "@/lib/members";
import { dayKeyInTz, formatTimeInTz, minutesIntoDayInTz } from "@/lib/tz";
import { SLIP_FIX_DEFAULT, SLIP_LEVELS, goodDayMinute, kidSlips, readSlipSettings, slipLevel, slipWhen, todayWords, type KidSlips, type Slip } from "@/lib/slips";
import { SIGNAL } from "@/lib/signal-colors";
import { greatLine, scoreParts, scoreWords, type KidScore, type ScoreDay, type ScoreSettings } from "@/lib/grade";
import { ageOn, consequenceWords, consequencesOf, minuteWords, oldEnough, planLineLevel, planLines, readPlan, starWords, type PlanKid } from "@/lib/discipline";
import { cn } from "@/lib/cn";
import { KidScreen } from "../child/KidScreen";
import { HoldButton } from "../fx/HoldButton";
import { DrawCheck } from "../fx/DrawCheck";
import { Ring } from "../fx/Ring";
import { WallPortal } from "../fx/WallPortal";
import { solidFill } from "../step/StepStage";
import { StepPic } from "../StepPic";
import { ParentGate } from "../ParentGate";
import { ChildAvatar } from "../ChildAvatar";
import { Bin } from "./Bin";
import { SlipLog } from "./SlipLog";

type Kiosk = ReturnType<typeof useKiosk>;
type Settings = { sound: boolean; haptics: boolean; readAloud: boolean };

/** A kid's day, on their own screen. It leads with what to DO: each slip still to make right
 *  says what happened, when, what makes it right and what it cost or will cost, with a press and
 *  hold for "I made it right". Beside it: the day's score as a ring that fills (what they did,
 *  and how each part of the day went), the week, what a slip brings in this family, what
 *  they're working on, and the bin with exactly when a thing comes back.
 *
 *  It is not a ledger. Only today and what's still to fix are here; a slip nobody fixed lapses
 *  after three days, and a day under the line just says how far there is to go. The littlest
 *  kids get the things to do, the ring and the bin. */
export function SlipsView({ kiosk, child, tone, settings, band, onClose }: { kiosk: Kiosk; child: KioskChild; tone: string; settings: Settings; band: AgeBand; onClose: () => void }) {
  const { state } = kiosk;
  const [, setTick] = useState(0);
  // Cards that were just made right stay a moment, stamped, before they settle into the list.
  const [lingering, setLingering] = useState<string[]>([]);
  const timers = useRef<number[]>([]);
  const [gate, setGate] = useState(false);
  const [logging, setLogging] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setTick((n) => n + 1), 20_000);
    const held = timers.current;
    return () => {
      window.clearInterval(t);
      held.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const say = useCallback(
    (first: string, then?: string) => {
      speak(first, settings.readAloud);
      if (then) speakAfter(then, settings.readAloud, 300);
    },
    [settings.readAloud],
  );
  // Opening it with something to do says so, once.
  const opened = useRef(false);
  const hasOpen = !!state && kidSlips(state.snapshot.slips, state.snapshot.bin_items, child.id, trustedNow(state), tzOf(state)).open.length > 0;
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (hasOpen) speak(SLIP_OPEN, settings.readAloud);
  }, [hasOpen, settings.readAloud]);

  if (!state) return null;
  const now = trustedNow(state);
  const tz = tzOf(state);
  const k = kidSlips(state.snapshot.slips, state.snapshot.bin_items, child.id, now, tz);
  const name = firstName(child.name);
  const little = band === "little";
  // The day's score, and what a slip brings in this family (the plan).
  const score = kidDayScore(state, child);
  const set = scoring(state);
  const plan = readPlan(state.snapshot.household.settings);
  const me: PlanKid = { age: ageOn(child.birthday, now), hasThings: readSlipSettings(child.settings).things.length > 0, checkAt: goodDayMinute(child.settings) };
  const brings = plan.on && !little ? planLines(plan, me, "kid") : [];
  const cons = state.snapshot.consequences;
  const todayKey = dayKeyInTz(now, tz);
  const nowMin = minutesIntoDayInTz(now, tz);
  /** What a slip cost, or will: said before it happens, so nothing is a surprise. */
  const costOf = (s: Slip): string | null => {
    const mine = consequencesOf(cons, s.id);
    const said = mine.map(consequenceWords);
    if (plan.on && !s.fixed_at && oldEnough(plan, me.age)) {
      const paid = mine.find((c) => c.kind === "stars" && c.back < c.stars);
      const until = Date.parse(s.happened_at) + plan.fast * 60_000;
      if (paid && plan.fast > 0 && slipLevel(s) < 3 && now < until) said.push(`Made right by ${formatTimeInTz(until, tz)}, ${Math.ceil(paid.stars / 2)} come back.`);
      if (!mine.length && slipLevel(s) === 1 && plan.stars.undone > 0 && dayKeyInTz(Date.parse(s.happened_at), tz) === todayKey && nowMin < me.checkAt) {
        said.push(`Still undone at ${minuteWords(me.checkAt)}, it costs ${starWords(plan.stars.undone)}.`);
      }
    }
    return said.length ? said.join(" ") : null;
  };
  const netStars = (s: Slip) => consequencesOf(cons, s.id).reduce((n, c) => n + (c.kind === "stars" ? Math.max(0, c.stars - c.back) : 0), 0);

  const fix = (s: Slip) => {
    const last = k.open.length <= 1;
    setLingering((l) => [...l, s.id]);
    kiosk.fixSlip(s.id);
    feedback("chore-complete", { sound: settings.sound, haptics: settings.haptics });
    speak(last ? SLIP_ALL_FIXED : pickLine(SLIP_FIXED), settings.readAloud);
    timers.current.push(window.setTimeout(() => setLingering((l) => l.filter((id) => id !== s.id)), 1900));
  };

  // To make right, plus the ones just stamped; oldest first.
  const stamped = (state.snapshot.slips ?? []).filter((s) => lingering.includes(s.id) && !k.open.some((o) => o.id === s.id));
  const toFix = [...k.open, ...stamped].sort((a, b) => (a.happened_at < b.happened_at ? -1 : 1));
  // Today's others: made right, in the order they happened.
  const settled = k.todays.filter((s) => !toFix.some((o) => o.id === s.id)).reverse();
  const focus = readSlipSettings(child.settings).focus;
  const working = (state.snapshot.house_rules ?? []).filter((r) => r.kind === "slip" && focus.includes(r.id)).sort((a, b) => focus.indexOf(a.id) - focus.indexOf(b.id));

  return (
    <KidScreen
      title={score ? "My day so far" : "Slips"}
      tone={tone}
      onClose={onClose}
      right={
        kiosk.state?.pinHash ? (
          <button type="button" onClick={() => setGate(true)} className="kid-pill kiosk-tap !min-h-14 text-kmute" aria-label={`Grown-ups: add a slip for ${name}`}>
            <Lock className="h-[18px] w-[18px]" /> <span className="kid-home">Add a slip</span>
          </button>
        ) : null
      }
    >
      <div className={cn("slips", little && "slips--little")}>
        <div className="slips__col">
          {toFix.length > 0 ? (
            <>
              <h3 className="slips__h tide-fade">Make it right</h3>
              <ul className="flex flex-col gap-4">
                {toFix.map((s, i) => (
                  <li key={s.id} className="tide-in" style={{ "--i": i + 1 } as CSSProperties}>
                    <SlipCard slip={s} when={slipWhen(s, now, tz)} cost={costOf(s)} tone={tone} onHear={() => say(s.label, s.fix ?? SLIP_FIX_DEFAULT)} onFix={() => fix(s)} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="slip-clear tide-in" role="status">
              <span className="slip-clear__mark" style={{ color: tone }}>
                <DrawCheck className="h-10 w-10" strokeWidth={3} />
              </span>
              <p className="font-display text-[26px] font-extrabold leading-tight text-ktext">{k.today.count > 0 ? "All made right" : "Nothing to make right"}</p>
              <p className="text-[17px] font-medium text-kmute">{k.today.count > 0 ? "Thank you for fixing it." : "Nothing is waiting on you."}</p>
            </div>
          )}

          {settled.length > 0 && (
            <>
              <h3 className="slips__h tide-fade pt-1">Made right today</h3>
              <ul className="flex flex-col gap-2">
                {settled.map((s, i) => (
                  <li key={s.id} className="slip-done tide-in" style={{ "--i": i + 2, "--tone": tone } as CSSProperties}>
                    <span className="slip-done__mark">{s.fixed_at ? <Check className="h-[18px] w-[18px]" strokeWidth={3.2} aria-hidden /> : null}</span>
                    <StepPic e={s.emoji ?? "📝"} className="h-7 w-7 shrink-0 text-[22px]" />
                    <span className="min-w-0 flex-1 truncate text-[17px] font-semibold text-ktext">{s.label}</span>
                    {netStars(s) > 0 && (
                      <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold tabular-nums text-kmute" aria-label={`Cost ${starWords(netStars(s))}`}>
                        −{netStars(s)} <Star className="h-4 w-4 fill-current" aria-hidden />
                      </span>
                    )}
                    <span className="shrink-0 text-[15px] font-medium tabular-nums text-kmute">{slipWhen(s, now, tz)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="slips__col">
          {score ? <ScoreCard s={score} set={set} k={k} tone={tone} checkAt={me.checkAt} /> : !little ? <DayCard k={k} tone={tone} /> : null}
          <Bin held={k.bin} back={k.back} now={now} tz={tz} tone={tone} onSay={say} />
          {!little && score && <WeekCard days={kidScoreWeek(state, child, score)} tone={tone} number={set.number} />}
          {brings.length > 0 && (
            <section className="slip-side tide-in" style={{ "--i": 3 } as CSSProperties} aria-label="What a slip brings">
              <h3 className="slips__h !px-0">What a slip brings</h3>
              <ul className="slip-brings">
                {brings.map((line) => (
                  <li key={line} data-level={planLineLevel(line) ?? undefined}>
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {working.length > 0 && (
            <section className="slip-side tide-in" style={{ "--i": 3 } as CSSProperties}>
              <h3 className="slips__h !px-0">Working on</h3>
              <ul className="mt-2.5 flex flex-col gap-2">
                {working.map((r) => (
                  <li key={r.id}>
                    <button type="button" onClick={() => say(r.detail?.trim() || r.title)} className="slip-work kiosk-tap">
                      <span className="slip-work__pic">{r.emoji ? <StepPic e={r.emoji} className="h-7 w-7 text-[22px]" /> : null}</span>
                      <span className="min-w-0 flex-1 text-left text-[17px] font-semibold leading-snug text-ktext">{r.detail?.trim() || r.title}</span>
                      <Volume2 className="h-[18px] w-[18px] shrink-0 text-kmute/70" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      {gate && (
        <WallPortal>
          <ParentGate
            verify={kiosk.verifyPin}
            ask={{ whoId: child.id, lead: "For a grown-up", what: `Add a slip for ${name}`, icon: "check", does: "Your PIN opens the list of slips.", facts: [] }}
            face={<ChildAvatar child={child} size={40} rounded="rounded-full" />}
            onSuccess={() => {
              setGate(false);
              setLogging(true);
            }}
            onCancel={() => setGate(false)}
          />
        </WallPortal>
      )}
      {logging && (
        <WallPortal>
          <SlipLog kiosk={kiosk} child={child} onClose={() => setLogging(false)} />
        </WallPortal>
      )}
    </KidScreen>
  );
}

/** One slip still to make right: a slip of paper. The picture on its stub, what happened and
 *  when, what makes it right, a button to hear it (never on the action itself), and a press and
 *  hold for "I made it right". Made right, it takes the kid's own color and a stamp. */
function SlipCard({ slip, when, cost, tone, onHear, onFix }: { slip: Slip; when: string; cost: string | null; tone: string; onHear: () => void; onFix: () => void }) {
  const fixed = !!slip.fixed_at;
  return (
    <article className="slip" data-level={slipLevel(slip)} data-fixed={fixed || undefined} style={{ "--tone": tone } as CSSProperties}>
      <span className="slip__stub" aria-hidden>
        <StepPic e={slip.emoji ?? "📝"} className="h-[52px] w-[52px] text-[42px]" />
      </span>
      <div className="slip__body">
        <h4 className="slip__what">{slip.label}</h4>
        <p className="slip__when">
          <span className="slip__level">
            <i aria-hidden />
            {fixed ? "Made right" : SLIP_LEVELS[slipLevel(slip) - 1].name}
          </span>
          {" · "}
          {when}
          {slip.sent_back_at && !fixed ? " · A grown-up looked: not yet" : ""}
        </p>
        <p className="slip__fix">
          <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} aria-hidden />
          <span>{slip.fix ?? SLIP_FIX_DEFAULT}</span>
        </p>
        {cost && <p className="slip__cost">{cost}</p>}
      </div>
      <div className="slip__act">
        <button type="button" onClick={onHear} className="slip__hear kiosk-tap" aria-label={`Hear it: ${slip.label}. ${slip.fix ?? SLIP_FIX_DEFAULT}`}>
          <Volume2 className="h-6 w-6" aria-hidden />
        </button>
        {fixed ? (
          <span className="slip__stamp" role="status">
            <DrawCheck className="h-7 w-7" strokeWidth={3.4} /> Made right
          </span>
        ) : (
          <HoldButton onHold={onFix} className="slip__go font-display" style={solidFill(SIGNAL.green)} aria-label={`I made it right: ${slip.label}. Press and hold.`}>
            I made it right
          </HoldButton>
        )}
      </div>
    </article>
  );
}

/** The day's score: a ring that fills as the day is earned, with the kid's own line marked on
 *  it, the day's name, and the two halves as things they can act on. Never a mark to fail: under
 *  the line it says how far there is to go. */
function ScoreCard({ s, set, k, tone, checkAt }: { s: KidScore; set: ScoreSettings; k: KidSlips; tone: string; checkAt: number }) {
  const g = s.grade;
  const words = scoreWords(s);
  const halves = scoreParts(g);
  const pct = g.pct ?? 0;
  return (
    <section className="slip-side score tide-in" style={{ "--i": 1, "--tone": tone } as CSSProperties} aria-label="My day so far">
      <div className="score__top">
        <span className="score__dial" role="img" aria-label={g.pct == null ? "No score yet" : set.number ? `${pct} out of 100. The good-day line is ${s.line}.` : words.head}>
          <Ring value={pct / 100} size={116} stroke={12} color={tone} track="rgba(255,255,255,.12)">
            {g.pct == null ? (
              <span className="text-[15px] font-bold text-kmute">Not yet</span>
            ) : set.number ? (
              <span className="font-display text-[34px] font-extrabold leading-none tabular-nums text-ktext">
                {pct}
                <span className="text-[18px] font-bold text-kmute">%</span>
              </span>
            ) : s.level === "great" || s.level === "good" ? (
              <Star className="h-10 w-10 fill-current text-kbeacon" aria-hidden />
            ) : null}
          </Ring>
          <span className="score__line" style={{ transform: `rotate(${s.line * 3.6}deg)` }} aria-hidden>
            <span />
          </span>
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[26px] font-extrabold leading-tight text-ktext">{words.head}</p>
          <p className="mt-1 text-[16px] font-medium leading-snug text-kmute">{words.sub}</p>
        </div>
      </div>
      {(halves.doing || g.parts > 0) && (
        <dl className="score__halves">
          {halves.doing && (
            <div>
              <dt>What I did</dt>
              <dd>{halves.doing}</dd>
            </div>
          )}
          {g.partList.some((p) => p.counted) && (
            <div>
              <dt>How it went</dt>
              <dd className="score__parts">
                {g.partList.map((p) => (
                  <span key={p.key} data-state={!p.counted ? (p.when === "ahead" ? "ahead" : "now") : p.credit >= 1 ? "clean" : p.credit > 0 ? "part" : "none"}>
                    {p.label}
                  </span>
                ))}
              </dd>
            </div>
          )}
        </dl>
      )}
      {k.today.count > 0 && <p className="mt-2.5 text-[15px] font-medium text-kmute">{todayWords(k.today).head}. {todayWords(k.today).sub}</p>}
      {s.landed && s.stars > 0 ? (
        <p className="slip-good" role="status">
          <Star className="h-5 w-5 fill-current" aria-hidden />
          {s.level === "great" ? "A great day." : "A good day."} +{starWords(s.stars)}
        </p>
      ) : !s.landed && (set.good > 0 || set.great > 0) ? (
        <p className="mt-2.5 flex items-start gap-2 text-[15px] font-semibold leading-snug text-kbeacon">
          <Star className="mt-0.5 h-4 w-4 shrink-0 fill-current" aria-hidden />
          <span>
            At {minuteWords(checkAt)}: {set.number ? `${s.line}% or more` : "a good day"} earns {starWords(set.good)}{set.great > set.good ? `, ${set.number ? `${greatLine(s.line)}% or more` : "a great day"} earns ${set.great}` : ""}.
          </span>
        </p>
      ) : null}
    </section>
  );
}

/** For a family that doesn't score days: today's slips, counted. */
function DayCard({ k, tone }: { k: KidSlips; tone: string }) {
  const words = todayWords(k.today);
  const order = [...k.todays].reverse(); // as they happened
  return (
    <section className="slip-side tide-in" style={{ "--i": 1, "--tone": tone } as CSSProperties} aria-label="Today">
      <p className="font-display text-[26px] font-extrabold leading-tight text-ktext">{words.head}</p>
      {order.length > 0 && (
        <div className="slip-line" role="img" aria-label={`${k.today.fixed} of ${k.today.count} made right`}>
          {order.map((s) => (
            <span key={s.id} className="slip-pip" data-state={s.fixed_at ? "fixed" : "open"} data-level={slipLevel(s)}>
              {s.fixed_at ? <Check className="h-4 w-4" strokeWidth={3.4} aria-hidden /> : null}
            </span>
          ))}
        </div>
      )}
      <p className="mt-2 text-[16px] font-medium leading-snug text-kmute">{words.sub}</p>
    </section>
  );
}

/** The last seven days as bars: how full each day got, against the line it had. A day at or
 *  over its line takes the kid's color. Nothing is ever wiped, and a day isn't called anything
 *  when it fell short. */
function WeekCard({ days, tone, number }: { days: ScoreDay[]; tone: string; number: boolean }) {
  const kept = days.filter((d) => !d.today && d.pct != null);
  if (!kept.length) return null;
  const good = kept.filter((d) => d.level === "good" || d.level === "great").length;
  return (
    <section className="slip-side tide-in" style={{ "--i": 2, "--tone": tone } as CSSProperties} aria-label="This week">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="slips__h !px-0">Good days</h3>
        <p className="text-[15px] font-semibold tabular-nums text-kmute">
          {good} of the last {kept.length}
        </p>
      </div>
      <ol className="score-week">
        {days.map((d) => (
          <li key={d.key} data-state={d.pct == null ? "none" : d.level === "good" || d.level === "great" ? "good" : "under"} data-today={d.today || undefined} aria-label={d.pct == null ? undefined : number ? `${d.pct} percent` : d.level === "good" || d.level === "great" ? "A good day" : undefined}>
            <span className="score-week__bar">
              <span style={{ height: `${Math.max(6, d.pct ?? 0)}%` }} />
              {d.pct != null && <i style={{ bottom: `${d.line}%` }} />}
            </span>
            <span className="score-week__day">{d.letter}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
