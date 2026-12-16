import { notFound } from "next/navigation";
import { newSong } from "@/lib/learn/mus/song";
import { DevShell } from "./DevShell";
import { KidHeader, KidTabs, parseKidTab } from "@/components/app/kids/KidChrome";
import { KidTodayView, KidRoutinesView, KidChoresView, KidAboutView, KidLearnView } from "@/components/app/kids/KidTabViews";
import { nowDate, type KidLearnData } from "@/lib/learn/parent";
import { skillsFromResults } from "@/lib/learn/skills";
import { RoutineEditor } from "@/components/app/kids/RoutineEditor";
import { SetTopBarTitle } from "@/components/app/AppTopBar";
import type { KidBasics, KidDay, KidRoutineRow, KidChoreRow, TemplateCard, EditorStep } from "@/lib/kid";
import { KidSlipsView } from "@/components/app/slips/KidSlipsView";
import type { KidSlipsData } from "@/lib/slips-load";
import { SLIP_STARTERS, readSlipSettings, slipsOn } from "@/lib/slips";
import { gradeDay, kidScore, type DayGradeRow } from "@/lib/grade";
import { presetPlan, type Consequence } from "@/lib/discipline";
import { readChart } from "@/lib/color-chart";
import { dayKeyInTz, minutesIntoDayInTz } from "@/lib/tz";

// Development-only: the redesigned kid page + routine editor with mock data (404s in production).
// /dev/kid?tab=today|routines|chores|learn|about  ·  &state=new (welcome) | status (break + grounding)  ·  &focus=1 (About: ADHD support on)
// /dev/kid?tab=editor  ·  &type=ft (a First/Then board)
// /dev/kid?tab=slips  ·  &state=new (nothing logged yet)  ·  &coach=1 (the AI helper is set up)  ·  &bin=1 (a thing in the bin)
export const dynamic = "force-dynamic";

const KIDS = [
  { id: "00000000-0000-0000-0000-00000000000a", name: "Leo", avatar: "🦊", photo_url: null, color: "#36C6D6" },
  { id: "00000000-0000-0000-0000-00000000000b", name: "Mia", avatar: "🐬", photo_url: null, color: "#F472A8" },
  { id: "00000000-0000-0000-0000-00000000000c", name: "Sam", avatar: "🐸", photo_url: null, color: "#5FCB8E" },
];
const LEO = KIDS[0].id;

const KID: KidBasics = {
  ...KIDS[0],
  birthday: "2018-05-12",
  settings: { sensory: "standard", readAloud: true, sound: true, bedtime: "20:00" },
  stars: 42,
  age: 7,
};

const DAY: KidDay = {
  routines: [
    { id: "r1", name: "Morning", emoji: "🌅", done: 6, total: 6, when: "6:30 – 9:00 AM", state: "done" },
    { id: "r2", name: "After school", emoji: "🎒", done: 2, total: 5, when: "3:00 – 6:00 PM", state: "earlier" },
    { id: "r3", name: "Bedtime", emoji: "🌙", done: 1, total: 6, when: "6:30 – 9:00 PM", state: "now" },
  ],
  totalRoutines: 3,
  chores: [
    { id: "c1", title: "Feed the dog", icon: "🐶", points: 5, done: true },
    { id: "c2", title: "Set the table", icon: "🍽️", points: 3, done: false },
  ],
  corner: null,
  grounding: null,
};

const ROUTINES: KidRoutineRow[] = [
  { id: "r1", name: "Morning", emoji: "🌅", when: "Every day · 6:30 – 9:00 AM", stepCount: 6, stepPeek: ["🌅", "🚽", "👕", "🥣", "🪥", "🎒"], active: true, sharedWith: [], usesSlot: null },
  { id: "r2", name: "After school", emoji: "🎒", when: "Weekdays · 3:00 – 6:00 PM", stepCount: 5, stepPeek: ["🍎", "🎒", "✏️", "📖", "🧹"], active: true, sharedWith: ["Mia"], usesSlot: null },
  { id: "r3", name: "Bedtime", emoji: "🌙", when: "Every day · 6:30 – 9:00 PM", stepCount: 6, stepPeek: ["🛁", "🌙", "🪥", "📚", "💡"], active: true, sharedWith: [], usesSlot: null },
  { id: "r4", name: "Saturday jobs", emoji: "📋", when: "Sat", stepCount: 3, stepPeek: ["🧹", "🛏️", "🧺"], active: false, sharedWith: [], usesSlot: null },
];

