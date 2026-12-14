"use client";

import type { CSSProperties, ReactNode } from "react";
import { GraduationCap, ScrollText, Smile, Star } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { KioskChild } from "@/lib/kiosk/types";
import { childToMember, firstName, type Member } from "@/lib/members";
import { childDayStatus, personDayStatus, type ChildDayStatus, type PersonDayStatus } from "@/lib/kiosk/childStatus";
import { activeStreak } from "@/lib/kiosk/streak";
import { childColor, onColor } from "@/lib/kiosk/colors";
import { FEATURES } from "@/lib/features";
import { MemberAvatar } from "../Member";
import { Pressable } from "../Pressable";
import { StreakBadge } from "../StreakBadge";
import { LittleBoat } from "../Voyage";
import { lightLearnBadge, useLearnModule } from "../learn/lazy";
import { KButton, KEmpty, KPageHead } from "../ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** The same warm amber a grounded kid's own screen takes. */
const GROUNDED = "#E0A33B";
/** How many doors side by side: [lying down, standing up]. */
const ACROSS: [number, number][] = [[1, 1], [1, 1], [2, 1], [3, 1], [4, 2], [3, 2], [3, 2], [4, 2], [4, 2]];

/** KIDS — a door into each kid's world: their face, how their day is going (the boat sails as
 *  they get things done), and Learn one tap away. The grown-ups' own routines sit underneath. */
export function KidsView({
  kiosk,
  members,
  onOpenMember,
  onOpenLearn,
  onOpenRules,
}: {
  kiosk: Kiosk;
  members: Member[];
  onOpenMember: (m: Member) => void;
  onOpenLearn: (childId: string) => void;
  onOpenRules: (() => void) | null;
}) {
  const state = kiosk.state!;
  const learn = useLearnModule(false);
  const kids = state.snapshot.children.slice().sort((a, b) => a.sort_order - b.sort_order);
  const grownups = members.filter((m) => m.kind === "person");
  const [wide, tall] = ACROSS[Math.min(kids.length, ACROSS.length - 1)];
  const face = kids.length <= 3 ? 136 : kids.length === 4 ? 116 : 88;
  const Boat = learn?.SideBoat;

  return (
    <div className="flex h-full flex-col gap-3.5 overflow-hidden px-5 pb-5 pt-1">
      <KPageHead
        title="Who's up?"
        sub="Tap your name to open your day"
        right={
          onOpenRules && (
            <KButton variant="panel" onClick={onOpenRules}>
              <ScrollText className="h-5 w-5" /> House rules
            </KButton>
          )
        }
      />

      {kids.length === 0 ? (
        <div className="grid min-h-0 flex-1 place-items-center">
          <KEmpty icon={Smile} title="No kids yet" hint="A grown-up can add them in the Harbor app." />
        </div>
      ) : (
        <div className="soft-scroll -mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-2 pt-2">
          <div className="doors" style={{ "--wide": wide, "--tall": tall } as CSSProperties}>
            {kids.map((c, i) => {
              const m = members.find((x) => x.id === c.id) ?? childToMember(c);
              const look = learn ? learn.kidLearnView(state, c).kid.look : null;
              return (
                <KidDoor
                  key={c.id}
                  i={i}
                  kid={c}
                  member={m}
                  face={face}
                  status={childDayStatus(state, c.id)}
                  stars={state.points[c.id] ?? 0}
                  streak={activeStreak(state.streaks, c.id)}
                  badge={FEATURES.learn ? lightLearnBadge(state, c) : null}
                  boat={Boat && look ? <Boat look={look} size={96} bob={false} /> : <LittleBoat tone={childColor(c)} uid={`door-${c.id}`} />}
                  onOpen={() => onOpenMember(m)}
                  onLearn={FEATURES.learn ? () => onOpenLearn(c.id) : null}
                />
              );
            })}
          </div>
        </div>
      )}

      {grownups.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-3">
          {grownups.map((m, i) => {
            const day = personDayStatus(state, m.id);
            return (
              <Pressable
                key={m.id}
                haptics
                fx="navigate-in"
                onClick={() => onOpenMember(m)}
                className="tide-in flex min-h-[72px] min-w-[200px] max-w-[360px] flex-1 items-center gap-3.5 rounded-[24px] bg-kpanel py-2.5 pl-3 pr-5 text-left shadow-k ring-1 ring-kline/50"
                style={{ "--i": kids.length + i } as CSSProperties}
              >
                <MemberAvatar member={m} size={50} progress={day.total ? day.done / day.total : 0} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[19px] font-bold leading-tight text-ktext">{firstName(m.name)}</span>
                  <span className={cn("block truncate text-[15px] font-medium leading-snug", day.state === "done" ? "text-kgood" : "text-kmute")}>{personNote(day)}</span>
                </span>
              </Pressable>
            );
          })}
        </div>
      )}
    </div>
  );
}

