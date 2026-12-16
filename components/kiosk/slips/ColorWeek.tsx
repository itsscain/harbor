"use client";

import type { CSSProperties } from "react";
import { CalendarCheck } from "lucide-react";
import type { KioskChild, KioskState } from "@/lib/kiosk/types";
import { serviceDay } from "@/lib/kiosk/time";
import { chartWeek, colorLabel, colorName, familyUsesColors, readChart, weekWords, type ChartDay, type ColorChart } from "@/lib/color-chart";
import { sig } from "@/lib/signal-colors";
import { cn } from "@/lib/cn";

/** A kid's week of school colors as dots, Monday to Friday. Today wears a ring, a day nobody has
 *  set yet is an empty ring, a day still to come is faint. */
export function ColorWeek({ week, chart, size = 18, letters = true, className }: { week: ChartDay[]; chart: ColorChart; size?: number; letters?: boolean; className?: string }) {
  return (
    <span className={cn("color-week", className)} role="img" aria-label={weekWords(week, chart)} style={{ "--dot": `${size}px` } as CSSProperties}>
      {week.map((d) => (
        <span key={d.key} className="color-week__day" data-today={d.today || undefined} data-ahead={(d.ahead && !d.color) || undefined}>
          <i data-set={d.color ? "" : undefined} style={d.color ? { background: sig(d.color) } : undefined} />
          {letters && <b aria-hidden>{d.letter}</b>}
        </span>
      ))}
    </span>
  );
}

/** A kid's chart and week from the wall's own state, or null when they have no chart. */
export function kidColorWeek(state: KioskState, child: KioskChild): { chart: ColorChart; week: ChartDay[] } | null {
  const chart = readChart(child.settings, familyUsesColors(state.snapshot.children));
  if (!chart.on) return null;
  return { chart, week: chartWeek(state.snapshot.day_colors, child.id, serviceDay(state)) };
}

/** The band on a kid's OWN screen: their week at school, and what today's color is called. */
export function ColorStrip({ state, child, i = 2 }: { state: KioskState; child: KioskChild; i?: number }) {
  const mine = kidColorWeek(state, child);
  if (!mine) return null;
  const today = mine.week.find((d) => d.today);
  const last = [...mine.week].reverse().find((d) => d.color);
  const shown = today?.color ? today : null;
  return (
    <div className="kid-strip color-strip tide-in" style={{ "--strip": shown?.color ? sig(shown.color) : "var(--k-mute)", "--i": i } as CSSProperties}>
      <span className="kid-strip__icon">
        <CalendarCheck className="h-6 w-6" strokeWidth={2.2} aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-bold leading-snug text-ktext">My week</span>
        <span className="block truncate text-[14px] font-medium text-kmute">
          {shown?.color ? `Today: ${colorLabel(shown.color)}. ${colorName(mine.chart, shown.color)}` : last?.color ? "Today's color isn't in yet." : "Your colors show here."}
        </span>
      </span>
      <ColorWeek week={mine.week} chart={mine.chart} size={26} className="shrink-0" />
    </div>
  );
}
