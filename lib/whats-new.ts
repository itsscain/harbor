// What's new — the changes a family would notice, in their words, newest first. The phone shows
// the newest one once on Today (a slim note) and keeps them all under More → What's new.
//
// Write an entry when a release changes what a family SEES or what the wall DOES for them —
// above all when it changes a behavior they didn't ask for (a new guard, a new default), and say
// where to switch it. Not for fixes, polish or anything only we would notice. Plain words, no
// version numbers. `guide` names a how-to in lib/help.ts; `href` goes straight to a screen.

export type NewsItem = {
  title: string;
  body: string;
  /** A how-to in lib/help.ts that shows how it works. */
  guide?: string;
  /** Or the screen where it lives / where it's switched. */
  href?: string;
  hrefLabel?: string;
};

export type Release = {
  /** Stable id (the date it shipped) — the phone remembers the newest one it has shown. */
  id: string;
  /** Printed as it is: "December 14". */
  when: string;
  headline: string;
  items: NewsItem[];
};

export const RELEASES: Release[] = [
  {
    id: "2026-12-16f",
    when: "December 16",
    headline: "Learn has a new look",
    items: [
      {
        title: "Learn is the same deep water as the rest of the wall",
        body: "Learn used to be a bright blue world of its own. Now it's the night sea a kid's day already lives on, and whatever they need to read or tap sits on warm paper, so it's the brightest thing on the screen. Every screen was redone: the home, each subject's voyage, lessons, the finish screen, the aquarium, treasures, the arcade, the shipyard and the studio. Nothing a kid has earned changed.",
      },
      {
        title: "A subject opens on the island they're at",
        body: "Math, Reading and the rest used to be one very long page to scroll. Now a subject is one island on one screen: its levels in order around the land, and their own boat waiting at the next one. After a level it sails on. Every other island is in the strip underneath, the finished ones to play again and the ones ahead to look forward to.",
      },
      {
        title: "A lesson fills the screen",
        body: "On a wall tablet a lesson's cards now grow to fit, instead of sitting small in the middle with empty sea all round. The kid's companion steps aside when the cards need its corner.",
      },
      {
        title: "The finish screen shows everything at once",
        body: "A sticker, a hero card, an egg, a finished island, something new for the Studio: whatever a level brought is one list beside the stars, so nothing is hidden under the buttons.",
      },
      {
        title: "The Studio fits on one screen",
        body: "Drums and notes fill the wall with nothing to scroll while a kid is making something. The play button can run the whole song in order, and a concert is a stage on the water at night.",
      },
      {
        title: "A Learn level is a number",
        body: "A kid's level in Learn now reads \"Learn level 4\". The sailor names (Deckhand, Navigator and the rest) belong to their rank on the wall, so there's one ladder of names, not two. Three trophies that borrowed those names are now Leaving Port, Open Water and Far Horizon.",
      },
      {
        title: "Their Learn page on your phone, at a glance",
        body: "Open Family, pick a kid, then Learn. Their last seven days are a small chart against the daily goal, what's worth practicing has a Send button that puts it first on the wall, and each subject is one row that opens when you tap it. Picking a mission keeps the Send button in reach, however long the list is.",
      },
      {
        title: "Quieter shine",
        body: "A shiny sticker or a holo hero card glints once and rests, instead of sweeping without stopping. With Movement set to gentle or still on a wall, it doesn't move at all.",
      },
    ],
  },
  {
    id: "2026-12-16e",
    when: "December 16",
    headline: "Ranks, and more room for each kid",
    items: [
      {
        title: "Every kid has a rank that only goes up",
        body: "Every step a kid finishes is a sea mile, a chore is two, and a star you give for something done right is three. Miles add up to a rank, from Deckhand to Keeper of the Light. Stars still get spent in the store; miles don't, and nothing takes them away. Each kid's rank is on their spot on the wall with how far the next one is, and the wall says so once when someone makes a new one. Your kids start with the miles they've already earned.",
        guide: "ranks",
      },
      {
        title: "You choose what a rank brings",
        body: "A later bedtime on Fridays, picking the movie, a job they're now trusted with. It's optional. There's also a goal for the week: five good days, Monday to Sunday, with rest days built in. To change either, or to leave ranks off the wall, open Rewards, then Ranks.",
        href: "/app/store",
        hrefLabel: "Open Rewards",
      },
      {
        title: "A price now says how long it takes",
        body: "Rewards shows what each price means in days of that kid's usual stars, on your phone and on the wall's store shelf (\"120 more · about 3 days\"). When you add a reward, Quick, Small, Medium, Big and Long haul set a fair price for you.",
        guide: "reward",
      },
      {
        title: "Three kids get the whole width of Today",
        body: "With three or four kids, each one's spot is now a full column of the wall, the same width as their card during a routine, and the day's schedule sits in a band underneath. A kid whose routine isn't open no longer gets a narrower spot.",
        guide: "today-board",
      },
      {
        title: "Calmer notifications",
        body: "The morning is one message, not two. A push that's no longer news (a kid stuck on a step four hours ago) isn't delivered late. Something a kid asked for marks itself read on every phone once anyone answers. And you can have good news held for one evening summary: Settings, then Notifications.",
        guide: "alerts",
      },
    ],
  },
  {
    id: "2026-12-16d",
    when: "December 16",
    headline: "Today is the kids' board",
    items: [
      {
        title: "Every kid has their own spot on Today",
        body: "The wall's Today now gives each kid a spot that's theirs all day, always in the same place: their chores to tick right there (and ones anyone can take), how far along they are, their stars, how many days in a row, their week of colors, what's next for them and what they're saving for. Nobody has to open their own screen first. The day's schedule sits beside them.",
        guide: "today-board",
      },
      {
        title: "Everyone keeps their place while a routine is open",
        body: "The kids in a routine get the big card with one step and one button. A kid whose routine isn't open keeps their spot beside them, and a kid who has finished sees the chores that are still theirs on their card.",
      },
      {
        title: "The kids' own boats, on Today",
        body: "Each kid's boat sits at their spot, and while a routine is open the boats sail along the top toward the lighthouse. The water is the time that's left. Nobody is ranked: a boat is as far along as that kid's own list, and the light comes on when everyone is in. To leave the boats out, open Settings on the wall and switch Boats on Today off.",
        guide: "today-board",
      },
    ],
  },
  {
    id: "2026-12-16c",
    when: "December 16",
    headline: "Every kid on Today, with their week",
    items: [
      {
        title: "Every kid is always on Today",
        body: "While a routine's time is open, the wall's Today showed only the kids in it, so a kid whose bedtime routine had ended dropped off the screen. Now those kids stay, as a short row under the cards: their day so far, their stars and their week of colors.",
      },
      {
        title: "A week of colors under every kid",
        body: "Once one kid has a color chart, every kid has one by default, and each kid's week shows under their name on the wall's Today. Switch it off for a kid who doesn't need it on their Slips page.",
        guide: "school-colors",
      },
    ],
  },
  {
    id: "2026-12-16b",
    when: "December 16",
    headline: "Colors for slips and school",
    items: [
      {
        title: "Slips have colors",
        body: "A slip now wears its level's color, on the wall and on your phone: yellow for a small one, orange for a broken rule, red for a serious one. Made right, it turns green. The level is always written beside the color.",
        guide: "slips-levels",
      },
      {
        title: "A school color chart",
        body: "If a kid's school sends a color home each day, or you'd like to give each day a color yourself, switch on a chart for them (Family, the kid, Slips). On Today it's one tap to record the day's color. They see their week as five dots on their own screen and under their name on the wall's Today. A color can give stars at home, and a hard color takes nothing.",
        guide: "school-colors",
      },
    ],
  },
  {
    id: "2026-12-16",
    when: "December 16",
    headline: "Slips get a plan and a score",
    items: [
      {
        title: "Decide once what a slip brings",
        body: "Under More, Behavior, choose a plan and Harbor does the same thing every time a slip is logged: a few stars for a broken rule, half back when it's made right fast, and one short step when slips pile up in a day (a make-up job, a thing in the bin, grounded until morning). It is off until you choose one. Every kid sees the plan on their own screen, everything is over by the next morning, and you can take any of it back.",
        guide: "behavior",
      },
      {
        title: "Each kid's day as a score",
        body: "A ring on their own screen fills as the day is earned: 60% for the steps and chores that came due and got done, 40% for each part of the day that went by without a slip. A good day is a score at or over that kid's own line, and gives its stars the same evening. This takes the place of \"3 slips or fewer\". It's on for a family that logs slips: switch it on or off, set the stars, or hide the number from kids, in Behavior.",
        guide: "slips-good-day",
      },
      {
        title: "Small, a rule, or serious",
        body: "Every slip has a level now. A small one (forgot it, left it undone) costs nothing when it's logged: making it right is the consequence. Harbor's own list has grown to cover a whole day at home, by area. Pick yours under House rules.",
        guide: "slips-levels",
      },
      {
        title: "It says when to ease off",
        body: "When a kid has been under their line on most days, or reached the last step more than once, Behavior says so. That's the sign to ease the plan for them, not to add to it.",
        href: "/app/behavior",
        hrefLabel: "Open Behavior",
      },
    ],
  },
  {
    id: "2026-12-15",
    when: "December 15",
    headline: "Slips, and making it right",
    items: [
      {
        title: "Slips",
        body: "When a rule is broken or something is forgotten, log a slip from Today. It shows on that kid's own screen with what makes it right, and they press and hold when it's fixed. A slip never takes a star away, and the star beside every slip is for catching them doing it right.",
        guide: "slips",
      },
      {
        title: "Good days pay off the same evening",
        body: "Once your family logs a slip, every kid gets good days: 3 slips or fewer gives 2 stars half an hour before bedtime, 3 for a day with none. Change the number or the stars on a kid's Slips page (0 stars is none).",
        guide: "slips-good-day",
      },
      {
        title: "The bin",
        body: "Take a thing away for a while, with a clock on it: until an exact time, three days at the most, and sooner once everything is made right. Their screen shows when it's back.",
        guide: "bin",
      },
      {
        title: "A helper for the hard ones",
        body: "Say what happened in your own words and Harbor's helper writes the slip up, guesses why it happened and suggests what to set up so it goes better next time. It can read two weeks of a kid's slips too. It needs an AI key set up by whoever runs Harbor for you.",
        guide: "slips-write",
      },
      {
        title: "Private unless you say so",
        body: "Slips stay on each kid's own screen. To also show how many each kid has to make right on the wall's Today, switch it on under House rules.",
        href: "/app/rules",
        hrefLabel: "Open House rules",
      },
    ],
  },
  {
    id: "2026-12-14-b",
    when: "December 14",
    headline: "ADHD support, and a PIN pad that says what it's for",
    items: [
      {
        title: "ADHD support, kid by kid",
        body: "One switch on a kid's About page rebuilds their screen: one step at a time, said aloud, with a ring of time on each step and a bell that calls them back. It's off until you switch it on, and the wall never shows the word.",
        guide: "adhd",
      },
      {
        title: "The PIN pad says what it's for",
        body: "When the wall asks for a grown-up's PIN it shows who is asking, for what, and what it costs. If nobody comes, the ask waits on the wall for half an hour.",
        guide: "pin-ask",
      },
      {
        title: "Told when a kid is stuck",
        body: "With ADHD support on, your phone hears when a kid has been on one step through three bells. Once per routine. Switch it off on the kid's About page, under Tell me when they're stuck.",
        guide: "adhd",
      },
    ],
  },
  {
    id: "2026-12-14",
    when: "December 14",
    headline: "Harbor shows you around",
    items: [
      {
        title: "A look around the wall",
        body: "A new wall offers a one-minute look around: the tabs, the people, where settings live. Play it any time from the wall's Settings, under Show me around.",
        guide: "around",
      },
      {
        title: "A kid's first time on their own screen",
        body: "A kid who is new to Harbor is shown four things the first time they open their screen: the button to tap, their boat, their stars, and how to ask for a break. It's read aloud for a kid who isn't reading yet.",
        guide: "around",
      },
      {
        title: "Guides",
        body: "How to do anything in Harbor, in a few steps that name the real buttons. Search them from More: type what you want to do.",
        href: "/app/help",
        hrefLabel: "Open Guides",
      },
    ],
  },
  {
    id: "2026-12-13",
    when: "December 13",
    headline: "A shorter phone app, and walls that update themselves",
    items: [
      {
        title: "Today fits on a screen",
        body: "The house mode and days off are two chips at the top. Lists, Chores, Meals and Photos are one tap away. Everyone is one row: tap it for their stars, notes and more.",
        guide: "stars",
      },
      {
        title: "Stars in one tap",
        body: "Tap a kid's row on Today, then +1, +2 or +5. Their wall says so right away, and you can undo it.",
        guide: "stars",
      },
      {
        title: "Walls load new versions by themselves",
        body: "A wall checks for a new version every ten minutes and loads it only while it's resting, never in the middle of a routine.",
        guide: "update",
      },
      {
        title: "A grounded kid's store opens",
        body: "Their rewards wait on the shelf, marked paused with when they open again. Time off, if you allow it, is the one reward that's open.",
        guide: "timeoff",
      },
    ],
  },
  {
    id: "2026-12-12",
    when: "December 12",
    headline: "Grounding with an end in sight",
    items: [
      {
        title: "Set when a grounding ends",
        body: "Switching Ground on asks until when: until you switch it off, or a day and a time. The kid's screen says how long is left, in words.",
        guide: "ground",
      },
      {
        title: "Stars for time off",
        body: "Your choice: a grounded kid can trade stars for time off their grounding, up to half of it. The path back is drawn on their screen.",
        guide: "timeoff",
      },
    ],
  },
  {
    id: "2026-12-11",
    when: "December 11",
    headline: "Harder to mash, easier to trust",
    items: [
      {
        title: "Learn waits for routines",
        body: "While a kid's routine has its time open and steps left, Learn stays closed for them. It's on for every kid to begin with; switch it per kid on their About page.",
        guide: "first",
      },
      {
        title: "Rewards ask for your PIN",
        body: "In a home with two or more kids and a wall PIN, the wall asks for the PIN before stars are spent, so nobody spends a sibling's. Change it on the Rewards page.",
        guide: "reward",
      },
      {
        title: "Press and hold",
        body: "A kid ticking steps in a rush gets a press and hold instead of a tap, until they slow down. A grown-up's steps can take a hold too.",
        guide: "hold",
      },
      {
        title: "Told when a grown-up's routine runs late",
        body: "For a grandparent, or anyone you look after: one notification when their routine passes its time with steps left, and one when it's done.",
        guide: "late",
      },
    ],
  },
];

export const LATEST: Release = RELEASES[0];
