"use client";

import { useEffect, useMemo, useState } from "react";
import { KioskShell, type WallView } from "@/components/kiosk/KioskShell";
import { LanternShell } from "@/components/kiosk/LanternShell";
import { TouchWater } from "@/components/kiosk/fx/TouchWater";
import { PressFeel } from "@/components/kiosk/fx/PressFeel";
import { OutpostShell } from "@/components/kiosk/OutpostShell";
import { RestLayer, RestScreen } from "@/components/kiosk/rest/RestScreen";
import { SleepScreen } from "@/components/kiosk/rest/SleepScreen";
import { PairingScreen } from "@/components/kiosk/PairingScreen";
import { LightingMoment } from "@/components/kiosk/LightingMoment";
import { PinSetup } from "@/components/kiosk/PinSetup";
import type { useKiosk } from "@/components/kiosk/useKiosk";
import type { WallTab } from "@/components/kiosk/wall/WallRail";
import { MEDIA_CACHE } from "@/lib/kiosk/media";
import type { SkyWeather } from "@/lib/kiosk/sky";
import type { KioskEvent, KioskPhoto, KioskSnapshot, KioskState } from "@/lib/kiosk/types";
import { withStamp } from "@/lib/kiosk/personDay";
import { memberMap, toMembers } from "@/lib/members";
import { dayKeyInTz, utcMsToWallInTz, wallTimeToUtcMs } from "@/lib/tz";
import { activeGroundingFor, readTimeOff, timeOffOffer } from "@/lib/kiosk/grounding";
import { trustedNow } from "@/lib/kiosk/time";
import { SLIP_STARTERS } from "@/lib/slips";
import { planJson, presetPlan } from "@/lib/discipline";
import { focusClocks, ringClock } from "@/lib/kiosk/focusClock";

// Development-only mock wall for Harbor 3: the real KioskShell over an in-memory family —
// two grown-ups, three kids, a busy day. Taps update local state (no network).

type Kiosk = ReturnType<typeof useKiosk>;
const TZ = "America/New_York";
const HH = "00000000-0000-0000-0000-0000000000aa";
const JESS = "00000000-0000-0000-0000-00000000a001";
const MARCUS = "00000000-0000-0000-0000-00000000a002";
const AVA = "00000000-0000-0000-0000-00000000c001";
const MILO = "00000000-0000-0000-0000-00000000c002";
const LEO = "00000000-0000-0000-0000-00000000c003";
const JUNE = "00000000-0000-0000-0000-00000000a009";

function dayKey(offset: number) {
  return dayKeyInTz(Date.now() + offset * 86_400_000, TZ);
}
/** An instant at hh:mm on (today + offset), in the family zone. */
function at(offset: number, hhmm: string) {
  return new Date(wallTimeToUtcMs(`${dayKey(offset)}T${hhmm}`, TZ)).toISOString();
}

function ev(id: string, title: string, start: string, end: string | null, extra: Partial<KioskEvent> = {}): KioskEvent {
  return {
    id,
    child_id: null,
    title,
    emoji: null,
    location: null,
    starts_at: start,
    ends_at: end,
    all_day: false,
    is_countdown: false,
    person_label: null,
    color: null,
    responsible_label: null,
    recurrence_rule: null,
    ...extra,
  };
}

/** Stand-in "photos" drawn as SVG (no network): a sunset, a lake, a meadow. */
function scene(sky: [string, string], hills: [string, string, string], sun: string, w = 1600, h = 1000): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 1600 1000' preserveAspectRatio='xMidYMid slice'>
<defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='${sky[0]}'/><stop offset='1' stop-color='${sky[1]}'/></linearGradient></defs>
<rect width='1600' height='1000' fill='url(#s)'/><circle cx='1120' cy='420' r='120' fill='${sun}' opacity='.9'/>
<path d='M0 640 Q 300 520 620 610 T 1600 560 V1000 H0Z' fill='${hills[0]}'/>
<path d='M0 760 Q 420 640 860 740 T 1600 700 V1000 H0Z' fill='${hills[1]}'/>
<path d='M0 880 Q 520 790 1000 870 T 1600 850 V1000 H0Z' fill='${hills[2]}'/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
const PHOTOS = [
  scene(["#f7b267", "#f4845f"], ["#c0605a", "#8d4a59", "#4f3051"], "#ffe8a3"),
  scene(["#9ad0ec", "#e3f4fb"], ["#5c9ead", "#326273", "#1d3a46"], "#fff6d6"),
  scene(["#cde7b0", "#f4f1bb"], ["#8cb369", "#5b8e3c", "#2f5d2c"], "#fffbe0"),
];

