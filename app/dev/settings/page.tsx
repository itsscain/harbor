import { notFound } from "next/navigation";
import { DevShell } from "../kid/DevShell";
import { PageHeader } from "@/components/ui/PageHeader";
import { SettingsList } from "@/components/app/settings/SettingsList";
import { ScreensView, type Screen } from "@/components/app/devices/ScreensView";
import { MoreHub } from "@/components/app/MoreHub";
import { HelpGuide } from "@/components/app/help/HelpGuide";
import { WhatsNew } from "@/components/app/WhatsNew";
import { GuideLink } from "@/components/app/help/GuideLink";
import { DEFAULT_PREFS } from "@/lib/notifications/prefs";
import { RewardsView } from "@/components/app/store/RewardsView";
import { NotesView } from "@/components/app/messages/NotesView";
import { GrownUpsView } from "@/components/app/family/GrownUpsView";
import { CalmToolsView } from "@/components/app/calm/CalmToolsView";
import { RulesView } from "@/components/app/rules/RulesView";
import { FamilyTimes } from "@/components/app/schedule/FamilyTimes";
import { FamilyScheduleGrid } from "@/components/app/FamilyScheduleGrid";
import { CalendarsView } from "@/components/app/calendars/CalendarsView";
import { ChoresApp } from "@/components/app/chores/ChoresApp";
import { PhotosApp } from "@/components/app/photos/PhotosApp";
import { toMembers } from "@/lib/members";
import { BehaviorHub } from "@/components/app/behavior/BehaviorHub";
import type { BehaviorData } from "@/lib/behavior-load";
import { presetPlan } from "@/lib/discipline";
import { SLIP_STARTERS } from "@/lib/slips";

// Development-only: Settings, Screens and More with mock data (404s in production).
// /dev/settings?view=settings|screens|more|help|news|rewards|notes|grownups|calm|rules|times|calendars|chores|photos
// (help takes &open=<guide id>)
export const dynamic = "force-dynamic";

const KIDS = [
  { id: "00000000-0000-0000-0000-00000000000a", name: "Leo", avatar: "🦊", photo_url: null, color: "#36C6D6" },
  { id: "00000000-0000-0000-0000-00000000000b", name: "Mia", avatar: "🐬", photo_url: null, color: "#F472A8" },
];

