"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Hand, Heart, MessageCircle, PartyPopper, Star, Wind, type LucideIcon } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { StepPic } from "./StepPic";
import { feedback } from "@/lib/kiosk/feedback";
import { requestSummary } from "@/lib/command";

type Kiosk = ReturnType<typeof useKiosk>;

type Toast = {
  key: string;
  /** What it is (picks its icon), and the picture a grown-up chose for it, if they did. */
  kind: string;
  emoji?: string | null;
  title: string;
  body?: string | null;
  tint: string;
};

const CMD_STYLE: Record<string, { title: string; tint: string; fx: Parameters<typeof feedback>[0] }> = {
  attention: { title: "Look up!", tint: "#f6b23d", fx: "tab-switch" },
  praise: { title: "Great job!", tint: "#37d39b", fx: "reward" },
  note: { title: "A note for you", tint: "#56c7e0", fx: "navigate-in" },
  calm: { title: "Let's take a calm breath", tint: "#7c6cf0", fx: "break" },
};
const ICON: Record<string, LucideIcon> = { attention: Hand, praise: Star, note: MessageCircle, calm: Wind, yes: PartyPopper, later: Heart };

/**
 * Parent Power on the wall — shows the live "pops" a parent fires from their phone
 * (a note, a praise burst, an attention nudge, or a calm moment) and the outcome of a
 * kid's request (a grown-up said yes / maybe later). "Seen" is tracked in refs, seeded
 * on mount, so nothing replays on a reconnect. Toasts are QUEUED (one at a time), so a
 * burst of pops all show. Request decisions surface whether we watched them go
 * pending→decided live OR they landed between polls / while the wall slept (guarded by
 * decided_at so boot/reconnect never replays old decisions).
 */
export function WallCommandLayer({
  kiosk,
  onStartCalm,
  onPop,
  tone = "dark",
}: {
  kiosk: Kiosk;
  onStartCalm?: () => void;
  /** Something just arrived from a phone: a resting wall wakes up to show it. */
  onPop?: () => void;
  /** "light" for the Lantern's pale UI — a solid white card with dark text. */
  tone?: "dark" | "light";
}) {
  const commands = kiosk.state?.snapshot.wall_commands ?? [];
  const requests = kiosk.state?.snapshot.requests ?? [];

  const seenCmd = useRef<Set<string>>(new Set());
  const seenReq = useRef<Map<string, string>>(new Map());
  const seeded = useRef(false);
  const mountedAt = useRef(Date.now());
  const queue = useRef<Toast[]>([]);
  const showing = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [toast, setToast] = useState<Toast | null>(null);

  const pump = useCallback(() => {
    const next = queue.current.shift();
    if (!next) {
      showing.current = false;
      setToast(null);
      return;
    }
    showing.current = true;
    setToast(next);
    window.clearTimeout(timer.current);
    // (Long enough to read it from across the room.)
    timer.current = window.setTimeout(pump, next.body ? 6800 : 4400);
  }, []);

  const enqueue = useCallback(
    (t: Toast) => {
      queue.current.push(t);
      onPop?.();
      if (!showing.current) pump();
    },
    [pump, onPop],
  );

  // Seed once so pre-existing rows (from the boot pull) never replay as fresh pops.
  if (!seeded.current) {
    for (const c of commands) seenCmd.current.add(c.id);
    for (const r of requests) seenReq.current.set(r.id, r.status);
    seeded.current = true;
  }

  useEffect(() => {
    const now = Date.now();
    // New parent → wall pops.
    for (const c of commands) {
      if (seenCmd.current.has(c.id)) continue;
      seenCmd.current.add(c.id);
      if (new Date(c.expires_at).getTime() <= now) continue; // stale
      const st = CMD_STYLE[c.kind] ?? CMD_STYLE.note;
      feedback(st.fx);
      enqueue({ key: c.id, kind: c.kind in CMD_STYLE ? c.kind : "note", emoji: c.emoji || null, title: st.title, body: c.body, tint: st.tint });
      if (c.kind === "calm") onStartCalm?.();
    }
    // Kid request → decided.
    for (const r of requests) {
      const prev = seenReq.current.get(r.id);
      const decided = r.status !== "pending";
      // A decision the wall didn't personally watch go pending→decided still shows, IF the
      // decision happened since this session mounted (covers a decision landing between the
      // 30s polls, or while the wall was briefly asleep/offline). The server keeps decided
      // rows for 15 min so we can. Boot-seeded rows (prev defined) and genuinely old
      // reconnect rows (decided before mount) never replay.
      const freshDecision =
        decided && r.decided_at != null && Date.parse(r.decided_at) >= mountedAt.current - 5000;
      // (A "stuck on a step" notice was the wall's own: putting it away on a phone isn't an answer to a kid.)
      const shouldToast = decided && r.kind !== "focus_stuck" && (prev === "pending" || (prev === undefined && freshDecision));
      seenReq.current.set(r.id, r.status);
      if (shouldToast) {
        const yes = r.status === "approved";
        feedback(yes ? "reward" : "break");
        enqueue({
          key: `${r.id}:${r.status}`,
          kind: yes ? "yes" : "later",
          title: yes ? "A grown-up said yes!" : "Maybe later",
          body: requestSummary(r.kind, r.amount, r.body),
          tint: yes ? "#37d39b" : "#56c7e0",
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commands, requests]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!toast) return null;
  const Icon = ICON[toast.kind] ?? MessageCircle;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[max(8vh,56px)] z-[46] flex justify-center px-6" role="status" aria-live="polite">
      <div key={toast.key} className="wall-pop" data-light={tone === "light" || undefined} style={{ "--tone": toast.tint } as CSSProperties}>
        <span className="wall-pop__icon">{toast.emoji ? <StepPic e={toast.emoji} className="h-9 w-9 text-[30px]" /> : <Icon className="h-7 w-7" strokeWidth={2.2} />}</span>
        <div className="min-w-0">
          <p className="wall-pop__title">{toast.title}</p>
          {toast.body && <p className="wall-pop__body">{toast.body}</p>}
        </div>
      </div>
    </div>
  );
}
