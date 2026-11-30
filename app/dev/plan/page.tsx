import { notFound } from "next/navigation";
import { DevShell } from "../kid/DevShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { PlanAgenda } from "@/components/app/plan/PlanAgenda";
import { ListsNav } from "@/components/app/lists/ListsNav";
import { MealsApp } from "@/components/app/meals/MealsApp";
import { dayNumOfKey as dnk, keyOfDay as kod, weekdayOf as wdo } from "@/lib/calendar/rrule";
import { FamilyList, type ListItem } from "@/components/app/plan/FamilyLists";
import { MedsView } from "@/components/app/meds/MedsView";
import { dayKeyInTz, formatInTz, wallTimeToUtcMs } from "@/lib/tz";
import type { PlanModel, PlanDay } from "@/lib/plan";
import type { KioskEvent } from "@/lib/kiosk/types";
import { toMembers } from "@/lib/members";
import { CalendarApp } from "@/components/app/calendar/CalendarApp";
import type { MedKid, MedLogDay } from "@/lib/meds";

// Development-only: the Plan agenda, Lists and Medicine with mock data (404s in production).
// /dev/plan?view=plan|calendar|lists|todo|meds
export const dynamic = "force-dynamic";

const TZ = "America/New_York";
const KIDS = [
  { id: "00000000-0000-0000-0000-00000000000a", name: "Leo", avatar: "🦊", photo_url: null, color: "#36C6D6" },
  { id: "00000000-0000-0000-0000-00000000000b", name: "Mia", avatar: "🐬", photo_url: null, color: "#F472A8" },
];
const PEOPLE = [
  { id: "00000000-0000-0000-0000-0000000000d1", name: "Jess", avatar: null, photo_url: null, color: "#A57BF0", role: "parent", sort_order: 0 },
  { id: "00000000-0000-0000-0000-0000000000d2", name: "Marcus", avatar: null, photo_url: null, color: "#FF9E45", role: "parent", sort_order: 1 },
];
const MEMBERS = toMembers({ children: KIDS.map((k, i) => ({ ...k, sort_order: i })), people: PEOPLE });

/** A stored event row for the mocks. */
function row(id: string, title: string, startIso: string, endIso: string | null, extra: Partial<KioskEvent> = {}): KioskEvent {
  return {
    id,
    child_id: null,
    title,
    emoji: null,
    location: null,
    starts_at: startIso,
    ends_at: endIso,
    all_day: false,
    is_countdown: false,
    person_label: null,
    color: null,
    responsible_label: null,
    recurrence_rule: null,
    ...extra,
  };
}

/** Two weeks from this Monday, in the family zone (mock). */
function mealDays(tz: string): { today: string; days: string[] } {
  const today = dayKeyInTz(new Date(), tz);
  const n = dnk(today);
  const monday = n - ((wdo(n) + 6) % 7);
  return { today, days: Array.from({ length: 14 }, (_, i) => kod(monday + i)) };
}

function nowFor(tz: string) {
  const nowMs = Date.now();
  return { nowMs, todayKey: dayKeyInTz(nowMs, tz) };
}

