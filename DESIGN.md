# Harbor design system (locked)

This is how Harbor looks, moves and talks. It is locked: new screens are built from what's here,
and a change to the system is made here first, on purpose, for every screen at once. It describes
the product as it is built, so when this file and the code disagree, fix one of them.

**Who it's for:** kids, grown-ups and whole families, from a five-year-old who can't read yet to a
grandparent who wants bigger words. **What it should feel like:** a finished product sold to a
million homes.

| The word | What it means on a screen |
| --- | --- |
| **Sleek** | One accent color, one card style, one modal. Generous space. Nothing decorative that isn't doing a job. |
| **Modern** | Real type, real drawings, soft depth, motion that eases. Never the system's emoji, never clip-art, never a default browser control. |
| **Fun** | Harbor's own illustrated world: the harbor, the lighthouse, each kid's boat, 850 drawn pictures. Fun comes from the artwork and the motion, not from stickers or exclamation marks. |
| **Serious** | It runs a household. Times are exact, states are honest, nothing is cute where a parent needs a fact. |
| **Matter of fact** | Plain words. "Saved." "Milo is grounded." "Morning pills · 8:12 AM." |

## 1. Pictures and icons

**Harbor never shows the emoji font.** Not on the wall, not in the phone app, not in a toast, a
push notification or marketing copy. An emoji is a different, blurrier picture on every device and
reads as unfinished.

- **A family's pictures** (a routine step, a chore, a meal, a list, a reward, a kid's character)
  are Harbor's own drawings: `Pic` (`components/ui/Pic.tsx`; `StepPic` on the wall, `Glyph` inside
  Learn). The choice is stored as the emoji it stands for, which is only ever a *key*: old data
  and old walls keep working, and the screen shows the drawing. A key nobody has drawn shows a
  quiet neutral mark, never an emoji.
- **Choosing a picture** is the picture picker (`PicturePicker` in `components/ui/EmojiPicker.tsx`):
  Harbor's drawings by group, with search across the whole library. There is no emoji keyboard
  anywhere in the product.
- **Harbor's own interface** (navigation, buttons, chips, switches, empty states, status lines)
  uses **lucide line icons**, 1.9–2.4 stroke, usually in a soft square (`bg-surface-2 text-accent`
  on the phone, `bg-kraise`/a tint on the wall). Never a picture where an icon will do.
- **Faces:** a photo when there is one. Otherwise a kid shows the character they chose (drawn), on
  a wash of their color with a ring; a grown-up shows their initials on their color. One rule,
  three components (`MemberAvatar`, `ChildAvatar`, `MiniAvatar`), all through `Face`.
- **New artwork** follows `components/kiosk/learn/art/STYLE.md` (100×100 board, navy outline,
  light from the top-left, the ramps in `P`, must read at 40px). Draw it; don't reach for an emoji.
- **Text a family types** (a note, an event title from their calendar) is shown as they typed it.
  Harbor itself never chooses an emoji; lines written for it by a model are cleaned (`lib/text.ts`).
- `node scripts/check-pictures.mjs` fails if a picture key has no drawing or an emoji is written
  into the interface.

## 2. Color

- **Tokens only.** The wall uses runtime `--k-*` tokens (`bg-kbg`, `bg-kpanel`, `text-ktext`,
  `text-kmute`, `text-kwater`…); the phone uses `--c-*` (`bg-bg`, `bg-surface`, `border-line`,
  `text-fg`, `text-fg-muted`, `accent`). Never a hard-coded white, black or Tailwind color on an
  organizer surface.
- **The wall is paper by day and deep water at night** (`data-wall="day|night"`): the same layout,
  re-toned. A kid's own world, the resting wall and first-run are always night.
- **One accent: water** (`#0b7f95` day, `#3cbcd9` night). **Beacon gold** (`#f6b23d`) is for stars,
  the lighthouse's light and the one primary action of a first-run screen. Nothing else is gold.
- **People are colors.** Every member has one of twelve family colors (`FAMILY_PALETTE`); their
  chip, ring, card wash, calendar bars and boat use it. Use `memberTint` / `memberInk` / `onColor`
  so it reads in both themes.
