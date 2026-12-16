"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import type { useKiosk } from "../useKiosk";
import type { KioskChore } from "@/lib/kiosk/types";
import { firstName, type Member } from "@/lib/members";
import { doneOn } from "@/lib/kiosk/choreDay";
import { markKey } from "@/lib/kiosk/crew";
import { cheer, feedback } from "@/lib/kiosk/feedback";
import { earnFact } from "@/lib/kiosk/pinAsk";
import { childSettings } from "@/lib/lantern/day";
import { MemberAvatar } from "../Member";
import { ParentGate } from "../ParentGate";
import { WallPortal } from "../fx/WallPortal";
import { useSoftChecks } from "../fx/useSoftChecks";

type Kiosk = ReturnType<typeof useKiosk>;
type Mark = { member: Member; chore: KioskChore };

/** A check rests this long before a second tap on it counts (a double tap isn't an undo). */
const SETTLE_MS = 900;

export type ChoreMarks = {
  /** Checks on screen that aren't saved yet, as `markKey(member, chore)`. */
  pending: ReadonlySet<string>;
  /** The one that was just ticked (its confetti). */
  burst: string | null;
  /** Tap a chore: tick it, or take a tick back while it can still be taken back. */
  tap: (member: Member, chore: KioskChore) => void;
  /** Stars on screen that aren't saved yet, for one kid. */
  earned: (memberId: string, chores: readonly KioskChore[]) => number;
  /** The PIN pad, when a chore needs a grown-up's OK. Draw it once. */
  gate: ReactNode;
};

/**
 * Checking chores off on Today, the same way the Chores tab does it: the check shows at once and
 * is saved a few seconds later, so a wrong tap can be taken back by tapping it again; one that
 * needs a grown-up's OK asks for the PIN (with what it's for) and is saved right away.
 */
export function useChoreMarks(kiosk: Kiosk): ChoreMarks {
  const [burst, setBurst] = useState<string | null>(null);
  const [approving, setApproving] = useState<Mark | null>(null);
  const soft = useSoftChecks<Mark>((_, m) => kiosk.markChore(m.member.id, m.chore));
  const tickedAt = useRef(new Map<string, number>());
  const state = kiosk.state;

  const mark = useCallback(
    (m: Mark, saveNow: boolean) => {
      const key = markKey(m.member.id, m.chore.id);
      const kid = kiosk.state?.snapshot.children.find((c) => c.id === m.member.id);
      const s = kid ? childSettings(kid) : null;
      feedback("chore-complete", s ? { sound: s.sound, haptics: s.haptics, intensity: s.intensity, say: s.readAloud ? cheer() : undefined } : {});
      if (saveNow) kiosk.markChore(m.member.id, m.chore);
      else {
        tickedAt.current.set(key, Date.now());
        soft.check(key, m);
      }
      if (!s?.reducedMotion) {
        setBurst(key);
        window.setTimeout(() => setBurst((b) => (b === key ? null : b)), 2800);
      }
    },
    [kiosk, soft],
  );

  const tap = useCallback(
    (member: Member, chore: KioskChore) => {
      const st = kiosk.state;
      if (!st) return;
      const key = markKey(member.id, chore.id);
      if (soft.pending.has(key)) {
        // (Still in its five seconds: a tap takes it back, once the check has settled.)
        if (Date.now() - (tickedAt.current.get(key) ?? 0) < SETTLE_MS) return;
        feedback("undo");
        setBurst(null);
        soft.undo(key);
        return;
      }
      if (doneOn(st, member.id).includes(chore.id)) return;
      // "Needs a grown-up's OK": only a kid's check asks, and only when there is a PIN.
      if (member.kind === "child" && chore.requires_approval && st.pinHash) {
        feedback("tap");
        setApproving({ member, chore });
        return;
      }
      mark({ member, chore }, false);
    },
    [kiosk, soft, mark],
  );

  const earned = useCallback(
    (memberId: string, chores: readonly KioskChore[]) => (soft.pending.size ? chores.filter((c) => soft.pending.has(markKey(memberId, c.id))).reduce((n, c) => n + Math.max(0, c.points), 0) : 0),
    [soft.pending],
  );

  const gate =
    approving && state ? (
      <WallPortal>
        <ParentGate
          verify={kiosk.verifyPin}
          ask={{
            whoId: approving.member.id,
            lead: `${firstName(approving.member.name)} says this is done`,
            what: approving.chore.title,
            pic: approving.chore.icon,
            icon: "check",
            facts: ["Chore", ...earnFact(Math.max(0, approving.chore.points))],
            does: "Have a look, then enter your PIN.",
            resume: approving.member.kind === "child" ? { k: "chore", childId: approving.member.id, choreId: approving.chore.id } : { k: "chores" },
          }}
          face={<MemberAvatar member={approving.member} size={40} />}
          onSuccess={() => {
            const a = approving;
            setApproving(null);
            mark(a, true);
          }}
          onCancel={() => setApproving(null)}
        />
      </WallPortal>
    ) : null;

  return { pending: soft.pending, burst, tap, earned, gate };
}