const TEMPLATES: TemplateCard[] = [
  { id: "t1", name: "Morning", emoji: "🌅", description: "Wake up to out the door.", steps: [{ icon: "🌅", label: "Wake up" }, { icon: "🚽", label: "Bathroom" }, { icon: "👕", label: "Get dressed" }, { icon: "🥣", label: "Breakfast" }, { icon: "🪥", label: "Brush teeth" }, { icon: "🎒", label: "Shoes & bag" }], saved: false },
  { id: "t2", name: "After school", emoji: "🎒", description: "Snack, homework, a little tidy.", steps: [{ icon: "🍎", label: "Snack" }, { icon: "✏️", label: "Homework" }, { icon: "📖", label: "Read" }, { icon: "🧹", label: "Tidy up" }], saved: false },
  { id: "t3", name: "Bedtime", emoji: "🌙", description: "A calm, same-every-night wind-down.", steps: [{ icon: "🛁", label: "Bath" }, { icon: "🌙", label: "Pajamas" }, { icon: "🪥", label: "Teeth" }, { icon: "📚", label: "Story" }, { icon: "💡", label: "Lights out" }], saved: false },
  { id: "t4", name: "ADHD-friendly morning", emoji: "⚡", description: "Short steps, big wins, fewer decisions.", steps: [{ icon: "💧", label: "Water" }, { icon: "👕", label: "Clothes" }, { icon: "🥣", label: "Eat" }], saved: false },
  { id: "t5", name: "First / Then", emoji: "🔁", description: "Do this first, then get that.", steps: [{ icon: "🧹", label: "Tidy" }, { icon: "🎮", label: "Game" }], saved: false },
  { id: "t6", name: "Swim day", emoji: "🏊", description: null, steps: [{ icon: "🩱", label: "Suit" }, { icon: "🧴", label: "Towel" }], saved: true },
];

const CHORES: KidChoreRow[] = [
  { id: "c1", title: "Feed the dog", icon: "🐶", points: 5, days: null, daysLabel: "Every day", kidIds: [LEO], turnsWith: [], requiresApproval: false, mineToday: true },
  { id: "c2", title: "Take out the trash", icon: "🗑️", points: 5, days: [2, 5], daysLabel: "Tue, Fri", kidIds: [LEO, KIDS[1].id], turnsWith: ["Mia"], requiresApproval: true, mineToday: false },
  { id: "c3", title: "Make bed", icon: "🛏️", points: 2, days: [1, 2, 3, 4, 5], daysLabel: "Weekdays", kidIds: [LEO], turnsWith: [], requiresApproval: false, mineToday: true },
];

const STEPS: EditorStep[] = [
  { id: "s1", label: "Bath time", icon: "🛁", points: 0, kind: "together", hint: null, read_aloud: null, options: [], step_type: "task", order_index: 0 },
  { id: "s2", label: "Pajamas on", icon: "🌙", points: 2, kind: "standard", hint: "Put clothes in the hamper", read_aloud: null, options: [], step_type: "task", order_index: 1 },
  { id: "s3", label: "Brush teeth", icon: "🪥", points: 0, kind: "substep", hint: null, read_aloud: null, options: ["⬆️ Top", "⬇️ Bottom", "💦 Rinse"], step_type: "task", order_index: 2 },
  { id: "s4", label: "Pick a story", icon: "📚", points: 3, kind: "choice", hint: null, read_aloud: null, options: ["🐻 Bear book", "🚀 Space book", "🐉 Dragon book"], step_type: "task", order_index: 3, isFun: true },
  { id: "s5", label: "Lights out", icon: "💡", points: 5, kind: "approval", hint: null, read_aloud: "Time for lights out, sleepy head", options: [], step_type: "task", order_index: 4 },
];
const FT_STEPS: EditorStep[] = [
  { id: "f1", label: "Tidy your room", icon: "🧹", points: 0, kind: "standard", hint: null, read_aloud: null, options: [], step_type: "first", order_index: 0 },
  { id: "f2", label: "20 minutes of games", icon: "🎮", points: 0, kind: "standard", hint: null, read_aloud: null, options: [], step_type: "then", order_index: 1 },
];
const LIBRARY = [
  { id: "l1", label: "Wake up", icon: "🌅", points: 0 },
  { id: "l2", label: "Bathroom", icon: "🚽", points: 0 },
  { id: "l3", label: "Get dressed", icon: "👕", points: 5 },
  { id: "l4", label: "Breakfast", icon: "🥣", points: 5 },
  { id: "l5", label: "Brush teeth", icon: "🪥", points: 5 },
  { id: "l6", label: "Brush hair", icon: "💇", points: 0 },
  { id: "l7", label: "Drink water", icon: "💧", points: 0 },
  { id: "l8", label: "Story", icon: "📚", points: 5 },
  { id: "l9", label: "Lights out", icon: "💡", points: 0 },
  { id: "l10", label: "Tidy up", icon: "🧹", points: 5 },
  { id: "l11", label: "Take a breath", icon: "🫧", points: 0 },
];

