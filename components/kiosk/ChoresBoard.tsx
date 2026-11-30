"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCheck, RotateCw, ShieldCheck, Star, Users } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskChore, KioskState } from "@/lib/kiosk/types";
import { toMembers, type Member } from "@/lib/members";
import { canClaim, choreIsFor, choreMode, choreRunsOn, isRotating } from "@/lib/kiosk/chores";
import { anyoneChores, choresFor, doneOn, familyChoreTotals, familyIds, whoDid } from "@/lib/kiosk/choreDay";
import { serviceDay } from "@/lib/kiosk/time";
import { dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";
import { chime, haptic, speak, cheer, HAPTIC } from "@/lib/kiosk/feedback";
import { scaleCount } from "@/lib/kiosk/motion";
import { memberInk, memberTint } from "@/lib/kiosk/colors";
import { Pressable } from "./Pressable";
import { readChildSettings } from "./ChildView";
import { MemberAvatar } from "./Member";
import { Confetti } from "./Confetti";
import { ParentGate } from "./ParentGate";
import { KEmpty, KSegmented, KSheet } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type Mode = "today" | "week";

const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Monday → Sunday of the week holding `day`. */
function weekOf(day: string): string[] {
  const n = dayNumOfKey(day);
  const monday = n - ((weekdayOf(n) + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => keyOfDay(monday + i));
}

/**
 * The Chores tab (Harbor 3 · P3): a chart with a column per person — grown-ups and kids — plus
 * "Anyone" for chores whoever gets to first. Tap to check one off (kids' stars land instantly;
 * "needs a grown-up's OK" chores ask for the PIN). "This week" shows the whole week's checkmarks.
 */
export function ChoresView({
  kiosk,
  onSelectChild,
  filter = null,
}: {
  kiosk: Kiosk;
  onSelectChild: (id: string) => void;
  /** The wall's person filter — just this person's column (and Anyone). */
  filter?: string | null;
}) {
  const [mode, setMode] = useState<Mode>("today");
  const [celebrate, setCelebrate] = useState<{ key: string; points: number; intensity: number; reducedMotion: boolean } | null>(null);
  const [approving, setApproving] = useState<{ member: Member; chore: KioskChore } | null>(null);
  const [claiming, setClaiming] = useState<KioskChore | null>(null);
  const state = kiosk.state;

  const members = useMemo(
    () => (state ? toMembers({ children: state.snapshot.children, people: state.snapshot.people ?? [] }) : []),
    [state],
  );
  if (!state) return null;
  const today = serviceDay(state);
  const totals = familyChoreTotals(state);
  const allDone = totals.total > 0 && totals.done === totals.total;
  const columns = members
    .filter((m) => !filter || m.id === filter)
    .map((m) => ({ member: m, chores: choresFor(state, m.id, today), done: doneOn(state, m.id, today) }))
    // Everyone with chores today; a filtered person always shows.
    .filter((c) => c.chores.length > 0 || c.member.id === filter);
  const anyone = anyoneChores(state, today).filter((c) => !filter || canClaim(c, filter, familyIds(state)));

  function doMark(member: Member, chore: KioskChore) {
    kiosk.markChore(member.id, chore);
    const kid = state!.snapshot.children.find((c) => c.id === member.id);
    const s = kid ? readChildSettings(kid) : null;
    chime(s?.sound ?? true);
    haptic(HAPTIC.choreDone, s?.haptics ?? true);
    if (kid) speak(cheer(), s?.readAloud ?? false);
    if (kid && chore.points > 0) {
      setCelebrate({ key: `${member.id}:${chore.id}`, points: chore.points, intensity: s?.intensity ?? 2, reducedMotion: !!s?.reducedMotion });
      setTimeout(() => setCelebrate(null), 1100);
    }
  }

  function tap(member: Member, chore: KioskChore) {
    if (doneOn(state!, member.id, today).includes(chore.id)) return;
    // "Needs a grown-up's OK" — only a kid's check-off asks, and only when a PIN exists
    // (otherwise verifyPin auto-passes, which would be a fake gate).
    if (member.kind === "child" && chore.requires_approval && state!.pinHash) {
      setApproving({ member, chore });
      return;
    }
    doMark(member, chore);
  }

  return (
    <div className="flex h-full flex-col overflow-hidden px-4 pb-4 pt-4">
      <div className="mb-3 flex shrink-0 items-center gap-5 rounded-2xl bg-kpanel px-5 py-3.5 shadow-k ring-1 ring-kline/60">
        <div className="min-w-0">
          <h1 className="font-display text-[24px] font-bold tracking-tight text-ktext">Chores</h1>
          <p className="truncate text-[15px] text-kmute">
            {allDone ? "Everything's done today — nice teamwork." : "Tap a chore when it's done. Every one helps the whole family."}
          </p>
        </div>
        {totals.total > 0 && (
          <div className="ml-auto flex w-[min(18rem,30%)] shrink-0 items-center gap-3">
            <div className="h-3 flex-1 overflow-hidden rounded-full bg-kraise">
              <div className="h-full rounded-full transition-all" style={{ width: `${totals.pct}%`, background: "var(--k-good)" }} />
            </div>
            <span className="font-display text-lg font-bold tabular-nums text-ktext">
              {totals.done}
              <span className="text-kmute">/{totals.total}</span>
            </span>
          </div>
        )}
        <KSegmented
          className={totals.total > 0 ? "" : "ml-auto"}
          value={mode}
          onChange={setMode}
          label="Show"
          items={[
            { key: "today", label: "Today" },
            { key: "week", label: "This week" },
          ]}
        />
      </div>

      {columns.length === 0 && anyone.length === 0 ? (
        <div className="grid flex-1 place-items-center rounded-2xl bg-kpanel ring-1 ring-kline/60">
          <KEmpty
            icon={ClipboardCheck}
            title={filter ? "No chores here today" : "No chores today"}
            hint="Chores for kids and grown-ups are set up in the Harbor app — under More → Chores."
          />
        </div>
      ) : mode === "today" ? (
        <div className="no-scrollbar flex min-h-0 flex-1 gap-3 overflow-x-auto">
          {columns.map(({ member, chores, done }) => (
            <MemberColumn
              key={member.id}
              member={member}
              chores={chores}
              done={done}
              points={member.kind === "child" ? (state.points[member.id] ?? 0) : null}
              celebrating={celebrate?.key ?? null}
              onTap={(c) => tap(member, c)}
              onOpen={member.kind === "child" ? () => onSelectChild(member.id) : undefined}
            />
          ))}
          {anyone.length > 0 && (
            <AnyoneColumn
              chores={anyone}
              state={state}
              members={members}
              today={today}
              onTap={(c) => setClaiming(c)}
            />
          )}
        </div>
      ) : (
        <WeekGrid state={state} members={members} filter={filter} today={today} />
      )}

      {celebrate && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center">
          {!celebrate.reducedMotion && <Confetti key={celebrate.key} count={scaleCount(20, celebrate.intensity)} spread={200} />}
          <span className="animate-floatup font-display text-5xl font-bold text-kbeacon drop-shadow-[0_2px_12px_rgba(246,178,61,0.5)]">+{celebrate.points}</span>
        </div>
      )}

      {claiming && (
        <KSheet title={`Who did “${claiming.title}”?`} onClose={() => setClaiming(null)} size="md">
          <div className="grid grid-cols-2 gap-2.5 px-5 pb-5 sm:grid-cols-3">
            {members
              .filter((m) => canClaim(claiming, m.id, familyIds(state)))
              .map((m) => (
                <Pressable
                  key={m.id}
                  haptics
                  onClick={() => {
                    const c = claiming;
                    setClaiming(null);
                    tap(m, c);
                  }}
                  className="kiosk-tap flex min-h-[72px] items-center gap-3 rounded-xl bg-kraise px-3 py-2.5 text-left ring-1 ring-kline/55"
                >
                  <MemberAvatar member={m} size={40} />
                  <span className="min-w-0 truncate font-display text-base font-bold text-ktext">{m.name}</span>
                </Pressable>
              ))}
          </div>
        </KSheet>
      )}

      {approving && (
        <ParentGate
          verify={kiosk.verifyPin}
          title="A grown-up's OK?"
          subtitle={`Enter your PIN to check off "${approving.chore.title}".`}
          onSuccess={() => {
            const a = approving;
            setApproving(null);
            doMark(a.member, a.chore);
          }}
          onCancel={() => setApproving(null)}
        />
      )}
    </div>
  );
}

function ChoreTile({
  chore,
  done,
  color,
  showStars,
  celebrating,
  doneBy,
  onTap,
}: {
  chore: KioskChore;
  done: boolean;
  color: string;
  showStars: boolean;
  celebrating: boolean;
  doneBy?: Member | null;
  onTap: () => void;
}) {
  return (
    <Pressable
      haptics
      onClick={onTap}
      disabled={done}
      aria-label={`${chore.title}${done ? " (done)" : ""}`}
      className={cn(
        "kiosk-tap relative flex min-h-[64px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-left ring-1 transition",
        done ? "ring-transparent" : "bg-kraise ring-kline/55",
        celebrating && "animate-pop",
      )}
      style={done ? { background: memberTint(color, 22) } : undefined}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-kpanel text-xl leading-none" aria-hidden>
        {chore.icon ?? "✅"}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("line-clamp-2 text-[15px] font-semibold leading-snug", done ? "text-kmute line-through decoration-2" : "text-ktext")}>{chore.title}</span>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-kmute">
          {doneBy ? (
            <span className="truncate">Done by {doneBy.name}</span>
          ) : (
            <>
              {showStars && chore.points > 0 && (
                <span className="inline-flex items-center gap-0.5 text-kbeacon">
                  <Star className="h-3.5 w-3.5 fill-current" /> {chore.points}
                </span>
              )}
              {isRotating(chore) && (
                <span className="inline-flex items-center gap-0.5">
                  <RotateCw className="h-3 w-3" /> Takes turns
                </span>
              )}
              {chore.requires_approval && (
                <span className="inline-flex items-center gap-0.5">
                  <ShieldCheck className="h-3 w-3" /> Grown-up&apos;s OK
                </span>
              )}
            </>
          )}
        </span>
      </span>
      <span
        className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full ring-2 transition", done ? "ring-transparent" : "ring-kline")}
        style={done ? { background: color } : undefined}
        aria-hidden
      >
        {done && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
      </span>
    </Pressable>
  );
}

function MemberColumn({
  member,
  chores,
  done,
  points,
  celebrating,
  onTap,
  onOpen,
}: {
  member: Member;
  chores: KioskChore[];
  done: string[];
  points: number | null;
  celebrating: string | null;
  onTap: (c: KioskChore) => void;
  onOpen?: () => void;
}) {
  const count = chores.filter((c) => done.includes(c.id)).length;
  const all = chores.length > 0 && count === chores.length;
  const head = (
    <>
      <MemberAvatar member={member} size={44} progress={chores.length ? count / chores.length : null} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-lg font-bold" style={{ color: memberInk(member.color, 72) }}>
          {member.name}
        </span>
        <span className={cn("block text-sm font-medium", all ? "text-kgood" : "text-kmute")}>
          {chores.length === 0 ? "Nothing today" : all ? "All done" : `${count} of ${chores.length} done`}
        </span>
      </span>
      {points != null && (
        <span className="flex shrink-0 items-center gap-1 text-kbeacon">
          <Star className="h-4 w-4 fill-current" />
          <span className="font-display text-base font-bold tabular-nums">{points}</span>
        </span>
      )}
    </>
  );
  return (
    <section
      className={"flex min-h-0 min-w-[13.5rem] max-w-[28rem] flex-1 basis-0 flex-col rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60"}
      aria-label={`${member.name}'s chores`}
    >
      {onOpen ? (
        <button type="button" onClick={onOpen} className="flex items-center gap-3 rounded-t-2xl px-4 pb-3 pt-4 text-left transition hover:bg-kraise/50">
          {head}
        </button>
      ) : (
        <div className="flex items-center gap-3 px-4 pb-3 pt-4">{head}</div>
      )}
      <div className="h-1 shrink-0" style={{ background: memberTint(member.color, 55) }} aria-hidden />
      <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {chores.map((c) => (
          <ChoreTile
            key={c.id}
            chore={c}
            done={done.includes(c.id)}
            color={member.color}
            showStars={member.kind === "child"}
            celebrating={celebrating === `${member.id}:${c.id}`}
            onTap={() => onTap(c)}
          />
        ))}
      </div>
    </section>
  );
}

function AnyoneColumn({
  chores,
  state,
  members,
  today,
  onTap,
}: {
  chores: KioskChore[];
  state: KioskState;
  members: Member[];
  today: string;
  onTap: (c: KioskChore) => void;
}) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const doneCount = chores.filter((c) => whoDid(state, c, today).length > 0).length;
  return (
    <section
      className={"flex min-h-0 min-w-[13.5rem] max-w-[28rem] flex-1 basis-0 flex-col rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60"}
      aria-label="Chores anyone can do"
    >
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-kraise text-kmute ring-1 ring-kline/60">
          <Users className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display text-lg font-bold text-ktext">Anyone</span>
          <span className="block text-sm font-medium text-kmute">
            {doneCount === chores.length ? "All taken care of" : `${chores.length - doneCount} still open`}
          </span>
        </span>
      </div>
      <div className="h-1 shrink-0 bg-kline/70" aria-hidden />
      <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
        {chores.map((c) => {
          const who = whoDid(state, c, today)
            .map((id) => byId.get(id))
            .filter(Boolean) as Member[];
          return (
            <ChoreTile
              key={c.id}
              chore={c}
              done={who.length > 0}
              color={who[0]?.color ?? "#56c7e0"}
              showStars
              celebrating={false}
              doneBy={who[0] ?? null}
              onTap={() => onTap(c)}
            />
          );
        })}
      </div>
    </section>
  );
}

