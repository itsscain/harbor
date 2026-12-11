"use client";

import { useState, type CSSProperties } from "react";
import { Users } from "lucide-react";
import type { Member } from "@/lib/members";
import { initials } from "@/lib/members";
import { memberInk, memberTint } from "@/lib/kiosk/colors";
import { Pressable } from "./Pressable";
import { Ring } from "./fx/Ring";
import { cn } from "@/lib/cn";

type AvatarLike = Pick<Member, "name" | "avatar" | "photoUrl" | "color">;

/** One family member's face, everywhere on the wall: photo when set, else their emoji,
 *  else a monogram — on a wash of their color. `progress` (0–1) draws a ring in their
 *  color around it (today's routine/chores); `ring` draws a plain color ring. */
export function MemberAvatar({
  member,
  size = 40,
  ring = false,
  progress,
  className,
}: {
  member: AvatarLike;
  size?: number;
  ring?: boolean;
  progress?: number | null;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const c = member.color;
  const face =
    member.photoUrl && !broken ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={member.photoUrl}
        alt=""
        draggable={false}
        onError={() => setBroken(true)}
        className="h-full w-full rounded-full object-cover"
      />
    ) : (
      <span
        className="flex h-full w-full items-center justify-center rounded-full font-display font-bold"
        style={{ background: memberTint(c, 20), color: memberInk(c, 70) }}
      >
        {member.avatar ? (
          <span style={{ fontSize: Math.round(size * 0.5), lineHeight: 1 }}>{member.avatar}</span>
        ) : (
          <span style={{ fontSize: Math.round(size * 0.4), lineHeight: 1 }}>{initials(member.name)}</span>
        )}
      </span>
    );

  if (progress != null) {
    const stroke = Math.max(3, Math.round(size * 0.075));
    const inner = size - stroke * 2 - 4;
    return (
      <Ring value={progress} size={size} stroke={stroke} color={c} className={className}>
        <span className="block rounded-full" style={{ width: inner, height: inner }} aria-hidden>
          {face}
        </span>
      </Ring>
    );
  }
  return (
    <span
      className={cn("relative inline-flex shrink-0 rounded-full", className)}
      style={{
        width: size,
        height: size,
        ...(ring ? { boxShadow: `0 0 0 2px var(--k-panel), 0 0 0 4px ${c}` } : null),
      }}
      aria-hidden
    >
      {face}
    </span>
  );
}

/** A member as a filter chip (the wall's top bar). Selected = their color. */
export function MemberChip({
  member,
  selected,
  compact = false,
  onClick,
}: {
  member: Member;
  selected: boolean;
  compact?: boolean;
  onClick: () => void;
}) {
  const style: CSSProperties = selected
    ? { background: memberTint(member.color, 18), boxShadow: `inset 0 0 0 2px ${member.color}` }
    : { boxShadow: "inset 0 0 0 1px var(--k-line-soft)" };
  return (
    <Pressable
      haptics
      fx="select"
      data-tint={member.color}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={member.name}
      className={cn(
        "kiosk-tap flex shrink-0 items-center gap-2 rounded-full transition-colors",
        compact && !selected ? "p-1" : compact ? "py-1 pl-1 pr-3.5" : "py-1 pl-1 pr-3.5 portrait:pr-1",
        !selected && "bg-kpanel/75 hover:bg-kpanel",
      )}
      style={style}
    >
      <MemberAvatar member={member} size={36} />
      {(!compact || selected) && <span className={cn("max-w-[7.5rem] truncate text-[15px] font-semibold text-ktext", !selected && "portrait:hidden")}>{member.name}</span>}
    </Pressable>
  );
}

/** The "Everyone" chip that clears the person filter. */
export function EveryoneChip({ selected, compact = false, onClick }: { selected: boolean; compact?: boolean; onClick: () => void }) {
  return (
    <Pressable
      haptics
      fx="select"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={compact ? "Everyone" : undefined}
      className={cn(
        "kiosk-tap flex shrink-0 items-center gap-2 rounded-full transition-colors",
        compact ? "p-1" : "py-1 pl-1 pr-3.5 portrait:pr-1",
        selected ? "bg-kwater/15 shadow-[inset_0_0_0_2px_var(--k-water)]" : "bg-kpanel/75 shadow-[inset_0_0_0_1px_var(--k-line-soft)] hover:bg-kpanel",
      )}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-kpanel text-kwater ring-1 ring-kline/60">
        <Users className="h-[18px] w-[18px]" />
      </span>
      {!compact && <span className="text-[15px] font-semibold text-ktext portrait:hidden">Everyone</span>}
    </Pressable>
  );
}

/** A small overlapping stack of member faces ("who's this for"). */
export function MemberStack({ members, size = 26, max = 4 }: { members: AvatarLike[]; size?: number; max?: number }) {
  if (members.length === 0) return null;
  const shown = members.slice(0, max);
  const extra = members.length - shown.length;
  return (
    <span className="flex shrink-0 items-center">
      {shown.map((m, i) => (
        <span key={i} className="rounded-full ring-2 ring-kpanel" style={{ marginLeft: i === 0 ? 0 : -Math.round(size * 0.3) }}>
          <MemberAvatar member={m} size={size} />
        </span>
      ))}
      {extra > 0 && (
        <span
          className="flex items-center justify-center rounded-full bg-kraise text-xs font-bold text-kmute ring-2 ring-kpanel"
          style={{ width: size, height: size, marginLeft: -Math.round(size * 0.3) }}
        >
          +{extra}
        </span>
      )}
    </span>
  );
}