// Harbor Learn mock: a kindergartner a week in — letters m s a t, the first sea-arrow puzzles,
// counting (one level not passed yet, then a Practice Cove), the first Captain's Code island, and
// Lighthouse (Creation Cove: the story, Genesis 1:1 reviewed until memorized).
function learnMock(fresh: boolean): KidLearnData {
  const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  const r = (id: string, lesson: string, subject: "reading" | "code" | "math" | "manners" | "faith", stars: number, h: number, skills: Record<string, [number, number]>, sec = 240) => {
    const vals = Object.values(skills);
    return { id, lesson_id: lesson, subject, stars, correct: vals.reduce((n, v) => n + v[0], 0), total: vals.reduce((n, v) => n + v[1], 0), duration_sec: sec, sticker: "fish", completed_at: ago(h), skills, kind: "lesson" as const, shells: 20 };
  };
  const results = fresh
    ? []
    : [
        r("f1", "faith.creation.2", "faith", 3, 0.5, { "f:verse:gen1-1": [4, 4] }),
        r("f2", "faith.creation.1", "faith", 3, 25, { "f:story:creation": [5, 5] }, 300),
        r("f3", "practice:faith:demo", "faith", 3, 48, { "f:verse:gen1-1": [2, 2], "f:story:creation": [1, 1] }, 150),
        r("f4", "faith.creation.4", "faith", 2, 49, { "f:verse:gen1-1": [3, 3], "f:verse:ps139-14": [2, 3] }),
        r("x1", "read.ls1.3", "reading", 1, 1, { "r:sound:a": [2, 4], "r:sound:t": [2, 2] }),
        r("x2", "practice:math:demo", "math", 2, 2, { "m:count:4": [2, 2], "m:count:5": [1, 1] }, 180),
        r("x3", "math.count5.2", "math", 0, 3, { "m:count:4": [1, 3], "m:count:5": [1, 2] }, 200),
        r("x4", "char.magic-words.1", "manners", 3, 26, { "h:magic-words": [6, 6] }),
        r("x5", "code.voyage.1", "code", 3, 27, { "c:sequencing": [3, 3] }, 300),
        r("x6", "math.count5.1", "math", 3, 50, { "m:count:3": [3, 3], "m:count:2": [2, 2] }, 180),
        r("x7", "read.ls1.2", "reading", 2, 51, { "r:sound:s": [3, 4], "r:write:s": [1, 1] }),
        r("x8", "read.ls1.1", "reading", 3, 74, { "r:sound:m": [4, 4], "r:write:m": [1, 1] }),
      ];
  return {
    profile: { child_id: LEO, grade: "k", subjects: ["reading", "math", "code", "science", "music", "manners", "faith"], daily_goal: 2, earn_stars: true, daily_limit: 0 },
    profileSaved: !fresh,
    tz: "America/New_York",
    assignments: fresh
      ? []
      : [
          { id: "as1", lesson_id: "read.ls1.4", note: "Practice the new letters!", status: "assigned", created_at: ago(3), completed_at: null },
          { id: "as2", lesson_id: "practice:math", note: null, status: "assigned", created_at: ago(20), completed_at: null },
          { id: "as4", lesson_id: "read.ls1.t", note: null, status: "assigned", created_at: ago(90), completed_at: null },
          { id: "as3", lesson_id: "read.ls1.1", note: null, status: "done", created_at: ago(80), completed_at: ago(74) },
        ],
    results,
    skills: skillsFromResults(results),
    songs: fresh
      ? []
      : [
          { ...newSong("demo1", { title: "The Groovy Octopus Jam" }), bpm: 104, beat: { rows: ["kick", "clap"], grid: ["x...x...", "..x...x."] }, melody: { inst: "bells", notes: [7, null, 4, 7, 9, null, 7, 4] }, at: ago(2) },
          { ...newSong("demo2", { title: "The Sleepy Moon Lullaby" }), bpm: 72, melody: { inst: "musicbox", notes: [4, "-", 7, "-", 9, 7, 4, null] }, at: ago(30) },
        ],
  };
}
const LEARN = learnMock(false);
const LEARN_NEW = learnMock(true);

