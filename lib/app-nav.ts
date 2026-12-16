import type { LucideIcon } from "lucide-react";
import {
  Images,
  Gauge,
  UtensilsCrossed,
  ClipboardCheck,
  Home,
  Users,
  ListChecks,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Carrot,
  ClipboardList,
  Pill,
  ScrollText,
  Gift,
  Wind,
  StickyNote,
  BarChart3,
  History,
  MessageCircleHeart,
  Bell,
  Tablet,
  Settings,
  CreditCard,
  LayoutGrid,
  Compass,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { FEATURES } from "@/lib/features";

// Routes that only make sense with AI on (lib/features.ts). Filtered out of every nav surface
// while AI is hidden, so no parent lands on a "paste your API key" dead end.
const AI_ONLY = new Set(["/app/ask", "/app/pantry"]);
const live = (items: NavItem[]): NavItem[] => (FEATURES.ai ? items : items.filter((i) => !AI_ONLY.has(i.href)));

// Single source of truth for the parent-app (Helm) navigation taxonomy. The mobile
// bottom bar (ParentNav), the desktop rail (ParentRail), and the Plan + More hub pages
// all read from this so the three surfaces can never disagree again.
// Backbone (Harbor 3): Today · Calendar · (+) · Family · More. Family = the kids AND the grown-ups;
// the planning tools (agenda, lists, medicine, routines) lead the More hub.

export type NavItem = {
  href: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  /** Other words a parent might type to find this (More's search). */
  find?: string;
};
export type NavGroup = { heading: string; items: NavItem[] };

/** EVERY DAY — the same tools the wall has as tabs. One tap from Today and the top of More. */
export const DAILY_GROUP: NavGroup = {
  heading: "Every day",
  items: [
    { href: "/app/lists", label: "Lists", desc: "Groceries, to-dos and any list you make", icon: ClipboardList, find: "grocery groceries shopping todo to-do store" },
    { href: "/app/chores", label: "Chores", desc: "Everyone's chores — kids and grown-ups", icon: ClipboardCheck, find: "jobs tasks rotate turns stars" },
    { href: "/app/meals", label: "Meals", desc: "The week's menu and your recipes", icon: UtensilsCrossed, find: "dinner breakfast lunch recipe recipes menu food cook" },
    { href: "/app/photos", label: "Photos", desc: "Photos for the wall and its frame", icon: Images, find: "pictures frame album upload" },
  ],
};

/** PLAN — the planning tools around the Calendar: the two-week agenda (events, reminders,
 *  dinners), the lists, medicine and routines. They lead the More hub. */
export const PLAN_GROUP: NavGroup = {
  heading: "Plan the days",
  items: [
    { href: "/app/plan", label: "Agenda", desc: "The next two weeks, day by day", icon: CalendarClock, find: "reminder reminders event events to do upcoming" },
    { href: "/app/calendars", label: "Calendars", desc: "Google, iCloud, Outlook and school", icon: CalendarPlus, find: "sync connect link ics subscribe apple" },
    { href: "/app/routines", label: "All routines", desc: "Every kid's routines in one place", icon: ListChecks, find: "morning bedtime steps routine" },
    { href: "/app/schedule", label: "Routine times", desc: "When each routine shows", icon: CalendarRange, find: "schedule when time window weekdays" },
    { href: "/app/medication", label: "Medicine", desc: "Doses, times and a dose log", icon: Pill, find: "medication meds dose pills vitamins" },
    { href: "/app/pantry", label: "Pantry", desc: "On-hand ingredients for AI meals", icon: Carrot },
  ],
};

/** FAMILY — how the household runs; the wall-facing configuration + grown-ups. */
export const FAMILY_GROUP: NavGroup = {
  heading: "Your family",
  items: [
    { href: "/app/store", label: "Rewards", desc: "What kids spend their stars on", icon: Gift, find: "stars store prizes goal grounded time off" },
    { href: "/app/behavior", label: "Behavior", desc: "Slips, what they bring, and each kid's day", icon: Gauge, find: "slips slip discipline consequence consequences punishment grounded bin score grade percent plan make-up job" },
    { href: "/app/rules", label: "House rules", desc: "Rules, and the list of slips", icon: ScrollText, find: "agreement slips slip list levels" },
    { href: "/app/calm", label: "Calm tools", desc: "Breathing, feelings, stories", icon: Wind, find: "breathe calm corner feelings anchor" },
    { href: "/app/messages", label: "Message board", desc: "Notes pinned to the wall", icon: StickyNote, find: "note notes pin message" },
  ],
};

/** LOOK BACK — reflection + the ledger. */
export const INSIGHTS_GROUP: NavGroup = {
  heading: "Look back",
  items: [
    { href: "/app/history", label: "Activity", desc: "Everything that happened", icon: History, find: "history log ledger stars earned spent" },
    { href: "/app/insights", label: "Patterns", desc: "Gentle trends over the weeks", icon: BarChart3, find: "insights trends report week" },
  ],
};

/** ASSISTANT — the copilot + your inbox. */
export const ASSISTANT_GROUP: NavGroup = {
  heading: "Help",
  items: [
    { href: "/app/help", label: "Guides", desc: "How to do anything, step by step", icon: BookOpen, find: "help how to tutorial instructions faq guide questions support" },
    { href: "/app/ask", label: "Ask Harbor", desc: "Talk or type — grounded help & drafts", icon: MessageCircleHeart },
    { href: "/app/notifications", label: "Notifications", desc: "Things Harbor flagged for you", icon: Bell, find: "alerts inbox bell" },
    { href: "/app?setup=1", label: "Getting started", desc: "Your setup checklist", icon: Compass, find: "setup checklist start" },
    { href: "/app/whats-new", label: "What's new", desc: "What changed in Harbor lately", icon: Sparkles, find: "new update release changes changelog version" },
  ],
};

/** ACCOUNT — system + hardware + money. */
export const ACCOUNT_GROUP: NavGroup = {
  heading: "Setup",
  items: [
    { href: "/app/devices", label: "Screens", desc: "The wall and bedroom screens", icon: Tablet, find: "tablet wall lantern bedside pair device update refresh code" },
    { href: "/app/settings", label: "Settings", desc: "PIN, time zone, alerts", icon: Settings, find: "pin time zone theme dark light family name grown-ups invite notifications sleep quiet hours weather" },
    { href: "/app/billing", label: "Harbor Plus", desc: "Extras for your family", icon: CreditCard, find: "subscription billing plan pay" },
  ],
};

const withoutHidden = (g: NavGroup): NavGroup => ({ ...g, items: live(g.items) });

/** The Plan hub page renders this. */
export const PLAN_GROUPS: NavGroup[] = [PLAN_GROUP].map(withoutHidden);
/** The everyday tools, as tiles (Today's shortcuts, the top of More). */
export const DAILY_TOOLS: NavItem[] = live(DAILY_GROUP.items);
/** The More hub page renders these (the everyday tools first, as tiles). */
// (The old "Command" remote now lives on Today, so it's no longer a separate destination.)
export const MORE_GROUPS: NavGroup[] = [DAILY_GROUP, PLAN_GROUP, FAMILY_GROUP, INSIGHTS_GROUP, ASSISTANT_GROUP, ACCOUNT_GROUP].map(withoutHidden);

/** All routes that light up the "Calendar" / "More" primary tabs. */
export const PLAN_ROUTES = ["/app/calendar"];
export const MORE_ROUTES = ["/app/more", ...MORE_GROUPS.flatMap((g) => g.items.map((i) => i.href))];
/** The Family tab: every kid's page and the grown-ups. */
export const FAMILY_ROUTES = ["/app/children", "/app/family"];

export type PrimaryTab = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** exact match (Today only) vs. any of these prefixes. */
  exact?: boolean;
  match?: string[];
  /** show the unread badge on this tab (Notifications lives under More). */
  badge?: boolean;
};

/** The four primary destinations — identical on mobile and desktop. */
export const PRIMARY_TABS: PrimaryTab[] = [
  { href: "/app", label: "Today", icon: Home, exact: true },
  { href: "/app/calendar", label: "Calendar", icon: CalendarDays, match: PLAN_ROUTES },
  { href: "/app/children", label: "Family", icon: Users, match: FAMILY_ROUTES },
  { href: "/app/more", label: "More", icon: LayoutGrid, match: MORE_ROUTES, badge: true },
];
