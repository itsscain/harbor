"use client";

import { useOptimistic, useState } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button, Input } from "@/components/ui/primitives";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { saveColorChart, setDayColor } from "@/app/app/(parent)/slips/slip-actions";
import { CHART_PALETTE, CHART_STARS_MOST, chartJson, chartWeeks, colorLabel, type ChartDay, type ColorChart, type DayColor } from "@/lib/color-chart";
import { SIGNAL, type SignalKey } from "@/lib/signal-colors";
import { cn } from "@/lib/cn";

/** Dark ink on every one of the seven colors (they are all light enough for it). */
const ON_COLOR = "#10272f";

/** A week of school colors as small dots (Monday to Friday). */
export function WeekDots({ week, size = 14 }: { week: { key: string; color: SignalKey | null; today: boolean; ahead: boolean; name: string }[]; size?: number }) {
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={`This week: ${week.filter((d) => d.color).map((d) => `${d.name} ${colorLabel(d.color!).toLowerCase()}`).join(", ") || "no colors yet"}`}>
      {week.map((d) => (
        <span
          key={d.key}
          className={cn("rounded-full", d.ahead && !d.color && "opacity-40")}
          style={{ width: size, height: size, ...(d.color ? { background: SIGNAL[d.color] } : { boxShadow: "inset 0 0 0 2px var(--c-line-strong)" }), ...(d.today ? { outline: "2px solid var(--c-fg)", outlineOffset: 2 } : {}) }}
        />
      ))}
    </span>
  );
}