function makeState(empty: boolean, photos: boolean, grounded = false): KioskState {
  const now = new Date().toISOString();
  const xmas = `${new Date().getFullYear()}-12-25`;
  const step = (id: string, routine_id: string, order_index: number, label: string, icon: string) => ({
    id,
    routine_id,
    order_index,
    label,
    icon,
    photo_url: null,
    step_type: "task" as const,
    reward_points: 1,
    start_time: null,
    duration_min: null,
  });
  const snapshot: KioskSnapshot = {
    household: {
      id: HH,
      name: "Rivera Family",
      plus_active: false,
      parent_pin_set: true,
      settings: {
        timezone: TZ,
        weather: { lat: 40.71, lon: -74.0, label: "Home" },
        family_goal: { label: "Pizza & movie night", target: 60, active: true },
        homePhotos: photos ? PHOTOS : [],
      },
    },
    people: [
      { id: JESS, name: "Jess", avatar: null, photo_url: null, color: "#F472A8", role: "parent", settings: null, sort_order: 0 },
      { id: MARCUS, name: "Marcus", avatar: null, photo_url: null, color: "#4AA8F0", role: "parent", settings: null, sort_order: 1 },
    ],
    children: [
      { id: AVA, name: "Ava", avatar: "🦄", photo_url: null, color: "#A57BF0", birthday: "2016-02-11", ai_profile: null, sort_order: 0, settings: {} },
      { id: MILO, name: "Milo", avatar: "🦖", photo_url: null, color: "#5FCB8E", birthday: "2019-03-14", ai_profile: null, sort_order: 1, settings: {} },
      { id: LEO, name: "Leo", avatar: "🐻", photo_url: null, color: "#FF9E45", birthday: "2022-01-05", ai_profile: null, sort_order: 2, settings: {} },
    ],
    routines: empty
      ? []
      : [
          { id: "r-ava", child_id: AVA, name: "Morning", type: "schedule", active: true, sort_order: 0, start_time: null, end_time: null, days_of_week: null },
          { id: "r-milo", child_id: MILO, name: "Morning", type: "schedule", active: true, sort_order: 0, start_time: null, end_time: null, days_of_week: null },
          { id: "r-leo", child_id: LEO, name: "Bedtime", type: "schedule", active: true, sort_order: 0, start_time: "19:00", end_time: "20:30", days_of_week: null },
          { id: "r-jess", child_id: null, person_id: JESS, name: "Evening reset", type: "schedule", active: true, sort_order: 0, start_time: null, end_time: null, days_of_week: null },
        ],
    steps: empty
      ? []
      : [
          step("s1", "r-ava", 0, "Get dressed", "👕"),
          step("s2", "r-ava", 1, "Breakfast", "🥣"),
          step("s3", "r-ava", 2, "Brush teeth", "🪥"),
          step("s4", "r-ava", 3, "Pack backpack", "🎒"),
          step("s5", "r-ava", 4, "Shoes on", "👟"),
          step("c1", "r-milo", 0, "Get dressed", "👕"),
          step("c2", "r-milo", 1, "Breakfast", "🥣"),
          step("c3", "r-milo", 2, "Brush teeth", "🪥"),
          step("c4", "r-milo", 3, "Shoes on", "👟"),
          // ?grounded=1: a fun step that the grounding pauses
          ...(grounded ? [{ ...step("c5", "r-milo", 4, "Play time", "🧸"), is_fun: true }] : []),
          step("l1", "r-leo", 0, "Bath", "🛁"),
          step("l2", "r-leo", 1, "Pajamas", "🧸"),
          step("l3", "r-leo", 2, "Story", "📖"),
          step("j1", "r-jess", 0, "Kitchen clean", "🧽"),
          step("j2", "r-jess", 1, "Lunches packed", "🥪"),
          step("j3", "r-jess", 2, "Tomorrow's plan", "🗓️"),
        ],
    chores: empty
      ? []
      : [
          { id: "ch1", child_id: AVA, assignee_ids: [AVA], assign_mode: "each", title: "Feed the cat", icon: "🐈", points: 2, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 0 },
          { id: "ch2", child_id: AVA, assignee_ids: [AVA, MILO], assign_mode: "rotate", title: "Empty dishwasher", icon: "🍽️", points: 3, days_of_week: null, rotation_member_ids: [AVA, MILO], active: true, sort_order: 1 },
          { id: "ch3", child_id: AVA, assignee_ids: [AVA, MILO, LEO], assign_mode: "each", title: "Make bed", icon: "🛏️", points: 1, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 2 },
          { id: "ch4", child_id: MILO, assignee_ids: [MILO], assign_mode: "each", title: "Water plants", icon: "🪴", points: 2, days_of_week: [1, 3, 5], rotation_member_ids: null, requires_approval: true, active: true, sort_order: 3 },
          { id: "ch5", child_id: LEO, assignee_ids: [LEO], assign_mode: "each", title: "Put toys away", icon: "🧸", points: 1, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 4 },
          { id: "ch6", child_id: null, assignee_ids: [JESS], assign_mode: "each", title: "Laundry", icon: "🧺", points: 0, days_of_week: [1, 4], rotation_member_ids: null, active: true, sort_order: 5 },
          { id: "ch7", child_id: null, assignee_ids: [MARCUS, JESS], assign_mode: "rotate", title: "Dinner dishes", icon: "🍳", points: 0, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 6 },
          { id: "ch8", child_id: null, assignee_ids: [], assign_mode: "anyone", title: "Walk the dog", icon: "🐕", points: 2, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 7 },
          { id: "ch9", child_id: null, assignee_ids: [], assign_mode: "anyone", title: "Take out the trash", icon: "🗑️", points: 1, days_of_week: null, rotation_member_ids: null, active: true, sort_order: 8 },
        ],
    chore_completions: empty
      ? []
      : [
          { id: "cc1", chore_id: "ch1", member_id: AVA, day: dayKey(-1), points: 2, created_at: at(-1, "08:00") },
          { id: "cc2", chore_id: "ch3", member_id: MILO, day: dayKey(-1), points: 1, created_at: at(-1, "07:40") },
          { id: "cc3", chore_id: "ch8", member_id: MARCUS, day: dayKey(-1), points: 0, created_at: at(-1, "18:30") },
          { id: "cc4", chore_id: "ch7", member_id: MARCUS, day: dayKey(-2), points: 0, created_at: at(-2, "19:30") },
          { id: "cc5", chore_id: "ch3", member_id: AVA, day: dayKey(-2), points: 1, created_at: at(-2, "07:30") },
          { id: "cc6", chore_id: "ch8", member_id: AVA, day: dayKey(0), points: 2, created_at: at(0, "07:10") },
        ],
    rewards: [],
    calm_tools: empty
      ? []
      : [
          { id: "ct1", child_id: null, tool_type: "breathing", config: { pattern: "4-4-6", rounds: 3 }, enabled: true, sort_order: 0 },
          { id: "ct2", child_id: null, tool_type: "feelings", config: { options: ["happy", "calm", "sad", "angry", "worried", "tired", "silly", "excited"] }, enabled: true, sort_order: 1 },
          { id: "ct3", child_id: null, tool_type: "break", config: { minutes: 3 }, enabled: true, sort_order: 2 },
          { id: "ct4", child_id: null, tool_type: "social_story", config: { title: "When plans change", pages: ["Sometimes plans change. That can feel hard.", "I can take a slow breath and say, \"That's different.\"", "Then I can ask, \"What are we doing now?\""] }, enabled: true, sort_order: 3 },
        ],
    house_rules: empty ? [] : [{ id: "hr1", kind: "rule", title: "Kind words only", detail: null, emoji: "💬", sort_order: 0 }],
    events: empty
      ? []
      : [
          ev("e1", "School drop-off", at(0, "07:30"), at(0, "08:00"), { assignee_ids: [MARCUS] }),
          ev("e2", "Field trip to the science museum", at(0, "00:00"), at(1, "00:00"), { child_id: AVA, assignee_ids: [AVA], all_day: true }),
          ev("e3", "Lunch with Sam", at(0, "12:00"), at(0, "13:00"), { assignee_ids: [JESS], location: "Corner Café" }),
          ev("e4", "Piano lesson", at(0, "15:30"), at(0, "16:30"), { child_id: AVA, assignee_ids: [AVA], location: "Maple St Music", rrule: "FREQ=WEEKLY;BYDAY=MO", notes: "Bring the recital book." }),
          // Soccer every Monday for Milo (Marcus drives); next week's practice moved to Tuesday.
          ev("e5", "Soccer practice", at(-7, "16:45"), at(-7, "18:00"), { child_id: MILO, assignee_ids: [MILO, MARCUS], location: "Field 3", rrule: "FREQ=WEEKLY;BYDAY=MO" }),
          ev("e5-moved", "Soccer practice (moved)", at(8, "17:00"), at(8, "18:15"), { child_id: MILO, assignee_ids: [MILO, MARCUS], location: "Field 1", recurrence_parent_id: "e5", recurrence_date: dayKey(7) }),
          ev("e6", "Family dinner at Grandma's", at(0, "18:30"), at(0, "19:45"), { location: "Grandma's house" }),
          // Book club: the last Monday of every month (today is one).
          ev("e7", "Book club", at(0, "20:00"), at(0, "21:30"), { assignee_ids: [JESS], rrule: "FREQ=MONTHLY;BYDAY=-1MO" }),
          ev("e8", "Dentist", at(1, "09:00"), at(1, "09:45"), { child_id: LEO, assignee_ids: [LEO, JESS], location: "Bright Smiles" }),
          // Swim: every other week on Tue + Thu, skipping one date.
          ev("e9", "Swim team", at(1, "17:00"), at(1, "18:00"), { child_id: AVA, assignee_ids: [AVA], rrule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,TH", exdates: [dayKey(3)] }),
          ev("e10", "Library day", at(-2, "10:00"), at(-2, "11:00"), { child_id: LEO, assignee_ids: [LEO], rrule: "FREQ=WEEKLY" }),
          ev("e11", "Trash night", at(-1, "19:00"), at(-1, "19:15"), { assignee_ids: [MARCUS], recurrence_rule: "weekly" }),
          ev("e12", "Christmas", new Date(`${xmas}T12:00:00Z`).toISOString(), null, { all_day: true, is_countdown: true }),
          ev("e13", "Ski weekend", at(5, "00:00"), at(8, "00:00"), { all_day: true }),
          ev("e14", "Doctor", at(2, "11:00"), at(2, "12:00"), { assignee_ids: [MARCUS], is_private: true, location: "Clinic" }),
          ev("e15", "Work trip", at(2, "06:00"), at(4, "20:00"), { assignee_ids: [JESS], location: "Chicago" }),
        ],
    store_items: empty
      ? []
      : [
          { id: "si1", child_id: null, label: "30 minutes of screen time", emoji: "📺", image_url: null, cost_points: 10, kind: "reward", sort_order: 0, enabled: true },
          { id: "si2", child_id: null, label: "Pick the movie", emoji: "🍿", image_url: null, cost_points: 15, kind: "reward", sort_order: 1, enabled: true },
          { id: "si3", child_id: null, label: "Ice cream trip", emoji: "🍦", image_url: null, cost_points: 25, kind: "reward", sort_order: 2, enabled: true },
          { id: "si4", child_id: null, label: "Stay up 15 minutes late", emoji: "🌙", image_url: null, cost_points: 12, kind: "reward", sort_order: 3, enabled: true },
          { id: "si5", child_id: MILO, label: "New dinosaur", emoji: "🦕", image_url: null, cost_points: 60, kind: "goal", sort_order: 4, enabled: true },
        ],
    lists: empty
      ? []
      : [
          { id: "L-g", name: "Groceries", kind: "grocery", icon: "🛒", color: null, show_on_wall: true, sort_order: 0 },
          { id: "L-t", name: "To-do", kind: "todo", icon: "✅", color: null, show_on_wall: true, sort_order: 1 },
          { id: "L-b", name: "Beach trip", kind: "custom", icon: "🏖️", color: null, show_on_wall: true, sort_order: 2 },
        ],
    list_items: empty
      ? []
      : [
          { id: "b1", list_id: "L-b", list_kind: "custom", name: "Sunscreen", category: null, quantity: null, checked: false, added_by_label: "Jess", sort_order: 0 },
          { id: "b2", list_id: "L-b", list_kind: "custom", name: "Beach towels", category: null, quantity: "4", checked: false, added_by_label: null, sort_order: 1 },
          { id: "b3", list_id: "L-b", list_kind: "custom", name: "Snorkel set", category: null, quantity: null, checked: true, added_by_label: "Marcus", sort_order: 2 },
          { id: "g1", list_kind: "grocery", name: "Milk", category: "Dairy", quantity: "2", checked: false, added_by_label: "Jess", sort_order: 0 },
          { id: "g2", list_kind: "grocery", name: "Eggs", category: "Dairy", quantity: null, checked: false, added_by_label: "Wall", sort_order: 1 },
          { id: "g3", list_kind: "grocery", name: "Bananas", category: "Produce", quantity: null, checked: false, added_by_label: null, sort_order: 2 },
          { id: "g4", list_kind: "grocery", name: "Tortillas", category: null, quantity: null, checked: false, added_by_label: "Marcus", sort_order: 3 },
          { id: "g5", list_kind: "grocery", name: "Cheddar", category: "Dairy", quantity: null, checked: false, added_by_label: null, sort_order: 4 },
          { id: "g6", list_kind: "grocery", name: "Bread", category: null, quantity: null, checked: true, added_by_label: null, sort_order: 5 },
          { id: "t1", list_kind: "todo", name: "Sign permission slip", category: null, quantity: null, checked: false, added_by_label: "Jess", sort_order: 0 },
          { id: "t2", list_kind: "todo", name: "Call the plumber", category: null, quantity: null, checked: false, added_by_label: null, sort_order: 1 },
        ],
    wall_messages: empty
      ? []
      : [{ id: "w1", child_id: null, body: "Grandma's at 6:30 — bring the pie!", emoji: null, author_label: "Jess", pinned: true, expires_at: null, created_at: now }],
    reminders: empty ? [] : [{ id: "rm1", child_id: null, title: "Library books due", due_date: dayKey(0), done: false, snoozed_until: null }],
    meals: empty
      ? []
      : [
          { id: "m1", date: dayKey(0), meal_type: "dinner", title: "Chicken tacos", emoji: "🌮", notes: null, sort_order: 0, recipe_id: "rc1", cook_ids: [MARCUS, AVA] },
          { id: "m2", date: dayKey(1), meal_type: "dinner", title: "Spaghetti & meatballs", emoji: "🍝", notes: null, sort_order: 0, recipe_id: "rc2", cook_ids: [JESS] },
          { id: "m3", date: dayKey(-1), meal_type: "dinner", title: "Leftovers", emoji: null, notes: null, sort_order: 0 },
          { id: "m4", date: dayKey(0), meal_type: "breakfast", title: "Pancakes", emoji: "🥞", notes: "Make a double batch", sort_order: 0, cook_ids: [JESS] },
          { id: "m5", date: dayKey(2), meal_type: "dinner", title: "Sheet-pan salmon", emoji: "🐟", notes: null, sort_order: 0 },
          { id: "m6", date: dayKey(3), meal_type: "lunch", title: "Picnic at the park", emoji: "🧺", notes: null, sort_order: 0 },
          { id: "m7", date: dayKey(3), meal_type: "dinner", title: "Chicken noodle soup", emoji: "🍲", notes: null, sort_order: 0, cook_ids: [MARCUS] },
          { id: "m8", date: dayKey(5), meal_type: "dinner", title: "Homemade pizza night", emoji: "🍕", notes: null, sort_order: 0, cook_ids: [JESS, MILO, LEO] },
        ],
    recipes: empty
      ? []
      : [
          {
            id: "rc1",
            title: "Chicken tacos",
            emoji: "🌮",
            ingredients: ["1 lb chicken thighs", "Taco seasoning", "Tortillas", "Shredded lettuce", "Cheddar", "Salsa", "2 limes"],
            steps: "Season and sear the chicken, 6 minutes a side.\nRest, then slice thin.\nWarm the tortillas and load them up.",
            notes: "Ava loves squeezing the limes.",
            source_url: null,
            servings: 4,
            minutes: 30,
          },
          { id: "rc2", title: "Spaghetti & meatballs", emoji: "🍝", ingredients: ["1 lb spaghetti", "Frozen meatballs", "Jar of marinara", "Parmesan"], steps: null, notes: null, source_url: null, servings: 5, minutes: 25 },
        ],
    server_time: now,
  };
  const today = dayKey(0);
  return {
    deviceSecret: "dev",
    householdId: HH,
    kind: "wall",
    snapshot,
    pinHash: "dev",
    lastSync: now,
    trustedAt: Date.now(),
    points: { [AVA]: 34, [MILO]: 21, [LEO]: 9 },
    // Their sea miles (lib/voyage.ts): a Lookout close to Navigator, a Sailor, a Deckhand.
    miles: { [AVA]: 122, [MILO]: 43, [LEO]: 14 },
    pace: { [AVA]: 12, [MILO]: 9, [LEO]: 6 },
    progress: empty
      ? {}
      : {
          [AVA]: { date: today, completed: ["s1", "s2", "s3", "ch1"] },
          [MILO]: { date: today, completed: ["c1", "c2", "c3", "c4", "ch3"] },
        },
    personProgress: empty ? {} : { [JESS]: { date: today, completed: ["j1"] } },
    streaks: { [AVA]: { count: 4, lastDate: dayKey(-1) } },
    outbox: [],
  };
}

/** ?now=1 — every kid's routine is open right now (real-looking steps of every kind). */
/** ?solo=1 — a grandparent's own wall: one grown-up, no kids. Her pills, her meals, her visitors;
 *  a note from her daughter. Two things already done this morning (with their times). */
function asSolo(s: KioskState): KioskState {
  const now = s.snapshot.server_time;
  const st = (id: string, routine_id: string, order_index: number, label: string, icon: string) => ({ id, routine_id, order_index, label, icon, photo_url: null, step_type: "task" as const, reward_points: 0, start_time: null, duration_min: null });
  const rt = (id: string, name: string, start: string, end: string, n: number) => ({ id, child_id: null, person_id: JUNE, name, type: "schedule" as const, active: true, sort_order: n, start_time: start, end_time: end, days_of_week: null });
  return {
    ...s,
    points: {},
    progress: {},
    streaks: {},
    personProgress: { [JUNE]: { date: dayKey(0), completed: ["n1", "n2"] } },
    doneAt: { day: dayKey(0), at: { [`${JUNE}:n1`]: at(0, "08:12"), [`${JUNE}:n2`]: at(0, "08:40") } },
    snapshot: {
      ...s.snapshot,
      household: { ...s.snapshot.household, name: "June's home", settings: { ...(s.snapshot.household.settings as Record<string, unknown>), family_goal: undefined } },
      people: [{ id: JUNE, name: "June", avatar: null, photo_url: null, color: "#2F8F86", role: "caregiver", settings: null, sort_order: 0 }],
      children: [],
      routines: [rt("rn1", "Morning", "07:00", "10:30", 0), rt("rn2", "Afternoon", "13:00", "15:00", 1), rt("rn3", "Evening", "18:00", "21:00", 2)],
      steps: [
        st("n1", "rn1", 0, "Morning pills", "💊"),
        st("n2", "rn1", 1, "Breakfast", "🥣"),
        st("n3", "rn1", 2, "Feed the cat", "🐈"),
        st("n4", "rn1", 3, "Water the plants", "🪴"),
        st("n5", "rn2", 0, "Lunch", "🥪"),
        st("n6", "rn2", 1, "Afternoon pills", "💊"),
        st("n7", "rn2", 2, "A short walk", "👟"),
        st("n8", "rn3", 0, "Dinner", "🍽️"),
        st("n9", "rn3", 1, "Evening pills", "💊"),
        st("n10", "rn3", 2, "Lock the front door", "🔑"),
      ],
      chores: [],
      chore_completions: [],
      store_items: [],
      house_rules: [],
      events: [
        ev("ne1", "Dr. Patel", at(0, "14:30"), at(0, "15:15"), { location: "Elm Street Clinic" }),
        ev("ne2", "Sarah visits", at(0, "17:00"), at(0, "18:00")),
        ev("ne3", "Hair appointment", at(1, "10:00"), at(1, "11:00")),
        ev("ne4", "Church lunch", at(2, "12:00"), at(2, "13:30"), { is_countdown: true }),
      ],
      wall_messages: [{ id: "w1", child_id: null, body: "Love you, Mom! See you at 5.", emoji: null, author_label: "Sarah", pinned: true, expires_at: null, created_at: now }],
      reminders: [],
      meals: [{ id: "m1", date: dayKey(0), meal_type: "dinner", title: "Chicken soup", emoji: "🍲", notes: null, sort_order: 0 }],
      recipes: [],
    },
  };
}

function withOpenRoutine(s: KioskState, only: number | null = null, finished = 0): KioskState {
  const clock = (min: number) => {
    const v = utcMsToWallInTz(Date.now() + min * 60_000, TZ).slice(11, 16);
    return v;
  };
  const base = { photo_url: null, step_type: "task" as const, reward_points: 1, start_time: null, duration_min: null };
  const LIST: { label: string; icon: string; hint?: string; kind?: "standard" | "choice" | "substep" | "together" | "approval"; choice_options?: unknown; substeps?: unknown; is_fun?: boolean }[] = [
    { label: "Potty & wash hands", icon: "🚽", hint: "Warm water, count to 20" },
    { label: "Make my bed", icon: "🛏️", kind: "substep", substeps: [{ icon: "🛏️", label: "Pull up the blanket" }, { icon: "🧸", label: "Pillow on top" }] },
    { label: "Get dressed", icon: "👕", kind: "substep", substeps: [{ icon: "👕", label: "Shirt" }, { icon: "👖", label: "Pants" }, { icon: "🩲", label: "Underwear" }] },
    { label: "Brush my teeth", icon: "🪥", kind: "together", hint: "Two minutes — top and bottom" },
    { label: "Bath or shower", icon: "🛁", kind: "choice", choice_options: [{ icon: "🛁", label: "Bath" }, { icon: "🚿", label: "Shower" }] },
    { label: "I put my socks on", icon: "🧦", kind: "substep", substeps: [{ icon: "🧦", label: "Open it wide" }, { icon: "🦶", label: "Toes in first" }, { icon: "🧦", label: "Pull up" }, { icon: "🧦", label: "Other foot" }] },
    { label: "Shoes on & backpack", icon: "🎒" },
    { label: "Free time!", icon: "🎮", is_fun: true },
  ];
  const kids = only ? s.snapshot.children.slice(0, only) : s.snapshot.children;
  const today = dayKey(0);
  const routines = kids.map((c, i) => ({ id: `now-${c.id}`, child_id: c.id, name: "School morning", type: "schedule" as const, active: true, sort_order: 0, start_time: clock(-38), end_time: clock(i === 1 ? 34 : 52), days_of_week: [0, 1, 2, 3, 4, 5, 6] }));
  const steps = kids.flatMap((c) => LIST.map((x, j) => ({ ...base, id: `${c.id}-${j}`, routine_id: `now-${c.id}`, order_index: j, label: x.label, icon: x.icon, hint: x.hint ?? null, kind: x.kind ?? "standard", choice_options: x.choice_options ?? null, substeps: x.substeps ?? null, is_fun: x.is_fun ?? false })));
  const progress = Object.fromEntries(kids.map((c, i) => [c.id, { date: today, completed: steps.filter((x) => x.routine_id === `now-${c.id}`).slice(0, i < finished ? 99 : [3, 5, 1, 7, 4, 2][i % 6]).map((x) => x.id) }]));
  return { ...s, progress: { ...(only ? s.progress : {}), ...progress }, snapshot: { ...s.snapshot, routines: [...s.snapshot.routines, ...routines] as KioskState["snapshot"]["routines"], steps: [...s.snapshot.steps, ...steps] as KioskState["snapshot"]["steps"] } };
}

/** ?eight=1 — three more kids. */
function withEight(s: KioskState): KioskState {
  const more = [
    { id: "00000000-0000-0000-0000-00000000c004", name: "Nora", avatar: "🐬", color: "#EC6A5E", birthday: "2014-06-02" },
    { id: "00000000-0000-0000-0000-00000000c005", name: "Theo", avatar: "🚀", color: "#3CA6C9", birthday: "2018-09-20" },
    { id: "00000000-0000-0000-0000-00000000c006", name: "Wren", avatar: "🐥", color: "#E0B33B", birthday: "2023-04-11" },
  ].map((c, i) => ({ ...c, photo_url: null, ai_profile: null, sort_order: 3 + i, settings: {} }));
  return { ...s, points: { ...s.points, [more[0].id]: 58, [more[1].id]: 17, [more[2].id]: 4 }, snapshot: { ...s.snapshot, children: [...s.snapshot.children, ...more] as KioskState["snapshot"]["children"] } };
}

/** ?long=1 — a big shop. */
function withLongList(s: KioskState): KioskState {
  const shop: Record<string, string[]> = {
    Produce: ["Apples", "Baby carrots", "Romaine", "Grapes", "Yellow onions", "Avocados"],
    "Bread & Baking": ["Hamburger buns", "Bagels"],
    "Fresh Meat & Seafood": ["Ground beef", "Chicken thighs", "Bacon"],
    "Fridge — Door": ["Sour cream", "Butter", "String cheese", "Yogurt tubes"],
    Freezer: ["Frozen peas", "Waffles", "Ice cream"],
    "Canned Goods": ["Black beans", "Diced tomatoes", "Chicken broth", "Green beans"],
    "Pasta, Grains & Starches": ["Spaghetti", "Jasmine rice", "Mac and cheese"],
    Snacks: ["Goldfish", "Pretzels", "Granola bars", "Fruit snacks"],
    Beverages: ["Apple juice", "Coffee"],
    "Household & Cleaning": ["Paper towels", "Dish soap", "Trash bags"],
    "": ["Peanut butter", "Toothpaste", "Birthday candles"],
  };
  let n = 10;
  const more = Object.entries(shop).flatMap(([category, names]) => names.map((name) => ({ id: "x" + n, list_kind: "grocery", name, category: category || null, quantity: null, checked: n % 9 === 0, added_by_label: null, sort_order: n++ })));
  return { ...s, snapshot: { ...s.snapshot, list_items: [...s.snapshot.list_items, ...more] as KioskState["snapshot"]["list_items"] } };
}

/** ?photos=1 — a made-up family album, put where the wall keeps its photos. */
const SHAPES: [number, number][] = [[1600, 1000], [900, 1200], [1600, 1067], [1200, 1200], [1067, 1600], [2000, 900], [1600, 1200], [1600, 1000], [900, 1350], [1600, 1067], [1500, 1000]];
const SKIES: [[string, string], [string, string, string], string][] = [
  [["#f7b267", "#f4845f"], ["#c0605a", "#8d4a59", "#4f3051"], "#ffe8a3"],
  [["#9ad0ec", "#e3f4fb"], ["#5c9ead", "#326273", "#1d3a46"], "#fff6d6"],
  [["#cde7b0", "#f4f1bb"], ["#8cb369", "#5b8e3c", "#2f5d2c"], "#fffbe0"],
  [["#cdb4db", "#ffc8dd"], ["#a786b8", "#6f5b8d", "#3e3563"], "#fff3f8"],
];
const CAPTIONS: Record<number, string> = { 0: "Sunset at the lake", 3: "First snow", 5: "The whole crew" };
function album(): KioskPhoto[] {
  return SHAPES.map(([width, height], i) => {
    const t = new Date(Date.now() - i * 6 * 86_400_000).toISOString();
    return { id: `ph${i}`, caption: CAPTIONS[i] ?? null, taken_at: t, width, height, show_on_wall: true, favorite: i === 2, created_at: t, updated_at: t, deleted_at: null };
  });
}
async function stockAlbum() {
  const cache = await caches.open(MEDIA_CACHE);
  await Promise.all(
    SHAPES.flatMap(([w, h], i) => {
      const svg = decodeURIComponent(scene(...SKIES[i % SKIES.length], w, h).split(",").slice(1).join(","));
      return ["thumb", "display"].map((size) => cache.put(`/__media/ph${i}/${size}`, new Response(svg, { headers: { "content-type": "image/svg+xml" } })));
    }),
  );
}

const TABS = new Set(["today", "calendar", "chores", "lists", "meals", "photos", "kids"]);

/** What a real server counts once a tick lands: the kid's miles go up (when the mock has any). */
const sailed = (miles: Record<string, number> | undefined, id: string, n: number) => (miles && typeof miles[id] === "number" ? { ...miles, [id]: miles[id] + n } : miles);

export function WallPreview({ view, theme, photos, empty, milesFirst = null, ranks = null, perks = false, grounded = false, nowOpen = false, openCount = null, finishCount = 0, approve = false, names = null, choreTitle = null, eight = false, kidCount = null, med = false, corner = false, done = false, long = false, at = null, sky = null, idle = null, solo = false, easy = false, off = false, bday = false, nap = false, pop = false, mode = null, groundedFor = null, trade = null, stars = null, earned = null, ask = false, share = null, rewards = null, tour = null, intro = false, fresh = false, focus = false, zero = false, bell = false, waiting = false, slips = null, fixed = null, week = false, bin = null, board = false, plan = null, score = null, colors = null }: { milesFirst?: number | null; ranks?: string | null; perks?: boolean; /** Milo's school color chart ("1" = this week so far, "2" = today's color is in too). */ colors?: string | null; /** The family's plan ("steady" | "firm") and the day's score ("1" on, "hide" = no number for kids). */ plan?: string | null; score?: string | null; /** Slips: N to make right today · N made right · earlier days too · the bin ("1", "2", "back") · on the Today board. */ slips?: number | null; fixed?: number | null; week?: boolean; bin?: string | null; board?: boolean; /** ADHD support on for every kid · nobody has begun their routine · the bell has just rung · an ask is waiting for a grown-up. */ focus?: boolean; zero?: boolean; bell?: boolean; waiting?: boolean; fresh?: boolean; tour?: "offer" | "replay" | null; intro?: boolean; ask?: boolean; share?: number | null; rewards?: number | null; trade?: number | null; stars?: number | null; earned?: number | null; groundedFor?: number | null; pop?: boolean; mode?: string | null; off?: boolean; bday?: boolean; nap?: boolean; solo?: boolean; easy?: boolean; med?: boolean; corner?: boolean; done?: boolean; long?: boolean; view: string; theme?: "day" | "night"; photos: boolean; empty: boolean; grounded?: boolean; nowOpen?: boolean; openCount?: number | null; /** &finish=N: the first N kids have finished the routine (their chores are still theirs). */ finishCount?: number; approve?: boolean; names?: string | null; choreTitle?: string | null; eight?: boolean; kidCount?: number | null; at?: string | null; sky?: string | null; idle?: number | null }) {
  // ?at=HH:MM — the resting wall at that time today.
  const [clock] = useState(() => (at && /^\d\d:\d\d$/.test(at) ? wallTimeToUtcMs(`${dayKey(0)}T${at}`, TZ) : Date.now()));
  // The mock only ever draws in the browser (its clock and its made-up photos live there).
  const [stocked, setStocked] = useState(false);
  useEffect(() => {
    if (!stocked) void (photos ? stockAlbum() : Promise.resolve()).finally(() => setStocked(true));
  }, [stocked, photos]);
  const [state, setState] = useState<KioskState>(() => {
    let s = makeState(empty || fresh, photos, grounded);
    if (photos) s = { ...s, deviceSecret: s.deviceSecret || "dev", snapshot: { ...s.snapshot, photos: album() } };
    if (eight || (kidCount ?? 0) > 3) s = withEight(s);
    if (kidCount) s = { ...s, snapshot: { ...s.snapshot, children: s.snapshot.children.slice(0, kidCount) } };
    if (nowOpen) s = withOpenRoutine(s, openCount, finishCount);
    // ?names=Josephine,Maximilian — rename the kids in order (how long names sit in every layout).
    if (names) {
      const list = names.split(",").map((x) => x.trim()).filter(Boolean);
      s = { ...s, snapshot: { ...s.snapshot, children: s.snapshot.children.map((c, i) => (list[i] ? { ...c, name: list[i] } : c)) } };
    }
    // ?chore=Recycling — give "Take out the trash" another name (how long words sit on a line).
    if (choreTitle) s = { ...s, snapshot: { ...s.snapshot, chores: (s.snapshot.chores ?? []).map((c) => (c.id === "ch9" ? { ...c, title: choreTitle } : c)) } };
    // ?miles=128 — the first kid's sea miles (one tick from a new rank at 129) · ?ranks=0 — a
    // server from before ranks (no miles at all) · ?ranks=off — the family switched ranks off.
    if (milesFirst != null && s.snapshot.children[0]) s = { ...s, miles: { ...(s.miles ?? {}), [s.snapshot.children[0].id]: milesFirst } };
    if (ranks === "0") s = { ...s, miles: undefined, pace: undefined };
    if (ranks === "off") s = { ...s, snapshot: { ...s.snapshot, household: { ...s.snapshot.household, settings: { ...((s.snapshot.household.settings ?? {}) as Record<string, unknown>), voyage: { on: false } } } } };
    if (perks) s = { ...s, snapshot: { ...s.snapshot, household: { ...s.snapshot.household, settings: { ...((s.snapshot.household.settings ?? {}) as Record<string, unknown>), voyage: { perks: { navigator: "Pick Friday's movie", bosun: "Stay up 15 minutes later on Saturdays", mate: "Choose a dinner" } } } } } };
    // ?approve=1 — "Make bed" needs a grown-up's OK (the PIN, with what it's for).
    if (approve) s = { ...s, snapshot: { ...s.snapshot, chores: (s.snapshot.chores ?? []).map((c) => (c.id === "ch3" ? { ...c, requires_approval: true } : c)) } };
    // ?focus=1 — ADHD support is on for every kid · ?zero=1 — nobody has begun ("Let's go").
    if (focus) s = { ...s, snapshot: { ...s.snapshot, children: s.snapshot.children.map((c) => ({ ...c, settings: { ...(c.settings as Record<string, unknown>), focus: true } })) } };
    if (zero) s = { ...s, progress: {} };
    // ?slips=N &fixed=N &week=1 &bin=1|2|back &board=1 — Milo's slips and his bin.
    if (slips != null || fixed != null || week || bin || plan || score) {
      const ago = (min: number) => new Date(clock - min * 60_000).toISOString();
      const mk = (i: number, minAgo: number, done: boolean, kid = MILO) => {
        const t = SLIP_STARTERS[i % SLIP_STARTERS.length];
        return { id: `sl-${kid.slice(-2)}-${i}-${minAgo}`, child_id: kid, rule_id: null, label: t.title, emoji: t.emoji, fix: t.fix, level: t.level, happened_at: ago(minAgo), fixed_at: done ? ago(Math.max(1, minAgo - 12)) : null, fixed_by: done ? "kid" : null, via: "phone" };
      };
      // (With a plan on, the newest one is a broken rule, so there's a cost to see.)
      const RULE = SLIP_STARTERS.findIndex((t) => t.level === 2 && t.area === "listen");
      const SERIOUS = SLIP_STARTERS.findIndex((t) => t.level === 3 && t.area === "honest");
      const list = [
        ...Array.from({ length: Math.max(0, slips ?? 0) }, (_, i) => mk(plan && i === 0 ? RULE : plan && i === 3 ? SERIOUS : i, 6 + i * 47, false)),
        ...Array.from({ length: Math.max(0, fixed ?? 0) }, (_, i) => mk(i + 4, 190 + i * 55, true)),
        ...(week ? [mk(2, 1440 + 200, true), mk(3, 2 * 1440 + 100, true), mk(1, 2 * 1440 + 300, false), mk(0, 2 * 1440 + 400, true), mk(5, 2 * 1440 + 500, true), mk(6, 4 * 1440 + 60, true), mk(1, 5 * 1440 + 60, true), mk(7, 5 * 1440 + 200, true)] : []),
        ...(week ? [mk(1, 3 * 1440 + 90, true, s.snapshot.children[0]?.id ?? MILO)] : []),
      ];
      const tonight = new Date(clock + 4 * 3_600_000).toISOString();
      const binItem = (id: string, name: string, emoji: string, o: Record<string, unknown> = {}) => ({ id, child_id: MILO, name, emoji, reason: null, started_at: ago(50), ends_at: tonight, early_on_fix: true, returned_at: null, ...o });
      const bins = bin === "1" ? [binItem("b1", "Tablet", "📱")] : bin === "2" ? [binItem("b1", "Tablet", "📱", { reason: "Screens before chores" }), binItem("b2", "Game console", "🎮")] : bin === "back" ? [binItem("b1", "Tablet", "📱", { returned_at: ago(8), returned_how: "fixed" })] : [];
      const today = dayKeyInTz(clock, "America/New_York");
      const dayBack = (n: number) => new Date(Date.parse(`${today}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
      const the = plan ? presetPlan(plan === "firm" ? "firm" : "steady", 5) : null;
      const first = list[0];
      const third = list[2];
      const cons = !the
        ? []
        : [
            ...(first && first.level === 2 ? [{ id: "cq1", child_id: MILO, slip_id: first.id, kind: "stars" as const, stars: the.stars.rule, back: 0, label: `${the.stars.rule} stars`, ref_id: null, rung: null, day: today, created_at: first.happened_at, undone_at: null }] : []),
            ...(plan === "firm" && third ? [{ id: "cq2", child_id: MILO, slip_id: third.id, kind: "job" as const, stars: 0, back: 0, label: "A make-up job: Wipe the table", ref_id: null, rung: 3, day: today, created_at: third.happened_at, undone_at: null }] : []),
          ];
      const kept = score || plan ? [58, 74, 81, 66, 78, 90].map((pct, i) => ({ child_id: MILO, day: dayBack(6 - i), pct, doing: pct, behavior: 80, done: 9, due: 11, clean: 2.5, parts: 3, slips: 2, fixed: 1, line: 70, level: pct >= 85 ? ("great" as const) : pct >= 70 ? ("good" as const) : pct >= 60 ? ("close" as const) : null, stars: pct >= 70 ? 10 : 0, final: true })) : [];
      const house = { ...(s.snapshot.household.settings as Record<string, unknown>), ...(board ? { slipsOnBoard: true } : {}), ...(the ? { discipline: planJson(the) } : {}), ...(score || plan ? { score: { on: true, good: 10, great: 15, number: score !== "hide" } } : {}) };
      s = {
        ...s,
        snapshot: {
          ...s.snapshot,
          slips: list,
          bin_items: bins,
          consequences: cons,
          day_grades: kept,
          house_rules: [...(s.snapshot.house_rules ?? []), ...SLIP_STARTERS.slice(0, 6).map((t, i) => ({ id: `hs${i}`, kind: "slip" as const, title: t.title, detail: t.fix, emoji: t.emoji, level: t.level, sort_order: 10 + i }))],
          children: s.snapshot.children.map((c) => (c.id === MILO ? { ...c, settings: { ...(c.settings as Record<string, unknown>), slipFocus: ["hs0", "hs1", "hs2"], things: [{ id: "t1", name: "Tablet", pic: "📱" }] } } : c)),
          household: { ...s.snapshot.household, settings: house },
        },
      };
    }
    // ?colors=1|2 — Milo's school sends a color home each day: his chart and this week's colors.
    if (colors) {
      const today = dayKeyInTz(clock, "America/New_York");
      const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
      const monday = new Date(Date.parse(`${today}T12:00:00Z`) - (dow === 0 ? 6 : dow - 1) * 86_400_000);
      const dayOf = (i: number) => new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10);
      const picks = ["green", "blue", "yellow", "green", "orange"];
      const rows = picks.map((color, i) => ({ child_id: MILO, day: dayOf(i), color })).filter((r) => r.day < today || (colors === "2" && r.day === today));
      s = {
        ...s,
        snapshot: {
          ...s.snapshot,
          day_colors: rows,
          children: s.snapshot.children.map((c) =>
            c.id === MILO ? { ...c, settings: { ...(c.settings as Record<string, unknown>), colorChart: { on: true, board: true, colors: [{ key: "blue", name: "Great day" }, { key: "green", name: "Ready to learn" }, { key: "yellow", name: "Think about it" }, { key: "orange", name: "Teacher's choice" }, { key: "red", name: "Parent contact" }] } } } : c,
          ),
        },
      };
    }
    // ?waiting=1 — Milo asked for a reward, went to find a grown-up, and the wall went back to Today.
    if (waiting && typeof window !== "undefined") {
      const item = (s.snapshot.store_items ?? [])[0];
      const ask = { whoId: MILO, lead: "Milo is asking for", what: item?.label ?? "Movie night", pic: item?.emoji ?? null, icon: "reward", facts: ["10 stars", "11 left after"], does: "Your PIN spends the stars.", resume: { k: "reward", childId: MILO, itemId: item?.id ?? "s1" } };
      window.sessionStorage.setItem("harbor.pinAsks.v1", JSON.stringify([{ key: `reward:${MILO}:${item?.id ?? "s1"}`, at: Date.now() - 6 * 60_000, ask }]));
    }
    if (long) s = withLongList(s);
    if (solo) s = asSolo(s);
    // ?fresh=1 — connected before anyone was added.
    if (fresh) s = { ...s, points: {}, progress: {}, streaks: {}, snapshot: { ...s.snapshot, children: [], people: [], routines: [], steps: [], chores: [], chore_completions: [], store_items: [], house_rules: [] } };
    // ?off=1 — no school today (a snow day) · ?bday=1 — it's Ava's birthday.
    if (off) s = { ...s, snapshot: { ...s.snapshot, household: { ...s.snapshot.household, settings: { ...(s.snapshot.household.settings as Record<string, unknown>), days_off: [{ from: dayKey(0), to: dayKey(0), label: "Snow day" }] } } } };
    // ?mode=homework|bedtime|quiet|screen_free — a house mode a grown-up switched on from their phone.
    if (mode) s = { ...s, snapshot: { ...s.snapshot, household: { ...s.snapshot.household, settings: { ...(s.snapshot.household.settings as Record<string, unknown>), house_mode: { mode, until: null, except: [], set_at: new Date().toISOString() } } } } };
    if (bday) s = { ...s, snapshot: { ...s.snapshot, children: s.snapshot.children.map((c) => (c.id === AVA ? { ...c, birthday: `2016-${dayKey(0).slice(5)}` } : c)) } };
    // ?easy=1 — the grown-up's "larger, simpler screen".
    if (easy) s = { ...s, snapshot: { ...s.snapshot, people: (s.snapshot.people ?? []).map((p, i) => (i === 0 ? { ...p, settings: { ...(p.settings ?? {}), easy: true } } : p)) } };
    if (done) s = { ...s, progress: { ...s.progress, [MILO]: { date: dayKey(0), completed: [...s.snapshot.steps.map((x) => x.id), ...(s.snapshot.chores ?? []).map((x) => x.id)] } } };
    if (med) s = { ...s, snapshot: { ...s.snapshot, medications: [{ id: "md1", child_id: MILO, name: "Allergy syrup", dose: "1 teaspoon", icon: null, helps_note: "It helps your nose feel clear.", schedule_times: ["00:05"], days_of_week: null, with_food: true, parent_administered: grounded, active: true, sort_order: 0 }] } };
    if (corner) s = { ...s, snapshot: { ...s.snapshot, corners: [{ id: "cr1", child_id: MILO, reason: null, feeling: null, duration_minutes: 5, started_at: new Date(Date.now() - 70_000).toISOString(), ended_at: null, status: "active", plan: { steps: ["Sit somewhere cozy", "Take five slow breaths", "Think of one thing to try next time"], encouragement: "You can always start again.", reminder: "Feelings come and go, like waves." }, report: null }] } };
    // ?stars=8: how many stars Milo has saved.
    if (stars != null) s = { ...s, points: { ...s.points, [MILO]: stars } };
    // ?rewards=9: a store with that many rewards (longer names, bigger prices).
    if (rewards != null) {
      const more = [
        ["Trip to the trampoline park", "🤸", 1200],
        ["Pick what's for dinner", "🍕", 150],
        ["One hour of video games", "🎮", 300],
        ["A new book from the bookstore", "📚", 450],
        ["Sleepover with a friend", "🏕️", 2500],
        ["Day at the water park", "🏊", 3999],
        ["Bake cookies together", "🍪", 200],
        ["Choose the weekend adventure", "🚲", 800],
      ] as const;
      const base = s.snapshot.store_items ?? [];
      const all = [...base, ...more.map(([label, emoji, cost_points], i) => ({ id: `sx${i}`, child_id: null, label, emoji, image_url: null, cost_points, kind: "reward", sort_order: 10 + i, enabled: true }))];
      s = { ...s, snapshot: { ...s.snapshot, store_items: all.slice(0, Math.max(0, rewards)) } };
    }
    if (!grounded) return s;
    // ?grounded=1 — Milo is grounded by the switch (no end date): fun, rewards and screens paused,
    // and (his bedtime is 8:00, 7:00 when grounded) his bedtime routine opens an hour sooner.
    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    return {
      ...s,
      // Only his first step done, so the now-card, the grid and the paused fun step all show.
      progress: nowOpen ? s.progress : { ...s.progress, [MILO]: { date: s.progress[MILO]?.date ?? today, completed: ["c1"] } },
      snapshot: {
        ...s.snapshot,
        // ?trade=20: the family lets a grounded kid trade 20 stars for an hour off.
        ...(trade ? { household: { ...s.snapshot.household, settings: { ...(s.snapshot.household.settings as Record<string, unknown>), groundedTimeOff: share ? { on: true, stars: trade, kind: "percent", amount: share } : { on: true, stars: trade, kind: "minutes", amount: 60 }, rewardsNeedOk: ask } } } : null),
        children: s.snapshot.children.map((c) => (c.id === MILO ? { ...c, settings: { ...(c.settings as Record<string, unknown>), bedtime: "20:00", groundedBedtime: "19:00" } } : c)),
        routines: [...s.snapshot.routines, { id: "r-milo-bed", child_id: MILO, name: "Bedtime", type: "schedule", active: true, sort_order: 5, start_time: "19:00", end_time: "20:30", days_of_week: null }],
        steps: [
          ...s.snapshot.steps,
          ...[
            ["cb1", "Bath", "🛁"],
            ["cb2", "Pajamas", "👕"],
            ["cb3", "Brush teeth", "🪥"],
          ].map(([id, label, icon], i) => ({ id, routine_id: "r-milo-bed", order_index: i, label, icon, photo_url: null, step_type: "task" as const, reward_points: 1, start_time: null, duration_min: null })),
        ],
        groundings: [
          {
            id: "g-milo",
            child_id: MILO,
            reason: null,
            note: null,
            started_on: today,
            ends_on: null,
            pause_rewards: true,
            pause_screen_time: true,
            pause_fun: true,
            privileges_lost: null,
            status: "active",
            // ?for=150: a grown-up set an end time, that many minutes from now (it began an hour
            // ago). ?for=-1: it ended a minute ago ("Your grounding is over").
            // (&earned=60: an hour of it has been earned back with stars already.)
            ...(groundedFor != null ? { created_at: new Date(Date.now() - 3_600_000).toISOString(), ends_at: new Date(Date.now() + groundedFor * 60_000).toISOString(), earned_back_min: earned ?? 0 } : null),
          },
        ],
      },
    };
  });
  // ?bell=1 — a few seconds in, every running step clock rings (the bell that calls a kid back).
  useEffect(() => {
    if (!bell) return;
    const t = window.setTimeout(() => {
      for (const id of focusClocks().keys()) ringClock(id, Date.now());
    }, 4200);
    return () => window.clearTimeout(t);
  }, [bell]);
  const kiosk = useMemo(() => {
    const base = {
      state,
      status: "ready",
      online: true,
      syncStatus: "ok",
      lastSync: state.lastSync,
      realtimeStatus: "connected",
      lastNudgeAt: null,
      lastPropagationMs: null,
      outboxDepth: 0,
      clockSuspect: false,
      identifyAt: null,
      deviceLabel: null,
      paused: false,
      deviceSettings: idle || nap ? { ...(idle ? { idleSeconds: idle } : null), ...(nap ? { quietStart: "00:00", quietEnd: "23:59", screensaver: false } : null) } : null,
      verifyPin: async () => true,
      syncNow: async () => {},
      markChore: (memberId: string, chore: { id: string; points: number }) =>
        setState((s) => {
          const kid = s.snapshot.children.some((c) => c.id === memberId);
          if (!kid) {
            const day = s.personProgress?.[memberId]?.completed ?? [];
            return { ...s, personProgress: { ...(s.personProgress ?? {}), [memberId]: { date: dayKey(0), completed: [...day, chore.id] } }, doneAt: withStamp(s.doneAt, dayKey(0), memberId, chore.id, new Date().toISOString()) };
          }
          const day = s.progress[memberId]?.completed ?? [];
          return {
            ...s,
            progress: { ...s.progress, [memberId]: { date: dayKey(0), completed: [...day, chore.id] } },
            points: { ...s.points, [memberId]: (s.points[memberId] ?? 0) + chore.points },
            miles: sailed(s.miles, memberId, 2),
          };
        }),
      completeChore: (childId: string, chore: { id: string; points: number }) =>
        setState((s) => {
          const day = s.progress[childId]?.completed ?? [];
          return {
            ...s,
            progress: { ...s.progress, [childId]: { date: dayKey(0), completed: [...day, chore.id] } },
            points: { ...s.points, [childId]: (s.points[childId] ?? 0) + chore.points },
            miles: sailed(s.miles, childId, 2),
          };
        }),
      completeStep: (childId: string, st: { id: string; reward_points: number }) =>
        setState((s) => {
          const day = s.progress[childId]?.completed ?? [];
          return {
            ...s,
            progress: { ...s.progress, [childId]: { date: dayKey(0), completed: [...day, st.id] } },
            points: { ...s.points, [childId]: (s.points[childId] ?? 0) + st.reward_points },
            miles: sailed(s.miles, childId, 1),
          };
        }),
      completePersonStep: (personId: string, st: { id: string }) =>
        setState((s) => {
          const pp = s.personProgress ?? {};
          const day = pp[personId]?.completed ?? [];
          return { ...s, personProgress: { ...pp, [personId]: { date: dayKey(0), completed: [...day, st.id] } }, doneAt: withStamp(s.doneAt, dayKey(0), personId, st.id, new Date().toISOString()) };
        }),
      // (What the server does for a real wall: the stars and the new end time together.)
      groundTimeOff: async (childId: string) => {
        const set = readTimeOff(state.snapshot.household.settings);
        const have = state.points[childId] ?? 0;
        const at = trustedNow(state);
        const a = activeGroundingFor(state.snapshot.groundings, childId, at);
        const offer = a ? timeOffOffer(set, a, have, at) : null;
        if (!offer) return { ok: false, reason: "off" };
        if (offer.state !== "ready") return { ok: false, reason: offer.state, need: offer.need };
        await new Promise((r) => window.setTimeout(r, 500));
        setState((s) => ({
          ...s,
          points: { ...s.points, [childId]: (s.points[childId] ?? 0) - set.stars },
          snapshot: { ...s.snapshot, groundings: (s.snapshot.groundings ?? []).map((g) => (g.child_id === childId && g.ends_at ? { ...g, ends_at: new Date(Date.parse(g.ends_at) - offer.minutes * 60_000).toISOString(), earned_back_min: (g.earned_back_min ?? 0) + offer.minutes } : g)) },
        }));
        return { ok: true, tookMin: offer.minutes, ended: false };
      },
      requestSomething: (childId: string, kind: string, opts?: { amount?: number | null }) =>
        setState((s) => ({
          ...s,
          snapshot: {
            ...s.snapshot,
            requests: [...(s.snapshot.requests ?? []), { id: `rq${Date.now()}`, child_id: childId, kind, amount: opts?.amount ?? null, body: null, status: "pending", response_note: null, created_at: new Date().toISOString(), decided_at: null }],
          },
        })),
      redeemStoreItem: (childId: string, item: { cost_points: number }) =>
        setState((s) => ({ ...s, points: { ...s.points, [childId]: (s.points[childId] ?? 0) - item.cost_points } })),
      takeMedication: (childId: string, m: { id: string }, time: string) =>
        setState((s) => {
          const day = s.medProgress?.[childId]?.completed ?? [];
          return { ...s, medProgress: { ...(s.medProgress ?? {}), [childId]: { date: dayKey(0), completed: [...day, `${m.id}:${time}`] } } };
        }),
      fixSlip: (id: string) =>
        setState((s) => ({ ...s, snapshot: { ...s.snapshot, slips: (s.snapshot.slips ?? []).map((x) => (x.id === id ? { ...x, fixed_at: new Date().toISOString(), fixed_by: "kid" } : x)) } })),
      addSlip: (childId: string, what: { rule_id?: string | null; label: string; emoji?: string | null; fix?: string | null }) =>
        setState((s) => ({
          ...s,
          snapshot: { ...s.snapshot, slips: [...(s.snapshot.slips ?? []), { id: `sl${Date.now()}`, child_id: childId, rule_id: what.rule_id ?? null, label: what.label, emoji: what.emoji ?? null, fix: what.fix ?? null, happened_at: new Date().toISOString(), fixed_at: null, via: "wall" }] },
        })),
      addListItem: (name: string, opts?: { list_kind?: string; list_id?: string | null }) =>
        setState((s) => ({
          ...s,
          snapshot: {
            ...s.snapshot,
            list_items: [
              ...s.snapshot.list_items,
              { id: `n${Date.now()}`, list_id: opts?.list_id ?? null, list_kind: opts?.list_kind ?? "grocery", name: name.trim(), category: null, quantity: null, checked: false, added_by_label: "Wall", sort_order: 99 },
            ],
          },
        })),
      removeListItem: (id: string) =>
        setState((s) => ({ ...s, snapshot: { ...s.snapshot, list_items: s.snapshot.list_items.filter((i) => i.id !== id) } })),
      clearCheckedItems: (listId: string) =>
        setState((s) => ({ ...s, snapshot: { ...s.snapshot, list_items: s.snapshot.list_items.filter((i) => !(i.checked && i.list_id === listId)) } })),
      checkListItem: (id: string, checked: boolean) =>
        setState((s) => ({
          ...s,
          snapshot: { ...s.snapshot, list_items: s.snapshot.list_items.map((i) => (i.id === id ? { ...i, checked } : i)) },
        })),
    } as Record<string, unknown>;
    return new Proxy(base, { get: (t, k: string) => (k in t ? t[k] : () => undefined) }) as unknown as Kiosk;
  }, [state, idle, nap]);

  const members = useMemo(() => toMembers(state.snapshot), [state.snapshot]);
  // ?pop=1 — two seconds in, a note and a cheer arrive from a grown-up's phone.
  useEffect(() => {
    if (!pop) return;
    const t = window.setTimeout(() => {
      const until = new Date(Date.now() + 60_000).toISOString();
      const cmd = (id: string, kind: string, body: string | null) => ({ id, kind, body, emoji: null, child_id: null, created_at: new Date().toISOString(), expires_at: until });
      setState((s) => ({ ...s, snapshot: { ...s.snapshot, wall_commands: [cmd("wc1", "note", "Dinner's in ten minutes. Wash hands!"), cmd("wc2", "praise", "Ava, thank you for helping your brother.")] as never } }));
    }, 2500);
    return () => window.clearTimeout(t);
  }, [pop]);
  const initial: WallView =
    view === "child" ? { k: "child", id: MILO } : view === "parent" ? { k: "parent", id: solo ? JUNE : JESS } : { k: "wall", tab: (TABS.has(view) ? view : "today") as WallTab };

  return (
    <div className="fixed inset-0 overflow-hidden overscroll-none select-none">
      <div className="kiosk-root h-full w-full overflow-y-auto bg-kbg text-ktext" data-wall={theme === "day" ? "day" : undefined}>
        {!stocked ? null : view === "saver" ? (
          <RestLayer>
            <RestScreen kiosk={kiosk} now={clock} members={members} byId={memberMap(members)} photoIds={(state.snapshot.photos ?? []).map((p) => p.id)} links={[]} sky={sky as SkyWeather | undefined} onWake={() => {}} onOpenKid={() => {}} />
          </RestLayer>
        ) : view === "pair" ? (
          <PairingScreen onPair={() => new Promise((_, no) => window.setTimeout(() => no(new Error("That code didn't match. Check it and try again.")), 900))} />
        ) : view === "light" ? (
          <LightingMoment familyName="Rivera" onDone={() => {}} />
        ) : view === "pin" ? (
          <PinSetup onDone={async () => {}} />
        ) : view === "sleep" ? (
          <RestLayer>
            <SleepScreen now={clock} tz={TZ} wakesAt="06:30" onWake={() => {}} />
          </RestLayer>
        ) : view === "lantern" ? (
          <LanternShell kiosk={kiosk} childId={MILO} />
        ) : view === "outpost" ? (
          <OutpostShell kiosk={kiosk} childId={MILO} />
        ) : (
          <KioskShell kiosk={kiosk} initialView={initial} forceTheme={theme} initialTour={tour ?? undefined} initialIntro={intro && initial?.k === "child" ? initial.id : undefined} />
        )}
      </div>
      {/* (As on a real wall: KioskApp mounts these beside every screen.) */}
      <TouchWater />
      <PressFeel />
    </div>
  );
}
