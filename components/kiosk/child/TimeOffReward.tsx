"use client";

import type { CSSProperties } from "react";
import { Hourglass, ShieldCheck, Star, Volume2 } from "lucide-react";
import type { KioskChild } from "@/lib/kiosk/types";
import { leftWords, spanWords, untilWords, type ActiveGrounding, type TimeOffOffer } from "@/lib/kiosk/grounding";
import { childColor } from "@/lib/kiosk/colors";
import { speak } from "@/lib/kiosk/feedback";
import { GroundedPath } from "./GroundedPath";
import { Pressable } from "../Pressable";
import { HoldButton } from "../fx/HoldButton";
import { Rolling } from "../fx/Rolling";

/** The grounded color (the banner's amber: grounded is never red). */
const STRIP = "#E0A33B";

/** The one reward that's OPEN in a grounded kid's store: stars for time off their grounding.
 *  It reads like any reward (what it is, what it costs, what's left after) with the way back
 *  drawn through it, so getting it visibly pulls the finish line closer. One deliberate act
 *  gets it: a press and hold, or a grown-up's PIN in a home where a grown-up OKs each reward.
 *  Short of stars it says how many more; with nothing left to buy (half is earned back, or it's
 *  nearly over) it says that instead of offering a button that can't work. Tapping the words
 *  reads them aloud, for a kid who isn't reading yet. */
export function TimeOffReward({
  grounding,
  child,
  now,
  tz,
  points,
  offer,
  needPin,
  busy,
  onTrade,
}: {
  grounding: ActiveGrounding;
  child: KioskChild;
  now: number;
  tz: string;
  points: number;
  offer: TimeOffOffer;
  needPin: boolean;
  busy: boolean;
  onTrade: () => void;
}) {
  if (grounding.endsAt == null) return null;
  const what = spanWords(offer.minutes);
  const open = offer.state === "ready" || offer.state === "stars";
  const earned = grounding.g.earned_back_min ?? 0;
  const title = offer.state === "soon" ? "Almost there" : offer.state === "cap" ? "That's all the time you can earn back" : `${what} off your grounding`;
  const until = untilWords(grounding.endsAt, now, tz);
  const left = leftWords(grounding.endsAt, now);
  const stars = (n: number) => `${n} ${n === 1 ? "star" : "stars"}`;
  const hear = () =>
    speak(
      offer.state === "ready"
        ? `${title}. It costs ${stars(offer.stars)}. You have ${points}.`
        : offer.state === "stars"
          ? `${title}. It costs ${stars(offer.stars)}. ${offer.need} more to go.`
          : `${title}. ${left} to go.`,
    );
  return (
    <section className="store-feature tide-in" data-state={offer.state} style={{ "--strip": STRIP, "--me": childColor(child), "--i": 1 } as CSSProperties} aria-label={title}>
      <div className="store-feature__head">
        <button type="button" onClick={hear} className="store-feature__say kiosk-tap" aria-label={`Hear it: ${title}`}>
          <span className="store-feature__pic" aria-hidden>
            <Hourglass strokeWidth={1.8} />
          </span>
          <span className="block min-w-0 flex-1">
            <span className="store-feature__eyebrow">{open ? "Open while you're grounded" : "While you're grounded"}</span>
            <span key={title} className="store-feature__title tide-fade">
              {title}
            </span>
            <span className="store-feature__sub">
              Grounded until {until}. {left} to go.
              {earned > 0 && <b> {spanWords(earned)} earned back.</b>}
            </span>
          </span>
          <Volume2 className="store-feature__ear" aria-hidden />
        </button>
        {open && (
          <span className="store-feature__price" aria-label={`${offer.stars} ${offer.stars === 1 ? "star" : "stars"}`}>
            <Star className="fill-current" /> {offer.stars}
          </span>
        )}
      </div>

      <GroundedPath grounding={grounding} child={child} now={now} tz={tz} strip={STRIP} />

      {open && (
        <div key={offer.state} className="store-feature__foot tide-fade">
          {offer.state === "ready" ? (
            <>
              <p className="store-feature__math">
                <Star className="fill-current text-kbeacon" />
                <span>
                  <Rolling value={points} /> now, <Rolling value={points - offer.stars} /> after
                </span>
              </p>
              {needPin ? (
                <Pressable haptics disabled={busy} onClick={onTrade} className="store-go store-feature__go">
                  <ShieldCheck strokeWidth={2.4} /> Ask a grown-up
                </Pressable>
              ) : (
                <HoldButton onHold={onTrade} disabled={busy} caption={null} className="store-go store-feature__go">
                  Hold to take {what} off
                </HoldButton>
              )}
            </>
          ) : (
            <>
              <p className="store-feature__math">Steps and chores earn stars.</p>
              <span className="store-feature__need" aria-label={`${offer.need} more stars to go`}>
                <span className="fill-tide" style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, points / offer.stars))})` }} aria-hidden />
                <span className="relative">
                  <b className="tabular-nums">{offer.need}</b> more to go
                </span>
              </span>
            </>
          )}
        </div>
      )}
    </section>
  );
}
