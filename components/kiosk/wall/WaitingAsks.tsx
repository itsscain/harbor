"use client";

import { useEffect, type CSSProperties } from "react";
import { ChevronRight, Lock, X } from "lucide-react";
import type { Member } from "@/lib/members";
import { firstName } from "@/lib/members";
import { askedAgo, dropWaiting, pruneWaiting, useWaitingAsks, type WaitingAsk } from "@/lib/kiosk/pinAsk";
import { MemberAvatar } from "../Member";
import { KIconButton } from "../ui";

/** Asks nobody answered. A kid tapped something that wants a grown-up's PIN, went to find one,
 *  and the wall went back to Today before anyone came. So it's still here, said in full: who,
 *  what, and how long ago. A tap brings the same PIN pad back; the X puts it away. Each one
 *  waits half an hour (lib/kiosk/pinAsk.ts). */
export function WaitingAsks({ byId, now, onOpen }: { byId: ReadonlyMap<string, Member>; now: number; onOpen: (w: WaitingAsk) => void }) {
  const waiting = useWaitingAsks();
  useEffect(() => {
    pruneWaiting(now, (id) => byId.has(id));
  }, [now, byId]);
  if (waiting.length === 0) return null;
  return (
    <div className="wait-asks" role="status" aria-label="Waiting for a grown-up">
      {waiting.slice(0, 2).map((w, i) => {
        const m = w.ask.whoId ? byId.get(w.ask.whoId) : undefined;
        const pad = w.ask.resume?.k !== "chores";
        return (
          <div key={w.key} className="wait-ask tide-in" style={{ "--i": i } as CSSProperties}>
            <button type="button" className="wait-ask__main" onClick={() => onOpen(w)}>
              {m ? (
                <MemberAvatar member={m} size={44} />
              ) : (
                <span className="wait-ask__lock" aria-hidden>
                  <Lock className="h-5 w-5" strokeWidth={2.3} />
                </span>
              )}
              <span className="min-w-0 flex-1 text-left">
                <span className="wait-ask__title">{m ? `${firstName(m.name)} is waiting for a grown-up` : "Waiting for a grown-up"}</span>
                <span className="wait-ask__body">
                  {w.ask.what}
                  {w.ask.facts?.[0] ? ` · ${w.ask.facts[0]}` : ""} · asked {askedAgo(w.at, now)}
                </span>
              </span>
              <span className="wait-ask__go">
                {pad ? (
                  <>
                    <Lock className="h-4 w-4" strokeWidth={2.5} /> Enter PIN
                  </>
                ) : (
                  <>
                    Open Chores <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
                  </>
                )}
              </span>
            </button>
            <KIconButton variant="ghost" className="rounded-full" aria-label="Put this ask away" onClick={() => dropWaiting(w.key)}>
              <X className="h-5 w-5" />
            </KIconButton>
          </div>
        );
      })}
    </div>
  );
}
