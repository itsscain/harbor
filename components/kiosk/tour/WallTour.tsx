"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Compass } from "lucide-react";
import { KButton } from "../ui";
import { WallPortal } from "../fx/WallPortal";
import { wantsStillness } from "../fx/transition";
import type { WallTab } from "../wall/WallRail";
import { Lens, TourCard, useSpot, type Side } from "./spot";

export type WallTourStep = {
  id: string;
  /** What it lights: a CSS selector inside the wall. None = the whole wall dims. */
  target?: string;
  /** Light only the first match (one door out of a row of them). */
  first?: boolean;
  /** The tab that has to be open to see it. */
  tab?: WallTab;
  title: string;
  body: string;
  prefer?: Side | Side[];
  pad?: number;
  radius?: number;
};

/** The look around, for THIS family: a home of one grown-up has no people to pick from and no
 *  kids' screens, a home without kids has no Kids tab. Each step is one part and what it's for. */
export function wallTourSteps({ solo, kids, people, offer }: { solo: boolean; kids: boolean; people: boolean; offer: boolean }): WallTourStep[] {
  const steps: WallTourStep[] = [];
  if (offer) {
    steps.push({ id: "welcome", title: "Welcome to your wall", body: "Here's a one-minute look around: what's where, and what everyone can do here." });
  }
  steps.push({
    id: "tabs",
    target: '[data-tour="tabs"]',
    tab: "today",
    title: "Everything has a place",
    body: solo
      ? "The calendar, chores, lists, meals and photos live down this side. Today, at the top, is home."
      : "The calendar, chores, lists, meals and photos live down this side, one tap each. Today, at the top, is home.",
    pad: 6,
    radius: 24,
  });
  steps.push(
    solo
      ? { id: "today", target: '[data-tour="main"]', tab: "today", title: "Your day", body: "The next thing to do, with one Done button. Everything you finish shows the time it was done.", pad: 0, radius: 28 }
      : {
          id: "today",
          target: '[data-tour="main"]',
          tab: "today",
          title: "Today, at a glance",
          body: kids
            ? "Every kid has a spot of their own here, and ticks what's theirs right on it. Beside them: what's on today, and what's for dinner. While a routine's time is open, each kid in it gets one big step."
            : "What's on today, how everyone's day is going, and what's for dinner.",
          pad: 0,
          radius: 28,
        },
  );
  if (people) {
    steps.push({
      id: "people",
      target: '[data-tour="people"]',
      tab: "today",
      title: "One person's day",
      body: "Tap a name to see only what's theirs. Tap Everyone to bring the whole family back.",
      prefer: "below",
      pad: 8,
      radius: 30,
    });
  }
  if (kids) {
    steps.push({
      id: "kids",
      target: '[data-tour="kid-door"]',
      first: true,
      tab: "kids",
      title: "Every kid has their own screen",
      body: "A kid taps their name to open it. They get one step at a time, their own boat that sails as they finish, and the stars they've earned.",
      prefer: "right",
      pad: 8,
      radius: 34,
    });
  }
  steps.push({
    id: "utilities",
    target: '[data-tour="utilities"]',
    tab: "today",
    title: "Sleep and Settings",
    body: "Sleep dims the wall right now. It also rests by itself when nobody's using it, and wakes with a touch. Settings opens with your PIN.",
    pad: 6,
    radius: 24,
  });
  steps.push({
    id: "phone",
    title: "The rest is on your phone",
    body: "Add routines, chores, events and photos in the Harbor app. They show up here in about a second. To see this again, open Settings, then Show me around.",
  });
  return steps;
}

/** A look around the wall. One soft lens glides from part to part while the rest dims; a card says
 *  what the part is for. The wall underneath can't be touched until it's finished or skipped, so
 *  nobody wanders off halfway. Offered once on a new wall; replayed from Settings. */
