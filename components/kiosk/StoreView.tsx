"use client";

import { useRef, useState, type CSSProperties } from "react";
import { Gift, Lock, ShieldCheck, Star } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskStoreItem } from "@/lib/kiosk/types";
import { activeGroundingFor, untilWords } from "@/lib/kiosk/grounding";
import { trustedNow, tzOf } from "@/lib/kiosk/time";
import { feedback, haptic, speak, play, HAPTIC } from "@/lib/kiosk/feedback";
import { cn } from "@/lib/cn";
import { kidPace } from "@/lib/kiosk/voyage";
import { daysFor, paceWords } from "@/lib/voyage";
import { Confetti } from "./Confetti";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { Ring } from "./fx/Ring";
import { Rolling } from "./fx/Rolling";
import { KidScreen } from "./child/KidScreen";
import { ParentGate } from "./ParentGate";
import { WallPortal } from "./fx/WallPortal";
import { rewardsNeedOk } from "@/lib/rewards";
import { TimeOffReward } from "./child/TimeOffReward";
import { timeOffLine, useTimeOff } from "./child/useTimeOff";
import { ChildAvatar } from "./ChildAvatar";
import { firstName } from "@/lib/members";
import { starFacts } from "@/lib/kiosk/pinAsk";

type Kiosk = ReturnType<typeof useKiosk>;
type Settings = { sound: boolean; haptics: boolean; readAloud: boolean };

const stars = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;

/** The reward store. Spending takes a second look on purpose: the first tap shows what's left
 *  after, the second one spends. (Waiting a beat is the hard part — so the app does it too.)
 *
 *  Grounded, the store still OPENS. A grounding pauses a kid's rewards, so they sit on the shelf
 *  marked paused, with when they open again; and the one thing stars can do meanwhile, time off
 *  the grounding (a family's choice), is the reward at the top (`TimeOffReward`). */
