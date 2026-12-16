"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { Cake, CalendarDays, Check, ChevronRight, Clock3, Flame, Heart, ListChecks, ShieldCheck, Sprout, Star, Ticket, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { KioskChild, KioskState } from "@/lib/kiosk/types";
import { firstName, type Member } from "@/lib/members";
import { markKey, spotDay, type Saving as SavingFor, type SpotTodo } from "@/lib/kiosk/crew";
import { nextBirthday } from "@/lib/kiosk/birthday";
import { childColor, onColor } from "@/lib/kiosk/colors";
import { kidDayScore, scoring } from "@/lib/kiosk/dayScore";
import { stepPlan } from "@/lib/kiosk/routineDay";
import { trustedNow } from "@/lib/kiosk/time";
import { kidMiles, voyageOf } from "@/lib/kiosk/voyage";
import { MILES, standing } from "@/lib/voyage";
import { openSlips, slipsOnBoard } from "@/lib/slips";
import { doneToday } from "@/lib/lantern/day";
import { Confetti } from "../Confetti";
import { MemberAvatar } from "../Member";
import { Pressable } from "../Pressable";
import { StepPic } from "../StepPic";
import { CheckDot } from "../fx/CheckDot";
import { Rolling } from "../fx/Rolling";
import { useBox } from "../fx/useBox";
import { ColorWeek, kidColorWeek } from "../slips/ColorWeek";
import { RankLine } from "../voyage/RankMark";
import type { ChoreMarks } from "./useChoreMarks";
import type { KidBoats } from "./kidBoats";

/** A grounded kid's spot is this warm amber, like their card on the board and their own screen. */
const GROUNDED = "#E0A33B";

type Line = { text: string; tone: "good" | "warn" | "calm" | "mute" | "plain"; icon: LucideIcon | null };
type Row = { k: "live"; label: string; icon: string | null } | { k: "routine"; name: string; left: number } | { k: "chore"; todo: SpotTodo } | { k: "more"; n: number };

/** What a spot's parts measure at each size (the stylesheet's `.spot[data-size]` uses the same
 *  numbers), so the rows that are drawn are the rows that fit. */
const SIZES = {
  dense: { pad: 10, gap: 6, face: 44, head: 46, line: 20, rank: 18, row: 48, week: 13, fact: 0, boat: 0 },
  normal: { pad: 14, gap: 10, face: 56, head: 58, line: 20, rank: 20, row: 56, week: 20, fact: 24, boat: 78 },
  roomy: { pad: 18, gap: 12, face: 68, head: 70, line: 22, rank: 22, row: 62, week: 22, fact: 26, boat: 100 },
} as const;
/** The slips line's height, and the room between two rows. */
const CHIPS = 22;
const ROW_GAP = 2;

/**
 * A KID'S SPOT on Today — theirs all day, in the same place. Between routines it holds what's
 * theirs to do right now (chores they can tick right here, and ones anyone can take), how far
 * along their day is, their stars, their week of colors, what's next for them, and their own boat
 * at its berth. While their routine's time is open the big card takes its place (RightNow.tsx).
 * Nothing on it needs their own screen: that's one tap on their name.
 */
