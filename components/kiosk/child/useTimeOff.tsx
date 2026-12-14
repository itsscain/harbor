"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { readTimeOff, spanWords, timeOffOffer, type ActiveGrounding, type TimeOffOffer } from "@/lib/kiosk/grounding";
import { rewardsNeedOk } from "@/lib/rewards";
import { ParentGate } from "../ParentGate";
import { WallPortal } from "../fx/WallPortal";
import { ChildAvatar } from "../ChildAvatar";
import { firstName } from "@/lib/members";
import { starFacts } from "@/lib/kiosk/pinAsk";

type Kiosk = ReturnType<typeof useKiosk>;

/** What to say after a trade (or a trade that didn't happen). Plain, and never a scolding. */
export function timeOffLine(r: Awaited<ReturnType<Kiosk["groundTimeOff"]>>): string {
  if (r.ok) return r.ended ? "That was the last of it. Your grounding is over." : `${spanWords(r.tookMin)} off. You earned it.`;
  if (r.reason === "offline") return "That needs the internet. Try again in a little while.";
  if (r.reason === "stars") return `${r.need ?? "A few"} more stars and you can.`;
  if (r.reason === "cap") return "That's all the time you can earn back.";
  if (r.reason === "soon") return "You're almost there. Keep your stars.";
  return "That didn't go through. Try again.";
}

/** Stars for time off a grounding, for whichever screen offers it (a kid's banner, the resting
 *  store): what one trade takes off right now, whether it asks for a grown-up's PIN (the family's
 *  rule for rewards), and `ask()` to do it. The server decides the trade; `onResult` hears how it
 *  went. Render `gate` somewhere: it's the PIN pad while one is wanted. */
export function useTimeOff(
  kiosk: Kiosk,
  child: KioskChild | null | undefined,
  grounding: ActiveGrounding | null,
  now: number,
  onResult: (r: Awaited<ReturnType<Kiosk["groundTimeOff"]>>) => void,
): { offer: TimeOffOffer | null; needPin: boolean; busy: boolean; ask: () => void; gate: ReactNode } {
  const state = kiosk.state;
  const [busy, setBusy] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const heard = useRef(onResult);
  useEffect(() => {
    heard.current = onResult;
  });

  const settings = state?.snapshot.household.settings;
  const offer = state && child && grounding ? timeOffOffer(readTimeOff(settings), grounding, state.points[child.id] ?? 0, now) : null;
  const needPin = !!state?.pinHash && rewardsNeedOk(settings, state.snapshot.children.length);

  const trade = async (approved: boolean) => {
    if (busy || !child) return;
    setBusy(true);
    const r = await kiosk.groundTimeOff(child.id, approved);
    setBusy(false);
    heard.current(r);
  };
  const ask = () => {
    if (!offer || offer.state !== "ready") return;
    if (needPin) setGateOpen(true);
    else void trade(false);
  };
  const gate =
    gateOpen && offer && child ? (
      <WallPortal>
        <ParentGate
          verify={kiosk.verifyPin}
          ask={{
            whoId: child.id,
            lead: `${firstName(child.name)} is asking for`,
            what: `${spanWords(offer.minutes)} off their grounding`,
            icon: "timeoff",
            facts: starFacts(offer.stars, state?.points[child.id] ?? 0),
            does: "Your PIN makes the trade.",
            resume: { k: "timeoff", childId: child.id },
          }}
          face={<ChildAvatar child={child} size={40} rounded="rounded-full" />}
          onSuccess={() => {
            setGateOpen(false);
            void trade(true);
          }}
          onCancel={() => setGateOpen(false)}
        />
      </WallPortal>
    ) : null;
  return { offer, needPin, busy, ask, gate };
}