export function StoreView({ kiosk, childId, tone, settings, resting = null, resumeItemId = null, onClose }: { kiosk: Kiosk; childId: string; tone: string; settings: Settings; /** A house mode that rests the store ("Homework"). */ resting?: string | null; /** A reward that was waiting for a grown-up's PIN: its pad comes straight back. */ resumeItemId?: string | null; onClose: () => void }) {
  const { state } = kiosk;
  const [asking, setAsking] = useState<KioskStoreItem | null>(null);
  const [got, setGot] = useState<KioskStoreItem | null>(null);
  // Waiting for a grown-up's PIN (lib/rewards.ts: the family's choice, on by default with 2+ kids).
  const [okFor, setOkFor] = useState<KioskStoreItem | null>(() => {
    const item = resumeItemId ? (state?.snapshot.store_items ?? []).find((s) => s.id === resumeItemId && s.enabled && s.kind !== "goal") : null;
    return item && item.cost_points <= (state?.points[childId] ?? 0) ? item : null;
  });
  const spending = useRef(false);
  // While a grounding pauses the rewards, stars can still do one thing: take time off it (when
  // the family switched that on). The same offer as on the kid's own banner.
  const [said, setSaid] = useState<string | null>(null);
  const sayTimer = useRef(0);
  // A tap on a paused reward is answered by the line that says when they open again.
  const [nudge, setNudge] = useState(0);
  const kid = state?.snapshot.children.find((c) => c.id === childId) ?? null;
  const offerNow = state ? trustedNow(state) : 0;
  const timeOff = useTimeOff(kiosk, kid, state ? activeGroundingFor(state.snapshot.groundings, childId, offerNow) : null, offerNow, (r) => {
    feedback(r.ok ? "reward" : "soft-error", settings);
    setSaid(timeOffLine(r));
    window.clearTimeout(sayTimer.current);
    sayTimer.current = window.setTimeout(() => setSaid(null), 4400);
  });
  if (!state) return null;

  const points = state.points[childId] ?? 0;
  const needOk = !!state.pinHash && rewardsNeedOk(state.snapshot.household.settings, state.snapshot.children.length);
  const kidName = state.snapshot.children.find((c) => c.id === childId)?.name ?? "They";
  const nowMs = trustedNow(state);
  const reset = activeGroundingFor(state.snapshot.groundings, childId, nowMs);
  // "at 6:00 PM" · "tomorrow at 8:00 AM"
  const backAt = reset?.endsAt != null ? untilWords(reset.endsAt, nowMs, tzOf(state)).replace(/^(\d)/, "at $1") : null;
  const paused = !!reset?.g.pause_rewards;
  // "at 6:00 PM" · "when your grounding ends" · "tomorrow" · "in 3 days"
  const opensAgain = !reset ? "" : backAt ? backAt : reset.openEnded || reset.daysLeft == null ? "when your grounding ends" : reset.lastDay ? "tomorrow" : `in ${reset.daysLeft} days`;
  const items = (state.snapshot.store_items ?? []).filter((s) => s.enabled && (s.child_id === null || s.child_id === childId)).sort((a, b) => a.sort_order - b.sort_order);

  function tap(item: KioskStoreItem) {
    const need = item.cost_points - points;
    if (item.kind === "goal") {
      if (need <= 0) {
        feedback("reward", settings);
        speak("Goal reached! Ask a grown-up to help you get it.", settings.readAloud);
      } else {
        feedback("tap", settings);
        speak(`${need} more ${need === 1 ? "star" : "stars"} to reach your goal!`, settings.readAloud);
      }
      return;
    }
    // Never a dead button: it says how many more it takes.
    if (need > 0) {
      play("error", settings.sound);
      haptic(HAPTIC.errorSoft, settings.haptics);
      speak(`${need} more ${need === 1 ? "star" : "stars"} and it's yours!`, settings.readAloud);
      return;
    }
    feedback("navigate-in", settings);
    setAsking(item);
  }

  /** A paused reward is never a dead button: it says when the rewards open again. */
  function pausedTap() {
    feedback("soft-error", settings);
    speak(`Your rewards open again ${opensAgain}.`, settings.readAloud);
    setNudge((n) => n + 1);
  }

  function spend(item: KioskStoreItem) {
    if (spending.current || item.cost_points > points) return; // one tap, one spend
    spending.current = true;
    window.setTimeout(() => (spending.current = false), 2600);
    kiosk.redeemStoreItem(childId, item);
    feedback("reward", settings);
    speak("You did it", settings.readAloud);
    setAsking(null);
    setGot(item);
    window.setTimeout(() => setGot(null), 3200);
  }

  return (
    <KidScreen
      title="Reward store"
      tone={tone}
      onClose={onClose}
      right={
        <span className="kid-pill !min-h-14 !px-6" aria-label={stars(points)}>
          <Star className="h-6 w-6 fill-current text-kbeacon" />
          <Rolling value={points} className="font-display text-[24px] font-bold" />
        </span>
      }
    >
      {resting && !(paused && reset) ? (
        <div className="tide-in mx-auto flex max-w-md flex-col items-center text-center">
          <span className="flex h-32 w-32 items-center justify-center rounded-full bg-kwater/14 text-kwater">
            <Gift className="h-14 w-14" strokeWidth={1.7} />
          </span>
          <p className="mt-7 text-balance font-display text-[32px] font-extrabold leading-tight text-ktext">The store is resting during {resting.toLowerCase()} time</p>
          <p className="mt-3 text-balance text-[19px] text-kmute">Your stars are safe. It opens again when a grown-up switches back.</p>
        </div>
      ) : paused && reset && (timeOff.offer || items.length > 0) ? (
        <div className="store-open">
          {timeOff.offer && kid && <TimeOffReward grounding={reset} child={kid} now={nowMs} tz={tzOf(state)} points={points} offer={timeOff.offer} needPin={timeOff.needPin} busy={timeOff.busy} onTrade={timeOff.ask} />}
          {items.length > 0 && (
            <section className="tide-in" style={{ "--i": 3 } as CSSProperties} aria-label="Your rewards, paused">
              <div className="store-shelf__head">
                <div className="min-w-0">
                  <h3 className="font-display text-[22px] font-extrabold leading-tight text-ktext">Your rewards</h3>
                  <p className="mt-0.5 text-[16px] text-kmute">{reset.openEnded ? "Paused while you're grounded. Finish your routines to show you're ready." : "Paused while you're grounded. Your stars are safe."}</p>
                </div>
                <span key={nudge} className={cn("store-shelf__when", nudge > 0 && "pin-sway")} data-nudged={nudge > 0 || undefined}>
                  <Lock className="h-4 w-4 shrink-0" strokeWidth={2.4} />
                  Open again {opensAgain}
                </span>
              </div>
              <div className="store-shelf">
                {items.map((item) => (
                  <Pressable key={item.id} haptics={settings.haptics} onClick={pausedTap} className="store-mini" aria-label={`${item.label}, ${stars(item.cost_points)}. Paused: open again ${opensAgain}.`}>
                    <span className="store-mini__pic">
                      <StepPic e={item.emoji ?? "🎁"} />
                    </span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="line-clamp-2 font-display text-[17px] font-bold leading-tight text-ktext">{item.label}</span>
                      <span className="mt-1 flex items-center gap-1 text-[15px] font-bold tabular-nums text-kbeacon">
                        <Star className="h-[15px] w-[15px] fill-current" /> {item.cost_points}
                        {item.kind === "goal" && <span className="font-semibold text-kmute">goal</span>}
                      </span>
                    </span>
                    <Lock className="h-[18px] w-[18px] shrink-0 text-kmute" strokeWidth={2.2} aria-hidden />
                  </Pressable>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : items.length === 0 ? (
        <div className="tide-in mx-auto flex max-w-md flex-col items-center text-center">
          <span className="flex h-32 w-32 items-center justify-center rounded-full bg-kraise text-kmute">
            <Gift className="h-14 w-14" strokeWidth={1.7} />
          </span>
          <p className="mt-7 font-display text-[30px] font-extrabold text-ktext">Nothing here yet</p>
          <p className="mt-2 text-[19px] text-kmute">A grown-up can add rewards in the Harbor app.</p>
        </div>
      ) : (
        <div className="store-grid">
          {items.map((item, i) => (
            <Reward key={item.id} item={item} pace={state ? kidPace(state, childId) : 0} points={points} i={i} haptics={settings.haptics} onTap={() => tap(item)} />
          ))}
        </div>
      )}

      {/* How a trade for time off went (it outlives the card: the trade can end the grounding). */}
      {said && (
        <p key={said} role="status" className="store-said">
          <span className="tide-in">{said}</span>
        </p>
      )}
      {timeOff.gate}

      {asking && (
        <div className="store-ask tide-fade" onClick={() => setAsking(null)}>
          <div className="store-ask__card step-in" role="dialog" aria-modal="true" aria-label={`Get ${asking.label}?`} onClick={(e) => e.stopPropagation()}>
            <span className="store-pic store-pic--big">
              <StepPic e={asking.emoji ?? "🎁"} />
            </span>
            <h3 className="mt-5 text-balance font-display text-[30px] font-extrabold leading-tight text-ktext">{asking.label}?</h3>
            <p className="mt-3 flex items-center justify-center gap-2 text-[19px] font-medium text-kmute">
              <Star className="h-5 w-5 fill-current text-kbeacon" />
              {points} now, {points - asking.cost_points} after
            </p>
            <div className="mt-7 grid w-full grid-cols-2 gap-3.5">
              <button type="button" onClick={() => setAsking(null)} className="kiosk-tap min-h-[68px] rounded-[22px] bg-kraise font-display text-[20px] font-bold text-ktext">
                Not yet
              </button>
              <Pressable
                haptics={settings.haptics}
                onClick={() => {
                  if (!needOk) return spend(asking);
                  feedback("tap", settings);
                  setOkFor(asking);
                }}
                className="store-go flex min-h-[68px] items-center justify-center gap-2 rounded-[22px] font-display text-[20px] font-extrabold"
              >
                {needOk ? (
                  <>
                    <ShieldCheck className="h-5 w-5" strokeWidth={2.4} /> Ask a grown-up
                  </>
                ) : (
                  "Yes, get it"
                )}
              </Pressable>
            </div>
          </div>
        </div>
      )}

      {okFor && (
        <WallPortal>
          <ParentGate
            verify={kiosk.verifyPin}
            ask={{
              whoId: childId,
              lead: `${firstName(kidName)} is asking for`,
              what: okFor.label,
              pic: okFor.emoji,
              icon: "reward",
              facts: starFacts(okFor.cost_points, points),
              does: "Your PIN spends the stars.",
              resume: { k: "reward", childId, itemId: okFor.id },
            }}
            face={kid ? <ChildAvatar child={kid} size={40} rounded="rounded-full" /> : null}
            onSuccess={() => {
              const item = okFor;
              setOkFor(null);
              spend(item);
            }}
            onCancel={() => setOkFor(null)}
          />
        </WallPortal>
      )}

      {got && (
        <button type="button" onClick={() => setGot(null)} className="arrived fixed inset-0 z-[60] flex flex-col items-center justify-center overflow-hidden px-6 text-center" style={{ "--tone": "#f3c064" } as CSSProperties} aria-label="Keep going">
          <span className="arrived__light" aria-hidden />
          <Confetti count={40} spread={460} accent="#f3c064" />
          <span className="store-pic store-pic--huge tide-in relative" style={{ "--i": 1 } as CSSProperties}>
            <StepPic e={got.emoji ?? "🎁"} />
          </span>
          <p className="tide-in relative mt-8 font-display text-[clamp(40px,5vw,58px)] font-extrabold leading-none tracking-tight text-white" style={{ "--i": 4 } as CSSProperties}>
            It&apos;s yours!
          </p>
          <p className="tide-in relative mt-3 text-[22px] font-medium text-white/75" style={{ "--i": 6 } as CSSProperties}>
            {got.label}. Show a grown-up.
          </p>
        </button>
      )}
    </KidScreen>
  );
}

function Reward({ item, points, pace, i, haptics, onTap }: { item: KioskStoreItem; points: number; /** Their usual day of stars (0 = not known yet). */ pace: number; i: number; haptics: boolean; onTap: () => void }) {
  const need = Math.max(0, item.cost_points - points);
  // What's left, said the way a kid can picture it: "about 3 days" of their usual stars.
  const away = need > 0 ? paceWords(daysFor(need, pace)) : null;
  const ready = need === 0;
  const pct = item.cost_points ? Math.min(1, points / item.cost_points) : 1;
  const goal = item.kind === "goal";
  return (
    <Pressable haptics={haptics} onClick={onTap} className="store-card tide-in" data-ready={ready || undefined} style={{ "--i": i + 1 } as CSSProperties} aria-label={`${item.label}, ${stars(item.cost_points)}${ready ? "" : `, ${need} more to go${away ? `, ${away}` : ""}`}`}>
      <span className="store-pic">
        {goal ? (
          <Ring value={pct} size={112} stroke={7} color="#f3c064" track="rgba(255,255,255,.1)" className="store-pic__ring">
            <StepPic e={item.emoji ?? "🎁"} />
          </Ring>
        ) : (
          <StepPic e={item.emoji ?? "🎁"} />
        )}
      </span>
      <span className="flex min-h-[52px] w-full items-center justify-center">
        <span className="line-clamp-2 text-balance font-display text-[20px] font-bold leading-tight text-ktext">{item.label}</span>
      </span>
      <span className="flex items-center gap-1.5 text-[17px] font-bold tabular-nums text-kbeacon">
        <Star className="h-[18px] w-[18px] fill-current" /> {item.cost_points}
        {goal && <span className="font-semibold text-kmute">goal</span>}
      </span>
      {/* How close they are, until it's theirs. */}
      {ready ? (
        <span className={cn("store-go flex min-h-[54px] w-full items-center justify-center rounded-[18px] font-display text-[19px] font-extrabold")}>{goal ? "You reached it!" : "Get it"}</span>
      ) : (
        <span className="relative flex min-h-[54px] w-full items-center justify-center overflow-hidden rounded-[18px] bg-kraise text-[16px] font-bold text-ktext">
          <span className="fill-tide absolute inset-0 origin-left bg-beacon/25" style={{ transform: `scaleX(${pct})` }} aria-hidden />
          <span className="relative">{away ? `${need} more · ${away}` : `${need} more to go`}</span>
        </span>
      )}
    </Pressable>
  );
}
