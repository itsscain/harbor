"use client";

import { CalendarDays, ClipboardCheck, House, Images, ListChecks, Lock, Moon, Smile, UtensilsCrossed } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { LighthouseMark } from "@/components/brand/Logo";
import { Pressable } from "../Pressable";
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
 *  quiet utilities (sleep, the grown-up lock) at the bottom. */
export function WallRail({
  current,
  onSelect,
  badges,
  onSleep,
  onParent,
}: {
  current: WallTab;
  onSelect: (t: WallTab) => void;
  badges?: Partial<Record<WallTab, number>>;
  onSleep?: (() => void) | null;
  onParent: () => void;
}) {
  return (
    <nav
      aria-label="Harbor"
      className="flex h-full w-[92px] shrink-0 flex-col items-center gap-1.5 border-r border-kline/60 bg-kbg2 px-2 pb-3 pt-4"
    >
      <LighthouseMark className="mb-3 h-8 w-8 text-kwater" />
      {WALL_TABS.map((t) => (
        <RailButton
          key={t.key}
          icon={t.icon}
          label={t.label}
          active={current === t.key}
          badge={badges?.[t.key]}
          onClick={() => onSelect(t.key)}
        />
      ))}
      <div className="flex-1" />
      {onSleep && <RailButton icon={Moon} label="Sleep" onClick={onSleep} quiet />}
      <RailButton icon={Lock} label="Parents" onClick={onParent} quiet />
    </nav>
  );
}

function RailButton({
  icon: Icon,
  label,
  active = false,
  badge,
  quiet = false,
  onClick,
}: {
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
      aria-current={active ? "page" : undefined}
      className={cn(
        "kiosk-tap relative flex w-[76px] flex-col items-center justify-center gap-1 rounded-2xl py-2.5 transition-colors",
        active ? "bg-kwater/12 text-kwater" : quiet ? "text-kmute hover:text-ktext" : "text-kmute hover:bg-kraise/70 hover:text-ktext",
      )}
    >
      {active && <span aria-hidden className="absolute left-0 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-kwater" />}
      <Icon className="h-[26px] w-[26px]" strokeWidth={active ? 2.3 : 1.9} />
      <span className={cn("text-[12.5px] leading-none", active ? "font-bold" : "font-semibold")}>{label}</span>
      {badge ? (
        <span className="absolute right-2 top-1.5 min-w-[20px] rounded-full bg-kwater px-1.5 text-center text-[11px] font-bold leading-5 text-konwater tabular-nums">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </Pressable>
  );
}