- **Status is calm.** Good = green, warn = amber, danger = a soft rose. Time running out warms to
  gold; it never turns red and never flashes. Grounded is amber, not red.
- **Seven colors mean something** (`lib/signal-colors.ts`, `--sig-*`): pink, purple, blue, green,
  yellow, orange, red, the way a classroom chart uses them. They carry MEANING only: a slip's level
  (yellow small, orange a rule, red serious, green made right), how a part of the day went, the
  color a kid came home from school on. So a yellow slip and a yellow school day are the same
  yellow on the wall and the phone. They are never decoration, never who someone is (that's the
  family palette), and never the only cue: the word is always there too. They show as fills (a
  dot, a tint, a chip) with ink on top, never as colored text on paper. Red is allowed here and
  only here, and it still never flashes.

## 3. Type

- **Bricolage Grotesque** (`font-display`) for headings, names, numbers that matter and buttons;
  **DM Sans** for everything else. Tabular numerals for clocks, counts and times.
- **The wall is read from across a kitchen:** page titles 30px, card titles 19–22px, body 16–20px,
  nothing under 14px; a kid's step is 40px+. A person's "larger, simpler screen" raises all of it.
- **The phone:** titles 20–32px, body 15px, secondary 13–14px.
- Sentence case everywhere. No all-caps except the small eyebrow label.

## 4. Shape, space and depth

- **Radii:** wall cards 24px, wall controls 18–22px, pills fully round; phone cards 16px
  (`rounded-2xl`), sheets 28px on top.
