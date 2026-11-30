"use client";

import { ChevronRight, ScrollText, Smile } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { Member } from "@/lib/members";
import { childDayStatus, personDayStatus } from "@/lib/kiosk/childStatus";
import { activeStreak } from "@/lib/kiosk/streak";
import { ChildAuraCard } from "../ChildAuraCard";
import { MemberAvatar } from "../Member";
import { Pressable } from "../Pressable";
import { KButton, KEmpty } from "../ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** KIDS (Harbor 3) — every kid's own space (My Day + Learn) one tap away, plus the
 *  grown-ups' own routines. The big friendly door into each child's world. */
export function KidsView({
  kiosk,
  members,
  onOpenMember,
  onOpenRules,
}: {
  kiosk: Kiosk;
  members: Member[];
  onOpenMember: (m: Member) => void;
  onOpenRules: (() => void) | null;
}) {
  const state = kiosk.state!;
  const kids = state.snapshot.children
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order);
  const grownups = members.filter((m) => m.kind === "person");
  const cols =
    kids.length <= 1
      ? "max-w-xs grid-cols-1"
      : kids.length === 2
        ? "max-w-3xl grid-cols-2"
        : kids.length === 3
          ? "max-w-5xl grid-cols-3"
          : "max-w-6xl grid-cols-4";

  return (
    <div className="h-full overflow-y-auto px-6 pb-8 pt-6">
      <div className="mx-auto flex max-w-6xl items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[30px] font-bold tracking-tight text-ktext">Who&apos;s up?</h1>
          <p className="mt-1 text-[16px] text-kmute">Tap your name to open your day — and Learn.</p>
        </div>
        {onOpenRules && (
          <KButton variant="tonal" onClick={onOpenRules}>
            <ScrollText className="h-5 w-5" /> House rules
          </KButton>
        )}
      </div>

      {kids.length === 0 ? (
        <KEmpty className="mt-10" icon={Smile} title="No kids yet" hint="A grown-up can add them in the Harbor app." />
      ) : (
        <div className={cn("mx-auto mt-6 grid gap-4", cols)}>
          {kids.map((c) => {
            const m = members.find((x) => x.id === c.id);
            return (
              <ChildAuraCard
                key={c.id}
                child={c}
                status={childDayStatus(state, c.id)}
                streak={activeStreak(state.streaks, c.id)}
                onSelect={() => m && onOpenMember(m)}
              />
            );
          })}
        </div>
      )}

      {grownups.length > 0 && (
        <div className="mx-auto mt-8 max-w-6xl">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-kmute">Grown-ups</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {grownups.map((m) => {
              const ps = personDayStatus(state, m.id);
              const sub =
                ps.state === "idle"
                  ? "No routine today"
                  : ps.state === "done"
                    ? `${ps.routineName ?? "Routine"} done`
                    : `${ps.routineName ?? "Routine"} · ${ps.done} of ${ps.total}`;
              return (
                <Pressable
                  key={m.id}
                  haptics
                  fx="navigate-in"
                  onClick={() => onOpenMember(m)}
                  className="kiosk-tap mat-obsidian flex min-w-[15rem] items-center gap-3 rounded-2xl py-2.5 pl-2.5 pr-3 text-left"
                >
                  <MemberAvatar member={m} size={48} progress={ps.total ? ps.done / ps.total : null} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-[17px] font-bold text-ktext">{m.name}</p>
                    <p className={cn("truncate text-[14px]", ps.state === "done" ? "font-semibold text-kgood" : "text-kmute")}>{sub}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-ksubtle" />
                </Pressable>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
