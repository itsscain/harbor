"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRight, Check, Lock, Star, Volume2 } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { SLIP_ALL_FIXED, SLIP_FIXED, SLIP_OPEN, pickLine, type AgeBand } from "@/lib/kiosk/coach";
import { trustedNow, tzOf } from "@/lib/kiosk/time";
import { feedback, speak, speakAfter } from "@/lib/kiosk/feedback";
import { formatClock } from "@/lib/kiosk/calendar";
import { firstName } from "@/lib/members";
import { SLIP_CLEAR_BONUS, SLIP_FIX_DEFAULT, kidSlips, readSlipSettings, slipWhen, todayWords, type KidSlips, type Slip } from "@/lib/slips";
import { cn } from "@/lib/cn";
import { KidScreen } from "../child/KidScreen";
import { HoldButton } from "../fx/HoldButton";
import { DrawCheck } from "../fx/DrawCheck";
import { WallPortal } from "../fx/WallPortal";
import { solidFill } from "../step/StepStage";
import { StepPic } from "../StepPic";
import { ParentGate } from "../ParentGate";
import { ChildAvatar } from "../ChildAvatar";
import { Bin } from "./Bin";
import { SlipLog } from "./SlipLog";

type Kiosk = ReturnType<typeof useKiosk>;
type Settings = { sound: boolean; haptics: boolean; readAloud: boolean };

const stars = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
const clock = (minute: number) => formatClock(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);

/** A kid's slips, on their own screen. It leads with what to DO: each slip still to make right
 *  says what happened, when, and what makes it right, with a press and hold for "I made it
 *  right". Beside it: today against the good-day line, the week's good days, what they're
 *  working on, and the bin with exactly when a thing comes back.
 *
 *  It is not a ledger. Only today and what's still to fix are here; a slip nobody fixed lapses
 *  after three days, and a day past the line just says tomorrow starts fresh. The littlest
 *  kids get only the things to do and the bin. */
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
  const hasOpen = !!state && kidSlips(state.snapshot.slips, state.snapshot.bin_items, child.id, child.settings, trustedNow(state), tzOf(state)).open.length > 0;
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    if (hasOpen) speak(SLIP_OPEN, settings.readAloud);
  }, [hasOpen, settings.readAloud]);

  if (!state) return null;
  const now = trustedNow(state);
  const tz = tzOf(state);
  const k = kidSlips(state.snapshot.slips, state.snapshot.bin_items, child.id, child.settings, now, tz);
  const name = firstName(child.name);
  const little = band === "little";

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
      title="Slips"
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
                    <SlipCard slip={s} when={slipWhen(s, now, tz)} tone={tone} onHear={() => say(s.label, s.fix ?? SLIP_FIX_DEFAULT)} onFix={() => fix(s)} />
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
                    <span className="shrink-0 text-[15px] font-medium tabular-nums text-kmute">{slipWhen(s, now, tz)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <div className="slips__col">
          {!little && <DayCard k={k} tone={tone} />}
          <Bin held={k.bin} back={k.back} now={now} tz={tz} tone={tone} onSay={say} />
          {!little && <WeekCard k={k} tone={tone} />}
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
function SlipCard({ slip, when, tone, onHear, onFix }: { slip: Slip; when: string; tone: string; onHear: () => void; onFix: () => void }) {
  const fixed = !!slip.fixed_at;
  return (
    <article className="slip" data-fixed={fixed || undefined} style={{ "--tone": tone } as CSSProperties}>
      <span className="slip__stub" aria-hidden>
        <StepPic e={slip.emoji ?? "📝"} className="h-[52px] w-[52px] text-[42px]" />
      </span>
      <div className="slip__body">
        <h4 className="slip__what">{slip.label}</h4>
        <p className="slip__when">
          {when}
          {slip.sent_back_at && !fixed ? " · A grown-up looked: not yet" : ""}
        </p>
        <p className="slip__fix">
          <ArrowRight className="h-5 w-5 shrink-0" strokeWidth={2.8} aria-hidden />
          <span>{slip.fix ?? SLIP_FIX_DEFAULT}</span>
        </p>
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
          <HoldButton onHold={onFix} className="slip__go font-display" style={solidFill(tone)} aria-label={`I made it right: ${slip.label}. Press and hold.`}>
            I made it right
          </HoldButton>
        )}
      </div>
    </article>
  );
}