/** A soft gradient "photo" (mock). */
function mockPhoto(a: string, b: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="300" cy="110" r="46" fill="#fff" opacity=".7"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** An ISO time `minutes` ago (a helper so the page render stays pure). */
function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

const SCREENS: Screen[] = [
  { id: "d1", name: "Kitchen wall", icon: "🖥️", typeLabel: "Family wall", status: "online", statusLabel: "Online", code: "ABCDEFGH", stale: false, current: true, sleep: { screensaver: true, idleSeconds: null, quietStart: null, quietEnd: null } },
  { id: "d2", name: "Leo's screen", icon: "🛏️", typeLabel: "Leo's bedroom screen", status: "away", statusLabel: "Offline · 3 days ago", code: "JKLMNPQR", stale: true, sleep: { screensaver: true, idleSeconds: 300, quietStart: "19:30", quietEnd: "06:30" } },
  { id: "d3", name: "Family wall", icon: "🖥️", typeLabel: "Family wall", status: "pending", statusLabel: "Waiting", code: "STUVWXYZ", stale: false, sleep: { screensaver: true, idleSeconds: null, quietStart: null, quietEnd: null } },
];

/** A made-up family for the Behavior page: ?plan=off|steady|firm · ?score=0 (days aren't scored). */
function behaviorMock(planKey: string | undefined, score: string | undefined): BehaviorData {
  const today = "2026-12-15";
  const plan = presetPlan(planKey === "firm" ? "firm" : planKey === "off" ? "notes" : "steady", 5);
  const live = score !== "0";
  const con = (id: string, child: string, kind: "stars" | "job", label: string, stars = 0) => ({ id, child_id: child, slip_id: "s1", kind, stars, back: 0, label, ref_id: null, rung: kind === "job" ? 3 : null, day: today, created_at: "2026-12-15T21:00:00Z", undone_at: null });
  return {
    now: Date.parse("2026-12-15T22:10:00Z"),
    tz: "America/New_York",
    kids: [
      { ...KIDS[0], allowed: true, age: 9, hasThings: true, checkAt: 19 * 60 + 30, slips: { today: 3, open: 1, bin: null, focus: [] }, score: live ? { pct: 62, line: 70, level: "close", doing: "7 of 10" } : null, consequences: plan.on ? [con("c1", KIDS[0].id, "stars", "5 stars", 5), ...(planKey === "firm" ? [con("c2", KIDS[0].id, "job", "A make-up job: Wipe the table")] : [])] : [], lastSlip: "s1", signs: [{ kind: "line", text: "Leo was under the line on 4 of the last 7 days. A line that's met on most days teaches more than one that isn't: ease it, or count fewer kinds of slip for a while." }] },
      { ...KIDS[1], allowed: true, age: 7, hasThings: false, checkAt: 19 * 60, slips: { today: 0, open: 0, bin: null, focus: [] }, score: live ? { pct: 91, line: 75, level: "great", doing: "11 of 12" } : null, consequences: [], lastSlip: null, signs: [] },
    ],
    plan,
    step: 5,
    scoring: { on: live, good: 10, great: 15, number: true, live },
    rules: SLIP_STARTERS.slice(0, 6).map((s, i) => ({ id: `hs${i}`, kind: "slip", title: s.title, detail: s.fix, emoji: s.emoji, level: s.level, sort_order: i })),
    coach: false,
    onBoard: false,
    week: { slips: 9, praise: 2 },
  };
}

export default async function DevSettingsPage({ searchParams }: { searchParams: Promise<{ view?: string; open?: string; plan?: string; score?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { view, open, plan, score } = await searchParams;
  return (
    <DevShell kids={KIDS}>
      {view === "photos" ? (
        <>
          <PageHeader title="Photos" subtitle="Your family's photos — on the wall's Photos tab and its photo frame." />
          <PhotosApp
            householdId="00000000-0000-0000-0000-000000000000"
            photos={[
              ["#f7b267", "#f4845f"],
              ["#9ad0ec", "#326273"],
              ["#cde7b0", "#2f5d2c"],
              ["#e0c3fc", "#8ec5fc"],
              ["#fbc2eb", "#a6c1ee"],
              ["#fddb92", "#d1fdff"],
              ["#a1c4fd", "#c2e9fb"],
            ].map(([a, b], i) => ({ id: `p${i}`, thumb: mockPhoto(a, b), display: mockPhoto(a, b), caption: i === 0 ? "Beach day" : null, showOnWall: i !== 4, favorite: i === 1 }))}
          />
        </>
      ) : view === "chores" ? (
        <>
          <PageHeader title="Chores" subtitle="Everyone's chores — kids and grown-ups. Tick them off here or on the wall." />
          <ChoresApp
            members={toMembers({
              children: KIDS.map((k, i) => ({ ...k, sort_order: i })),
              people: [
                { id: "00000000-0000-0000-0000-0000000000p1", name: "Jess", avatar: null, photo_url: null, color: "#F472A8", role: "parent", sort_order: 0 },
                { id: "00000000-0000-0000-0000-0000000000p2", name: "Marcus", avatar: null, photo_url: null, color: "#4AA8F0", role: "parent", sort_order: 1 },
              ],
            })}
            chores={[
              { id: "c1", title: "Feed the cat", icon: "🐈", points: 2, who: [KIDS[0].id], mode: "each", days: null, dueDate: null, requiresApproval: false, when: "Every day", active: true },
              { id: "c2", title: "Empty dishwasher", icon: "🍽️", points: 3, who: [KIDS[0].id, KIDS[1].id], mode: "rotate", days: null, dueDate: null, requiresApproval: false, when: "Every day", active: true },
              { id: "c3", title: "Laundry", icon: "🧺", points: 0, who: ["00000000-0000-0000-0000-0000000000p1"], mode: "each", days: [1, 4], dueDate: null, requiresApproval: false, when: "Mon, Thu", active: true },
              { id: "c4", title: "Walk the dog", icon: "🐕", points: 2, who: [], mode: "anyone", days: null, dueDate: null, requiresApproval: false, when: "Every day", active: true },
              { id: "c5", title: "Take out the trash", icon: "🗑️", points: 1, who: [], mode: "anyone", days: null, dueDate: null, requiresApproval: true, when: "Every day", active: true },
            ]}
            today={{
              members: [
                { memberId: "00000000-0000-0000-0000-0000000000p1", chores: ["c3"] },
                { memberId: KIDS[0].id, chores: ["c1", "c2"] },
              ],
              anyone: ["c4", "c5"],
              claimers: {
                c4: ["00000000-0000-0000-0000-0000000000p1", "00000000-0000-0000-0000-0000000000p2", KIDS[0].id, KIDS[1].id],
                c5: ["00000000-0000-0000-0000-0000000000p1", "00000000-0000-0000-0000-0000000000p2", KIDS[0].id, KIDS[1].id],
              },
              done: { c1: [KIDS[0].id], c4: [KIDS[1].id] },
            }}
          />
        </>
      ) : view === "calendars" ? (
        <>
          <PageHeader title="Calendars" subtitle="Each one shows on the wall in its own color." actions={<GuideLink guide="calendars" />} />
          <CalendarsView
            members={toMembers({ children: KIDS.map((k, i) => ({ ...k, sort_order: i })), people: [] })}
            accounts={[
              { id: "a1", email: "jess.rivera@gmail.com", health: "ok" },
              { id: "a2", email: "marcus@work.example", health: "auth_needed" },
            ]}
            googleConfigured
            newEventCalendar="g1"
            writable={[{ id: "g1", name: "Rivera Family", color: "#4285F4" }]}
            status={null}
            openAccount={null}
            sources={[
              { id: "g1", kind: "google", name: "Rivera Family", color: "#4285F4", who: [], showOnWall: true, busyOnly: false, readOnly: false, health: "ok", lastError: null, lastSyncedAt: minutesAgo(3), eventCount: 212, host: "jess.rivera@gmail.com", accountId: "a1" },
              { id: "g2", kind: "google", name: "US Holidays", color: "#0B8043", who: [], showOnWall: true, busyOnly: false, readOnly: true, health: "ok", lastError: null, lastSyncedAt: minutesAgo(3), eventCount: 41, host: "jess.rivera@gmail.com", accountId: "a1" },
              { id: "s1", kind: "ics", name: "Lincoln Elementary", color: "#36C6D6", who: [KIDS[0].id], showOnWall: true, busyOnly: false, readOnly: true, health: "ok", lastError: null, lastSyncedAt: minutesAgo(6), eventCount: 41, host: "lincoln.k12.example", accountId: null },
              { id: "s2", kind: "ics", name: "Soccer — U9 Sharks", color: "#5FCB8E", who: [], showOnWall: true, busyOnly: false, readOnly: true, health: "error", lastError: "That calendar link no longer works.", lastSyncedAt: null, eventCount: 0, host: "teamsnap.com", accountId: null },
              { id: "s3", kind: "ics", name: "Work (Outlook)", color: "#7C8CF8", who: [], showOnWall: false, busyOnly: true, readOnly: true, health: "ok", lastError: null, lastSyncedAt: minutesAgo(180), eventCount: 128, host: "outlook.office365.com", accountId: null },
            ]}
          />
        </>
      ) : view === "rewards" ? (
        <>
          <PageHeader title="Rewards" subtitle="What kids spend their stars on. It all shows on the wall." />
          <RewardsView
            timeOff={{ on: true, stars: 50, kind: "minutes", amount: 60 }}
            kids={KIDS}
            familyStars={64}
            step={2}
            voyage={{ on: true, perks: { navigator: "Pick Friday's movie", bosun: "Stay up 15 minutes later on Saturdays" }, week: { on: true, days: 5, stars: null } }}
            kidsVoyage={Object.fromEntries(KIDS.map((k, i) => [k.id, { miles: [122, 43, 14][i] ?? 0, perDay: [12, 9, 6][i] ?? 0 }]))}
            goal={{ label: "Family movie night", emoji: "🍕", target: 150, reward: "Pizza and a movie", active: true }}
            rewards={[
              { id: "r1", label: "20 minutes of screen time", emoji: "📺", cost: 15, kind: "screen_time", childId: null, enabled: true },
              { id: "r2", label: "Ice cream treat", emoji: "🍦", cost: 25, kind: "reward", childId: null, enabled: true },
              { id: "r3", label: "New LEGO set", emoji: "🧱", cost: 300, kind: "goal", childId: KIDS[0].id, enabled: true },
              { id: "r4", label: "Pick the family movie", emoji: "🎬", cost: 30, kind: "reward", childId: null, enabled: false },
            ]}
          />
        </>
      ) : view === "notes" ? (
        <>
          <PageHeader title="Message board" subtitle="Notes that show on the wall's home screen." />
          <NotesView
            kids={KIDS}
            tz="America/New_York"
            notes={[
              { id: "n1", body: "Home by 5:30 — snack's in the fridge. You've got this!", emoji: "💛", childId: null, author: "Mom", pinned: true, bonus: 0, until: null, meta: "Everyone · Kept at top · from Mom · 2 hr ago" },
              { id: "n2", body: "Proud of how you helped your sister today.", emoji: "🌟", childId: KIDS[0].id, author: null, pinned: false, bonus: 5, until: null, meta: "For Leo · 1 days ago" },
            ]}
          />
        </>
      ) : view === "grownups" ? (
        <>
          <PageHeader title="Grown-ups" subtitle="Who can use Harbor, and who's on the wall." actions={<GuideLink guide="grandparent" label="For a grandparent" />} />
          <GrownUpsView
            isOwner
            invitesAvailable
            kids={KIDS}
            members={[
              { profileId: "p1", email: "you@example.com", isOwner: true },
              { profileId: "p2", email: "partner@example.com", isOwner: false },
            ]}
            people={[
              { id: "pp2", name: "Grandma June", avatar: "👵", role: "grandparent", color: "#2F8F86", photo_url: null, easy: true, routines: [{ id: "pr2", name: "Morning", active: true, withChildId: null, days: null, start: "07:00", end: "10:30", steps: [{ id: "st3", label: "Morning pills", icon: "💊" }, { id: "st4", label: "Breakfast", icon: "🥣" }, { id: "st5", label: "Feed the cat", icon: "🐈" }] }] },
              { id: "pp1", name: "Dad", avatar: "🧔", role: "parent", color: "#7C6CF0", photo_url: null, easy: false, routines: [{ id: "pr1", name: "Wind-down", active: true, withChildId: KIDS[0].id, days: null, start: "20:00", end: null, steps: [{ id: "st1", label: "Phone away", icon: "📵" }, { id: "st2", label: "Read together", icon: "📖" }] }] },
            ]}
          />
        </>
      ) : view === "calm" ? (
        <>
          <PageHeader title="Calm tools" subtitle="What kids can reach any time on the wall when feelings get big." />
          <CalmToolsView
            tools={[
              { id: "c1", type: "breathing", enabled: true, config: { pattern: "4-7-8", rounds: 4 } },
              { id: "c2", type: "feelings", enabled: true, config: { options: ["happy", "calm", "sad", "angry", "worried", "tired"] } },
              { id: "c3", type: "break", enabled: false, config: { minutes: 5 } },
            ]}
          />
        </>
      ) : view === "behavior" ? (
        <>
          <PageHeader title="Behavior" subtitle="Slips, what they bring, and each kid's day." actions={<GuideLink guide="behavior" />} />
          <BehaviorHub data={behaviorMock(plan, score)} />
        </>
      ) : view === "rules" ? (
        <>
          <PageHeader title="House rules" subtitle="Clear rules on the wall, and calm steps if one is broken." />
          <RulesView
            rules={[
              { id: "h1", kind: "rule", title: "Be kind with words and hands", detail: null, emoji: "💛" },
              { id: "h2", kind: "rule", title: "Listen the first time", detail: null, emoji: "👂" },
              { id: "h3", kind: "consequence", title: "Gentle reminder", detail: "A calm heads-up about the choice.", emoji: "💬" },
              { id: "h4", kind: "consequence", title: "Warning", detail: "Last chance to turn it around.", emoji: "⏸️" },
            ]}
          />
        </>
      ) : view === "times" ? (
        <>
          <PageHeader title="Routine times" subtitle="Who does what, and when it shows on the wall." actions={<GuideLink guide="routine-times" />} />
          <section className="mb-6 rounded-2xl border border-line bg-surface p-4">
            <FamilyScheduleGrid
              rows={[
                { child: KIDS[0], blocks: [{ id: "b1", name: "Morning", start: "06:30", end: "09:00", shared: true, disabled: false }, { id: "b2", name: "Bedtime", start: "18:30", end: "21:00", shared: false, disabled: false }] },
                { child: { ...KIDS[1], color: "#F6D365" }, blocks: [{ id: "b3", name: "Morning", start: "07:00", end: "09:30", shared: true, disabled: false }] },
              ]}
            />
          </section>
          <FamilyTimes times={[{ id: "t1", name: "School morning", start: "07:00", end: "07:45", days: [1, 2, 3, 4, 5], label: "7:00 – 7:45 AM · Weekdays", following: 2 }]} />
        </>
      ) : view === "screens" ? (
        <>
          <PageHeader title="Screens" subtitle="The wall and any bedroom screens." actions={<GuideLink guide="wall" />} />
          <ScreensView screens={SCREENS} kids={KIDS} />
        </>
      ) : view === "more" ? (
        <>
          <PageHeader title="More" />
          <MoreHub unread={2} />
        </>
      ) : view === "news" ? (
        <>
          <PageHeader title="What's new" subtitle="What changed in Harbor lately." />
          <WhatsNew />
        </>
      ) : view === "help" ? (
        <>
          <PageHeader title="Guides" subtitle="How to do anything, in a few steps." />
          <HelpGuide open={open ?? null} />
        </>
      ) : (
        <>
          <PageHeader title="Settings" />
          <SettingsList
            data={{
              familyName: "Rivera Family",
              timezone: "America/New_York",
              pinSet: true,
              wall: { screensaver: true, idleSeconds: 120, quietStart: "20:30", quietEnd: "06:30", learnRests: true, weatherCity: "Austin, Texas", photos: [], appearance: { mode: "auto", dayStart: "06:30", nightStart: "19:30" } },
              screens: 2,
              calendars: "Google (2) · 1 subscribed",
              theme: "dark",
              notifications: { pushConfigured: true, vapidPublicKey: "", prefs: DEFAULT_PREFS },
            }}
          />
        </>
      )}
    </DevShell>
  );
}
