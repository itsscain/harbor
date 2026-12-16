"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { BookOpen, Check, ClipboardCheck, HandHeart, ListChecks, Sun, CalendarCheck, type LucideIcon } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { firstName } from "@/lib/members";
import { speak } from "@/lib/kiosk/feedback";
import { VOYAGE_OPEN } from "@/lib/kiosk/coach";
import { kidStanding, kidWeek, typicalStepOf, voyageOf } from "@/lib/kiosk/voyage";
import { doneToday } from "@/lib/lantern/day";
import { dayLetter } from "@/lib/slips";
import { MILES, RANKS, toNextWords, weekStars, type WeekStanding } from "@/lib/voyage";
import { cn } from "@/lib/cn";
import { KidScreen } from "../child/KidScreen";
import { Rolling } from "../fx/Rolling";
import { useKidBoats } from "../wall/kidBoats";
import { RANK_ICON } from "./RankMark";

type Kiosk = ReturnType<typeof useKiosk>;

/** What moves a boat, said the same way on every wall (the values are lib/voyage.ts MILES). */
const EARN: { icon: LucideIcon; what: string; miles: number }[] = [
  { icon: ListChecks, what: "A step you finish", miles: MILES.step },
  { icon: ClipboardCheck, what: "A chore", miles: MILES.chore },
  { icon: BookOpen, what: "A lesson in Learn", miles: MILES.learn },
  { icon: HandHeart, what: "A grown-up catches you doing it right", miles: MILES.praise },
  { icon: Sun, what: "A good day", miles: MILES.goodDay },
  { icon: CalendarCheck, what: "A full week", miles: MILES.week },
];

/**
 * MY VOYAGE — a kid's own page for their rank: where they are, how far the next rank is, what
 * moves the boat, this week's good days, and the whole ladder. Everything on it is something
 * they did; nothing on it can be lost, and nobody else is on it (lib/voyage.ts says why).
 */