/** Today against the good-day line: a mark per slip (their color once it's made right), the
 *  line where a good day ends, and what a good day earns. Never a score to beat down. */
function DayCard({ k, tone }: { k: KidSlips; tone: string }) {
  const words = todayWords(k.today, k.goal);
  const n = Math.max(k.goal, k.today.count);
  const order = [...k.todays].reverse(); // as they happened
  const set = k.goodDay;
  return (
    <section className="slip-side tide-in" style={{ "--i": 1, "--tone": tone } as CSSProperties} aria-label="Today">
      <p className="font-display text-[26px] font-extrabold leading-tight text-ktext">{words.head}</p>
      <div className="slip-line" role="img" aria-label={`${k.today.count} of ${k.goal} before the good-day line`}>
        {k.goal === 0 && <span className="slip-line__mark" />}
        {Array.from({ length: n }, (_, i) => {
          const s = order[i];
          return (
            <span key={i} className="contents">
              <span className="slip-pip" data-state={!s ? "free" : s.fixed_at ? "fixed" : "open"} data-over={i >= k.goal || undefined}>
                {s?.fixed_at ? <Check className="h-4 w-4" strokeWidth={3.4} aria-hidden /> : null}
              </span>
              {i === k.goal - 1 && <span className="slip-line__mark" />}
            </span>
          );
        })}
      </div>
      <p className="mt-2 text-[16px] font-medium leading-snug text-kmute">{words.sub}</p>
      {set.landed ? (
        <p className="slip-good" role="status">
          <Star className="h-5 w-5 fill-current" aria-hidden />
          {set.stars > 0 ? `A good day. +${stars(set.stars)}` : "A good day."}
        </p>
      ) : set.good && readStars(k) > 0 ? (
        <p className="mt-2.5 flex items-start gap-2 text-[15px] font-semibold leading-snug text-kbeacon">
          <Star className="mt-0.5 h-4 w-4 shrink-0 fill-current" aria-hidden />
          <span>
            A good day earns {stars(readStars(k))} at {clock(set.at)}. A day with none earns {readStars(k) + SLIP_CLEAR_BONUS}.
          </span>
        </p>
      ) : null}
    </section>
  );
}

/** What a good day gives, without the bonus for a day with none. */
const readStars = (k: KidSlips) => (k.goodDay.stars > 0 ? k.goodDay.stars - (k.today.count === 0 ? SLIP_CLEAR_BONUS : 0) : 0);

/** The last seven days as dots: a good day is filled with the kid's color. A day past the line
 *  is simply not filled; a day before anything was counted is faint. Nothing is ever wiped. */
function WeekCard({ k, tone }: { k: KidSlips; tone: string }) {
  if (!k.since) return null;
  const counted = k.week.filter((d) => !d.today && d.key >= k.since!);
  const good = counted.filter((d) => d.state !== "over").length;
  return (
    <section className="slip-side tide-in" style={{ "--i": 2, "--tone": tone } as CSSProperties} aria-label="Good days this week">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="slips__h !px-0">Good days</h3>
        {counted.length > 0 && (
          <p className="text-[15px] font-semibold tabular-nums text-kmute">
            {good} of the last {counted.length}
          </p>
        )}
      </div>
      <ol className="slip-week">
        {k.week.map((d) => {
          const before = d.key < k.since!;
          const state = d.today ? (k.goodDay.landed ? "good" : "today") : before ? "before" : d.state === "over" ? "over" : "good";
          return (
            <li key={d.key} data-state={state} data-today={d.today || undefined}>
              <span className="slip-week__dot">{state === "good" ? <Check className="h-4 w-4" strokeWidth={3.4} aria-hidden /> : null}</span>
              <span className="slip-week__day">{d.letter}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
