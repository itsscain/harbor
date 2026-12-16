"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { useKiosk } from "../useKiosk";
import { firstName } from "@/lib/members";
import { childColor } from "@/lib/kiosk/colors";
import { RANK_UP } from "@/lib/kiosk/coach";
import { play, speak, speakAfter } from "@/lib/kiosk/feedback";
import { rankNews, type RankNews } from "@/lib/kiosk/rankSeen";
import { kidStanding, voyageOf } from "@/lib/kiosk/voyage";
import { childSettings } from "@/lib/lantern/day";
import { RANKS, standing, toNextWords } from "@/lib/voyage";
import { ChildAvatar } from "../ChildAvatar";
import { WallPortal } from "../fx/WallPortal";
import { RANK_ICON } from "./RankMark";

type Kiosk = ReturnType<typeof useKiosk>;

/** How long a new rank stays up when nobody touches it. */
const SHOWN_MS = 11_000;
/** A new rank waits this long after the tick that earned it, so the tick's own moment (the
 *  check, the stars rolling up) is over first: one thing at a time. */
const AFTER_TICK_MS = 1400;

/**
 * A NEW RANK, said once. The wall watches where every kid stands on the voyage; when one goes
 * up it shows a card (who, the rank, what they did to get there, what it brings) with one soft
 * sound and one spoken line. Nothing flashes and nothing has to be answered: it leaves by itself,
 * or with a touch. It waits while the wall is resting or someone is calming down, and at night
 * it's seen and not heard.
 */
export function RankUpLayer({ kiosk, hold, quiet }: { kiosk: Kiosk; /** Not now: the wall is resting, or someone is in a calm-down. */ hold: boolean; /** Quiet hours: seen, not heard. */ quiet: boolean }) {
  const state = kiosk.state;
  const [queue, setQueue] = useState<RankNews[]>([]);
  const pending = useRef<RankNews[]>([]);
  const said = useRef<string | null>(null);

  // Where everyone stands, as one string: the effect below runs only when a rank changes.
  const on = state ? voyageOf(state).on : false;
  const ranks = state && on ? state.snapshot.children.flatMap((c) => { const s = kidStanding(state, c.id); return s ? [`${c.id}:${s.index}`] : []; }).join(",") : "";
  useEffect(() => {
    if (!ranks) return;
    const now: Record<string, number> = {};
    for (const part of ranks.split(",")) {
      const cut = part.lastIndexOf(":");
      now[part.slice(0, cut)] = Number(part.slice(cut + 1));
    }
    const news = rankNews(now);
    if (!news.length) return;
    pending.current.push(...news);
    const t = window.setTimeout(() => {
      const add = pending.current.splice(0);
      if (add.length) setQueue((q) => [...q, ...add.filter((n) => !q.some((x) => x.childId === n.childId && x.to === n.to))]);
    }, AFTER_TICK_MS);
    // (Not cleared on a re-run: what's pending is flushed whichever timer gets there first.)
    return () => void t;
  }, [ranks]);

  const first = hold ? null : (queue[0] ?? null);
  const done = useCallback(() => setQueue((q) => q.slice(1)), []);
  const key = first ? `${first.childId}:${first.to}` : null;
  const kid = first && state ? (state.snapshot.children.find((c) => c.id === first.childId) ?? null) : null;

  useEffect(() => {
    if (!key) return;
    const t = window.setTimeout(done, SHOWN_MS);
    return () => window.clearTimeout(t);
  }, [key, done]);
  // Its one sound and its line, once per rank (not again if the card is drawn again).
  useEffect(() => {
    if (!key || !kid || !first || said.current === key) return;
    said.current = key;
    if (quiet) return;
    const s = childSettings(kid);
    play("milestone", s.sound);
    speak(RANK_UP, s.readAloud);
    speakAfter(RANKS[first.to]?.said ?? "", s.readAloud, 500);
  }, [key, kid, first, quiet]);

  if (!first || !state) return null;
  if (!kid) {
    // (A kid who's gone from this wall: nothing to say.)
    return <Skip onSkip={done} />;
  }
  const rank = RANKS[first.to];
  const Mark = RANK_ICON[rank.key];
  const tone = childColor(kid);
  const stand = kidStanding(state, kid.id) ?? standing(rank.at);
  const brings = voyageOf(state).perks[rank.key];
  const name = firstName(kid.name);
  return (
    <WallPortal>
      <div className="rank-up" role="status" aria-live="polite">
        <button type="button" className="rank-up__card" style={{ "--tone": tone } as CSSProperties} onClick={done} data-no-press aria-label={`${name} made ${rank.name}. ${rank.said} Tap to close.`}>
          <span className="rank-up__face" aria-hidden>
            <ChildAvatar child={kid} size={64} rounded="rounded-full" />
            <span className="rank-up__mark">
              <Mark className="h-6 w-6" strokeWidth={2.3} />
            </span>
          </span>
          <span className="min-w-0 flex-1 text-left" aria-hidden>
            <span className="rank-up__kicker">A new rank</span>
            <span className="rank-up__title">
              {name} made {rank.name}
            </span>
            <span className="rank-up__said">{rank.said}</span>
            <span className="rank-up__next">{brings ? `${rank.name} brings: ${brings}` : stand.index === first.to ? `Next: ${toNextWords(stand)}.` : ""}</span>
          </span>
        </button>
      </div>
    </WallPortal>
  );
}

/** Drops a piece of news that has nobody to show it for (in an effect, never while drawing). */
function Skip({ onSkip }: { onSkip: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onSkip, 0);
    return () => window.clearTimeout(t);
  }, [onSkip]);
  return null;
}
