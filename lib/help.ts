import type { LucideIcon } from "lucide-react";
import {
  Archive,
  Palette,
  Gauge,
  Layers,
  SlidersHorizontal,
  Undo2,
  Backpack,
  BedDouble,
  Bell,
  BellRing,
  CalendarDays,
  CalendarPlus,
  CheckCheck,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Compass,
  Focus,
  Gift,
  Globe,
  GraduationCap,
  Hand,
  HeartHandshake,
  Home,
  Hourglass,
  Images,
  KeyRound,
  ListChecks,
  Lock,
  MessageSquare,
  Moon,
  MoonStar,
  RefreshCw,
  Sparkles,
  Sprout,
  Star,
  Sailboat,
  Tablet,
  Ticket,
  UserPlus,
  Users,
  UtensilsCrossed,
  Volume2,
  Waves,
  Wind,
} from "lucide-react";

// The phone's how-to guide (/app/help, and More's search). One short answer per thing a family
// does: two to four steps in the app's own words, and a button that goes there.
//
// Rules for writing one:
//   • the steps name the REAL buttons, wrapped in *stars* (they print in bold) — if a label
//     changes in the app, change it here (scripts/check-help.mjs checks the ones it can);
//   • plain and exact, one action per step, no "simply" or "just";
//   • `note` is the one more thing worth knowing, never a repeat of a step.
// This file carries icon components, so only client components may import it (a server page
// can't hand it across).

export type HelpGroup = "start" | "daily" | "kids" | "grownups" | "wall" | "plan" | "account";

export type HelpTopic = {
  id: string;
  title: string;
  group: HelpGroup;
  icon: LucideIcon;
  /** Other words someone might type for this. */
  find?: string;
  steps: string[];
  note?: string;
  go?: { href: string; label: string };
};

export const HELP_GROUPS: { key: HelpGroup; heading: string }[] = [
  { key: "start", heading: "Getting started" },
  { key: "daily", heading: "Every day" },
  { key: "kids", heading: "Kids" },
  { key: "grownups", heading: "Grown-ups and grandparents" },
  { key: "wall", heading: "The wall" },
  { key: "plan", heading: "Calendar, lists, meals and photos" },
  { key: "account", heading: "This phone" },
];

