"use client";

import { CalendarDays, ClipboardCheck, House, Images, ListChecks, Lock, Moon, Smile, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { LighthouseMark } from "@/components/brand/Logo";
import { Pressable } from "../Pressable";
import { useGlide } from "../fx/useGlide";
import { cn } from "@/lib/cn";

export type WallTab = "today" | "calendar" | "chores" | "lists" | "meals" | "photos" | "kids";

export const WALL_TABS: { key: WallTab; label: string; icon: LucideIcon }[] = [
  { key: "today", label: "Today", icon: House },
  { key: "calendar", label: "Calendar", icon: CalendarDays },
  { key: "chores", label: "Chores", icon: ClipboardCheck },
  { key: "lists", label: "Lists", icon: ListChecks },
  { key: "meals", label: "Meals", icon: UtensilsCrossed },
  { key: "photos", label: "Photos", icon: Images },
  { key: "kids", label: "Kids", icon: Smile },
];

/** The wall's left rail (Harbor 3): every family tool one tap away, labelled, with the
 *  quiet utilities (sleep, the grown-up lock) at the bottom. One marker glides to the tab
 *  that's open, so the eye follows the change instead of searching for it. */
export function WallRail({
  current,
  onSelect,
  badges,
  hidden,
  mode,
  onSleep,
  onParent,
  children,
}: {
  current: WallTab;
  onSelect: (t: WallTab) => void;
  badges?: Partial<Record<WallTab, number>>;
  /** Tabs this household has no use for (Kids, in a home without any). */
  hidden?: WallTab[];
  /** A house mode a grown-up switched on (Homework, Quiet…): named here, out of everyone's way. */
  mode?: { label: string; line: string; tint: string; icon: LucideIcon } | null;
  onSleep?: (() => void) | null;
  onParent: () => void;
  /** Small things that live in the rail's empty middle (running timers). */
  children?: ReactNode;
}) {
  const { host, pill } = useGlide<HTMLElement>(current);
  return (
    <nav
      ref={host}
      aria-label="Harbor"
      className="wall-rail relative z-[1] flex w-[88px] shrink-0 flex-col items-center gap-1 px-1.5 pb-2.5 pt-3.5"
    >
      <span ref={pill} aria-hidden className="glide rounded-[20px] bg-kwater/14" />
      <LighthouseMark className="mb-2 h-8 w-8 shrink-0 text-kwater" />
      {WALL_TABS.filter((t) => !hidden?.includes(t.key)).map((t) => (
        <RailButton key={t.key} id={t.key} tour="tabs" icon={t.icon} label={t.label} active={current === t.key} badge={badges?.[t.key]} onClick={() => onSelect(t.key)} />
      ))}
      <div className="rail-middle">{children}</div>
      {mode && (
        <div key={mode.label} className="rail-mode tide-fade" style={{ "--tone": mode.tint } as CSSProperties} role="status" aria-label={mode.line}>
          <mode.icon className="h-[22px] w-[22px]" strokeWidth={2.2} />
          <span>{mode.label}</span>
        </div>
      )}
      {onSleep && <RailButton tour="utilities" icon={Moon} label="Sleep" onClick={onSleep} quiet />}
      <RailButton tour="utilities" icon={Lock} label="Settings" onClick={onParent} quiet />
    </nav>
  );
}

function RailButton({
  id,
  tour,
  icon: Icon,
  label,
  active = false,
  badge,
  quiet = false,
  onClick,
}: {
  id?: string;
  /** The part of the rail this belongs to, for the look around (components/kiosk/tour). */
  tour?: "tabs" | "utilities";
  icon: LucideIcon;
  label: string;
  active?: boolean;
  badge?: number;
  quiet?: boolean;
  onClick: () => void;
}) {
  return (
    <Pressable
      haptics
      fx={quiet ? undefined : "tab-switch"}
      onClick={onClick}
      data-glide={id}
      data-tour={tour}
      aria-current={active ? "page" : undefined}
      className={cn(
        "kiosk-tap relative flex w-[76px] shrink-0 flex-col items-center justify-center gap-1 rounded-[20px] py-2",
        active ? "text-kwater" : "text-kmute hover:text-ktext",
      )}
    >
      <Icon className={cn("h-[26px] w-[26px] transition-transform duration-500 ease-[var(--ease-tide)]", active && "scale-110")} strokeWidth={active ? 2.3 : 1.9} />
      <span className={cn("text-[14px] leading-none tracking-[-0.01em] transition-colors duration-500", active ? "font-bold text-ktext" : "font-semibold")}>{label}</span>
      {badge ? (
        <span className="absolute right-1.5 top-1 min-w-[24px] rounded-full bg-kwater px-1.5 text-center text-[14px] font-bold leading-[24px] text-konwater tabular-nums">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Pressable>
  );
}
