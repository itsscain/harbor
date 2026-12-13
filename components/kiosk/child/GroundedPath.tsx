"use client";

import type { CSSProperties } from "react";
import { ShieldCheck, Sprout, Star } from "lucide-react";
import type { KioskChild } from "@/lib/kiosk/types";
import { groundingRoute, routeMarks, spanWords, type ActiveGrounding, type TimeOffOffer } from "@/lib/kiosk/grounding";
import { childColor } from "@/lib/kiosk/colors";
import { formatTimeInTz } from "@/lib/tz";
import { ChildAvatar } from "../ChildAvatar";
import { Pressable } from "../Pressable";
import { HoldButton } from "../fx/HoldButton";

/** The way back, drawn: the whole grounding as one path. It runs from the grounded color to the
 *  kid's OWN color, and at its end is their own face — being ungrounded is getting back to
 *  yourself. The sprout is where they are now and it creeps along as time passes. When stars buy
 *  time off, the face comes closer and the stretch behind it turns their color: the finish line
 *  really moves. No numbers ticking down; just a path getting shorter, with a dot for each hour
 *  (or each day) still to go.
 *
 *  Beside it, when the family switched it on (`offer`): "Take 1 hour off" for stars (a press and
 *  hold, or a grown-up's PIN), or how many more stars it takes — something to work toward. The
 *  store draws the same path with its own, bigger button, so there it comes without one. */
export function GroundedPath({
  grounding,
  child,
  now,
  tz,
  strip,
  points = 0,
  offer = null,
  needPin = false,
  busy = false,
  stack = false,
  onTrade,
}: {
  grounding: ActiveGrounding;
  child: KioskChild;
  now: number;
  tz: string;
  /** The grounded color (the banner's). */
  strip: string;
  /** The stars they have saved. */
  points?: number;
  /** Stars for time off, when this place offers the trade itself. */
  offer?: TimeOffOffer | null;
  /** This family has a grown-up OK every reward: the trade asks for the PIN. */
  needPin?: boolean;
  busy?: boolean;
  /** The trade sits under the path instead of beside it (a narrow place, like the resting store). */
  stack?: boolean;
  onTrade?: () => void;
}) {
  const route = groundingRoute(grounding, now);
  if (!route) return null;
  const me = childColor(child);
  // A mark for each hour, or each day, still to go (when that's a number you can count).
  const marks = routeMarks(route);
  const what = offer ? spanWords(offer.minutes) : "";
  const trade = () => onTrade?.();
  return (
    <div className={stack ? "gpath gpath--stack" : "gpath"} style={{ "--strip": strip, "--me": me, "--now": route.now, "--end": route.end } as CSSProperties}>
      <div
        className="gpath__bar"
        role="img"
        aria-label={`The way back: ${Math.round(route.now * 100)}% of the way${route.earnedMin ? `, ${spanWords(route.earnedMin)} earned back` : ""}. It ends at ${formatTimeInTz(grounding.endsAt!, tz)}.`}
      >
        <div className="gpath__line">
          <span className="gpath__track" />
          <span className="gpath__done" />
          {route.earnedMin > 0 && <span className="gpath__won" />}
          {marks?.at.map((t) => (
            <span key={t} className="gpath__tick" data-unit={marks.unit} style={{ left: `${t * 100}%` }} />
          ))}
          <span className="gpath__you">
            <Sprout className="h-[17px] w-[17px]" strokeWidth={2.4} />
          </span>
          <span className="gpath__home">
            <ChildAvatar child={child} size={38} rounded="rounded-full" />
          </span>
        </div>
      </div>

      {offer &&
        (offer.state === "ready" ? (
          needPin ? (
            <Pressable haptics disabled={busy} onClick={trade} className="gpath__go">
              <span className="gpath__price">
                <Star className="h-[15px] w-[15px] fill-current" /> {offer.stars}
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" strokeWidth={2.4} /> Take {what} off
              </span>
            </Pressable>
          ) : (
            <HoldButton onHold={trade} disabled={busy} caption={null} className="gpath__go" water="color-mix(in srgb, var(--me) 55%, transparent)">
              <span className="gpath__price">
                <Star className="h-[15px] w-[15px] fill-current" /> {offer.stars}
              </span>
              <span>Hold: take {what} off</span>
            </HoldButton>
          )
        ) : offer.state === "stars" ? (
          <div className="gpath__save" aria-label={`${offer.need} more stars takes ${what} off`}>
            <span className="gpath__saveline">
              <Star className="h-[14px] w-[14px] shrink-0 fill-current text-kbeacon" />
              <b className="tabular-nums">{offer.need} more</b> takes {what} off
            </span>
            <span className="gpath__meter">
              <span style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, points / offer.stars))})` }} />
            </span>
          </div>
        ) : (
          <p className="gpath__cap">{offer.state === "soon" ? "Almost there." : "That's all the time you can earn back."}</p>
        ))}
    </div>
  );
}