export const HELP_TOPICS: HelpTopic[] = [
  // ── Getting started ────────────────────────────────────────────────────────
  {
    id: "wall",
    title: "Connect a tablet as your wall",
    group: "start",
    icon: Tablet,
    find: "pair screen ipad code kiosk install set up setup",
    steps: [
      "Tap *More*, then *Screens*, then *Add a screen*, and pick *Family wall*.",
      "On the tablet, open the address your phone shows. It ends in /kiosk.",
      "Type the code from your phone on the tablet. It connects the moment the code is typed.",
    ],
    note: "The wall then asks for a grown-up PIN and offers a short look around.",
    go: { href: "/app/devices?add=1", label: "Add a screen" },
  },
  {
    id: "tablet",
    title: "Keep the tablet awake and on Harbor",
    group: "start",
    icon: Lock,
    find: "ipad auto-lock sleep dark screen guided access home screen kiosk lock awake",
    steps: [
      "On an iPad, open the wall in Safari, tap the Share button, then *Add to Home Screen*. Open Harbor from that icon so it fills the screen.",
      "In the iPad's own Settings, open *Display & Brightness*, then *Auto-Lock*, and choose *Never*. A web page can't wake a tablet that has locked itself.",
      "To keep little hands inside Harbor, switch on *Guided Access* in the iPad's Settings under *Accessibility*, then triple-click the top button while Harbor is open.",
    ],
    note: "Leave the tablet plugged in. Harbor rests and dims by itself.",
  },
  {
    id: "family",
    title: "Add a child or a grown-up",
    group: "start",
    icon: UserPlus,
    find: "kid person member new baby add family",
    steps: [
      "For a child, tap *+*, then *Child*. Give them a name, a color and a face.",
      "For a grown-up, tap *Family*, then *Manage* beside Grown-ups, then *Add*.",
    ],
    note: "Everyone you add gets their own color on the wall, the calendar and the chore board.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "routine",
    title: "Make a routine",
    group: "start",
    icon: ListChecks,
    find: "morning bedtime after school steps checklist ready-made",
    steps: [
      "Tap *Family*, pick who it's for, then *Routines*, then *Add a routine*.",
      "Start from a *Ready-made* one, copy a sibling's, or *Start from scratch*.",
      "Open the routine to change its steps. Each step can have a picture, stars and a tip.",
    ],
    note: "Short is better. Five steps a kid finishes beat twelve they don't.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "routine-times",
    title: "Set when a routine opens and closes",
    group: "start",
    icon: Clock,
    find: "schedule time hours window days weekdays weekend start end",
    steps: [
      "Tap *Family*, pick the kid, then *Routines*, and open the routine.",
      "Under *When*, set *Opens* and *Closes*. Under *Days*, pick the days it runs.",
    ],
    note: "While a routine's time is open, the wall's Today shows each kid's next step, and it rings softly when the time starts and when it's nearly up. *More*, then *Routine times* shows every routine's hours on one page.",
    go: { href: "/app/schedule", label: "Open Routine times" },
  },

  // ── Every day ──────────────────────────────────────────────────────────────
  {
    id: "stars",
    title: "Give or take away stars",
    group: "daily",
    icon: Star,
    find: "points reward praise bonus remove undo",
    steps: [
      "On *Today*, tap the kid's row.",
      "Tap *+1*, *+2* or *+5*. Their wall says so right away, and the message at the bottom of your phone has *Undo*.",
      "For another amount, a reason, or to take stars away, tap *More*.",
    ],
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "asks",
    title: "Answer what a kid asks for",
    group: "daily",
    icon: Hand,
    find: "request approve deny screen time needs you ask",
    steps: [
      "A kid taps *Ask* on their own screen. It shows on your *Today* under *Needs you*, and your phone gets a notification.",
      "Tap *Approve* or *Not now*. The wall tells them.",
    ],
    note: "A kid can have one of each kind of ask waiting, three at most, so the button can't be mashed.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "note",
    title: "Send a message to the wall",
    group: "daily",
    icon: MessageSquare,
    find: "note pin board pop tell remind",
    steps: [
      "Tap *+*, then *Message*.",
      "Choose *Pop up now* to show it on the wall right away, or *Pin to the board* to leave it on the wall's Today.",
    ],
    note: "A message that pops up wakes a resting wall.",
  },
  {
    id: "mode",
    title: "Switch the house to Homework, Quiet, Bedtime or Screen-free",
    group: "daily",
    icon: Home,
    find: "house mode focus quiet time no games screen free",
    steps: [
      "On *Today*, tap the first chip under the greeting. It says *Normal day* until a mode is on.",
      "Pick a mode. *Homework*, *Bedtime* and *Screen-free* rest the games and the store. *Bedtime* rests rewards too.",
      "The options let you set how long it lasts and leave someone out.",
    ],
    note: "Every screen names the mode, so nobody has to ask why the store is resting.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "dayoff",
    title: "Tell Harbor there's no school",
    group: "daily",
    icon: Backpack,
    find: "day off holiday break snow day sick home vacation weekend",
    steps: [
      "On *Today*, tap the *Days off* chip.",
      "Switch on *No school today*, or add a break with its first and last day.",
      "For one kid home sick, pick them under *Who's off?*",
    ],
    note: "School-day routines rest on a day off and weekend routines run instead. Grown-ups' routines don't change.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "calm",
    title: "Help a kid calm down",
    group: "daily",
    icon: Wind,
    find: "breathe meltdown break corner anchor upset feelings",
    steps: [
      "On *Today*, tap the kid's row, then *Calm*. Their wall starts a slow breath with them.",
      "For a timed break, open the kid's page and tap *Break*, then pick 2, 5 or 10 minutes.",
    ],
    note: "A kid can start one too: *I need a break* is always on their own screen.",
    go: { href: "/app", label: "Open Today" },
  },

  // ── Kids ───────────────────────────────────────────────────────────────────
  {
    id: "ground",
    title: "Ground a kid, and set when it ends",
    group: "kids",
    icon: Sprout,
    find: "grounded grounding consequence until end time punish",
    steps: [
      "On *Today*, tap the kid's row and switch on *Ground*.",
      "Under *Until*, choose *I switch it off*, or *A set time* with a day and a time.",
      "To end it early, switch *Ground* off. That's one tap.",
    ],
    note: "Their rewards and fun steps pause. Their screen shows how long is left, in words, never a countdown.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "timeoff",
    title: "Let a grounded kid earn time off with stars",
    group: "kids",
    icon: Hourglass,
    find: "grounded trade stars hour earn back shorten",
    steps: [
      "Tap *More*, then *Rewards*, then *Time off for stars*.",
      "Switch on *Let a grounded kid trade stars for time off*.",
      "Set what it *Costs* and what it *Takes off*: minutes, or a share of what's left.",
    ],
    note: "At most half of a grounding can be earned back, and it only shows when the grounding has an end time.",
    go: { href: "/app/store", label: "Open Rewards" },
  },
  {
    id: "grounded-bedtime",
    title: "Set an earlier bedtime while grounded",
    group: "kids",
    icon: Moon,
    find: "grounded bed early bedtime",
    steps: [
      "Tap *Family*, pick the kid, then *About*.",
      "Set their *Bedtime*, then *Bedtime when grounded*.",
    ],
    note: "While they're grounded, their bedtime routine opens and ends that much sooner. Nothing else moves.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "reward",
    title: "Add a reward kids can buy with stars",
    group: "kids",
    icon: Gift,
    find: "store prize spend stars goal family goal",
    steps: [
      "Tap *More*, then *Rewards*, then *Add*.",
      "Give it a name, a picture and what it costs.",
      "With *A grown-up OKs each reward* on, the wall asks for your PIN before stars are spent, so nobody spends a sibling's.",
    ],
    note: "A *Family goal* is a reward everyone's stars fill together. Under the price, Harbor says how long it takes each kid to earn at their own pace, and *Quick*, *Small*, *Medium*, *Big* and *Long haul* set a price for you.",
    go: { href: "/app/store", label: "Open Rewards" },
  },
  {
    id: "ranks",
    title: "Ranks: what they are, and what a rank brings",
    group: "kids",
    icon: Compass,
    find: "rank ranks level levels xp miles sea miles voyage progress deckhand sailor navigator captain keeper motivation week goal full week perk privilege",
    steps: [
      "Every step a kid finishes is a sea mile, a chore is two, and a star you give for something done right is three. Miles add up to a rank, from Deckhand to Keeper of the Light. Stars get spent; miles don't, and nothing takes them away.",
      "Each kid's rank is on their spot on the wall's Today, with how far the next one is. On their own screen, a tap on their rank opens their voyage.",
      "To choose what a rank brings in your house, tap *More*, then *Rewards*, then *Ranks*, and open *What a rank brings*.",
      "*A goal for the week* counts good days from Monday to Sunday and gives stars when it's made. It has rest days in it on purpose.",
    ],
    note: "Nobody is ranked against a brother or sister: a rank is only how far that kid has come. Your phone is told when someone makes a new rank, because your word about it is worth more than the wall's. To leave ranks off the wall, switch off *Show ranks on the wall*.",
    go: { href: "/app/store", label: "Open Rewards" },
  },
  {
    id: "chore",
    title: "Add a chore",
    group: "kids",
    icon: ClipboardCheck,
    find: "job task rotate turns anyone weekly stars",
    steps: [
      "Tap *+*, then *Chore*.",
      "Pick who it's for. Under *How?* choose *Each of them*, *Take turns weekly* or *Whoever gets to it*.",
      "Under *When?* pick its days, and set its *Stars*.",
    ],
    note: "Grown-ups can have chores too. Kids earn the stars; grown-ups don't. On the wall, a kid ticks a chore on their own spot on Today or on the Chores tab.",
    go: { href: "/app/chores", label: "Open Chores" },
  },
  {
    id: "adhd",
    title: "Set the wall up for a kid with ADHD",
    group: "kids",
    icon: Focus,
    find: "adhd add attention focus hyper hyperactive forgets forgetful distracted distraction fidget wiggle memory drifts",
    steps: [
      "Tap *Family*, pick the kid, then *About*.",
      "Switch on *ADHD support*. Their screen now shows one step at a time and says it aloud.",
      "*Time ring and bell* times each step and rings when its time runs out. Switch it off for a kid a clock makes anxious.",
      "*Switch it on for every kid* does it for the whole family at once.",
    ],
    note: "The wall never shows the word. It helps while it's on the wall: Harbor is an organizer, not a treatment.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "adhd-steps",
    title: "Write steps a kid with ADHD can finish",
    group: "kids",
    icon: ListChecks,
    find: "adhd short steps parts chunk break down small timer minutes ring bell fun last exercise",
    steps: [
      "Tap *Family*, pick the kid, then *Routines*. Open the routine and tap a step.",
      "One small job per step. For a big one, choose *Has parts* and list the parts.",
      "Under *More options*, put the time in *Tip under the step*, like \"Two minutes\". Its ring runs that long.",
      "End the routine on something they like, and switch on *Fun step* for it.",
    ],
    note: "Before homework or a long sit, 10 to 20 minutes of active play helps focus a little. Shorter bursts weren't found to, so the move break is for wiggles, not for focus.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "slips",
    title: "Log a slip when a rule is broken or something is forgotten",
    group: "kids",
    icon: Ticket,
    find: "slip slips behavior behaviour rule broken forgot forgets mess plate clothes floor trouble discipline consequence record log track misbehave misbehaving",
    steps: [
      "On *Today*, tap the kid, then *Slip*.",
      "Tap *Slip* beside what happened. It shows on their own screen, with what makes it right.",
      "They fix it and press and hold *I made it right* on the wall. You can mark it yourself with *Made right*, or send it back with *Not yet*.",
      "The star beside every slip is for the other half: tap it when you catch them doing it right.",
    ],
    note: "By itself a slip is a record: nothing is taken. What it brings is your family's plan, under *What a slip brings* in Behavior. A slip shows only on that kid's own screen, and one nobody fixed drops off after three days.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "behavior",
    title: "Decide what a slip brings (your family's plan)",
    group: "kids",
    icon: SlidersHorizontal,
    find: "behavior behaviour plan consequence consequences punishment discipline stars cost lose take away make-up job bin grounded automatic steady firm notes strict rules broken serious",
    steps: [
      "Tap *More*, then *Behavior*.",
      "Under *What a slip brings*, tap *Choose a plan*. *Notes only* keeps a slip a record. *Steady* takes a few stars for a broken rule and reminds you of the next step. *Firm* does the next step by itself.",
      "*Change the details* sets every part: what each kind of slip costs, the most in a day, what the third or fourth slip of a day brings, and the make-up jobs.",
      "Tap *Save the plan*. From then on Harbor does the same thing every time, whoever logs the slip, on a phone or at the wall.",
    ],
    note: "Every kid sees the plan on their own screen before anything happens. Nothing is taken below zero or from a kid who hasn't been earning, everything is over by the next morning, and *Take back* undoes any of it. What makes a consequence work is that it's the same every time and comes at once; bigger and longer are not shown to work better.",
    go: { href: "/app/behavior", label: "Open Behavior" },
  },
  {
    id: "behavior-step",
    title: "Give a step by hand, or take one back",
    group: "kids",
    icon: Undo2,
    find: "take back undo consequence stars return give step make-up job bin grounded calm-down by hand mistake wrong kid too much",
    steps: [
      "Tap *Family*, pick the kid, then *Slips*.",
      "Tap *Steps* under a slip.",
      "*Take back* returns the stars, removes the job, brings the thing out of the bin or ends the grounding.",
      "Under *Give a step*, tap *Make-up job*, *The bin*, *Grounded* or *Calm-down* to give one yourself.",
    ],
    note: "The same limits hold as when the plan does it: one make-up job a day, one clock in the bin, and nothing past the next morning. Removing a slip takes back everything it set off.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "slips-levels",
    title: "Small, a rule, or serious: how big a slip is",
    group: "kids",
    icon: Layers,
    find: "level levels small rule serious big how bad hit hurt lie lying broke stole list of slips harbor's list areas picking up listening kindness screens honesty safety",
    steps: [
      "Tap *More*, then *House rules*.",
      "Under *Slips*, tap one and set *How big*: *Small* for something forgotten or left undone, *A rule* for a house rule broken, *Serious* for hurting someone, breaking something on purpose or not telling the truth.",
      "*From Harbor's list* has more to pick from, by area: picking up, routines, listening, kindness, screens, honesty and safety.",
    ],
    note: "Each level has its color, on the wall and on your phone: yellow for small, orange for a rule, red for serious, and green once it's made right. A small slip costs nothing when it's logged: making it right is the consequence.",
    go: { href: "/app/rules", label: "Open House rules" },
  },
  {
    id: "school-colors",
    title: "Give each day a color (a school chart, or your own)",
    group: "kids",
    icon: Palette,
    find: "school color chart clip chart green yellow red blue purple pink orange behavior chart teacher folder daily report came home week dots kindergarten",
    steps: [
      "Tap *Family*, pick the kid, then *Slips*. Switch on *Keep a color chart*.",
      "Tap *The colors on the chart*. Switch on the colors their school uses, name each the way the school does, then tap *Save the chart*.",
      "Each day: on *Today*, tap the kid, then tap the color under *Color today*. Tap it again to clear it.",
      "To fix another day, tap it under *This week* or *Last week* on their Slips page.",
    ],
    note: "Once one kid has a chart, every kid has one, so the whole family reads the same way: switch it off for a kid who doesn't need it. Each kid's week is five dots under their name on the wall's Today, and on their own screen. The number beside a color is the stars it gives at home. A color only ever gives: nothing is taken for a hard day.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "slips-write",
    title: "A slip that isn't on the list",
    group: "kids",
    icon: Sparkles,
    find: "slip something else other write own words ai helper coach claude describe what happened shower wasted advice why",
    steps: [
      "Open the kid's *Slip* sheet and go to *Something else*.",
      "Say what happened in your own words, then tap *Write it up*. Harbor's helper suggests the words for their screen, what makes it right, and what to set up so it goes better next time.",
      "Change anything you like, then tap *Log this slip*.",
      "*Keep it on my list* makes it one tap next time.",
    ],
    note: "The helper only suggests: nothing is logged or changed until you tap. It's a guess to try, not a diagnosis or medical advice. Without it, *Write it myself* gives two short boxes.",
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "slips-good-day",
    title: "The day's score, and stars for a good day",
    group: "kids",
    icon: Gauge,
    find: "score grade percent percentage ring day effort good day great day line stars reward daily evening bedtime positive praise number hide",
    steps: [
      "Tap *More*, then *Behavior*. Switch on *Score each kid's day*.",
      "Set *Stars for a good day* and *Stars for a great day*. They're given the same evening, half an hour before each kid's bedtime.",
      "Each kid has their own line. Tap *Family*, pick the kid, then *Slips*, and set *Good-day line*, or leave it to Harbor.",
      "*Kids see the number* off keeps the ring and what the day is called, without a percentage.",
    ],
    note: "The score is earned, never taken away: 60% is the steps and chores that came due and got done, 40% is each part of the day that went by without a slip. A day under the line earns nothing and costs nothing. Harbor sets the line a little under a kid's own usual day, so it's met on most days.",
    go: { href: "/app/behavior", label: "Open Behavior" },
  },
  {
    id: "bin",
    title: "Take something away for a while (the bin)",
    group: "kids",
    icon: Archive,
    find: "bin take away took tablet phone console tv bike privilege lose loses confiscate give back return earn back consequence",
    steps: [
      "Tap *Family*, pick the kid, then *Slips*. Tap *Put something in*.",
      "Pick what goes in. *Add a thing* puts their tablet, bike or anything else on the list.",
      "Pick when it comes back. *Sooner, once everything is made right* lets them earn it back early.",
      "*Give back* returns it any time.",
    ],
    note: "It always has an exact time, three days at the most, and their screen shows it. One clock at a time, and never something they need: food, sleep, school things, a comfort item or medicine. Your family's plan can put the first thing on a kid's list in by itself, until the next morning (three hours for a kid under 8).",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "slips-cue",
    title: "When the same slip keeps happening",
    group: "kids",
    icon: ListChecks,
    find: "slip keeps happening again repeat forgets forgetting reminder cue routine step timer every day same thing habit",
    steps: [
      "Tap *Family*, pick the kid, then *Slips*.",
      "Under *Keeps slipping*, tap *Make it a routine step*.",
      "Pick the routine, check the words, add a timer if it helps, then tap *Add the step*.",
    ],
    note: "A kid who forgets does better with a reminder where it happens than with another slip. *Working on*, on the same page, shows up to four reminders on their screen.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "slips-share",
    title: "Share a kid's slips with a teacher or a doctor",
    group: "kids",
    icon: ClipboardList,
    find: "share notes summary report teacher doctor therapist pediatrician counselor record two weeks patterns export copy",
    steps: [
      "Tap *Family*, pick the kid, then *Slips*.",
      "Scroll to *Two weeks* and tap *Share the notes*.",
    ],
    note: "It's plain text: how many, which ones, what time of day, how many were made right. They are your family's own notes, not a measurement or a diagnosis.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "today-board",
    title: "What the wall's Today shows, and the boats",
    group: "wall",
    icon: Sailboat,
    find: "today board home screen kids cards spot chores tick check boats race lane tide lighthouse streak days in a row competitive compete everyone schedule right now",
    steps: [
      "Every kid has their own spot on the wall's *Today*, always in the same place and the same width. They tick their chores right on it: nobody has to open their own screen first. A tap on their name still opens it.",
      "While a routine's time is open, the kids in it get the big card with one step and one button. The others keep their spot beside them. *Schedule* shows the day, *Right now* goes back.",
      "The boats along the top are the kids' own. To leave them out, tap *Settings* on the wall, type your PIN, and set *Boats on Today* to *Off*.",
    ],
    note: "Nobody is ranked. A boat is as far along as that kid's own list, so a short list and a long one sail the same water; boats that are level sit together; and the light comes on when everyone is in. The water is the time that's left. A chore ticked by mistake can be taken back for a few seconds: tap it again. The small flame beside a kid's stars is how many days in a row they've finished a routine; the bar beside a picture is how close they are to the reward they're saving for.",
  },
  {
    id: "slips-wall",
    title: "Log a slip at the wall",
    group: "wall",
    icon: Ticket,
    find: "slip wall kitchen tablet log pin grown-up settings add",
    steps: [
      "On the wall, tap the lock and enter your PIN.",
      "Tap *Log a slip*, pick the kid, then tap what happened.",
    ],
    note: "A slip logged at the wall brings the same as one from a phone, and your phone says what Harbor did. Slips stay on each kid's own screen. To also show how many each kid has to make right, and their score, on the wall's Today, switch on *Show on the wall's Today* under House rules.",
    go: { href: "/app/rules", label: "Open House rules" },
  },
  {
    id: "pin-ask",
    title: "See what a PIN is for",
    group: "wall",
    icon: KeyRound,
    find: "pin why what for reason asking kids ask reward approve ok waiting",
    steps: [
      "When the wall asks for a PIN, it says who is asking, for what, and what it costs.",
      "If nobody comes, the ask waits at the top of the wall for half an hour. Tap *Enter PIN* on it.",
    ],
    note: "The wall holds the PIN pad for five minutes while a kid goes to find a grown-up.",
  },
  {
    id: "fun",
    title: "Mark a step as fun",
    group: "kids",
    icon: Sparkles,
    find: "free time story play paused grounded fun step",
    steps: [
      "Tap *Family*, pick the kid, then *Routines*. Open the routine and tap the step.",
      "Switch on *Fun step*.",
    ],
    note: "Fun steps, like free time, are paused while a kid is grounded. They show locked and never hold the routine open.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "first",
    title: "Keep Learn closed until routines are done",
    group: "kids",
    icon: CheckCheck,
    find: "learn games first routines before play lock",
    steps: [
      "Tap *Family*, pick the kid, then *About*.",
      "Under *On the wall*, *Routines come first* is on to begin with. Switch it off to let them into Learn any time.",
    ],
    note: "It only waits while a routine has its time open and steps left.",
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "learn",
    title: "See what a kid is learning, and give them a mission",
    group: "kids",
    icon: GraduationCap,
    find: "lessons reading math coding music subjects grade mission homework progress week practice",
    steps: [
      "Tap *Family*, pick the kid, then *Learn*. *The last 7 days* is how their week went. Tap a day to see what they did.",
      "Under *Worth practicing*, *Send* puts what's been slipping first on their wall.",
      "Under *Missions*, *Assign* a level you pick yourself. It waits at the top of their Learn screen.",
      "Tap the row with their grade to change the *Grade level*, the *Subjects* or the *Daily goal*.",
    ],
    go: { href: "/app/children", label: "Open Family" },
  },
  {
    id: "aloud",
    title: "Have steps read aloud",
    group: "kids",
    icon: Volume2,
    find: "voice read speak sound non-reader little kid quiet",
    steps: [
      "Tap *Family*, pick the kid, then *About*.",
      "Switch on *Read steps aloud*. *Happy sounds* and *Less motion* are there too.",
    ],
    note: "Good for a kid who isn't reading yet. Every step also has a picture.",
    go: { href: "/app/children", label: "Open Family" },
  },

  // ── Grown-ups and grandparents ─────────────────────────────────────────────
  {
    id: "grandparent",
    title: "Set Harbor up for a grandparent",
    group: "grownups",
    icon: HeartHandshake,
    find: "grandma grandpa senior memory pills larger simple elder caregiver",
    steps: [
      "Tap *Family*, then *Manage* beside Grown-ups, then *Add*. Under *Who are they?* pick Grandparent.",
      "Switch on *Larger, simpler screen* for bigger words and one thing at a time.",
      "Add their routine, such as morning pills and breakfast, with a *Time of day*.",
    ],
    note: "Their page on the wall leads with the one next thing, and everything finished shows the time it was done.",
    go: { href: "/app/family", label: "Open Grown-ups" },
  },
  {
    id: "late",
    title: "Get told when their routine runs late",
    group: "grownups",
    icon: BellRing,
    find: "late alert push notify missed overdue caregiver",
    steps: [
      "Give their routine a *Time of day*, so Harbor knows when it's due.",
      "Tap *Family*, then *Manage*, open the person, and switch on *Tell us when a routine runs late*.",
    ],
    note: "You get one notification per routine per day, and a second one when it's done. It also shows on *Today* under *Needs you*.",
    go: { href: "/app/family", label: "Open Grown-ups" },
  },
  {
    id: "markfor",
    title: "Check something off for them from your phone",
    group: "grownups",
    icon: CheckCheck,
    find: "mark done for grandma check tick remote",
    steps: [
      "On *Today*, tap their row under *Grown-ups*.",
      "Tap a step to mark it, or tap it again to take it back. The wall changes with it.",
    ],
    go: { href: "/app", label: "Open Today" },
  },
  {
    id: "hold",
    title: "Stop little hands ticking a grown-up's steps",
    group: "grownups",
    icon: Hand,
    find: "press hold kids tick grandma steps",
    steps: [
      "Tap *Family*, then *Manage*, and open the person.",
      "Switch on *Press and hold to check off*. On the wall their steps then take a hold, not a tap.",
    ],
    go: { href: "/app/family", label: "Open Grown-ups" },
  },
  {
    id: "invite",
    title: "Invite another grown-up to the app",
    group: "grownups",
    icon: Users,
    find: "co-parent partner spouse share login account email",
    steps: [
      "Tap *Family*, then *Manage* beside Grown-ups.",
      "Under *Who has the app*, tap *Invite* and type their email. They get a message to make their own sign-in.",
    ],
    note: "Everyone signs in with their own email and sees the same family.",
    go: { href: "/app/family", label: "Open Grown-ups" },
  },

  // ── The wall ───────────────────────────────────────────────────────────────
  {
    id: "pin",
    title: "Set or change the wall PIN",
    group: "wall",
    icon: KeyRound,
    find: "pin code password lock settings forgot",
    steps: [
      "Tap *More*, then *Settings*, then *Wall PIN*.",
      "Type the new PIN twice. The wall picks it up within a moment.",
    ],
    note: "Forgot it? Set a new one here. You don't need the old one.",
    go: { href: "/app/settings?open=pin", label: "Open Wall PIN" },
  },
  {
    id: "rest",
    title: "Choose when the wall rests, dims and changes its look",
    group: "wall",
    icon: MoonStar,
    find: "sleep night dark bright day screensaver photo frame quiet hours dim rest",
    steps: [
      "Tap *More*, then *Settings*, then *When nobody's using it*.",
      "*Rest after a while* shows your photos or the harbor. *Dim at night* shows a soft clock between the hours you pick.",
      "*Look* sets when the wall is bright and when it goes dark.",
    ],
    note: "A touch wakes it. The *Sleep* button on the wall dims it right now.",
    go: { href: "/app/settings", label: "Open Settings" },
  },
  {
    id: "update",
    title: "Get the newest version on a wall",
    group: "wall",
    icon: RefreshCw,
    find: "update refresh version new release stale reload",
    steps: [
      "You don't have to do anything. A wall checks for a new version every ten minutes and loads it while it's resting.",
      "To load it now, tap *More*, then *Screens*, open the screen and tap *Update now*.",
    ],
    note: "It never reloads in the middle of a routine, a lesson, a timer or a calm-down.",
    go: { href: "/app/devices", label: "Open Screens" },
  },
  {
    id: "around",
    title: "Show someone around the wall",
    group: "wall",
    icon: Compass,
    find: "tour tutorial how the wall works look around guide kids screen intro",
    steps: [
      "On the wall, tap *Settings* at the bottom of the left rail and type your PIN.",
      "Tap *Show me around*, then pick the wall or one kid's screen.",
    ],
    note: "A new wall offers the look around by itself, and a kid new to Harbor is shown their screen the first time they open it.",
  },
  {
    id: "motion",
    title: "Make a wall move less, or switch its bells off",
    group: "wall",
    icon: Waves,
    find: "motion animation still gentle bells sound quiet sensory calm",
    steps: [
      "On the wall, tap *Settings* at the bottom of the left rail and type your PIN.",
      "Under *Movement*, pick *Gentle* (nothing moves by itself) or *Still*. *Routine bells* can be switched off there too.",
    ],
    note: "For one kid only, use *Less motion* on their *About* page.",
  },
  {
    id: "bedroom",
    title: "Add a bedroom screen or a Lantern",
    group: "wall",
    icon: BedDouble,
    find: "second tablet kids room bedside outpost lantern",
    steps: [
      "Tap *More*, then *Screens*, then *Add a screen*.",
      "Pick *Bedroom screen* for a spare tablet with one kid's routines, or *Lantern* for the bedside light, and choose whose it is.",
    ],
    note: "Each screen can rest and dim on its own hours: open it under *Screens*, then *Resting & night*.",
    go: { href: "/app/devices?add=1", label: "Add a screen" },
  },

  // ── Calendar, lists, meals and photos ──────────────────────────────────────
  {
    id: "event",
    title: "Add an event",
    group: "plan",
    icon: CalendarDays,
    find: "calendar appointment practice game repeat weekly birthday",
    steps: [
      "Tap *+*, then *Event*.",
      "Say what and when, and who it's for. Nobody picked means the whole family.",
      "For something that repeats, pick how often.",
    ],
    note: "It's on the wall in about a second, in each person's color.",
    go: { href: "/app/calendar", label: "Open Calendar" },
  },
  {
    id: "calendars",
    title: "Show a Google, iCloud, Outlook or school calendar",
    group: "plan",
    icon: CalendarPlus,
    find: "sync connect google apple icloud outlook ics link subscribe sports school work busy",
    steps: [
      "Tap *More*, then *Calendars*.",
      "For Google, connect the account and pick which calendars to bring in. Changes go both ways.",
      "For iCloud, Outlook, school or a team app, paste its *Calendar link*.",
    ],
    note: "For a work calendar, switch on *Hide event names on the wall* and it shows as Busy.",
    go: { href: "/app/calendars", label: "Open Calendars" },
  },
  {
    id: "lists",
    title: "Make a list, or keep one off the wall",
    group: "plan",
    icon: ClipboardList,
    find: "grocery groceries shopping to-do todo packing new list hide",
    steps: [
      "Tap *Lists* on Today, then *New list* at the end of the list names.",
      "To rename a list or keep it on phones only, open it, tap the settings mark on its name and switch *Show on the wall* off.",
    ],
    note: "Anyone can add to a list at the wall. A long grocery list sorts itself by aisle.",
    go: { href: "/app/lists", label: "Open Lists" },
  },
  {
    id: "meals",
    title: "Plan dinner, and put a recipe on the grocery list",
    group: "plan",
    icon: UtensilsCrossed,
    find: "meal dinner breakfast lunch menu recipe ingredients cook",
    steps: [
      "Tap *Meals* on Today, then *Meal* on a day. Say what's on the menu and who's cooking.",
      "Save a dish under *Recipes* with its ingredients, one per line.",
      "Open the recipe and tap *Add ingredients to Groceries*, on the phone or at the wall. What's already on the list is skipped.",
    ],
    go: { href: "/app/meals", label: "Open Meals" },
  },
  {
    id: "photos",
    title: "Put family photos on the wall",
    group: "plan",
    icon: Images,
    find: "pictures frame album upload favorite slideshow",
    steps: [
      "Tap *Photos* on Today and add as many as you like.",
      "Tap a photo to add a caption, mark it *Favorite*, or keep it off the wall.",
    ],
    note: "Photos stay private to your family. Favorites come first in the frame the wall shows while it rests.",
    go: { href: "/app/photos", label: "Open Photos" },
  },

  // ── This phone ─────────────────────────────────────────────────────────────
  {
    id: "alerts",
    title: "Choose what reaches your phone",
    group: "account",
    icon: Bell,
    find: "notifications push alerts quiet mute bell",
    steps: [
      "Tap *More*, then *Settings*, then *Notifications*.",
      "Switch each kind on or off: what kids ask for, routines running late, reminders and more.",
      "*Good news in one evening summary* holds a new rank, a full week or a lesson done for one push in the evening. Anything that needs you still comes at once.",
    ],
    note: "On an iPhone, add Harbor to your Home Screen first. iPhones only send notifications to an app that's on the Home Screen. Something a kid asked for marks itself read on every phone once anyone answers it.",
    go: { href: "/app/settings", label: "Open Settings" },
  },
  {
    id: "timezone",
    title: "Change the family's time zone",
    group: "account",
    icon: Globe,
    find: "time zone clock wrong hour travel moved daylight",
    steps: [
      "Tap *More*, then *Settings*, then *Time zone*.",
      "Search for a city near you and pick it.",
    ],
    note: "Routines, reminders and the daily reset follow it on every screen.",
    go: { href: "/app/settings", label: "Open Settings" },
  },
];

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** How well a guide answers what was typed (0 = not at all). Words match from their start;
 *  several words must all be there. The title counts most, then its search words, then its text. */
export function helpRank(t: HelpTopic, query: string): number {
  const typed = words(query);
  if (typed.length === 0) return 0;
  const title = words(t.title);
  const find = words(t.find ?? "");
  const body = words([...t.steps, t.note ?? ""].join(" "));
  let score = 0;
  for (const w of typed) {
    if (title.some((x) => x.startsWith(w))) score += 4;
    else if (find.some((x) => x.startsWith(w))) score += 3;
    else if (w.length > 2 && body.some((x) => x.startsWith(w))) score += 1;
    else return 0;
  }
  return score;
}

export function searchHelp(query: string, limit = 50): HelpTopic[] {
  return HELP_TOPICS.map((t) => ({ t, at: helpRank(t, query) }))
    .filter((x) => x.at > 0)
    .sort((a, b) => b.at - a.at)
    .slice(0, limit)
    .map((x) => x.t);
}