function mockEvents(): KioskEvent[] {
  const today = dayKeyInTz(Date.now(), TZ);
  const at = (n: number, hhmm: string) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return new Date(wallTimeToUtcMs(`${d.toISOString().slice(0, 10)}T${hhmm}`, TZ)).toISOString();
  };
  return [
    row("c1", "Soccer practice", at(-7, "15:30"), at(-7, "16:45"), { assignee_ids: [KIDS[0].id, PEOPLE[1].id], rrule: "FREQ=WEEKLY", location: "Field 3", emoji: "⚽" }),
    row("c2", "Piano lesson", at(0, "18:00"), at(0, "18:45"), { assignee_ids: [KIDS[1].id], rrule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH", notes: "Bring the recital book." }),
    row("c3", "Dentist", at(1, "09:00"), at(1, "09:45"), { assignee_ids: [KIDS[0].id, PEOPLE[0].id] }),
    row("c4", "Book club", at(0, "20:00"), at(0, "21:30"), { assignee_ids: [PEOPLE[0].id], rrule: "FREQ=MONTHLY;BYDAY=-1MO" }),
    row("c5", "Ski weekend", at(5, "00:00"), at(8, "00:00"), { all_day: true }),
    row("c6", "Doctor", at(2, "11:00"), at(2, "12:00"), { assignee_ids: [PEOPLE[1].id], is_private: true }),
  ];
}

function mockPlan(): PlanModel {
  const today = dayKeyInTz(Date.now(), TZ);
  const add = (n: number) => {
    const d = new Date(`${today}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const day = (i: number, extra: Partial<PlanDay>): PlanDay => {
    const key = add(i);
    const noon = new Date(wallTimeToUtcMs(`${key}T12:00`, TZ));
    return {
      key,
      label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : formatInTz(noon, TZ, { weekday: "long" }),
      sub: formatInTz(noon, TZ, { month: "short", day: "numeric" }),
      isToday: i === 0,
      showDinnerSlot: i < 7,
      meals: [],
      events: [],
      reminders: [],
      ...extra,
    };
  };
  const ev = (id: string, i: number, time: string | null, title: string, emoji: string, color: string, who: string | null, extra: object = {}) => ({
    kind: "event" as const,
    key: `ev:${id}:${add(i)}`,
    time: time ? formatInTz(new Date(wallTimeToUtcMs(`${add(i)}T${time}`, TZ)), TZ, { hour: "numeric", minute: "2-digit" }) : "All day",
    sortMin: time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : -1,
    color,
    who,
    repeatLabel: null as string | null,
    edit: { id, title, emoji, date: add(i), time, childId: null, repeat: null as string | null, location: null as string | null, countdown: false },
    raw: row(id, title, new Date(wallTimeToUtcMs(`${add(i)}T${time ?? "00:00"}`, TZ)).toISOString(), null, { emoji, all_day: !time }),
    occurrence: add(i),
    ...extra,
  });
  return {
    tz: TZ,
    todayKey: today,
    kids: KIDS,
    members: MEMBERS,
    calendars: [{ id: "g1", name: "Rivera Family", color: "#4285F4" }],
    overdue: [
      { kind: "reminder", key: "rem:o1", who: null, overdueLabel: "Was due Oct 1", edit: { id: "o1", title: "Return library books", dueDate: add(-2), childId: null, done: false } },
    ],
    days: [
      day(0, {
        events: [ev("e1", 0, "15:30", "Soccer practice", "⚽", "#36C6D6", "Leo", { repeatLabel: "Every week", edit: { id: "e1", title: "Soccer practice", emoji: "⚽", date: add(0), time: "15:30", childId: KIDS[0].id, repeat: "weekly", location: "Field 3", countdown: false } }), ev("e2", 0, "18:00", "Piano lesson", "🎹", "#F472A8", "Mia")],
        reminders: [{ kind: "reminder", key: "rem:r1", who: "Mia", overdueLabel: null, edit: { id: "r1", title: "Sign the field-trip form", dueDate: add(0), childId: KIDS[1].id, done: false } }],
        meals: [{ kind: "meal", key: "meal:m1", edit: { id: "m1", date: add(0), title: "Spaghetti night", emoji: "🍝", mealType: "dinner", notes: null } }],
      }),
      day(1, { events: [ev("e3", 1, "09:00", "Dentist", "🦷", "#18606F", "Leo")] }),
      day(2, {}),
      day(3, { meals: [{ kind: "meal", key: "meal:m2", edit: { id: "m2", date: add(3), title: "Tacos", emoji: "🌮", mealType: "dinner", notes: null } }] }),
      day(4, { events: [ev("e4", 4, null, "No school", "🏫", "#18606F", null)] }),
      day(5, {}),
      day(6, {}),
      day(9, { events: [ev("e5", 9, "14:00", "Mia's birthday party", "🎂", "#F472A8", "Mia")] }),
    ],
  };
}

const LIST: ListItem[] = [
  { id: "i1", name: "Milk", checked: false, addedBy: "Phone" },
  { id: "i2", name: "Bananas", checked: false, addedBy: "Wall" },
  { id: "i3", name: "Bread", checked: false, addedBy: "Phone" },
  { id: "i4", name: "Eggs", checked: true, addedBy: "Phone" },
];

function mockMeds(): { kids: MedKid[]; log: MedLogDay[] } {
  return {
    kids: [
      {
        ...KIDS[0],
        meds: [
          {
            id: "md1", childId: KIDS[0].id, name: "Focus medicine", dose: "10 mg", icon: "💊", times: ["07:30"], days: [1, 2, 3, 4, 5], withFood: true, parentGives: true, helpsNote: null, active: true,
            scheduleLabel: "7:30 AM · Weekdays",
            today: [{ time: "07:30", label: "7:30 AM", status: "given", givenLabel: "7:34 AM · a grown-up" }],
          },
          {
            id: "md2", childId: KIDS[0].id, name: "Allergy", dose: "5 ml", icon: "🧴", times: ["08:00", "20:00"], days: null, withFood: false, parentGives: true, helpsNote: null, active: true,
            scheduleLabel: "8:00 AM · 8:00 PM · Every day",
            today: [
              { time: "08:00", label: "8:00 AM", status: "missed", givenLabel: null },
              { time: "20:00", label: "8:00 PM", status: "due", givenLabel: null },
            ],
          },
        ],
      },
      { ...KIDS[1], meds: [] },
    ],
    log: [
      { key: "t", label: "Today", entries: [{ id: "l1", kidName: "Leo", medName: "Focus medicine", icon: "💊", doseLabel: "7:30 AM", at: "7:34 AM", by: "a grown-up" }] },
      { key: "y", label: "Thu, Oct 2", entries: [{ id: "l2", kidName: "Leo", medName: "Allergy", icon: "🧴", doseLabel: "8:00 PM", at: "8:05 PM", by: "on the wall" }] },
    ],
  };
}

export default async function DevPlanPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view } = await searchParams;
  return (
    <DevShell kids={KIDS}>
      {view === "meals" ? (
        (() => {
          const { today, days } = mealDays(TZ);
          return (
            <>
              <PageHeader title="Meals" subtitle="Plan the week, keep your recipes, and send ingredients to Groceries." />
              <MealsApp
                today={today}
                days={days}
                members={MEMBERS}
                meals={[
                  { id: "m1", date: today, meal_type: "dinner", title: "Chicken tacos", emoji: "🌮", notes: null, sort_order: 0, recipe_id: "r1", cook_ids: [MEMBERS[0].id] },
                  { id: "m2", date: today, meal_type: "breakfast", title: "Pancakes", emoji: "🥞", notes: null, sort_order: 0, recipe_id: null, cook_ids: [] },
                  { id: "m3", date: days[days.indexOf(today) + 1] ?? today, meal_type: "dinner", title: "Spaghetti & meatballs", emoji: "🍝", notes: "Double batch", sort_order: 0, recipe_id: null, cook_ids: [] },
                ]}
                recipes={[
                  { id: "r1", title: "Chicken tacos", emoji: "🌮", ingredients: ["1 lb chicken thighs", "Tortillas", "Cheddar", "2 limes"], steps: "Season and sear\nSlice\nLoad them up", notes: null, source_url: null, servings: 4, minutes: 30 },
                  { id: "r2", title: "Banana bread", emoji: "🍌", ingredients: ["3 ripe bananas", "2 cups flour", "1 tsp baking soda"], steps: null, notes: null, source_url: null, servings: 8, minutes: 70 },
                ]}
              />
            </>
          );
        })()
      ) : view === "lists" || view === "todo" ? (
        <>
          <PageHeader title="Lists" subtitle="The same lists as the wall — add here or there." />
          <ListsNav
            currentId={view === "todo" ? "L-t" : "L-g"}
            lists={[
              { id: "L-g", name: "Groceries", icon: "🛒", kind: "grocery", showOnWall: true, open: 4 },
              { id: "L-t", name: "To-do", icon: "✅", kind: "todo", showOnWall: true, open: 0 },
              { id: "L-b", name: "Beach trip", icon: "🏖️", kind: "custom", showOnWall: true, open: 2 },
              { id: "L-c", name: "Costco run", icon: "🛍️", kind: "custom", showOnWall: false, open: 7 },
            ]}
          />
          <FamilyList kind={view === "todo" ? "todo" : "grocery"} items={view === "todo" ? [] : LIST} />
        </>
      ) : view === "meds" ? (
        <>
          <PageHeader title="Medicine" subtitle="Calm reminders on the wall, and a record of every dose." />
          <MedsView {...mockMeds()} />
        </>
      ) : view === "calendar" ? (
        <>
          <PageHeader title="Calendar" subtitle="Everyone's plans in one place — tap anything to change it." />
          <CalendarApp events={mockEvents()} members={MEMBERS} tz={TZ} {...nowFor(TZ)} calendars={[{ id: "g1", name: "Rivera Family", color: "#4285F4" }]} defaultCalendar="g1" />
        </>
      ) : (
        <>
          <PageHeader title="Plan" subtitle="The next two weeks. Tap anything to change it — the wall updates right away." />
          <PlanAgenda model={mockPlan()} />
        </>
      )}
    </DevShell>
  );
}