- **Targets:** 44px minimum everywhere (the wall kit's small button included); a kid's primary
  action is 68–88px. Rows are 56–64px. The one exception is a calendar event, which is as tall
  as its time.
- **Spacing:** the wall's page padding is 20px, gaps 14–16px; the phone's is 16px. Let things
  breathe before adding a divider.
- **One card** (`KCard` / `mat-obsidian` on the wall, `rounded-2xl border border-line bg-surface`
  on the phone). **One modal** (`KSheet` on the wall, `Sheet` on the phone, which slides away and
  can be pulled down). **One checkbox** (`CheckDot`). **One page header** (`KPageHead`).
- Depth is soft: a hairline plus a low, tinted shadow. No hard borders, no glassy blur on text.

## 5. Motion ("Tide")

- Everything eases like water: `--ease-tide` for entrances, `--ease-drift` for anything that loops,
  `--spring-soft` / `--spring-pop` for things that land. Entrances are 400–700ms, staggered.
- Ambient motion (the sea, clouds, a boat bobbing, the lighthouse beam) is slower than a breath and
  uses transform and opacity only.
- **Nothing flashes, shakes, bounces or blinks.** A wrong tap is a soft sway; a finished step is a
  check that draws itself.
- A tap responds in under 100ms; a tick can be taken back for five seconds ("Undo" / "Oops").
- **Everything you can tap gives under the finger and springs back.** One listener does it for
  the whole wall and the phone (`fx/PressFeel`), so never hand-roll an `active:scale`. Every touch
  on the wall also lands on water (`fx/TouchWater`).
- **Press and hold is the one gesture for things that must be meant** (`fx/HoldButton`): water
  rises in the button while the finger stays down, and only a full button counts. A quick tap
  is never an error; the water laps and falls back. Use it instead of an "Are you sure?".
- **Paused is shown, never hidden.** Something a kid can't use right now (a fun step, or their
  rewards while grounded) stays where it lives, quieter, with a lock and when it comes back;
  tapping it says so. A button is never dead. What IS open then goes first, as the biggest
  thing on the screen (a grounded kid's store opens on the one reward they can get).
- **Things have a place.** A tab arrives from the side of the rail it lives on; a sheet comes up
  from the bottom and goes back there; a kid's world opens out of their face. Nothing appears
  with no motion at all: content that swaps in place fades (`tide-fade`), keyed by what changed.
- Every wall has a Movement setting (full, gentle, still) and respects reduced motion. A new
  ambient animation must be added to the gentle list in `globals.css`.

## 6. Words

- **Plain and exact.** Say what happened and what is next: "Saved", "Bedtime is at 7:00 PM
  tonight", "2 of 10 done", "Morning is at 6:30". Times as "8:12 AM". No emoji, no hype.
- **One exclamation mark at most,** and only where a kid just did something ("I did it!").
- **To a kid:** short, concrete, about effort ("You put your socks on."). Never shame, never
  countdown pressure, never red.
- **To a grown-up:** the fact first, then the action ("Grandma June hasn't checked off Afternoon
  pills. It's done — mark it").
- **Never medical claims.** Harbor is an organizer.
- Buttons are verbs ("Connect this screen", "Lift grounding"). Empty states say what goes here and
  where to add it.

## 7. The surfaces

- **The wall** (`/kiosk`, an iPad on a kitchen wall): a left rail of tools, a top bar with the
  clock, weather and every member as a chip, cards on a sky. Home is Today.
- **A person's own screen:** a kid's world (their boat sailing to the lighthouse, one big step,
  their day down the side) and a grown-up's day (the one next thing, then the record with times).
- **At rest:** the family's photos, or the harbor under the real sky. Asleep: a dim clock.
- **First run:** the harbor at night; connecting the wall lights the lighthouse.
- **Being shown around:** one soft lens glides from part to part while the rest dims, and a card
  beside it says what the part is for, in a sentence or two. A grown-up gets a look around a new
  wall (and again from Settings); a kid new to Harbor gets four short lines on their own screen,
  read aloud. It always has Skip, never interrupts something in progress, and is never shown to
  someone who already knows the screen. On the phone, guidance is words: the setup card's one
  next step, Guides (steps that name the real buttons) and What's new.
- **A grown-up's PIN:** the pad always says what it's for before it shows the keys: whose ask it
  is (their face), the thing itself with its picture, what it costs, and what the PIN will do. On
  a wide wall the reason is on the left and the keys on the right. An ask nobody answered waits
  on the wall, said in full. A PIN prompt with no reason is a bug.
- **ADHD support** (a grown-up's switch, kid by kid): the kid's screen gives one step the whole
  screen, says it aloud, and draws its time as a ring. A bell calls them back and says the step
  again. The wall never prints the word, never names drifting, and praises coming back. Its
  clock has no seconds to race, nothing red and no way to fail, and a grown-up can switch it off
  for a kid a clock makes anxious. Say about it only what `lib/kiosk/focus.ts` says the research
  supports: it's an organizer, never a treatment.
- **Slips, and the bin:** a slip is drawn as a slip of paper (a stub with its picture, a
  perforation, the words). One still to make right wears its LEVEL's color (yellow small,
  orange a rule, red serious), with the level written beside the dot; made right it turns green
  and takes a stamp, and the button that does it is green. It never flashes, never counts down
  and never names the kid across the room: slips show on that kid's OWN screen, and the shared Today board shows nothing unless a
  family switches it on (then only how many are left to make right, and their score). The screen
  leads with what to DO, not a ledger, and the bin is a crate with a clock on what's in it. Words
  say what happened and what makes it right, never what the kid is. On the phone the star for
  "caught doing it right" sits beside every slip, the same size. Say about it only what
  `lib/slips.ts` says is supported; the AI helper's words are always labeled as a guess to try.
- **The day's score, and what a slip brings:** the score is a RING that fills in the kid's own
  color as the day is earned, with their own line as one gold notch on it. It is never a letter,
  never red, and never called a failure: a day is "A great day", "A good day", "Close" or "Keep
  going", and under the line the screen says how far there is to go. The two halves sit under
  the ring as things to act on (what I did · how each part of the day went), so the number never
  stands alone, and a family can hide the number and keep the ring. The week is bars with each
  day's own line across them; a day that fell short is just a shorter bar. A cost is said ON the
  slip, before it happens where it can be ("Still undone at 7:30 PM, it costs 3 stars"), in the
  slip's own amber: plain, exact, never a warning color and never a countdown. "What a slip
  brings" is the family's plan as a short list of plain sentences, showing a kid only what
  applies to them. Nothing a consequence does is announced across the room. On the phone, a
  consequence is one line with *Take back* beside it, and the page says when to ease off before
  it says anything about adding. Say about all of it only what `lib/grade.ts` and
  `lib/discipline.ts` say is supported.
- **Today, the kids' board:** every kid has a spot that is theirs all day and always in the same
  place, in the family's order: a card in their own color with their face and ring, what's theirs
  to do (each line is one button with the one checkbox), their stars, their week, what's next and
  their own boat at its berth. A kid never has to open a screen to do what's theirs. While a
  routine's time is open the kids in it get the big card and the others keep their spot beside it.
  With three or four kids every spot is a full column of the wall and the day sits in a band
  under them; a card and a spot are always the same width, so a kid's place never changes size.
  The day's schedule is beside or under the kids, never in front of them. **Nobody is ranked:** a boat on
  the lane is as far along as that kid's OWN list, boats that are level sit together, there is no
  first place and no scoreboard, and what the wall celebrates is everyone being in (the light
  comes on, the family's one meter fills, the crew's run of days). The water on the lane is the
  time that's left; it never turns red and a boat behind it is only a boat on dry sand. Gold stays
  for stars. Say about it only what `lib/kiosk/crew.ts` says is supported.
- **A kid's rank (the voyage):** a line icon and the rank's name in the kid's OWN color, with a
  thin meter for the stretch they're on and what's left in words ("77 to Bosun"). Never gold
  (gold is stars), never a number alone, never beside a sibling's as a comparison. A new rank is
  one card at the top of the wall, one soft sound, one spoken line that names what they did, and
  one slow pass of light: no confetti, nothing to answer, gone in eleven seconds. Nothing about a
  rank can be lost, so nothing about it is ever shown in red or as a warning. Say about it only
  what `lib/voyage.ts` says is supported.
- **A school color chart:** a kid's week is five dots, Monday to Friday, in the school's own
  colors: today wears a ring, a day nobody has set is an empty ring, a day still to come is faint.
  It sits under their name on Today (on for every kid once the family keeps a chart for one) and
  as a band on their own screen that says what today's color is called. Setting a day is one tap on a round button of that color.
  A hard color is shown exactly like a good one: no warning, no words about it. Say about it only
  what `lib/color-chart.ts` says is supported.
- **The phone app** (`/app`): dark by default, Today · Calendar · + · Family · More. Today is
  short: the state of the house in two chips, the everyday tools one tap away, what needs you,
  then a row per person that opens its actions in place. Anything can be found from More's
  search. The thing done most often on a screen takes one tap.
- **Harbor Learn** is the same deep water as a kid's day, built from three materials: the water
  (the page; a subject lends it one hue, as light), glass (dark panels things sit on) and paper
  (what a child reads and taps: warm off-white with dark ink, so the thing to look at is the
  brightest thing on the screen). Color is a glow, a rim or a meter, never wallpaper; nothing has a
  chunky ledge; something rare glints once and rests. What a kid has collected is lit and what is
  still to find is a quiet outline that says "Still to find". A lesson's cards grow to fit the
  wall. The words are plain here too ("Play", "Collect"), and a Learn level is a number: the
  sailor names belong to ranks. The system is written at the top of Learn's block in
  `app/globals.css`; it follows the same picture rule and its own art guide.
- **Marketing** (`/`, `/founders`) uses the same lighthouse, type and colors, shows the real
  screens (never a mock-up that could drift from the product), and says only what the product
  does.

## 8. Before shipping a screen

1. Built from the kit, tokens only, lucide icons, `Pic` for pictures.
2. Looked at on the wall's real sizes (1180×820, 1080×810, 1280×720, portrait) and a phone
   (390×844), by day and at night, for a family of one, three and eight.
3. Motion follows Tide; Movement "gentle" and "still" still make sense.
4. Words follow section 6.
5. `npx tsc --noEmit`, `npx eslint`, `npm run build`, `node scripts/check-pictures.mjs`,
   `node scripts/check-today.mjs` (after touching Today's board), `node scripts/check-voyage.mjs` (ranks, miles, the store's pace, notification rules),
   `node scripts/check-help.mjs` (a renamed button must not leave a guide pointing at nothing).
6. If it changes what the wall does for a family without being asked, it has an entry in
   `lib/whats-new.ts` that says where to switch it.