/** One round button per color of a kid's chart. The one that's set wears a ring and a check. */
function ColorButtons({ colors, value, disabled, onPick }: { colors: { key: SignalKey; name: string }[]; value: SignalKey | null; disabled?: boolean; onPick: (key: SignalKey) => void }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {colors.map((c) => {
        const on = value === c.key;
        return (
          <button
            key={c.key}
            type="button"
            disabled={disabled}
            onClick={() => onPick(c.key)}
            aria-pressed={on}
            aria-label={`${colorLabel(c.key)}: ${c.name}`}
            title={`${colorLabel(c.key)}: ${c.name}`}
            className="tap grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-95 disabled:opacity-60"
            style={{ background: SIGNAL[c.key], boxShadow: on ? "0 0 0 3px var(--c-surface), 0 0 0 5.5px var(--c-fg)" : undefined }}
          >
            {on && <Check className="h-5 w-5" strokeWidth={3.2} style={{ color: ON_COLOR }} aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** On Today, under a kid's quick actions: the color they came home from school on, in ONE tap
 *  (tap it again to clear), with their week beside it. */
export function SchoolColorRow({ kidId, kidName, chart }: { kidId: string; kidName: string; chart: { colors: { key: SignalKey; name: string }[]; today: SignalKey | null; week: ChartDay[] } }) {
  const { run, pending } = useQuickAction();
  const [today, setToday] = useOptimistic(chart.today, (_: SignalKey | null, next: SignalKey | null) => next);
  const pick = (key: SignalKey) => {
    const next = today === key ? null : key;
    const was = chart.today;
    run(() => setDayColor({ childId: kidId, color: next }), { optimistic: () => setToday(next), undo: () => setDayColor({ childId: kidId, color: was }) });
  };
  const said = today ? chart.colors.find((c) => c.key === today) : null;
  return (
    <div className="rounded-xl bg-surface-2/60 px-3.5 py-3">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p className="text-[15px] font-semibold text-fg">Color today</p>
        <WeekDots week={chart.week.map((d) => (d.today ? { ...d, color: today } : d))} />
      </div>
      <ColorButtons colors={chart.colors} value={today} disabled={pending} onPick={pick} />
      <p className="mt-2 text-[13px] leading-snug text-fg-muted">{said ? `${colorLabel(said.key)}: ${said.name}. Tap it again to clear.` : `Tap the color ${kidName} came home on, or the one you give their day.`}</p>
    </div>
  );
}

/** A kid's school color chart, on their page: the switch, two weeks of colors (tap any school
 *  day to set or change it), whether the week shows on the wall's Today, and the chart itself. */
export function ColorChartCard({ kid, chart, rows, todayKey }: { kid: { id: string; name: string }; chart: ColorChart; rows: DayColor[]; todayKey: string }) {
  const { run, pending } = useQuickAction();
  const [setup, setSetup] = useState(false);
  const [day, setDay] = useState<ChartDay | null>(null);
  const weeks = chartWeeks(rows, kid.id, todayKey, 2);
  const save = (patch: Partial<ColorChart>, undo?: Partial<ColorChart>) => run(() => saveColorChart(kid.id, chartJson({ ...chart, ...patch })), undo ? { undo: () => saveColorChart(kid.id, chartJson({ ...chart, ...undo })) } : undefined);

  return (
    <section className="divide-y divide-line rounded-2xl border border-line bg-surface">
      <div className="p-4">
        <Toggle checked={chart.on} onChange={(on) => save({ on }, { on: !on })} label="Keep a color chart" hint={`For a school that sends a color home each day, or a color you give their day yourself. One tap on Today, and ${kid.name} sees their week on the wall.`} />
      </div>
      {chart.on && (
        <>
          <div className="p-4">
            {weeks.map((w, i) => (
              <div key={w[0].key} className="flex items-center justify-between gap-3 py-1">
                <p className="text-sm font-medium text-fg-muted">{i === weeks.length - 1 ? "This week" : "Last week"}</p>
                <div className="flex gap-1.5">
                  {w.map((d) => (
                    <button key={d.key} type="button" disabled={d.ahead || pending} onClick={() => setDay(d)} aria-label={`${d.name}: ${d.color ? colorLabel(d.color) : "not set"}. Change it.`} className="tap flex w-11 flex-col items-center gap-1 rounded-xl py-1 transition hover:bg-surface-2 disabled:opacity-40">
                      <span className="h-7 w-7 rounded-full" style={{ ...(d.color ? { background: SIGNAL[d.color] } : { boxShadow: "inset 0 0 0 2px var(--c-line-strong)" }), ...(d.today ? { outline: "2px solid var(--c-fg)", outlineOffset: 2 } : {}) }} />
                      <span className={cn("text-xs font-semibold", d.today ? "text-fg" : "text-fg-subtle")}>{d.letter}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <p className="mt-1.5 text-[13px] leading-snug text-fg-muted">Tap a day to set or change its color.</p>
          </div>
          <div className="p-4">
            <Toggle checked={chart.board} onChange={(board) => save({ board }, { board: !board })} label="Show the week on the wall's Today" hint={`Under ${kid.name}'s name, where the family sees it. Off: only on their own screen.`} />
          </div>
          <button type="button" onClick={() => setSetup(true)} className="tap flex min-h-12 w-full items-center justify-between gap-3 p-4 text-left transition hover:bg-surface-2/50">
            <span className="min-w-0">
              <span className="block text-[15px] font-medium text-fg">The colors on the chart</span>
              <span className="mt-1 flex flex-wrap gap-1.5">
                {chart.colors.map((c) => (
                  <span key={c.key} className="h-4 w-4 rounded-full" style={{ background: SIGNAL[c.key] }} title={`${colorLabel(c.key)}: ${c.name}`} />
                ))}
              </span>
            </span>
            <span className="shrink-0 text-sm font-medium text-accent">Change</span>
          </button>
        </>
      )}
      {day && (
        <Sheet open onClose={() => setDay(null)} title={`${day.name}'s color`} description={`The color ${kid.name} came home on, or the one you give that day.`}>
          <div className="space-y-4">
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {chart.colors.map((c) => (
                <li key={c.key}>
                  <button type="button" disabled={pending} onClick={() => run(() => setDayColor({ childId: kid.id, color: c.key, day: day.key }), { onDone: () => setDay(null) })} aria-pressed={day.color === c.key} className="tap flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left transition hover:bg-surface-2/50">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: SIGNAL[c.key] }}>
                      {day.color === c.key && <Check className="h-4 w-4" strokeWidth={3.2} style={{ color: ON_COLOR }} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold text-fg">{colorLabel(c.key)}</span>
                      <span className="block text-[13px] text-fg-muted">
                        {c.name}
                        {c.stars > 0 ? ` · ${c.stars} ${c.stars === 1 ? "star" : "stars"} at home` : ""}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {day.color && (
              <Button type="button" variant="secondary" className="w-full" disabled={pending} onClick={() => run(() => setDayColor({ childId: kid.id, color: null, day: day.key }), { onDone: () => setDay(null) })}>
                Clear this day
              </Button>
            )}
          </div>
        </Sheet>
      )}
      {setup && <ChartSetup kid={kid} chart={chart} onClose={() => setSetup(false)} />}
    </section>
  );
}

/** Which colors a kid's school uses, what the school calls each, and the stars a color gives
 *  at home. A color only ever gives: a hard day at school is the school's, and it's over. */
function ChartSetup({ kid, chart, onClose }: { kid: { id: string; name: string }; chart: ColorChart; onClose: () => void }) {
  const { run, pending } = useQuickAction();
  const [draft, setDraft] = useState(() =>
    CHART_PALETTE.map((p) => {
      const have = chart.colors.find((c) => c.key === p.key);
      return { key: p.key, on: !!have, name: have?.name ?? p.name, stars: have?.stars ?? 0 };
    }),
  );
  const set = (key: SignalKey, patch: Partial<(typeof draft)[number]>) => setDraft((d) => d.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const used = draft.filter((d) => d.on);
  return (
    <Sheet open onClose={onClose} title={`${kid.name}'s color chart`} description="Switch on the colors you use, best first, and name each the way the school does.">
      <div className="space-y-4">
        <ul className="space-y-2.5">
          {draft.map((d) => (
            <li key={d.key} className={cn("rounded-2xl border px-3.5 py-3 transition", d.on ? "border-line bg-surface" : "border-line/60 bg-surface-2/40")}>
              <div className="flex items-center gap-3">
                <span className={cn("h-8 w-8 shrink-0 rounded-full", !d.on && "opacity-35")} style={{ background: SIGNAL[d.key] }} aria-hidden />
                <div className="min-w-0 flex-1">
                  <Toggle checked={d.on} onChange={(on) => set(d.key, { on })} label={colorLabel(d.key)} hint={d.on ? undefined : "Not on their chart"} />
                </div>
              </div>
              {d.on && (
                <div className="mt-2.5 flex items-center gap-2.5">
                  <Input value={d.name} onChange={(e) => set(d.key, { name: e.target.value })} maxLength={24} aria-label={`What the school calls ${colorLabel(d.key).toLowerCase()}`} placeholder="What the school calls it" className="min-w-0 flex-1" />
                  <Stepper label={`Stars at home for ${colorLabel(d.key).toLowerCase()}`} value={d.stars} min={0} max={CHART_STARS_MOST} onChange={(n) => set(d.key, { stars: n })} />
                </div>
              )}
            </li>
          ))}
        </ul>
        <p className="text-[13px] leading-relaxed text-fg-subtle">
          The number is the stars that color gives at home, on the day you record it. 0 is none. A color only ever gives: nothing is taken for a hard day at school.
        </p>
        <Button
          type="button"
          className="w-full"
          disabled={pending || used.length < 2}
          onClick={() => run(() => saveColorChart(kid.id, { on: chart.on, board: chart.board, colors: used.map(({ key, name, stars }) => ({ key, name: name.trim(), stars })) }), { onDone: onClose })}
        >
          {used.length < 2 ? "Pick at least two colors" : "Save the chart"}
        </Button>
      </div>
    </Sheet>
  );
}