/** Two made-up weeks of slips for the Slips tab. */
function slipsMock(empty: boolean, coach: boolean, bin: boolean, planKey: string | null = "steady"): KidSlipsData {
  const now = nowDate().getTime();
  const H = 3_600_000;
  const rules = [
    ...SLIP_STARTERS.slice(0, 6).map((s, i) => ({ id: `hs${i}`, kind: "slip", title: s.title, detail: s.fix, emoji: s.emoji, sort_order: i })),
    { id: "hr1", kind: "rule", title: "Be kind with words and hands", detail: null, emoji: "💛", sort_order: 0 },
    { id: "hr2", kind: "rule", title: "Listen the first time", detail: null, emoji: "👂", sort_order: 1 },
  ];
  const mk = (i: number, hoursAgo: number, o: { fixed?: number; note?: string; via?: string } = {}) => {
    const t = SLIP_STARTERS[i];
    return { id: `s${i}-${hoursAgo}`, child_id: KID.id, rule_id: `hs${i}`, label: t.title, emoji: t.emoji, fix: t.fix, note: o.note ?? null, happened_at: new Date(now - hoursAgo * H).toISOString(), fixed_at: o.fixed != null ? new Date(now - (hoursAgo - o.fixed) * H).toISOString() : null, fixed_by: o.fixed != null ? "kid" : null, via: o.via ?? "phone" };
  };
  const slips = empty
    ? []
    : [
        mk(1, 0.4), mk(0, 2.1, { fixed: 0.3 }), mk(1, 5, { fixed: 0.2, note: "After being asked twice" }),
        mk(1, 26, { fixed: 0.4 }), mk(2, 29, { fixed: 1 }),
        mk(1, 50), mk(0, 52, { fixed: 0.1 }), mk(3, 54, { fixed: 0.5 }), mk(1, 56, { fixed: 0.2, via: "wall" }), mk(4, 58, { fixed: 2 }),
        mk(1, 98, { fixed: 0.3 }), mk(5, 122, { fixed: 0.6 }), mk(0, 170, { fixed: 0.2 }), mk(2, 194), mk(1, 220, { fixed: 0.5 }), mk(0, 266, { fixed: 1.5 }),
      ];
  // The newest one is a broken rule; the rest are small.
  const leveled = slips.map((x, i) => ({ ...x, level: i === 0 ? 2 : 1 }));
  const tz = "America/New_York";
  const todayKey = dayKeyInTz(now, tz);
  const plan = presetPlan(planKey === "firm" ? "firm" : planKey === "off" ? "notes" : "steady", 5);
  const scoring = { on: true, good: 10, great: 15, number: true, live: true };
  const grade = gradeDay({ done: 9, missed: 2, slips: slipsOn(leveled, KID.id, todayKey, tz), nowMin: minutesIntoDayInTz(now, tz), closing: false, tz, behavior: true });
  const dayBack = (n: number) => new Date(Date.parse(`${todayKey}T12:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  const history: DayGradeRow[] = empty ? [] : [62, 74, 81, 55, 78, 90, 68, 72, 84].map((pct, i) => ({ child_id: KID.id, day: dayBack(9 - i), pct, doing: pct, behavior: 80, done: 9, due: 11, clean: 2.5, parts: 3, slips: 2, fixed: 1, line: 70, level: pct >= 85 ? "great" : pct >= 70 ? "good" : pct >= 60 ? "close" : null, stars: pct >= 70 ? 10 : 0, final: true }));
  const consequences: Consequence[] =
    empty || !plan.on || !leveled[0]
      ? []
      : [
          { id: "cq1", child_id: KID.id, slip_id: leveled[0].id, kind: "stars", stars: 5, back: 0, label: "5 stars", ref_id: null, rung: null, day: todayKey, created_at: leveled[0].happened_at, undone_at: null },
          ...(planKey === "firm" && leveled[2] ? [{ id: "cq2", child_id: KID.id, slip_id: leveled[2].id, kind: "job" as const, stars: 0, back: 0, label: "A make-up job: Wipe the table", ref_id: null, rung: 3, day: todayKey, created_at: leveled[2].happened_at, undone_at: null }] : []),
        ];
  return {
    now,
    tz,
    kid: { id: KID.id, name: KID.name },
    allowed: true,
    age: 9,
    plan,
    step: 5,
    scoring,
    score: kidScore(grade, 70, scoring, false),
    lineSet: null,
    history,
    consequences,
    chart: readChart({ colorChart: { on: planKey !== "off", colors: [{ key: "blue", name: "Great day", stars: 2 }, { key: "green", name: "Ready to learn", stars: 1 }, { key: "yellow", name: "Think about it" }, { key: "orange", name: "Teacher's choice" }, { key: "red", name: "Parent contact" }] } }),
    dayColors: empty ? [] : [["green", 8], ["green", 7], ["yellow", 6], ["blue", 5], ["green", 4], ["green", 1], ["orange", 0]].map(([color, n]) => ({ child_id: KID.id, day: dayBack(n as number), color: color as string })),
    todayKey,
    settings: { ...readSlipSettings({}), things: [{ id: "t1", name: "Tablet", pic: "📱" }, { id: "t2", name: "Game console", pic: "🎮" }, { id: "t3", name: "Bike", pic: "🚲" }], focus: empty ? [] : ["hs1", "hs0"] },
    landsAt: 19 * 60 + 30,
    slips: leveled,
    bin: bin && !empty ? [{ id: "b1", child_id: KID.id, name: "Tablet", emoji: "📱", reason: "Screens before chores", started_at: new Date(now - H).toISOString(), ends_at: new Date(now + 5 * H).toISOString(), early_on_fix: true, returned_at: null }] : [],
    rules,
    routines: [{ id: "rt1", name: "School morning" }, { id: "rt2", name: "After school" }, { id: "rt3", name: "Bedtime" }],
    praise: empty ? 0 : 2,
    coach,
    onBoard: false,
  };
}

export default async function DevKidPage({ searchParams }: { searchParams: Promise<{ tab?: string; state?: string; type?: string; until?: string; focus?: string; coach?: string; bin?: string; plan?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;

  if (sp.tab === "editor") {
    const ft = sp.type === "ft";
    return (
      <DevShell kids={KIDS}>
        <SetTopBarTitle title={ft ? "First / Then" : "Bedtime"} />
        <RoutineEditor
          kidId={LEO}
          accent={KIDS[0].color}
          routine={{ id: "r3", name: ft ? "First / Then" : "Bedtime", type: ft ? "first_then" : "schedule", active: true, start: ft ? null : "18:30", end: ft ? null : "21:00", days: null, strict: !ft, kidIds: [LEO], slotName: null }}
          steps={ft ? FT_STEPS : STEPS}
          kids={KIDS}
          library={LIBRARY}
        />
      </DevShell>
    );
  }

  const tab = parseKidTab(sp.tab);
  const day: KidDay =
    sp.state === "new"
      ? { routines: [], totalRoutines: 0, chores: [], corner: null, grounding: null }
      : sp.state === "status"
        ? { ...DAY, corner: { id: "k1", endsAt: "2026-10-03T21:04:00.000Z" }, grounding: { id: "g1", reason: null, endsOn: null, daysLeft: null, since: "2026-10-02", pauseFun: true, ...(sp.until === "1" ? { endsAt: "2026-10-03T22:00:00.000Z", untilLabel: "6:00 PM", leftLabel: "2 hours 10 minutes" } : null) } }
        : DAY;

  return (
    <DevShell kids={KIDS}>
      <SetTopBarTitle title={KID.name} />
      <KidHeader kid={KID} />
      <KidTabs kidId={KID.id} active={tab} base="/dev/kid" />
      <div key={tab} className="app-tab-enter">
      {tab === "today" && <KidTodayView kid={KID} day={day} />}
      {tab === "routines" && <KidRoutinesView kid={KID} routines={sp.state === "new" ? [] : ROUTINES} siblings={[{ id: KIDS[1].id, name: "Mia", routines: [{ id: "x1", name: "Morning", emoji: "🌅", steps: 5 }, { id: "x2", name: "Piano practice", emoji: "📋", steps: 3 }] }]} templates={TEMPLATES} autoAdd={false} />}
      {tab === "chores" && <KidChoresView kid={KID} chores={sp.state === "new" ? [] : CHORES} kids={KIDS} storeCount={6} />}
      {tab === "slips" && <KidSlipsView data={slipsMock(sp.state === "new", sp.coach === "1", sp.bin === "1", sp.plan ?? "steady")} />}
      {tab === "learn" && <KidLearnView kid={KID} data={sp.state === "new" ? LEARN_NEW : LEARN} now={nowDate()} />}
      {tab === "about" && <KidAboutView kid={sp.focus === "1" ? { ...KID, settings: { ...KID.settings, focus: true } } : KID} />}
      </div>
    </DevShell>
  );
}
