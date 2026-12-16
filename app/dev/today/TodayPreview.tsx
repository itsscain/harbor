"use client";

import { useState } from "react";
import { ToastProvider } from "@/components/ui/Toast";
import { QuickAddProvider } from "@/components/app/quick/QuickAdd";
import { ParentNav } from "@/components/app/ParentNav";
import { AppTopBarProvider } from "@/components/app/AppTopBar";
import { FirstRunWelcome } from "@/components/app/FirstRunWelcome";
import { TodayView } from "@/components/app/today/TodayView";
import type { TodayModel } from "@/lib/today";
import { SLIP_STARTERS } from "@/lib/slips";
import { gradeDay } from "@/lib/grade";
import { presetPlan } from "@/lib/discipline";
import { chartWeek } from "@/lib/color-chart";

const KIDS = [
  { id: "00000000-0000-0000-0000-00000000000a", name: "Leo", avatar: "🦊", photo_url: null, color: "#36C6D6" },
  { id: "00000000-0000-0000-0000-00000000000b", name: "Mia", avatar: "🐬", photo_url: null, color: "#F472A8" },
  { id: "00000000-0000-0000-0000-00000000000c", name: "Sam", avatar: "🐸", photo_url: null, color: "#5FCB8E" },
];

const MODEL: TodayModel = {
  greeting: "Good evening",
  familyName: "Rivera Family",
  dateLabel: "Friday, October 3",
  tz: "America/New_York",
  needs: [
    { kind: "overdue", key: "late1", personId: "00000000-0000-0000-0000-0000000000a9", personName: "Grandma June", personAvatar: "👵", personPhoto: null, personColor: "#2F8F86", stepId: "n6", label: "Afternoon pills", dueLabel: "Afternoon · was due by 3:00 PM", more: 1 },
    { kind: "request", key: "r0", id: "r0", requestKind: "grounded_done", childName: "Sam", childAvatar: "🐸", childColor: "#5FCB8E", emoji: "🌱", summary: "to be ungrounded — every routine is done today", at: new Date(Date.now() - 2 * 60000).toISOString() },
    { kind: "request", key: "r2", id: "r2", requestKind: "focus_stuck", childName: "Mia", childAvatar: "🦄", childColor: "#B79CED", emoji: "🔔", summary: "Brush my teeth for 12 minutes", at: new Date(Date.now() - 60000).toISOString() },
    { kind: "request", key: "r1", id: "r1", requestKind: "screen_time", childName: "Leo", childAvatar: "🦊", childColor: "#36C6D6", emoji: "📺", summary: "30 min of screen time", at: new Date(Date.now() - 4 * 60000).toISOString() },
    { kind: "med", key: "m1", medicationId: "m1", childId: KIDS[1].id, childName: "Mia", name: "Melatonin", dose: "1 mg", time: "20:00", timeLabel: "8:00 PM", overdue: false, parentGives: true },
    { kind: "reminder", key: "rem1", id: "rem1", title: "Return library books", overdue: true, dueLabel: "was due Oct 1" },
  ],
  kids: [
    { ...KIDS[0], stars: 42, status: null, grounded: false, groundedDay: null, routine: { id: "rt1", name: "Bedtime", emoji: "🌙", done: 4, total: 6, state: "now", hint: "until 8:30 PM" }, routinesToday: 2, routinesDone: 1, chores: { done: 2, total: 3 }, allDone: false, slips: { today: 2, open: 1, bin: "Tablet in the bin, back at 7:00 PM", focus: ["hs1"], allowed: true, cost: { stars: 5, steps: [] } }, score: { pct: 74, line: 70, level: "good", doing: "9 of 11", grade: gradeDay({ done: 9, missed: 2, slips: [], nowMin: 1000, closing: false, tz: "America/New_York", behavior: true }), stars: 10, landed: false }, chart: { colors: [{ key: "blue", name: "Great day" }, { key: "green", name: "Ready to learn" }, { key: "yellow", name: "Think about it" }, { key: "orange", name: "Teacher's choice" }, { key: "red", name: "Parent contact" }], today: null, week: chartWeek([{ child_id: KIDS[0].id, day: "2026-09-28", color: "green" }, { child_id: KIDS[0].id, day: "2026-09-29", color: "green" }, { child_id: KIDS[0].id, day: "2026-09-30", color: "yellow" }, { child_id: KIDS[0].id, day: "2026-10-01", color: "blue" }], KIDS[0].id, "2026-10-02") } },
    { ...KIDS[1], stars: 17, status: null, grounded: false, groundedDay: null, routine: null, routinesToday: 2, routinesDone: 2, chores: { done: 2, total: 2 }, allDone: true },
    { ...KIDS[2], stars: 8, status: "grounded", grounded: true, groundedDay: 3, groundedUntil: "2026-10-03T22:00:00.000Z", groundedUntilLabel: "tomorrow at 8:00 AM", routine: { id: "rt3", name: "Bedtime", emoji: "🌙", done: 1, total: 5, state: "now", hint: "until 8:00 PM" }, routinesToday: 2, routinesDone: 1, chores: { done: 0, total: 1 }, allDone: false },
  ],
  grownups: [
    {
      id: "00000000-0000-0000-0000-0000000000a9",
      name: "Grandma June",
      avatar: "👵",
      photo_url: null,
      color: "#2F8F86",
      done: 3,
      total: 7,
      next: { label: "Afternoon pills", hint: "was due by 3:00 PM", late: true },
      last: { label: "Lunch", time: "12:40 PM" },
      groups: [
        {
          key: "g1",
          title: "Morning",
          phase: "late",
          hint: null,
          items: [
            { id: "n1", kind: "step", label: "Morning pills", icon: "💊", done: true, time: "8:12 AM" },
            { id: "n2", kind: "step", label: "Breakfast", icon: "🥣", done: true, time: "8:40 AM" },
          ],
        },
        {
          key: "g2",
          title: "Afternoon",
          phase: "late",
          hint: "was due by 3:00 PM",
          items: [
            { id: "n5", kind: "step", label: "Lunch", icon: "🥪", done: true, time: "12:40 PM" },
            { id: "n6", kind: "step", label: "Afternoon pills", icon: "💊", done: false, time: null },
            { id: "n7", kind: "step", label: "A short walk", icon: "👟", done: false, time: null },
          ],
        },
        {
          key: "g3",
          title: "Evening",
          phase: "now",
          hint: "until 9:00 PM",
          items: [
            { id: "n8", kind: "step", label: "Dinner", icon: "🍽️", done: false, time: null },
            { id: "n9", kind: "step", label: "Evening pills", icon: "💊", done: false, time: null },
          ],
        },
      ],
    },
  ],
  today: [
    { id: "e1", title: "Soccer practice", emoji: "⚽", time: "3:30 PM", past: true, color: "#36C6D6" },
    { id: "e2", title: "Piano lesson", emoji: "🎹", time: "6:00 PM", past: false, color: "#F472A8" },
  ],
  tomorrow: [{ id: "e3", title: "Dentist", emoji: "🦷", time: "9:00 AM", past: false, color: "#5FCB8E" }],
  dinner: { title: "Spaghetti night", emoji: "🍝" },
  houseMode: { mode: "normal", until: null, except: [], setAt: null },
  shortcuts: { groceries: 5 },
  slipRules: [
    ...SLIP_STARTERS.slice(0, 5).map((s, i) => ({ id: `hs${i}`, kind: "slip", title: s.title, detail: s.fix, emoji: s.emoji, level: s.level, sort_order: i })),
    { id: "hr1", kind: "rule", title: "Be kind with words and hands", detail: null, emoji: "💛", sort_order: 0 },
  ],
  slipCoach: true,
  plan: presetPlan("steady", 5),
  scoring: { on: true, good: 10, great: 15, number: true, live: true },
  todayKey: "2026-10-03",
  daysOff: { today: false, list: [{ from: "2026-12-21", to: "2027-01-01", label: "Christmas break", span: "Dec 21 – Jan 1", who: [] }, { from: "2026-10-05", to: "2026-10-05", label: null, span: "Mon, Oct 5", who: ["Mia"] }] },
  setup: {
    show: true,
    steps: [
      { label: "Add your family", hint: "Kids, or a grown-up who wants a routine. Each gets a color and a face.", cta: "Add someone", done: true, href: "#", guide: "family" },
      { label: "Give them a routine", hint: "Morning, after school, bedtime. Start from a ready-made one and change any step.", cta: "Make a routine", done: true, href: "#", guide: "routine" },
      { label: "Add a reward", hint: "Something to spend stars on: a movie night, a later bedtime, a trip for ice cream.", cta: "Add a reward", done: true, href: "#", guide: "reward" },
      { label: "Set a wall PIN", hint: "Four numbers that keep settings, and everyone's stars, safe from little hands.", cta: "Set the PIN", done: false, href: "#", guide: "pin" },
      { label: "Connect your wall", hint: "Put your family on the tablet. It takes about a minute.", cta: "Connect a tablet", done: false, href: "#", guide: "wall" },
    ],
  },
};

export function TodayPreview({ settled = false, first = false }: { settled?: boolean; first?: boolean }) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  return (
    <div data-theme={theme} data-app-theme-root className="min-h-dvh bg-bg text-fg">
      <ToastProvider>
        <QuickAddProvider kids={KIDS} tz="America/New_York">
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="fixed right-2 top-2 z-50 rounded-full bg-surface-2 px-3 py-1 text-xs text-fg-muted">
            {theme}
          </button>
          <AppTopBarProvider unread={2} householdName="Rivera Family">
            <main className="mx-auto w-full max-w-2xl p-4 pb-32">
              {first ? <FirstRunWelcome defaultColor="#36C6D6" /> : <TodayView m={settled ? { ...MODEL, setup: { ...MODEL.setup, show: false } } : MODEL} />}
            </main>
          </AppTopBarProvider>
          <ParentNav at="/app" />
        </QuickAddProvider>
      </ToastProvider>
    </div>
  );
}