function personNote(day: PersonDayStatus): string {
  if (day.state === "idle") return "Nothing today";
  if (day.state === "done") return "All done today";
  return `${day.done} of ${day.total} done`;
}

/** What a kid's door says under their name. */
function kidNote(s: ChildDayStatus): string {
  if (s.state === "anchor") return "Taking a calm moment";
  if (s.state === "reset") return s.total ? `Grounded · ${s.done} of ${s.total} done` : "Grounded";
  if (s.state === "done") return "All done today";
  if (s.state === "upcoming") return `${s.routineName ?? "Next routine"} ${s.opensLabel ?? ""}`.trim();
  if (s.state === "active") return `${s.done} of ${s.total} done`;
  return "Free time";
}

function KidDoor({
  i,
  kid,
  member,
  face,
  status,
  stars,
  streak,
  badge,
  boat,
  onOpen,
  onLearn,
}: {
  i: number;
  kid: KioskChild;
  member: Member;
  face: number;
  status: ChildDayStatus;
  stars: number;
  streak: number;
  badge: number | "dot" | null;
  boat: ReactNode;
  onOpen: () => void;
  onLearn: (() => void) | null;
}) {
  const tone = status.state === "reset" ? GROUNDED : childColor(kid);
  const at = status.total ? status.done / status.total : 0;
  const name = firstName(kid.name);
  const note = kidNote(status);
  return (
    <section className="door tide-in" data-tour="kid-door" aria-label={name} style={{ "--i": i, "--tone": tone, "--at": at, "--on-tone": onColor(tone) } as CSSProperties}>
      <Pressable haptics fx="navigate-in" onClick={onOpen} className="door__open" aria-label={`${name}: ${note}`}>
        <span className="door__sea" aria-hidden>
          <span className="door__wave door__wave--far" style={{ animationDelay: `${i * -7}s` }} />
          <span className="door__boat">
            <span className="boat-bob" style={{ animationDelay: `${i * -1.7}s` }}>
              {boat}
            </span>
          </span>
          <span className="door__wave door__wave--near" style={{ animationDelay: `${i * -11}s` }} />
        </span>
        <span className="door__who">
          <MemberAvatar member={{ ...member, color: tone }} size={face} progress={at} className="door__face" />
          <span className="door__words">
            <span className="door__name">{name}</span>
            <span className={cn("door__note", status.state === "done" && "text-kgood")}>{note}</span>
            {status.state === "active" && status.nextLabel && <span className="door__next">Next: {status.nextLabel}</span>}
          </span>
        </span>
        <span className="door__day" aria-hidden>
          My day
        </span>
      </Pressable>
      <StreakBadge count={streak} compact className="door__streak" />
      <span className="door__stars" aria-label={`${stars} stars`}>
        <Star className="h-[18px] w-[18px] fill-current" aria-hidden /> {stars}
      </span>
      {onLearn && (
        <Pressable haptics fx="navigate-in" onClick={onLearn} className="door__learn" aria-label={`${name}: Learn`}>
          <GraduationCap className="h-5 w-5" strokeWidth={2.4} /> Learn
          {badge != null && <span className="door__badge">{badge === "dot" ? "" : badge}</span>}
        </Pressable>
      )}
    </section>
  );
}