export function KidSpot({
  state,
  child,
  member,
  marks,
  boat,
  streak,
  event,
  dim,
  focus,
  index,
  onOpen,
  onNow,
}: {
  state: KioskState;
  child: KioskChild;
  member: Member;
  marks: ChoreMarks;
  /** Draws their boat (null: boats are switched off on this wall). */
  boat: KidBoats | null;
  /** Days in a row they've finished a routine. */
  streak: number;
  /** The next thing on the calendar that's theirs: "4:30 PM", "Soccer". */
  event: { time: string; title: string } | null;
  dim: boolean;
  focus: boolean;
  index: number;
  onOpen: () => void;
  /** Their routine is open on the board: go there. */
  onNow: (() => void) | null;
}) {
  const [ref, box] = useBox<HTMLElement>();
  const day = spotDay(state, child, marks.pending);
  const { status, live } = day;
  const id = child.id;
  const tone = day.grounded ? GROUNDED : childColor(child);
  const ink = tone.startsWith("#") ? onColor(tone) : "#fff";
  const name = firstName(child.name);

  // How far along the day is, counting what's just been ticked here.
  const waiting = day.todos.filter((t) => marks.pending.has(markKey(id, t.chore.id)));
  const total = status.total;
  const done = Math.min(total, status.done + waiting.filter((t) => !t.anyone).length);
  const points = (state.points[id] ?? 0) + marks.earned(id, day.todos.map((t) => t.chore));
  const allDone = total > 0 && done >= total;

  let line: Line = { text: "Nothing due today", tone: "mute", icon: null };
  if (status.state === "anchor") line = { text: "Taking a calm moment", tone: "calm", icon: Heart };
  else if (day.grounded) line = { text: total ? `Grounded · ${done} of ${total}` : "Grounded", tone: "warn", icon: Sprout };
  else if (allDone) line = { text: "All done today", tone: "good", icon: Check };
  else if (live) line = { text: `${live.routine.name} is open`, tone: "plain", icon: null };
  else if (status.state === "upcoming") line = { text: `${status.routineName ?? "Routine"} ${status.opensLabel ?? "later"}`, tone: "mute", icon: null };
  else if (total > 0) line = { text: `${done} of ${total} today`, tone: "plain", icon: null };

  // Slips stay on a kid's own screen. Only a family that switched the board on sees this, and
  // then only how many are still to make right (and their day's number, if kids see numbers).
  const onBoard = slipsOnBoard(state.snapshot.household.settings);
  const toFix = onBoard ? openSlips(state.snapshot.slips, id, trustedNow(state)).length : 0;
  const dayPct = onBoard && scoring(state).number ? (kidDayScore(state, child)?.grade.pct ?? null) : null;
  const colors = kidColorWeek(state, child);
  const colorWeek = colors?.chart.board ? colors : null;
  const birthday = nextBirthday(child.birthday)?.daysUntil === 0;
  const calm = status.state === "anchor";
  // Their rank on the voyage (lib/voyage.ts). A chore just ticked here counts at once.
  const known = voyageOf(state).on ? kidMiles(state, id) : null;
  const stand = known == null ? null : standing(known + waiting.length * MILES.chore);

  // ── What fits ────────────────────────────────────────────────────────────
  const w = box?.w ?? 240;
  const h = box?.h ?? 420;
  const size = w < 196 || h < 272 ? "dense" : w >= 320 && h >= 400 ? "roomy" : "normal";
  const S = SIZES[size];
  // (Too narrow for the stars beside the name: they go under it, and the line under that.)
  const narrow = w < 248;
  const chips = toFix > 0 || dayPct != null;
  const facts: { key: string; icon: LucideIcon; node: ReactNode }[] = [];
  if (!calm && S.fact) {
    if (day.later && status.state !== "upcoming") facts.push({ key: "later", icon: Clock3, node: `${day.later.name} at ${day.later.at}` });
    if (event) facts.push({ key: "event", icon: CalendarDays, node: <><b className="font-semibold tabular-nums text-ktext/85">{event.time}</b> {event.title}</> });
    if (day.saving) facts.push({ key: "saving", icon: Star, node: <Saving saving={day.saving} points={points} /> });
  }
  const step = live ? stepPlan(live.steps, doneToday(state, id)).now : null;
  const rowsAll: Row[] = calm
    ? []
    : [
        ...(live ? [{ k: "live", label: step?.label ?? live.routine.name, icon: step?.icon ?? null } as Row] : []),
        ...(day.routine ? [{ k: "routine", name: day.routine.name, left: day.routine.left } as Row] : []),
        ...day.todos.map((todo): Row => ({ k: "chore", todo })),
      ];
  // The spot is a column with one gap between its parts (the same numbers the stylesheet uses):
  // the head, the line under it when it's narrow, the slips line, the week, then the body.
  const above = [S.head, narrow ? S.line : 0, stand ? S.rank : 0, chips ? CHIPS : 0, colorWeek ? S.week + (size === "dense" ? 0 : 18) : 0].filter((x) => x > 0);
  const bodyH = Math.max(0, h - S.pad * 2 - above.reduce((a, b) => a + b, 0) - above.length * S.gap);
  const rowsH = (n: number) => (n ? n * (S.row + ROW_GAP) - ROW_GAP : 0);
  const factsH = (n: number) => (n ? n * S.fact : 0);
  /** How many rows fit beside `f` facts. */
  const fit = (f: number) => Math.max(0, Math.floor((bodyH - (f ? factsH(f) + S.gap : 0) + ROW_GAP) / (S.row + ROW_GAP)));
  // Rows come first: a fact gives way before something to do does.
  let factCount = Math.min(facts.length, size === "roomy" ? 3 : 2);
  while (factCount > 0 && fit(factCount) < Math.min(rowsAll.length, 3)) factCount--;
  const can = Math.max(rowsAll.length ? 1 : 0, fit(factCount));
  let rows = rowsAll;
  if (rowsAll.length > can) {
    // (With room for one line, it's the next thing to do; from two, the last says how many more.)
    const keep = rowsAll.slice(0, Math.max(1, can - 1));
    const hiddenToDo = rowsAll.slice(keep.length).filter((r) => r.k !== "chore" || !r.todo.done).length;
    rows = can >= 2 && hiddenToDo > 0 ? [...keep, { k: "more", n: hiddenToDo }] : rowsAll.slice(0, Math.max(1, can));
  }
  const parts = [rowsH(rows.length), factsH(factCount)].filter((x) => x > 0);
  const free = bodyH - parts.reduce((a, b) => a + b, 0) - parts.length * S.gap;
  // Their boat takes the room that's left, when there's enough of it to be a boat.
  const boatSize = boat && S.boat && free >= S.boat * 0.86 ? Math.round(Math.min(S.boat * 1.3, Math.max(S.boat, free * 0.8))) : 0;

  return (
    <article
      ref={ref}
      data-tint={tone}
      data-size={size}
      data-narrow={narrow || undefined}
      data-dim={dim || undefined}
      data-focus={focus || undefined}
      data-done={allDone || undefined}
      aria-label={`${child.name}: ${line.text}`}
      className="spot tide-in"
      style={{ "--tone": tone, "--i": index + 1 } as CSSProperties}
    >
      <Pressable haptics fx="navigate-in" onClick={onOpen} aria-label={`Open ${name}'s day`} className="spot__head">
        <MemberAvatar member={{ ...member, color: tone }} size={S.face} progress={total > 0 ? done / total : null} />
        <span className="spot__who">
          <span className="spot__name">
            <span className="truncate">{name}</span>
            {birthday && <Cake className="h-[18px] w-[18px] shrink-0" strokeWidth={2.3} style={{ color: "var(--tone-ink)" }} aria-label="Birthday today" />}
          </span>
          {!narrow && <StatusLine line={line} />}
          {narrow && <Tally points={points} streak={streak} />}
        </span>
        {!narrow && <Tally points={points} streak={streak} stacked />}
      </Pressable>
      {narrow && <StatusLine line={line} />}
      {stand && <RankLine stand={stand} words={w < 196 ? "none" : narrow ? "name" : "full"} />}

      {chips && (
        <p className="spot__chips">
          {toFix > 0 && (
            <span className="text-kwarn" role="img" aria-label={`${toFix} to make right`}>
              <Ticket className="h-4 w-4" strokeWidth={2.4} aria-hidden />
              {narrow ? toFix : `${toFix} to make right`}
            </span>
          )}
          {dayPct != null && (
            <span className="tabular-nums" role="img" aria-label={`${dayPct} percent so far today`}>
              {dayPct}% so far
            </span>
          )}
        </p>
      )}

      {colorWeek && <ColorWeek week={colorWeek.week} chart={colorWeek.chart} size={S.week} letters={size !== "dense"} className="shrink-0 px-0.5" />}

      <div className="spot__body">
        {rows.length > 0 && (
          <ul className="spot__rows">
            {rows.map((r) =>
              r.k === "chore" ? (
                <ChoreLine
                  key={`${r.todo.chore.id}:${r.todo.done && !r.todo.fresh ? "done" : "todo"}`}
                  todo={r.todo}
                  tone={tone}
                  ink={ink}
                  dense={size === "dense"}
                  pending={marks.pending.has(markKey(id, r.todo.chore.id))}
                  burst={marks.burst === markKey(id, r.todo.chore.id)}
                  width={Math.round(w)}
                  onTap={() => marks.tap(member, r.todo.chore)}
                />
              ) : r.k === "live" ? (
                <li key="live">
                  <Pressable haptics fx="navigate-in" onClick={onNow ?? onOpen} className="spot-row spot-row--go" aria-label={`${r.label}. Go to ${live?.routine.name ?? "the routine"}`}>
                    <StepPic e={r.icon ?? "✅"} className="spot-row__pic" />
                    <span className="spot-row__two">
                      <b>{r.label}</b>
                      <small>Go to {live?.routine.name ?? "the routine"}</small>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0" style={{ color: "var(--tone-ink)" }} />
                  </Pressable>
                </li>
              ) : r.k === "routine" ? (
                <li key="routine">
                  <Pressable haptics fx="navigate-in" onClick={onOpen} className="spot-row spot-row--go" aria-label={`${r.name}: ${r.left} left. Open ${name}'s day`}>
                    <span className="spot-row__mark">
                      <ListChecks className="h-[18px] w-[18px]" strokeWidth={2.3} />
                    </span>
                    <span className="spot-row__two">
                      <b>{r.name}</b>
                      <small>{r.left === 1 ? "1 step left" : `${r.left} steps left`}</small>
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-ksubtle" />
                  </Pressable>
                </li>
              ) : (
                <li key="more">
                  <Pressable haptics fx="navigate-in" onClick={onOpen} className="spot-row spot-row--more" aria-label={`${r.n} more. Open ${name}'s day`}>
                    <span>
                      {r.n} more
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0" />
                  </Pressable>
                </li>
              ),
            )}
          </ul>
        )}

        {factCount > 0 && (
          <ul className="spot__facts">
            {facts.slice(0, factCount).map(({ key, icon: Icon, node }) =>
              key === "saving" ? (
                <li key={key}>{node}</li>
              ) : (
                <li key={key}>
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={2.2} aria-hidden />
                  <span className="truncate">{node}</span>
                </li>
              ),
            )}
          </ul>
        )}

        {/* Their own boat, at its berth. It sails the lane when a routine opens. */}
        {boatSize > 0 && boat && (
          <div className="spot__berth" aria-hidden>
            <span className="boat-bob block" style={{ animationDelay: `${-1.3 * index}s` }}>
              {boat(child, boatSize)}
            </span>
          </div>
        )}
      </div>
      {boatSize > 0 && (
        <svg className="spot__sea" viewBox="0 0 240 34" preserveAspectRatio="none" aria-hidden>
          <path d="M0 11c20-8 40-8 60 0s40 8 60 0 40-8 60 0 40 8 60 0v23H0Z" />
          <path d="M0 19c20 7 40 7 60 0s40-7 60 0 40 7 60 0 40-7 60 0v15H0Z" />
        </svg>
      )}
    </article>
  );
}