export function WallTour({
  steps,
  offer = false,
  onTab,
  onDone,
}: {
  steps: WallTourStep[];
  /** First run: the first card asks before it starts. */
  offer?: boolean;
  /** Open the tab a step needs. */
  onTab: (tab: WallTab) => void;
  onDone: () => void;
}) {
  const [i, setI] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const titleId = useId();
  const step = steps[Math.min(i, steps.length - 1)];
  const { box, looked } = useSpot(step.target ?? null, step.id, step.first);
  const last = i >= steps.length - 1;
  const asking = offer && i === 0;

  const done = useRef(onDone);
  const tab = useRef(onTab);
  useEffect(() => {
    done.current = onDone;
    tab.current = onTab;
  });
  // Open the tab this step is about (and come home to Today at the end).
  useEffect(() => {
    if (step.tab) tab.current(step.tab);
  }, [step.id, step.tab]);

  const finish = useCallback(() => {
    if (wantsStillness()) {
      tab.current("today");
      done.current();
      return;
    }
    setLeaving(true);
    window.setTimeout(() => {
      tab.current("today");
      done.current();
    }, 260);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setI((n) => Math.min(steps.length - 1, n + 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish, steps.length]);

  // (The welcome isn't one of the parts: the dots count what there is to see.)
  const parts = offer ? steps.length - 1 : steps.length;
  const at = offer ? i - 1 : i;

  return (
    <WallPortal>
      <div className="tour" data-leaving={leaving || undefined}>
        {/* Nothing under the tour answers a touch. */}
        <div className="tour__catch" />
        <Lens box={box} pad={step.pad ?? 8} radius={step.radius ?? 26} />
        <TourCard box={box} ready={looked} prefer={step.prefer} labelledBy={titleId}>
          <div className="tour__panel">
            <div key={step.id} className="tide-fade">
              {asking ? (
                <p className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-[0.1em] text-kwater">
                  <Compass className="h-[18px] w-[18px]" strokeWidth={2.3} /> A look around
                </p>
              ) : (
                <ol className="tour__dots" aria-label={`Part ${at + 1} of ${parts}`}>
                  {Array.from({ length: parts }, (_, n) => (
                    <li key={n} data-on={n === at || undefined} data-seen={n < at || undefined} />
                  ))}
                </ol>
              )}
              <h2 id={titleId} className="mt-3 text-balance font-display text-[27px] font-extrabold leading-[1.12] tracking-tight text-ktext">
                {step.title}
              </h2>
              <p className="mt-2 text-pretty text-[18px] font-medium leading-[1.45] text-kmute">{step.body}</p>
            </div>
            <div className="mt-5 flex items-center gap-2.5">
              {asking ? (
                <>
                  <KButton variant="ghost" onClick={finish} className="flex-1">
                    Not now
                  </KButton>
                  <KButton variant="primary" onClick={() => setI(1)} className="flex-[1.5]">
                    Show me around <ArrowRight className="h-[18px] w-[18px]" />
                  </KButton>
                </>
              ) : (
                <>
                  {at > 0 ? (
                    <KButton variant="ghost" onClick={() => setI((n) => Math.max(0, n - 1))} aria-label="Back">
                      <ArrowLeft className="h-[18px] w-[18px]" /> Back
                    </KButton>
                  ) : (
                    <KButton variant="ghost" onClick={finish}>
                      Skip
                    </KButton>
                  )}
                  <span className="flex-1" />
                  {at > 0 && !last && (
                    <KButton variant="ghost" onClick={finish}>
                      Skip
                    </KButton>
                  )}
                  {last ? (
                    <KButton variant="primary" onClick={finish} className="min-w-[8.5rem]">
                      <Check className="h-[18px] w-[18px]" strokeWidth={2.6} /> Done
                    </KButton>
                  ) : (
                    <KButton variant="primary" onClick={() => setI((n) => Math.min(steps.length - 1, n + 1))} className="min-w-[8.5rem]">
                      Next <ArrowRight className="h-[18px] w-[18px]" />
                    </KButton>
                  )}
                </>
              )}
            </div>
          </div>
        </TourCard>
      </div>
    </WallPortal>
  );
}