/** This week: every chore (grouped by person, then Anyone) × Monday–Sunday checkmarks. */
function WeekGrid({ state, members, filter, today }: { state: KioskState; members: Member[]; filter: string | null; today: string }) {
  const days = weekOf(today);
  const ids = familyIds(state);
  const byId = new Map(members.map((m) => [m.id, m]));
  const chores = (state.snapshot.chores ?? []).filter((c) => c.active).sort((a, b) => a.sort_order - b.sort_order);
  const groups = members
    .filter((m) => !filter || m.id === filter)
    .map((m) => ({
      member: m,
      rows: chores.filter((c) => choreMode(c) !== "anyone" && days.some((d) => choreRunsOn(c, d) && choreIsFor(c, m.id, ids, d))),
    }))
    .filter((g) => g.rows.length > 0);
  const anyoneRows = chores.filter((c) => choreMode(c) === "anyone" && days.some((d) => choreRunsOn(c, d)) && (!filter || canClaim(c, filter, ids)));

  const cell = (c: KioskChore, day: string, member: Member | null) => {
    const runs = choreRunsOn(c, day) && (!member || choreIsFor(c, member.id, ids, day));
    if (!runs) return <span className="block h-2 w-2 rounded-full bg-transparent" aria-hidden />;
    const doers = member ? (doneOn(state, member.id, day).includes(c.id) ? [member] : []) : (whoDid(state, c, day).map((id) => byId.get(id)).filter(Boolean) as Member[]);
    if (doers.length) {
      const m = doers[0];
      return member ? (
        <span className="grid h-8 w-8 place-items-center rounded-full" style={{ background: m.color }} aria-label="done">
          <Check className="h-4.5 w-4.5 text-white" strokeWidth={3} />
        </span>
      ) : (
        <MemberAvatar member={m} size={30} />
      );
    }
    const past = day < today;
    return <span className={cn("block h-7 w-7 rounded-full ring-2", past ? "ring-kwarn/50" : "ring-kline")} aria-label={past ? "missed" : "to do"} />;
  };

  const header = (
    <div className="sticky top-0 z-10 grid grid-cols-[minmax(13rem,1.6fr)_repeat(7,minmax(3.25rem,1fr))] items-center gap-1 bg-kpanel px-4 py-2.5 text-center">
      <span />
      {days.map((d) => {
        const n = dayNumOfKey(d);
        const isToday = d === today;
        return (
          <span key={d} className={cn("rounded-lg py-1 text-sm font-semibold", isToday ? "bg-kwater text-konwater" : "text-kmute")}>
            {WEEKDAY[weekdayOf(n)]} <span className="tabular-nums">{Number(d.slice(8))}</span>
          </span>
        );
      })}
    </div>
  );

  const row = (c: KioskChore, member: Member | null) => (
    <div key={`${member?.id ?? "any"}:${c.id}`} className="grid grid-cols-[minmax(13rem,1.6fr)_repeat(7,minmax(3.25rem,1fr))] items-center gap-1 px-4 py-1.5">
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="text-xl leading-none" aria-hidden>
          {c.icon ?? "✅"}
        </span>
        <span className="truncate text-[15px] font-medium text-ktext">{c.title}</span>
      </span>
      {days.map((d) => (
        <span key={d} className={cn("grid h-10 place-items-center rounded-lg", d === today && "bg-kraise/70")}>
          {cell(c, d, member)}
        </span>
      ))}
    </div>
  );

  if (!groups.length && !anyoneRows.length) {
    return (
      <div className="grid flex-1 place-items-center rounded-2xl bg-kpanel ring-1 ring-kline/60">
        <KEmpty icon={ClipboardCheck} title="No chores this week" />
      </div>
    );
  }
  return (
    <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto rounded-2xl bg-kpanel pb-3 shadow-k ring-1 ring-kline/60">
      {header}
      {groups.map((g) => (
        <div key={g.member.id} className="pt-2">
          <div className="flex items-center gap-2.5 px-4 pb-1 pt-1">
            <MemberAvatar member={g.member} size={28} />
            <span className="font-display text-base font-bold" style={{ color: memberInk(g.member.color, 72) }}>
              {g.member.name}
            </span>
          </div>
          {g.rows.map((c) => row(c, g.member))}
        </div>
      ))}
      {anyoneRows.length > 0 && (
        <div className="pt-2">
          <div className="flex items-center gap-2.5 px-4 pb-1 pt-1">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-kraise text-kmute">
              <Users className="h-4 w-4" />
            </span>
            <span className="font-display text-base font-bold text-ktext">Anyone</span>
          </div>
          {anyoneRows.map((c) => row(c, null))}
        </div>
      )}
    </div>
  );
}