function StatusLine({ line }: { line: Line }) {
  const Icon = line.icon;
  return (
    <span className="spot__line" data-tone={line.tone}>
      {Icon && <Icon className="mt-[3px] h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden />}
      <span>{line.text}</span>
    </span>
  );
}

/** What they're saving for: its picture, how close they are, and how many stars to go. */
function Saving({ saving, points }: { saving: SavingFor; points: number }) {
  const have = Math.max(0, Math.min(saving.cost, points));
  return (
    <span className="spot-save" role="img" aria-label={`${saving.need} more ${saving.need === 1 ? "star" : "stars"} for ${saving.label}`}>
      {saving.icon ? <StepPic e={saving.icon} className="h-[22px] w-[22px] shrink-0 text-[18px]" /> : <Star className="h-4 w-4 shrink-0 fill-current text-kbeacon" aria-hidden />}
      <span className="spot-save__bar">
        <span className="fill-tide" style={{ transform: `scaleX(${saving.cost ? have / saving.cost : 0})` }} />
      </span>
      <span className="spot-save__need">
        <Star className="h-[13px] w-[13px] fill-current" aria-hidden />
        {saving.need} more
      </span>
    </span>
  );
}

/** Their stars, and how many days in a row (from two). */
function Tally({ points, streak, stacked = false }: { points: number; streak: number; stacked?: boolean }) {
  return (
    <span className="spot__tally" data-stacked={stacked || undefined}>
      <span className="spot__stars" role="img" aria-label={`${points} stars`}>
        <Star className="h-[17px] w-[17px] fill-current" aria-hidden />
        <Rolling value={points} />
      </span>
      {streak >= 2 && (
        <span className="spot__streak" role="img" aria-label={`${streak} days in a row`}>
          <Flame className="h-[15px] w-[15px] fill-current" strokeWidth={2} aria-hidden />
          {streak}
        </span>
      )}
    </span>
  );
}

/** One chore: the whole line is the button. Just ticked, a tap takes it back. (The board's
 *  finished card lists a kid's chores with the same line.) */
export function ChoreLine({
  todo,
  tone,
  ink,
  dense,
  pending,
  burst,
  width = 0,
  onTap,
}: {
  todo: SpotTodo;
  tone: string;
  ink: string;
  dense: boolean;
  pending: boolean;
  burst: boolean;
  /** How wide the spot is (the line checks its fit again when that changes). */
  width?: number;
  onTap: () => void;
}) {
  const { chore, done, anyone } = todo;
  const stars = Math.max(0, chore.points);
  const Tag = !done && anyone ? Users : !done && chore.requires_approval ? ShieldCheck : null;
  const tag = anyone ? "Anyone can do it" : "Needs a grown-up's OK";
  // The stars sit at the top right of the words and the title wraps round them. When the words
  // don't fit that way (a long word beside them, a very long title), the title takes the whole
  // line and the stars step aside: a word is never broken, and what's cut is never half a star.
  const fitKey = `${chore.title}|${stars}|${Tag ? 1 : 0}|${width}|${dense}`;
  const [fit, setFit] = useState({ key: "", plain: false });
  const meta = !done && !pending && (!!Tag || stars > 0);
  const plain = meta && fit.key === fitKey && fit.plain;
  const measure = (el: HTMLSpanElement | null) => {
    if (!el || !meta || fit.key === fitKey) return;
    setFit({ key: fitKey, plain: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1 });
  };
  return (
    <li className={done && !pending ? "tide-fade" : undefined}>
      <Pressable
        haptics={!done}
        disabled={done && !pending}
        aria-pressed={done}
        aria-label={`${chore.title}${done ? (pending ? ", done. Tap to take it back" : ", done") : stars ? `, ${stars} ${stars === 1 ? "star" : "stars"}` : ""}${Tag ? `. ${tag}` : ""}`}
        onClick={onTap}
        className="spot-row disabled:opacity-100"
        data-done={done || undefined}
      >
        <span className="relative flex shrink-0">
          <CheckDot on={done} color={tone} ink={ink} size={dense ? 26 : 28} />
          {burst && <Confetti count={12} spread={84} accent={tone} />}
        </span>
        <StepPic e={chore.icon ?? "✅"} className="spot-row__pic" />
        <span ref={measure} className="spot-row__text" data-plain={(!pending && (plain || !meta)) || undefined}>
          {pending ? (
            <span className="spot-row__end spot-row__undo">Undo</span>
          ) : meta && !plain ? (
            <span className="spot-row__end">
              {Tag && <Tag className="h-[15px] w-[15px] text-kmute" strokeWidth={2.2} aria-hidden />}
              {stars > 0 && (
                <span className="spot-row__stars">
                  <Star className="h-[14px] w-[14px] fill-current" aria-hidden />
                  {stars}
                </span>
              )}
            </span>
          ) : null}
          <span className="strike" data-on={done || undefined}>
            {chore.title}
          </span>
        </span>
      </Pressable>
    </li>
  );
}