export function VoyageView({ kiosk, child, tone, readAloud, onClose }: { kiosk: Kiosk; child: KioskChild; tone: string; readAloud: boolean; onClose: () => void }) {
  const state = kiosk.state;
  const boat = useKidBoats(kiosk);
  const here = useRef<HTMLLIElement>(null);
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    speak(VOYAGE_OPEN, readAloud);
    // (The ladder opens at where they are.)
    here.current?.scrollIntoView({ block: "center" });
  }, [readAloud]);
  if (!state) return null;

  const stand = kidStanding(state, child.id);
  const v = voyageOf(state);
  const week = kidWeek(state, child.id);
  const name = firstName(child.name);
  // What they've sailed today: the steps and chores ticked so far.
  const choreIds = new Set((state.snapshot.chores ?? []).map((c) => c.id));
  const ticked = doneToday(state, child.id);
  const today = ticked.reduce((n, id) => n + (choreIds.has(id) ? MILES.chore : MILES.step), 0);

  if (!stand) {
    return (
      <KidScreen title="My voyage" tone={tone} onClose={onClose}>
        <p className="max-w-md text-balance text-center text-[22px] font-medium leading-snug text-ktext">Your voyage starts with the next step you finish.</p>
      </KidScreen>
    );
  }
  const Mark = RANK_ICON[stand.rank.key];
  const NextMark = stand.next ? RANK_ICON[stand.next.key] : Mark;
  const brings = stand.next ? v.perks[stand.next.key] : null;
  const mine = v.perks[stand.rank.key];

  return (
    <KidScreen title="My voyage" tone={tone} onClose={onClose}>
      <div className="voyage">
        <div className="voyage__col">
          {/* ── Where they are ── */}
          <section className="voyage-now tide-in" aria-label={`${name} is a ${stand.rank.name}. ${toNextWords(stand)}.`}>
            <div className="voyage-now__top">
              <span className="voyage-now__mark">
                <Mark className="h-10 w-10" strokeWidth={2} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold uppercase tracking-wide text-kmute">Your rank</p>
                <h3 className="truncate font-display text-[36px] font-extrabold leading-tight tracking-tight text-ktext">{stand.rank.name}</h3>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-display text-[34px] font-extrabold leading-none tabular-nums text-ktext">
                  <Rolling value={stand.miles} />
                </p>
                <p className="mt-1 text-[15px] font-semibold text-kmute">sea miles</p>
              </div>
            </div>

            {/* The stretch they're on: their own boat, as far along it as they are. */}
            <div className="voyage-leg" aria-hidden>
              <span className="voyage-leg__end">
                <Mark className="h-5 w-5" strokeWidth={2.2} />
              </span>
              <span className="voyage-leg__sea">
                <span className="voyage-leg__done fill-tide" style={{ transform: `scaleX(${Math.max(0.02, stand.share)})` }} />
                <span className="voyage-leg__boat" style={{ left: `${Math.min(96, Math.max(4, stand.share * 100))}%` }}>
                  <span className="boat-bob block">{boat(child, 62)}</span>
                </span>
              </span>
              <span className="voyage-leg__end" data-next>
                <NextMark className="h-5 w-5" strokeWidth={2.2} />
              </span>
            </div>
            <p className="text-center text-[20px] font-bold text-ktext">{toNextWords(stand)}</p>
            {brings && (
              <p className="voyage-now__brings">
                <b>{stand.next!.name} brings:</b> {brings}
              </p>
            )}
            {!brings && mine && (
              <p className="voyage-now__brings">
                <b>{stand.rank.name} brings:</b> {mine}
              </p>
            )}
            <p className="text-center text-[16px] font-medium text-kmute">{today > 0 ? `Today so far: ${today} ${today === 1 ? "mile" : "miles"}. ` : ""}Miles are yours to keep. Nothing takes them away.</p>
          </section>

          {week && <WeekCard week={week} stars={weekStars(v.week, typicalStepOf(state))} />}

          {/* ── What moves the boat ── */}
          <section className="voyage-card tide-in" style={{ "--i": 2 } as CSSProperties}>
            <h4 className="voyage-card__h">What moves your boat</h4>
            <ul className="voyage-earn">
              {EARN.filter((e) => e.miles !== MILES.week || !!week).map(({ icon: Icon, what, miles }) => (
                <li key={what}>
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
                  <span className="min-w-0 flex-1">{what}</span>
                  <b>
                    {miles} {miles === 1 ? "mile" : "miles"}
                  </b>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {/* ── The whole ladder ── */}
        <section className="voyage-card voyage-chart tide-in" style={{ "--i": 1 } as CSSProperties} aria-label="Every rank">
          <h4 className="voyage-card__h">The voyage</h4>
          <ol className="voyage-ranks">
            {RANKS.map((r, i) => {
              const Icon = RANK_ICON[r.key];
              const at = i === stand.index;
              const reached = i <= stand.index;
              const perk = v.perks[r.key];
              return (
                <li key={r.key} ref={at ? here : undefined} data-reached={reached || undefined} data-here={at || undefined}>
                  <span className="voyage-ranks__node">{reached && !at ? <Check className="h-5 w-5" strokeWidth={3} aria-hidden /> : <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="voyage-ranks__name">
                      <span className="truncate">{r.name}</span>
                      {at && <em>You are here</em>}
                    </span>
                    {perk && <span className="voyage-ranks__perk">{perk}</span>}
                  </span>
                  <span className={cn("voyage-ranks__at", reached && "text-ktext")}>{r.at === 0 ? "Start" : `${r.at.toLocaleString("en-US")} miles`}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </KidScreen>
  );
}

/** This week's good days against the family's goal. A day that didn't make it is just a day:
 *  there are rest days in the goal, and the page says how many are left to use. */
function WeekCard({ week, stars }: { week: WeekStanding; stars: number }) {
  const left = Math.max(0, week.goal - week.good);
  const words = week.made
    ? "A full week. That's the goal."
    : week.reachable
      ? `${left} more good ${left === 1 ? "day makes" : "days make"} a full week.`
      : "This week's goal is out of reach. A new week starts Monday.";
  return (
    <section className="voyage-card tide-in" style={{ "--i": 1 } as CSSProperties} aria-label={`This week: ${week.good} of ${week.goal} good days. ${words}`}>
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="voyage-card__h">This week</h4>
        <p className="text-[16px] font-bold tabular-nums text-ktext">
          {week.good} of {week.goal} good days
        </p>
      </div>
      <ol className="voyage-week" aria-hidden>
        {week.days.map((d) => (
          <li key={d.day} data-state={d.state}>
            <span>{d.state === "good" && <Check className="h-5 w-5" strokeWidth={3} />}</span>
            <small>{dayLetter(d.day)}</small>
          </li>
        ))}
      </ol>
      <p className="text-[16px] font-medium text-kmute" aria-hidden>
        {words}
        {!week.made && week.reachable && stars > 0 ? ` A full week brings ${stars} ${stars === 1 ? "star" : "stars"} and ${MILES.week} miles.` : ""}
      </p>
    </section>
  );
}
