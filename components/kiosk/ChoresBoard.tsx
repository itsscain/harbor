"use client";

import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ClipboardCheck, RotateCw, ShieldCheck, Star, Users } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskChore, KioskState } from "@/lib/kiosk/types";
import { firstName, toMembers, type Member } from "@/lib/members";
import { canClaim, choreIsFor, choreMode, choreRunsOn, isRotating } from "@/lib/kiosk/chores";
import { anyoneChores, choresFor, doneOn, familyChoreTotals, familyIds, whoDid } from "@/lib/kiosk/choreDay";
import { serviceDay } from "@/lib/kiosk/time";
import { dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { cheer, feedback } from "@/lib/kiosk/feedback";
import { onColor } from "@/lib/kiosk/colors";
import { Pressable } from "./Pressable";
import { readChildSettings } from "./ChildView";
import { MemberAvatar } from "./Member";
import { Confetti } from "./Confetti";
import { ParentGate } from "./ParentGate";
import { StepPic } from "./StepPic";
import { CheckDot } from "./fx/CheckDot";
import { Rolling } from "./fx/Rolling";
import { useSoftChecks } from "./fx/useSoftChecks";
import { WallPortal } from "./fx/WallPortal";
import { KColumns, KEmpty, KMeter, KPageHead, KSegmented, KSheet } from "./ui";
import { cn } from "@/lib/cn";
import { earnFact } from "@/lib/kiosk/pinAsk";

type Kiosk = ReturnType<typeof useKiosk>;
type Mode = "today" | "week";
type Mark = { member: Member; chore: KioskChore };

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Monday → Sunday of the week holding `day`. */
function weekOf(day: string): string[] {
  const n = dayNumOfKey(day);
  const monday = n - ((weekdayOf(n) + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => keyOfDay(monday + i));
}

/**
 * CHORES — a card per person (grown-ups and kids), plus "Anyone" for whoever gets there first.
 * Tap to check one off: the ring fills, the stars roll, and there are a few seconds to take it
 * back. "Needs a grown-up's OK" ones ask for the PIN. "This week" is everyone's week at a glance.
 */
export function ChoresView({
  kiosk,
  onSelectChild,
  filter = null,
}: {
  kiosk: Kiosk;
  onSelectChild: (id: string) => void;
  /** The wall's person filter — just this person's card (and Anyone). */
  filter?: string | null;
}) {
  const [mode, setMode] = useState<Mode>("today");
  const [burst, setBurst] = useState<string | null>(null);
  const [approving, setApproving] = useState<Mark | null>(null);
  const [claiming, setClaiming] = useState<KioskChore | null>(null);
  const soft = useSoftChecks<Mark>((_, m) => kiosk.markChore(m.member.id, m.chore));
  const state = kiosk.state;

  const members = useMemo(() => (state ? toMembers({ children: state.snapshot.children, people: state.snapshot.people ?? [] }) : []), [state]);
  if (!state) return null;
  const today = serviceDay(state);
  const keyOf = (memberId: string, choreId: string) => `${memberId}:${choreId}`;
  // What's just been ticked counts as done everywhere on this screen.
  const ticked = (memberId: string) => [...soft.pending].filter((k) => k.startsWith(memberId + ":")).map((k) => k.slice(memberId.length + 1));
  const doers = (c: KioskChore) => [...whoDid(state, c, today), ...members.filter((m) => soft.pending.has(keyOf(m.id, c.id))).map((m) => m.id)];

  const base = familyChoreTotals(state);
  const total = base.total;
  const done = Math.min(total, base.done + soft.pending.size);
  const anyone = anyoneChores(state, today).filter((c) => !filter || canClaim(c, filter, familyIds(state)));
  const cards = members
    .filter((m) => !filter || m.id === filter)
    .map((m) => ({ member: m, chores: choresFor(state, m.id, today) }))
    // Everyone with chores today; a filtered person always shows.
    .filter((c) => c.chores.length > 0 || c.member.id === filter);

  function mark(m: Mark, saveNow = false) {
    const key = keyOf(m.member.id, m.chore.id);
    const kid = state!.snapshot.children.find((c) => c.id === m.member.id);
    const s = kid ? readChildSettings(kid) : null;
    feedback("chore-complete", s ? { sound: s.sound, haptics: s.haptics, intensity: s.intensity, say: s.readAloud ? cheer() : undefined } : {});
    if (saveNow) kiosk.markChore(m.member.id, m.chore);
    else soft.check(key, m);
    if (!s?.reducedMotion) {
      setBurst(key);
      window.setTimeout(() => setBurst((b) => (b === key ? null : b)), 2800);
    }
  }
  function tap(member: Member, chore: KioskChore) {
    if (doneOn(state!, member.id, today).includes(chore.id) || soft.pending.has(keyOf(member.id, chore.id))) return;
    // "Needs a grown-up's OK" — only a kid's check-off asks, and only when a PIN exists
    // (otherwise verifyPin auto-passes, which would be a fake gate).
    if (member.kind === "child" && chore.requires_approval && state!.pinHash) {
      feedback("tap");
      setApproving({ member, chore });
      return;
    }
    mark({ member, chore });
  }
  function undo(key: string) {
    feedback("undo");
    setBurst(null);
    soft.undo(key);
  }

  type Card = { key: string; rows: number; el: (i: number) => ReactNode };
  const board: Card[] = cards.map(({ member, chores }) => {
    const ticks = [...doneOn(state, member.id, today), ...ticked(member.id)];
    const earned = soft.pending.size ? chores.filter((c) => soft.pending.has(keyOf(member.id, c.id))).reduce((n, c) => n + Math.max(0, c.points), 0) : 0;
    const count = chores.filter((c) => ticks.includes(c.id)).length;
    return {
      key: member.id,
      rows: Math.max(1, chores.length),
      el: (i) => (
        <PersonCard
          i={i}
          face={<MemberAvatar member={member} size={54} progress={chores.length ? count / chores.length : 0} />}
          name={firstName(member.name)}
          sub={chores.length === 0 ? "Nothing today" : count === chores.length ? "All done" : `${count} of ${chores.length} done`}
          color={member.color}
          allDone={chores.length > 0 && count === chores.length}
          stars={member.kind === "child" ? (state.points[member.id] ?? 0) + earned : null}
          onOpen={member.kind === "child" ? () => onSelectChild(member.id) : undefined}
        >
          {chores.map((c) => {
            const key = keyOf(member.id, c.id);
            return (
              <ChoreRow
                key={c.id}
                chore={c}
                done={ticks.includes(c.id)}
                color={member.color}
                stars={member.kind === "child" ? c.points : 0}
                burst={burst === key}
                onTap={() => tap(member, c)}
                onUndo={soft.pending.has(key) ? () => undo(key) : null}
              />
            );
          })}
        </PersonCard>
      ),
    };
  });
  if (anyone.length > 0) {
    const open = anyone.filter((c) => doers(c).length === 0).length;
    board.push({
      key: "anyone",
      rows: anyone.length,
      el: (i) => (
        <PersonCard
          i={i}
          face={
            <span className="grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-kraise text-kmute">
              <Users className="h-6 w-6" />
            </span>
          }
          name="Anyone"
          sub={open === 0 ? "All taken care of" : `${open} still open`}
          color="var(--k-water)"
          allDone={open === 0}
          stars={null}
        >
          {anyone.map((c) => {
            const by = members.find((m) => doers(c).includes(m.id)) ?? null;
            const key = by ? keyOf(by.id, c.id) : "";
            return (
              <ChoreRow
                key={c.id}
                chore={c}
                done={!!by}
                by={by}
                color={by?.color ?? "var(--k-good)"}
                stars={c.points}
                burst={!!by && burst === key}
                onTap={() => {
                  feedback("tap");
                  setClaiming(c);
                }}
                onUndo={by && soft.pending.has(key) ? () => undo(key) : null}
              />
            );
          })}
        </PersonCard>
      ),
    });
  }

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-hidden px-5 pb-5 pt-1">
      <KPageHead
        title="Chores"
        sub={total === 0 ? "Nothing to do today" : done === total ? "Everything's done today. Nice teamwork." : "Tap one when it's done"}
        right={
          <>
            {total > 0 && <KMeter value={done / total} label={`${done} of ${total} chores done`} done={done} total={total} />}
            <KSegmented
              value={mode}
              onChange={setMode}
              label="Show"
              items={[
                { key: "today", label: "Today" },
                { key: "week", label: "This week" },
              ]}
            />
          </>
        }
      />

      {board.length === 0 ? (
        <div className="grid min-h-0 flex-1 place-items-center">
          <KEmpty icon={ClipboardCheck} title={filter ? "No chores here today" : "No chores today"} hint="Add chores for kids and grown-ups in the Harbor app." />
        </div>
      ) : mode === "today" ? (
        <div key="today" className="soft-scroll -mx-1 min-h-0 flex-1 overflow-y-auto px-1 pb-2 pt-1.5">
          <KColumns items={board} min={288} max={460} keyOf={(c) => c.key} weight={(c) => 96 + c.rows * 70}>
            {(c, i) => c.el(i)}
          </KColumns>
        </div>
      ) : (
        <WeekGrid key="week" state={state} members={members} filter={filter} today={today} />
      )}

      {claiming && (
        <KSheet
          title={
            <span className="flex items-center gap-3 font-display text-[24px] font-bold leading-tight">
              <StepPic e={claiming.icon ?? "✅"} className="h-10 w-10 text-[30px]" /> Who did it?
            </span>
          }
          onClose={() => setClaiming(null)}
          size="lg"
        >
          <p className="px-5 pb-3 text-[17px] text-kmute">{claiming.title}</p>
          <div className="grid grid-cols-2 gap-3 px-5 pb-6 sm:grid-cols-3">
            {members
              .filter((m) => canClaim(claiming, m.id, familyIds(state)))
              .map((m, i) => (
                <Pressable
                  key={m.id}
                  haptics
                  onClick={() => {
                    const c = claiming;
                    setClaiming(null);
                    tap(m, c);
                  }}
                  className="tide-in flex min-h-[76px] items-center gap-3.5 rounded-[20px] bg-kraise px-4 text-left"
                  style={{ "--i": i } as CSSProperties}
                >
                  <MemberAvatar member={m} size={46} />
                  <span className="min-w-0 truncate font-display text-[19px] font-bold text-ktext">{firstName(m.name)}</span>
                </Pressable>
              ))}
          </div>
        </KSheet>
      )}

      {approving && (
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
      )}
    </div>
  );
}

/** One person's chores. When they're all done the card takes on a little of their color. */
function PersonCard({
  i,
  face,
  name,
  sub,
  color,
  allDone,
  stars,
  onOpen,
  children,
}: {
  i: number;
  face: ReactNode;
  name: string;
  sub: string;
  color: string;
  allDone: boolean;
  stars: number | null;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const head = (
    <>
      {face}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-[22px] font-bold leading-tight text-ktext">{name}</span>
        <span className={cn("block truncate text-[15px] font-medium leading-snug transition-colors duration-700", allDone ? "text-kgood" : "text-kmute")}>{sub}</span>
      </span>
      {stars != null && (
        <span className="flex shrink-0 items-center gap-1.5 text-[19px] font-bold text-kbeacon">
          <Star className="h-[18px] w-[18px] fill-current" /> <Rolling value={stars} className="font-display" />
        </span>
      )}
    </>
  );
  return (
    <section
      aria-label={`${name}'s chores`}
      className="tide-in rounded-[24px] p-3 shadow-k ring-1 ring-kline/50 transition-[background-color] duration-1000"
      style={{ "--i": i, backgroundColor: allDone ? `color-mix(in srgb, ${color} 11%, var(--k-panel))` : "var(--k-panel)" } as CSSProperties}
    >
      {onOpen ? (
        <Pressable haptics fx="navigate-in" onClick={onOpen} className="flex w-full items-center gap-3.5 rounded-[18px] px-2 pb-2 pt-1.5 text-left">
          {head}
        </Pressable>
      ) : (
        <div className="flex items-center gap-3.5 px-2 pb-2 pt-1.5">{head}</div>
      )}
      <div className="space-y-0.5">{children}</div>
    </section>
  );
}

function ChoreRow({
  chore,
  done,
  by = null,
  color,
  stars,
  burst,
  onTap,
  onUndo,
}: {
  chore: KioskChore;
  done: boolean;
  /** Who did an "anyone" chore. */
  by?: Member | null;
  color: string;
  stars: number;
  burst: boolean;
  onTap: () => void;
  /** Just ticked — it can still be taken back. */
  onUndo: (() => void) | null;
}) {
  const note = !done && isRotating(chore) ? ([RotateCw, "Takes turns"] as const) : !done && chore.requires_approval ? ([ShieldCheck, "Grown-up's OK"] as const) : null;
  const Note = note?.[0];
  return (
    <div className="flex items-center">
      <Pressable haptics={!done} disabled={done} aria-pressed={done} onClick={onTap} className="flex min-h-[66px] min-w-0 flex-1 items-center gap-3 rounded-[18px] px-2 py-2 text-left disabled:opacity-100">
        <span className="relative flex shrink-0">
          <CheckDot on={done} color={color} ink={color.startsWith("#") ? onColor(color) : "#fff"} size={32} />
          {burst && <Confetti count={14} spread={96} accent={color} />}
        </span>
        <StepPic e={chore.icon ?? "✅"} className={cn("h-9 w-9 shrink-0 text-[28px] transition-opacity duration-700", done && "opacity-40")} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[18px] font-semibold leading-snug">
            <span className={cn("strike", done ? "text-kmute" : "text-ktext")} data-on={done || undefined}>
              {chore.title}
            </span>
          </span>
          {(stars > 0 || Note) && (
            <span className={cn("mt-px flex items-center gap-2.5 text-[15px] leading-snug text-kmute transition-opacity duration-700", done && "opacity-45")}>
              {stars > 0 && (
                <span className="flex items-center gap-1 font-bold tabular-nums text-kbeacon">
                  <Star className="h-[15px] w-[15px] fill-current" /> {stars}
                </span>
              )}
              {Note && (
                <span className="flex min-w-0 items-center gap-1 font-medium">
                  <Note className="h-[15px] w-[15px] shrink-0" /> <span className="truncate">{note[1]}</span>
                </span>
              )}
            </span>
          )}
        </span>
        {by && !onUndo && <MemberAvatar member={by} size={32} />}
      </Pressable>
      {onUndo && (
        <button type="button" onClick={onUndo} className="tide-fade kiosk-tap ml-1 shrink-0 rounded-full bg-kraise px-4 text-[15px] font-bold text-ktext">
          Undo
        </button>
      )}
    </div>
  );
}

/** This week: every chore (by person, then Anyone) × Monday–Sunday. Days that slipped by are just
 *  a quiet dot — the wall never scolds. */
function WeekGrid({ state, members, filter, today }: { state: KioskState; members: Member[]; filter: string | null; today: string }) {
  const days = weekOf(today);
  const ids = familyIds(state);
  const byId = new Map(members.map((m) => [m.id, m]));
  const chores = (state.snapshot.chores ?? []).filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order);
  const groups: { member: Member | null; rows: KioskChore[] }[] = members
    .filter((m) => !filter || m.id === filter)
    .map((m) => ({ member: m as Member | null, rows: chores.filter((c) => choreMode(c) !== "anyone" && days.some((d) => choreRunsOn(c, d) && choreIsFor(c, m.id, ids, d))) }))
    .filter((g) => g.rows.length > 0);
  const anyoneRows = chores.filter((c) => choreMode(c) === "anyone" && days.some((d) => choreRunsOn(c, d)) && (!filter || canClaim(c, filter, ids)));
  if (anyoneRows.length) groups.push({ member: null, rows: anyoneRows });

  const cell = (c: KioskChore, day: string, member: Member | null) => {
    if (!choreRunsOn(c, day) || (member && !choreIsFor(c, member.id, ids, day))) return null;
    const by = member ? (doneOn(state, member.id, day).includes(c.id) ? member : null) : (whoDid(state, c, day).map((id) => byId.get(id)).find(Boolean) ?? null);
    if (by) return member ? <CheckDot on size={30} color={by.color} ink={onColor(by.color)} /> : <MemberAvatar member={by} size={30} />;
    if (day < today) return <span className="h-1.5 w-1.5 rounded-full bg-kmute/45" aria-label="Not done" />;
    return <CheckDot on={false} size={30} className={day === today ? "" : "opacity-55"} />;
  };
  const grid = "grid grid-cols-[minmax(12rem,1.7fr)_repeat(7,minmax(3rem,1fr))] items-center";

  if (!groups.length) {
    return (
      <div className="grid min-h-0 flex-1 place-items-center">
        <KEmpty icon={ClipboardCheck} title="No chores this week" />
      </div>
    );
  }
  return (
    <div className="tide-in flex min-h-0 flex-1 flex-col overflow-hidden rounded-[24px] bg-kpanel shadow-k ring-1 ring-kline/50">
      <div className={cn(grid, "shrink-0 border-b border-kline/50 px-4 py-2.5 text-center")}>
        <span />
        {days.map((d) => (
          <span key={d} className={cn("mx-auto rounded-full px-3 py-1 text-[15px] font-semibold tabular-nums", d === today ? "bg-kwater text-konwater" : "text-kmute")}>
            {WEEKDAY[weekdayOf(dayNumOfKey(d))]} {Number(d.slice(8))}
          </span>
        ))}
      </div>
      <div className="soft-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
        {groups.map((g, i) => (
          <div key={g.member?.id ?? "any"} className="tide-in pt-2" style={{ "--i": i + 1 } as CSSProperties}>
            <div className="flex items-center gap-2.5 pb-1 pt-1">
              {g.member ? (
                <MemberAvatar member={g.member} size={32} />
              ) : (
                <span className="grid h-8 w-8 place-items-center rounded-full bg-kraise text-kmute">
                  <Users className="h-4 w-4" />
                </span>
              )}
              <span className="font-display text-[18px] font-bold text-ktext">{g.member ? firstName(g.member.name) : "Anyone"}</span>
            </div>
            {g.rows.map((c) => (
              <div key={c.id} className={grid}>
                <span className="flex min-w-0 items-center gap-3 pl-1">
                  <StepPic e={c.icon ?? "✅"} className="h-7 w-7 shrink-0 text-[22px]" />
                  <span className="truncate text-[17px] font-medium text-ktext">{c.title}</span>
                </span>
                {days.map((d) => (
                  <span key={d} className={cn("grid h-[46px] place-items-center", d === today && "bg-kwater/8")}>
                    {cell(c, d, g.member)}
                  </span>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
