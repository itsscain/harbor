<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.

Notes for this repo: **Next.js 16** (App Router, Turbopack, React 19). Request APIs
are async (`await cookies()`, `params`/`searchParams` are Promises). The
middleware convention is **`proxy.ts`** (not `middleware.ts`).
<!-- END:nextjs-agent-rules -->

# Harbor — architecture for agents

Harbor is a wall-tablet family command center. One Next.js app, four surfaces:

- `/` — public marketing + Founding Family waitlist (anon insert to `waitlist`).
- `/kiosk` — the product. **Local-first PWA**, kiosk-locked, works fully offline.
- `/app` — parent companion (auth: `parent`).
- `/admin/(console)` — operator HQ (auth: `admin`); `/admin/setup` bootstraps the admin.

## Non-negotiable
The kiosk's daily core runs **local-first from IndexedDB** and must never be gated
behind the server or a subscription. Sync (push/pull) is **free for every paired
device** (phone → wall editing is core, decided 2026-10); offline, the wall keeps
working from IndexedDB. Plus is extras only (insights, content, built-in AI later).
AI helpers are hidden behind `FEATURES.ai` in `lib/features.ts` until built-in AI ships.

## Design is locked — read `DESIGN.md` before any UI work
Harbor has ONE look, written down in `DESIGN.md` (pictures, color, type, shape, motion, words).
Build new screens from it; change the system there first, never per feature. The rule most often
broken: **Harbor never shows the emoji font** — not in JSX, a toast, a notification or marketing
copy. A family's picture is one of Harbor's drawings (`Pic` in `components/ui/Pic.tsx`, `StepPic`
on the wall; the stored emoji is only a KEY), chosen with the picture picker
(`components/ui/EmojiPicker.tsx` → `PicturePicker`, drawings + search, no emoji keyboard);
Harbor's own interface uses lucide line icons; faces are a photo, a kid's drawn character, or a
grown-up's initials (`Face`). Copy is plain and exact ("matter of fact"), with no emoji.
**After touching pictures, presets, icons or copy run `node scripts/check-pictures.mjs`** (every
picture key has a drawing; no emoji written into the interface). New drawings go in
`components/kiosk/learn/art/pics/*` (everyday things: `everyday.ts`; close cousins:
`STAND_INS` in `art/index.ts`), in the house style (`art/STYLE.md`); review with
`node scripts/learn-art.mjs sheet <category>`.

## Key pieces
- **Supabase** (`lib/supabase/{server,client,admin,middleware}.ts`). RLS on every
  table; helpers `is_admin()` / `*_is_mine()` are `SECURITY DEFINER`. Kids never
  log in — the kiosk uses anon `SECURITY DEFINER` RPCs (`rpc_kiosk_pair/pull/push`)
  that validate a `device_secret`. See `supabase/migrations/` and `supabase/SECURITY_NOTES.md`.
- **Kiosk** (`components/kiosk/*`, `lib/kiosk/*`): `useKiosk` hook over an IndexedDB
  store (`lib/kiosk/db.ts`), sync engine (`lib/kiosk/sync.ts`), service worker
  (`public/sw.js`) + manifest. Parent PIN hashed locally (and adoptable from the
  account via the snapshot).
- **The wall is a family organizer (Harbor 3)** — `KioskShell` = a left rail (`wall/WallRail.tsx`:
  Today · Calendar · Chores · Lists · Meals · Photos · Kids; Sleep + the grown-up lock at the bottom) + a top bar
  (`wall/WallTopBar.tsx`: clock/date in the family tz, weather now + hi/lo, and EVERY member as a
  filter chip; when the names don't fit beside the clock "Everyone" becomes its icon, then the chips become
  faces — measured, so nobody's chip is ever cut off). Home is `wall/TodayView.tsx`: the kids' board (see "Today is the kids' board" below):
  a spot per kid where they tick what's theirs · today's schedule down the side with now/next and
  a tomorrow peek · the grown-ups and the family's day together · dinner/groceries/countdown/notes tiles. `wall/KidsView.tsx` is the door into each kid's world. A kid's world
  (ChildView/Learn/Anchor) and a grown-up's ParentView open full-screen, outside the rail.
  **Members**: `lib/members.ts` turns children + people into one `Member` list (grown-ups first;
  kids earn stars, grown-ups never do); `eventMembers`/`eventInvolves` decide who an event is
  for (its child, else members its labels name, else everyone) until events get assignees (P2).
  Faces: `MemberAvatar`/`MemberChip`/`MemberStack` (`components/kiosk/Member.tsx`); colors:
  `FAMILY_PALETTE`/`pickColor` (first color nobody has), `memberInk`/`memberTint` (readable in
  both themes) in `lib/kiosk/colors.ts`. **Day/night**: every `k*` color/shadow utility is a
  runtime `--k-*` var (globals.css "The wall (kiosk) theme"); `.kiosk-root[data-wall="day"]` =
  paper, default/`night` = the deep-water palette. The schedule is `lib/kiosk/appearance.ts`
  (`settings.appearance {mode auto|day|night, dayStart, nightStart}`, device settings override,
  a grown-up can pin one wall's look in the wall's Settings → localStorage). A kid's world is ALWAYS
  night; the deep-water ambient layers only render at night. New wall UI must use the tokens
  (`text-kwater`/`text-konwater` on the accent, `text-kbeacon` for gold text, `text-kgood/kwarn/
  kdanger`) — never `text-white`, `bg-white/x`, `amber-200`-style dark-only colors. Kit:
  `KSegmented`, `KSheet` (the one wall modal), `KSectionHeader`, `KEmpty` in `ui.tsx`.
  Screensaver: family photos → a full-bleed photo frame (`PhotoFrame`), else the info panels.
  **Push handshake (0082)**: `rpc_kiosk_push` isolates each item and replies `accepts` (the
  categories it understands) + `failed` (op ids); `settleOutbox` (sync.ts) clears only what
  landed, retries the rest and parks repeat failures in `deadLetter` (Debug panel). New push
  categories must be added to BOTH `categoryOf` and the RPC's `accepts`. Bulk server jobs set
  `harbor.mute_broadcast = on` (then `kiosk_nudge(household)` once) so they don't flood walls.
  **Calendar (0084, P2a)**: an event is for `assignee_ids` (kids and/or grown-ups; empty = the
  whole family), repeats by an RFC 5545 `rrule`, skips `exdates`, and a changed single date is its own
  row (`recurrence_parent_id` + `recurrence_date`); `notes`, `is_private` (the wall shows "Busy" —
  `wallTitle`), `tzid`. The `events_compat` trigger keeps `child_id` ↔ `assignee_ids` and
  `recurrence_rule` (legacy words only, never RRULE text) ↔ `rrule` in step for old writers/walls.
  ONE engine everywhere: `lib/calendar/rrule.ts` (parse/format/expand/describe — dates only) and
  `lib/calendar/expand.ts` (`eventsInRange` → `Occurrence`s with real instants, DST-correct in the
  event's zone; `spanOnDay` for grids). The old `occursOn`/`eventsForDay`/`eventsTouchingDay` in
  lib/kiosk/calendar.ts are wrappers, so crons/Today/Plan agree. An off-rule start date is NOT an
  occurrence (as ical.js/Google read RFC 5545). **After touching lib/calendar run
  `node scripts/check-calendar.mjs`** (hand-checked fixtures + DST + random rules vs ical.js).
  Selects of events must include the v2 columns (rrule, exdates, recurrence_parent_id, …) or new
  repeats vanish. Wall: `CalendarView` = Day (a column per person when everyone's shown), Week
  (spanning bars for all-day/multi-day), Month (titles + spanning bars), Schedule. Phone: Calendar tab
  (`/app/calendar`, `components/app/calendar/CalendarApp.tsx`) + the one `EventEditor` (also used by the
  Agenda at /app/plan) → `calendar/event-actions.ts` (`saveCalendarEvent` / `deleteCalendarEvent` with
  scope one | following | all; editor model in `lib/calendar/editor.ts`).
  **Outside calendars (0085–0088, P2b)**: `calendar_sources` (name, kind ics|google, color, default
  `assignee_ids`, `show_on_wall`, `busy_only`, `read_only`, health; synced to walls as
  `snapshot.calendar_sources`) + `calendar_secrets` (feed URL / Google sync token, ETag, lease, backoff —
  RLS on, NO policies: service role only; the phone never reads a link back, it can only replace it).
  Their events carry `source_id` + `external_uid` + `origin` (harbor|ics|google) + `read_only` and are
  written by `calendar_ingest(source, rows, full, cancel)` (muted bulk upsert, skips unchanged rows by
  `ext_hash`, never overwrites a row with `push_state` set, merges skipped dates on incremental reads,
  relinks a Harbor event by the `harborId` Google carries, one nudge). `calendar_sources_apply` pushes a
  source's color/people onto ITS events (never Harbor-made ones); removing a source deletes its events but
  only unlinks Harbor-made ones. "Busy only" is applied in the snapshot (an event's own `is_private` is
  never rewritten). ICS: server-only `lib/calendar/ics.ts` (webcal→https, SSRF guard at DNS-connect time
  incl. redirects, 5MB/10s/≤5000 rows, window −30…+400 days, VTIMEZONEs, floating times in the family
  zone, EXDATE/CANCELLED → exdates, RECURRENCE-ID → override rows, CLASS private).
  **Google (two-way)**: `calendar_accounts` (one per connected Google account — each parent can connect
  their own; `health` ok|auth_needed) + `calendar_account_secrets` (tokens, service role only); each picked
  calendar is a `calendar_sources` row (`account_id`, `external_id` = Google calendar id, `read_only` =
  view-only there). Pull: `lib/google/sync.ts` (`singleEvents=false` = series + their changed/cancelled
  dates, sync token for incremental reads, a full read daily/on 410, chunks into `calendar_ingest`).
  Mapping is pure + fixture-tested: `lib/google/map.ts` (all-day = family-zone midnight, never UTC) —
  **after touching lib/google run `node scripts/check-google.mjs`** (incl. the round trip: read from
  Google and sent straight back must change nothing).
  Push: any family write to an event in a writable Google calendar is marked `push_state='pending'` by the
  `events_push_mark` trigger (Harbor-only fields like who/emoji don't count); `lib/google/push.ts`
  (`pushPending` / `pushHousehold`) reads Google's copy and PATCHes only what differs (If-Match), inserts
  new ones with `extendedProperties.private.harborId`, deletes removed ones, finds a series' instance for
  a this-date-only change; results land via `calendar_push_results` (muted). A refused token marks
  `auth_needed` (nothing is wiped; Calendars shows Reconnect). Where new events go:
  `settings.calendar_default` (`lib/calendar/writable.ts`), the editor's "Calendar" chips, the "+" quick add.
  Background: pg_cron `harbor-calendars` → `/api/cron/calendars` (Vault bearer, :07/:22/:37/:52) →
  `syncDueSources` (pending pushes, then due ICS + Google sources; leases + backoff). OAuth:
  `/api/google/connect` → `/api/google/callback` → `/app/calendars?account=` opens the calendar picker.
  Phone: `/app/calendars` (More → Calendars; `calendar-source-actions.ts`). `read_only` events open
  `ReadOnlyEvent`; everything else (Harbor + writable Google) opens the `EventEditor`.
- **Chores for everyone (0089, P3)**: a chore is for any mix of kids and grown-ups (`chores.assignee_ids`)
  in `assign_mode` each (everyone listed) | rotate (one per Monday-start week, in turn) | anyone (first to
  do it; nobody listed = the whole family), on `days_of_week` or one `due_date`. `chores_compat` keeps
  `child_id` (first kid) / `rotation_member_ids` (kids taking turns) right for old walls + old writers;
  `chores.child_id` is nullable with FK SET NULL. Who-is-it-for lives in ONE place: `lib/kiosk/chores.ts`
  (`choreIsFor`, `choreOwners`, `canClaim`, `choreRunsOn`/`choreRunsToday`, `weekIndexOf(dayKey)`) +
  `lib/kiosk/choreDay.ts` for wall state (`choresFor`, `anyoneFor`, `whoDid`, `doneOn`,
  `familyChoreTotals`) — never compare `choreAssignee(...) === id` (each-chores have several owners).
  Checking off = `chore_completions` (one per member/chore/day; `claim_key` makes anyone/rotate chores
  once a day) written ONLY by `chore_mark_apply()` — the wall's push category **`chore_marks`** (in
  `categoryOf` AND the RPC's `accepts`) and the phone's `rpc_mark_chore` (untick retires the ledger row and
  takes the stars back). Kids' stars still go through `reward_log`; grown-ups earn none. The wall keeps
  today's checkmarks in `progress` (kids) / `personProgress` (grown-ups) and merges
  `snapshot.chore_completions` (≈10 days; a mark undone on the phone comes off unless the wall's own mark
  is still in the outbox). Wall: `ChoresView` (`ChoresBoard.tsx`) = a column per person + Anyone ("Who
  did it?" sheet), Today / This week grid. Phone: `/app/chores` (More → Chores; `chores/chore-actions.ts`,
  `components/app/chores/ChoresApp.tsx`).
- **Family lists (0090, P4a)**: `lists` (name, kind grocery | todo | custom, icon, `show_on_wall`, order;
  every family has Groceries + To-do — backfilled, and `households_default_lists` makes them for new
  families). `list_items.list_id` says which list; `list_items_compat` files an item that only names a
  kind onto the family's first list of that kind and keeps `list_kind` right (custom → 'custom', which
  older walls don't show). Wall push `list_ops` ops add (with `list_id`) / check / **remove** / **clear**
  (a list's checked items) — `list_ops:remove` + `list_ops:clear` are in `categoryOf` AND `accepts`.
  Wall: `ListsView` (every shown list; Edit to remove, "Clear checked"). Phone: `/app/lists` chips per
  list + New list / List settings (`lists/list-actions.ts`, `components/app/lists/ListsNav.tsx`);
  `addListItems(listIdOrKind, text)` in plan-actions.
- **Meals + recipes (0091, P4b)**: `recipes` (title, emoji, `ingredients` = jsonb array of lines, steps =
  a line per step, notes, link, servings, minutes; synced as `snapshot.recipes`); `meals.recipe_id` +
  `meals.cook_ids` (any members); meal types breakfast | lunch | dinner | snack. Wall: `MealsView` (Meals
  tab) = the menu board, looking AHEAD: tonight as the big card (who's cooking, minutes, "See the recipe"),
  the next six days as a list (a day's main meal = dinner, else the first thing planned; other meals as
  chips; "Nothing planned" rows), arrows page by seven days; a meal sheet with the recipe whose
  ingredients go onto the first Groceries list via the normal `addListItem` (already-listed ones show ✓ —
  no new push category). Phone: `/app/meals` (More → Meals) = this week / next week by day + the recipe
  box (`meals/meal-actions.ts`: `saveMealPlan`, `saveRecipe`, `addRecipeToGroceries` skips what's
  already on the list); the Agenda's dinner slots still use plan-actions `saveMeal`.
- **Family photos (0092, P5)**: PRIVATE bucket `family-photos` (`<household>/<photo>/display.webp` ≤2048px +
  `thumb.webp` ≤480px, re-encoded on the phone = no EXIF/GPS; storage RLS `storage_household_is_mine(name)`)
  + `photos` (caption, taken_at, `show_on_wall`, favorite; paths must sit in the household folder). The
  snapshot carries photo details WITHOUT paths; a wall gets 10-minute signed links from
  `/api/kiosk/media` (device secret → `rpc_kiosk_photo_paths`, service role) and keeps the bytes in Cache
  Storage `harbor-media-v1` (`lib/kiosk/media.ts`, ≤400 entries; `nukeAndReload` keeps it, the lost-device
  wipe clears it). Wall: Photos tab (`PhotosView`: grid + full-screen viewer/slideshow) and the resting
  photo frame (favorites first, then newest; pasted `homePhotos` links still work after them). Phone:
  `/app/photos` (More → Photos; upload many, caption, favorite, keep off the wall, remove with Undo).
  **Removed photos really go (0093)**: a removed photo keeps its files 30 days, then the pulse (:00 tick,
  hourly) runs `lib/photos/purge.ts` → `photo_purge_candidates` (files of photos removed 30+ days ago +
  files with no photo row a day on; NEVER a file a live photo points at) → Storage API delete →
  `photo_purge_finish` (muted row delete). Both functions are service-role only. The wall drops the cached
  bytes of photos removed or taken off the wall (`forgetPhotosExcept` in media.ts, run by KioskShell) —
  only once its snapshot has a `photos` list (pass the COMPLETE list: anything missing is deleted).
  Plan: `~/.claude/plans/structured-hatching-stallman.md` (P2b-2 Google rewrite, P3 chores for
  everyone, P4 lists + meals, P5 photos + sleep).
- **Harbor Learn** (`FEATURES.learn`): a child's second wall screen (the "My Day | Learn" switch
  in `ChildView`, `components/kiosk/learn/ModeSwitch.tsx`). Six courses, Pre-K–5th, all code
  bundled for offline: `lib/learn/{reading,math,code,science,manners,faith}.ts` (worlds of numbered
  levels, ids `read.*`/`math.*`/`code.*`/`sci.*`/`char.*`/`faith.*`; generated from topic defs with the
  seeded helpers in `gen.ts`) → `curriculum.ts` (`courseMap` = voyage map with pass gating ≥1★,
  `startUnitIndex` places a child a grade below theirs, `lessonsForGrade` for parents,
  `practiceLesson`/`spiralItems` = the "double back" review, `mixedPractice` = Brain Boost, an
  interleaved review of what's due across subjects). **Lighthouse** (`faith`) is on for every child
  by default (`DEFAULT_SUBJECTS`, the `learn_profiles.subjects` default and migration 0078; a parent
  can switch it off per child, and assigning a level switches its subject back on): KJV memory verses
  with kid meanings in `bible.ts` (vanishing-cue ladder `verseLadder`; skill `f:verse:<id>`),
  scene-by-scene Bible stories with tap/find/collect actions in `stories.ts` (`f:story:<id>`),
  hero cards in `heroes.ts`. Character content (rewind consequences + trust bridge, Truth
  Detective cases, repair-kit slots, reflections) is built by the shared factories in
  `behavior.ts` (Captain's Code uses `h:`, Lighthouse `f:`, Science `s:`, Code Lab `c:`). **Discovery**
  (`science`, on by default): content banks per grade band in `lib/learn/sci/{little,middle,big}.ts`,
  assembled with hands-on labs in `science.ts` (`LabSpec` in `types.ts`: float · magnet · circuit =
  predict → test → explain over `LabThing` banks; states · plant · shadow · ramp = small sims;
  UI `components/kiosk/learn/science/LabAct.tsx`). Every item carries a `skill`
  (`r:`/`m:`/`c:`/`h:`/`f:`/`s:`); `mastery.ts` keeps first-try stats + Leitner boxes (spaced review,
  "shaky" skills); `skills.ts` turns them into parent words. Units can carry `talk` (dinner
  questions shown on the parent tab) and a `challenge` (shown after a level). Coding: `program.ts` is the engine
  (repeat/if-else/until/functions over six worlds: sea, rover, dance, music, turtle, pixel),
  `code.ts` + `codeGen.ts` the levels (generated maps are solved by search before they're kept).
  Runs record loop passes (`Step.iters`) so the editor shows "pass 2 of 4", a step HUD and a
  "what your program did" recap. **The editor** (`code/Editor.tsx`, drag hook `code/dnd.ts`):
  numbered lines, every block shows its picture AND its code word (read aloud as it goes in),
  tap-to-add or drag from the palette into any gap, drag to move, drag to the trash;
  `CodeLevel.mode` = "words" (word-only blocks, Word Wharf) or "code" (Python lines from `pyLine`,
  Code Captain). **Route preview scaffold**: `CodeLevel.preview` ("full" / "last", set per world +
  lesson in code.ts `PREVIEW`) draws the program's route on the map while it's being built
  (`RouteOverlay` in Stages: dotted path, ghost boat, red X on a bump); later levels only get a
  "Peek at my path" after two different failed runs. `performer: "pet"` = the Pet Trick Show (the
  dance engine performed by the child's boat pet). **The boat does every block**: there is no stop-at-the-goal —
  extra blocks sail past the island (or crash), and CodeAct explains the overshoot and turns the
  extra blocks red. Before a child's first boat level comes **Boat School** (`code/BoatSchool.tsx`),
  an unskippable hands-on tutorial; finishing it is a ledger `collect` event `tutorial:boat`
  (accepted by `rpc_learn_sync` since migration 0077) → `kid.tutorials` → `fx.tutorialDone`.
  **Adventure seas** (map legend in `program.ts`): keys + gates, buttons + drawbridges,
  whirlpools, currents, fish (Catch block, `if fish`), patrolling sharks (Wait block; one tick per
  acting block). `solveGrid` (codeGen) is a BFS over the engine itself, so hand maps (`chart()`)
  and generated seas (`makeAdventure`, which also proves the feature really matters) are right by
  construction. A world's `story` becomes its first lesson's `intro` (shown on the level card). **Code Lab** (teaching what's going on): activity kinds `concept`
  (animated explainers, `lab/ConceptAct.tsx`), `predict` (be the computer), `loopfind`, `recipe`
  (Robot Chef, dependency-ordered), `factory` (if/else-if/AND), `variable` (trace tables), `events`
  (Event Studio), `binary`, `search`, `swapsort`, `cipher`, `logic`, `machine`, `plot` — pure logic
  in `codelab.ts`, content + generators in `codeLabContent.ts`, UI in `components/kiosk/learn/lab/*`;
  a code lesson's items may be `CodeLevel`s or these activities. **Python Peek / Python Pro**
  (grades 4–5): `coderead` = read real Python and predict its output (`pythonSet`/`pythonRead`,
  skill `c:python`); with `fix` it's a bug hunt — the wrong output or real crash (IndexError,
  IndentationError, `=` vs `==`, an endless loop) is shown and the child taps the buggy line
  (`pythonBugSet`, `c:pydebug`). check-learn runs every program (and every fix) through a small
  Python interpreter (`scripts/learn-python.mjs`) — extend it if a lesson needs more Python.
  **After editing content run `node scripts/check-learn.mjs`** (every code answer wins, every
  bug really fails, answers are in their options, every skill is reviewable) — it catches real bugs.
  **No winning by tapping everything**: LessonPlayer holds taps while a non-reader's question is
  read, pauses them after a miss, and two quick misses bring the "stop and look" coach; answers
  that need checking (the net, binary lights) have a Check button instead of finishing themselves;
  arcade misses cost a point. **Hear buttons sit OUTSIDE answers** (`Hearable`/`HearButton` in
  `acts/common.tsx`; `useSpeaking` lights whatever is being said) — never put a speaker on or
  inside an answer tile.
  **Pictures are drawn — Learn never shows the emoji font.** Content keeps emoji as keys
  (`Pic.emoji: "🍎"`); screens render them with `<Glyph e size>` / `GlyphRow` / `WithGlyphs` /
  `SvgGlyph` (`components/kiosk/learn/art/Glyph.tsx`) → `picFor()` (`art/index.ts`) → a drawing
  in `art/pics/<category>.ts` made with the pen kit (`art/pen.ts`; every person and feeling face
  from the cast kit `art/people.ts`). House style: `art/STYLE.md`. A new emoji in content needs a
  drawing: `node scripts/learn-art.mjs missing` lists them (check-learn fails on any) and
  `node scripts/learn-art.mjs sheet <category>` renders contact sheets to review. Content TEXT can
  carry emoji too ("✋ Hands" on a choice tile, match cards, logic labels), so any content string
  goes on screen through `WithGlyphs`, never as a raw `{o.text}`. Drawings must come out the same
  everywhere: the pen rounds every number (`tidy` in `pen.ts` — server and browser disagree on
  sin/cos last digits) and any extra gradient ids are counted per picture (a `WeakMap<Pen>`), never
  in a module-level counter. Lessons sit on
  `LessonBackdrop` (a subject-tinted sea with that subject's island on the horizon — `Horizon`)
  under the `SeaLane` voyage bar (`LessonScene.tsx`): the child's own boat sails it, one buoy per
  answer, its pet cheering; the same pet sits big in the corner as the lesson companion with a
  speech bubble (praise / "try again"), falling back to the aquarium buddy.
  **The boat + the Shipyard** (`components/kiosk/learn/boat/*`, catalog in `lib/learn/boats.ts`):
  a `BoatLook` = model (`boat-*`: 8 hand-built models in `models.tsx` — sloop → catamaran → tug →
  schooner → paddle steamer → longship → rubber ducky → galleon, level-gated: the upgrades), hull
  color, paint job (`skin.tsx` `Paint`), sails (patterns + emblem sails), a waving `Flag`, a
  figurehead and deck gear (one per spot: bow/mid/stern/mast/side; pictures in `gear.ts` on 40×40
  boards with fixed anchor points), a pet, a trail and a name (two word wheels, `NAME_ADJ`/`NAME_NOUN`,
  validated by `lookFrom`). `SideBoat`/`TopBoat` (`Boat.tsx`; `KidBoat.tsx` re-exports) draw it
  anywhere; `equipItem` handles slots (deck gear swaps per spot, pet/figure/trail toggle). The
  `look` ledger event carries all of it since migration 0079 (`rpc_learn_sync`). `Shipyard.tsx` =
  the designer (try on → two-tap `BuyButton` from Aquarium, Surprise me, name panel);
  `SailMode.tsx` = free play (tap the water to steer, horn, jump, pet trick, the model's special,
  day → sunset → night, rain/rainbow/snow, sea friends — no shells there).
  **Living pets** (`boat/pets/*`, `boat/Pet.tsx`): 16 rigged drawings — named `Pen.part`s with
  pivots (rules in `pets/rig.ts`) that the `.pet` CSS in globals.css animates: idle life, `react`
  cheer/oops (re-keyed), `mood="sleep"`, tap → its tricks + `petVoice`. Review rigs with
  `node scripts/learn-art.mjs pets [ids] [--big]` and gear with `… gear`; see every model and part at
  `/dev/boat` (`?night=1`).
  Kid UI: `LearnApp` → `LearnHome`/`VoyageMap`/`LessonPlayer`/`LessonDone`/`Aquarium`/`Treasures`
  (stickers · hero cards · trophies · verse vault)/`BrainGym` (the Game Arcade: brain games +
  subject games in `ArcadeGames.tsx`, records as `gym:<game>`)/`Shipyard` + `SailMode`/`DailyChest`,
  the child's boat in `boat/Boat.tsx`, activities in `components/kiosk/learn/acts/*` (one `Visual`
  renderer for all pictures; `StoryAct`, `VerseAct`, `CharacterActs` = spot/slots/reflect) and
  `code/*` (block editor + stages). Rewards: shells (`meta.ts`), sticker sets/rarity/shiny
  (`stickers.ts`), creatures (`reef.ts`: earned eggs are DERIVED from milestones, only hatches are
  stored; creatures grow with XP since hatching plus treats; one is the lesson "buddy"), badges
  (`badges.ts`, derived). **My Aquarium** (`components/kiosk/learn/Aquarium.tsx`, catalog +
  derivation in `lib/learn/aquarium.ts`) is where shells go: food packs (feeding = hearts + growth,
  3 treats per creature per day, never sickness or guilt), the Egg Shop + Mystery Egg machine (odds
  printed, every 10th roll Rare+; buying is never worse than rolling), decorations (try on in the
  tank, put away / bring back) and tank themes, and the Fish Book. Every buy is two taps ("tap
  again to buy it"). Purchases are ordinary `spend` events whose item carries a unique id
  (`food:<kind>:<id>`, `egg:<tier>:<id>`, `roll:<n>:<id>`, `decor:<id>`, `tank:<id>`) so the
  snapshot's distinct `owned` list still counts them; meals are `collect` `feed:<food>:<egg>`
  (summed per creature as `fed` in `learn_snapshot`, not in `collected`); tank and decoration
  choices are `collect` `aq:tank:<id>` / `aq:off:<id>` / `aq:on:<id>`. **The tank is alive and
  emoji-free** (`components/kiosk/learn/tank/*`): every creature is drawn from code each frame —
  `species.ts` (body plan, colors, shape keys, habitat swim/bottom/surface, speed, tap reaction) →
  `draw/fish.ts` (a spine that bends as it swims: fish, sharks, whales, seal, penguin, croc,
  plesiosaur, sea dragon) and `draw/critters.ts` (turtle, octopus, squid, crab, lobster/shrimp,
  snail, duck/swan/flamingo, frog, otter); `engine.ts` simulates and paints the tank on one canvas
  (wander/rest/dart/turn, schools that swim together, habits — peck the sand, sip at the surface,
  turtles nap, whales spout — and a quirk every half minute or so; follow a finger, a tap on the
  glass startles, sinking food the hungry race to eat and lunge for, reactions, night = sleepy;
  adaptive "lite" mode on slow tablets); `scene.ts` = 7 themes (each with its own built-in reef,
  `paintReef`, and a `themePreview` thumbnail), light shafts, caustics, plants; `art.ts` = SVG art
  for decor, eggs, food and icons (canvas + panels). `CreatureView` is a living portrait (card,
  Fish Book, hatch, the buddy on the home screen and in lessons). Non-readers get a pointing hand
  (`PointHand` in `Aquarium.tsx`: hatch → pick up food → tap the water). Shells are always the
  drawn `ShellIcon` (`kit.tsx`), never the 🐚 emoji.
  Preview every creature at `/dev/tank` (`?big=1&only=sunny,finn&stage=0..3`); a full tank at
  `/dev/learn?aq=full&tank=<id>`. Sync: **`rpc_learn_sync(p_secret, p_results, p_events)`** — results (with per-skill
  stats, kind, shells) + a ledger (`earn`/`spend`/`look`/`daily`/`collect` = hatch, buddy,
  tutorial, meal or aquarium choice, `best` = Brain Gym record; spends balance-checked, gym shells
  capped at 3 rounds/day) in `learnOutbox`/`learnEvents`, `finishLesson`/`learnEvent` in `useKiosk`.
  Parent side: Learn tab (`KidLearnView`; `LearnReport` = the week as bars against the daily goal, "Worth practicing"
  with a one-tap Send (`practice:<subject>`), ONE row per subject that opens, talk, verses, recent: a new thing about
  a subject goes inside its row, never a card of its own; `KidLearnParts` = settings + missions; `children/learn-actions.ts`,
  `lib/learn/parent.ts`; missions can be a level or `practice:<subject>`; the tab also shows
  memory verses and "talk about it" prompts); alerts via the `learn_notify` trigger →
  `/api/cron/notify-learn` (mission done, stuck 3×, goal, island, verse memorized, streak). Voice: pre-recorded clips in `public/learn-voice` (letter sounds = WAV cut from
  carrier syllables by `scripts/learn-voice/phonics.mjs`; words/lines = HLA 4-bit ADPCM,
  decoded by `lib/learn/hla.ts`); what gets recorded per grade band is `voiceLevelFor` in
  `script.ts` (unrecorded math is stitched from number words, the rest uses the device voice).
  After changing content or `script.ts`, run `node scripts/gen-learn-voice.mjs` (local Kokoro
  from node_modules — no download; incremental) and commit the clips + `index.json`.
  After adding Shipyard items, block words or SAY lines, regenerate the voice too (`allClips` in
  script.ts records every catalog name, the boat-name words and the block words).
  Preview: `/dev/learn` (`?lesson=<id>&grade=k` jumps into a level; add `&only=<activity kind>`
  for just that level's activities of one kind, e.g. `?lesson=code.factory.1&only=factory`;
  `&far=N` = the first N levels of every course are passed; `?lesson=map:<subject>` opens a subject's map,
  `map:<subject>:<lesson id>` as it opens right after that level, with the boat sailing on).
- **How Learn looks (2026-12 rework)** — ONE design system, written at the top of the Learn block in
  globals.css ("Harbor Learn — one design system"). Three materials and nothing else: **water** (the
  page, `--l-bg`; a subject lends it one hue as light, `--l-hue`), **glass** (`.l-panel`, `--l-card*`:
  dark panels with a hairline edge, `data-flat` for a plain one) and **paper** (`.l-paper`, and every
  `bg-white` / `bg-white/8x–9x` inside `.learn-root`): what a child reads and taps, warm off-white
  with dark ink, so the thing to look at is the brightest thing on the screen. **The tokens mean "the
  right one for where you are"** (paper re-defines them): `--l-ink` / `-2` / `-3`, `--l-line`, `--l-card-2`,
  and the hues as WORDS `--l-{blue,green,coral,gold,violet,orange,pink}-ink` (light on glass, deep on
  paper). A picture painted light by hand (parchment, a kitchen) needs `.l-light` so the ink inside it is
  dark. Use the tokens: never `text-white`, a hex, or a white word on a light hue (green, gold, orange,
  teal, coral fills carry dark ink; `onColor()` for a fill that comes from data).
  **Pieces**: buttons and tiles `Chunk` (kit.tsx; tones incl. `glass`; lit from above, a 2px press, never
  a ledge; text buttons are `rounded-full`, default corners live in `@layer components`), `.l-pill`,
  `.l-kicker` (a small label), `.l-meter` (`--tone`), `.l-rare` / `.l-tag` (tags). Every page under the
  home is `.l-page` and starts with `LearnHead`; tabs are `.l-tabs` + `.l-tab`, part pickers `.l-part` —
  the one you're on is paper, the rest glass. Dialogs are `.l-dialog` + a glass `.l-dialog__card`.
  Home = `LearnHome` (the next mission, the captain's card, an island per subject, a dock) and fits one
  screen. **A subject's map is ONE island at a time, and it fits the screen too** (`VoyageMap.tsx`, `.vm*`):
  a sea chart with its levels as buoys on a lane that sails around the land, the child's boat on the lane
  short of its next level (a CSS motion path; after a win it sails there and the lane turns gold behind it),
  and underneath the whole voyage as a strip of islands, any of which opens (a locked one to look at).
  Where everything sits is pure and the same every time: `lib/learn/chart.ts` (`chartFor` = rows, lane,
  sizes; `sceneFor` = the land and what swims or flies, never on a level, its stars or the lane; check-learn
  runs `chartProblems` for every island at seven wall sizes). How an island looks is its `THEMES` entry
  (lib/learn/meta.ts): the light in the water, three ground colors, and drawings by where they belong
  (`tall`, `low`, `water`, `air`). An island's `blurb` is one plain line of 76 characters at most (it's the
  chart's third line). **Collections** (Treasures, the Fish Book): what you have is lit, what's still to find is a quiet
  well with its outline, and it says "Still to find", never "???".
  **Can't use it yet = it SITS BACK**: quiet glass, never a see-through grey slab. One rule in globals.css
  covers a disabled `Chunk` with any `opacity-*` class, an answer out of play (`data-out`, set by
  `ChoiceTile`) and a group that isn't awake yet (`.l-asleep`); they light up as paper when it's their turn.
  **In a lesson** (`acts/common.tsx`): `PromptRow` is a paper pill that hugs its longest line; an idea told
  in frames (code concepts, music ideas, Boat School, stories) is `Topic` + a picture + `Caption` +
  `FrameDots` + `FrameNext`. **An explainer is `FrameStage`** (common.tsx; `ConceptAct`, `IdeaAct`): the card,
  the words and Next stay exactly where they are from frame to frame and only the picture and the words
  change; its picture is sized by `Grow … steady`, so its kind belongs in `FILL_KINDS` (LessonPlayer) and a new
  demo draws at its natural size and never picks one for the screen. Timers in a demo go through
  `useRunTimers` (a quick Next must not leave two animations running). Things to count, sort or move sit on a mat (`.l-mat`), a draggable is
  `l-drag l-chunk l-paper`, a drop zone is a dashed well, what's been put right keeps a green edge.
  **Coding** is a full-height workspace (`FILL_KINDS`): the world (`.l-world`; `Grow` in kit.tsx sizes a
  picture to its box) beside a dark console (`.l-console` + `.l-console__zone`). Every block is
  `blockFace(color, edge)` with its picture on a light tile (`BlockIcon`), a loop anywhere is `LoopBlock`,
  and the grounds are `SEA` / `MARS` (code/blocks.ts). **Arcade games** share `GameHud` + `GameTopic`
  (GameHud.tsx) inside `.l-run`: the score, what to do, a bar for the time (never a number), and right or
  wrong lands on the score so the board never jumps; the board sits in `GameBoard` (its size is settled once
  and then only comes down; a `BurstLayer` goes OUTSIDE it, or the sparks land in the wrong place).
  **The stage grows to fit** (`FitStage.tsx`; `FIT_KINDS` in LessonPlayer): it measures what the activity
  paints BY LAYOUT (`layoutSpan`: an entrance animation must not count, or a card measured mid-pop grows
  off the screen) and scales it up to 1.34×, 128px clear at each side, or down to 0.86 when it's a little too
  tall for a short wall; `stageScale` (kit.tsx) holds the scale and `useDrag` divides finger distances by it,
  so any new drag code must too. When an activity reaches the companion's corner the pet fades out (`onCrowd`;
  it looks at whatever is visibly painted there, so a new panel needs no list).
  **Use what's there before drawing a new one**: a sum is `SumRow` (`isSum`: the question IS the equation, so it
  isn't said twice), yes/no is `YesNo`, "then" between two things is `To`, a code or log window `.l-screen`, a
  card laid over the stage `.l-over`, a place to type into `.l-entry` (`.l-entry--in` = something's in it), an
  empty place `.l-well`, owned-and-out `.l-placed`, being tried on `.l-trying`, several maps side by side
  `.l-maps`. Ink on a color that comes from data is `inkOn(hex)` (lib/kiosk/colors.ts). **A piece that wears a
  color from data** (a bell, a chord, a song part, a note, a section) is `pieceFace(color)` (kit.tsx): lit from
  above, its edge a deeper shade of its own color, its ink chosen for it; never a dark outline (those are for
  the drawings). The note ladder is `Ladder` (music/kit/kit.tsx); the two landmarks on a subject's horizon are
  `Landmarks.tsx` (dark shapes, one warm light each: quieter than anything a child can tap). Four blocks to
  choose from stand in a row or two by two (`Tray` in CodeAct), never three and one. The sea under a boat is
  `AtSea` + `Afloat` (boat/AtSea.tsx; the resting wall's own sky at a set hour: `HarborScene` with children;
  `SideBoat awake` = its crew isn't asleep although it's night).
  **The finish screen** (`LessonDone`): stars and the level on the left; the chest on the right becomes the LIST of
  everything the level brought (`Prizes`: a row per thing, two small ones side by side, closer together from
  five rows), so nothing is found only by scrolling. A new kind of prize is a row there. The buttons stay in
  `.l-donebar`. Preview: `/dev/learn?done=0..3` (`&more=1` everything at once, `&more=studio` a Studio unlock).
  **Movement** (the wall's own setting): `still` runs no animation in Learn at all, `gentle` only what a finger
  starts; a new ambient class joins that list in globals.css, and anything that drifts needs a place to rest
  (`--at`).
  **Words**: plain, no shouting ("Play", "Collect", "Still to find"), no typed ✓ or → in a label (use a
  lucide icon). Lesson text doesn't shout either: a word in capitals is a name the subject really writes that
  way (AND, OR, EDM), a strong beat ("ONE two three"), a stressed syllable, or someone in a story yelling;
  a chord's step (V → I) is notation and keeps its arrow. **Learn levels are numbers** ("Learn level 4"): the sailor titles are the wall's ranks
  (lib/voyage.ts) and no trophy reuses one. A sheen (`.l-shiny`) is one slow pass and a long rest, and
  stops under Movement gentle / still. 14px is the smallest text here too. Old class names are remapped by
  the stylesheet (a hard ledge `shadow-[0_Npx_0_…]` → soft depth, near-white fills → paper), so an
  untouched corner still follows the system; NEW Learn UI uses the classes. **Before naming a new `.l-*`
  class, grep globals.css for it**: two clashes in this rework (`.l-bubble`, `.l-blank`) silently gave one
  screen another's animation and padding.
- **Harbor Learn — Music** (`music`, on by default since migration 0080; Kindergarten → 8th grade —
  grades 6–8 exist for every course now, other courses just top out at 5th): kids hear it, read it, play
  it and MAKE it. **Engine** `lib/learn/mus/*` (pure, check-learn compiles it): `types.ts` (Score =
  tracks of notes/drum hits at a bpm; MusicShow = pictures of music; IdeaFrame; rules), `theory.ts`
  (spelling in a key → staff steps, scales, solfège, intervals, chords, roman numerals, keys, Kodály
  rhythm cells `RHYTHM`: ta, titi, z, taa, tika…), `score.ts` (melody/tune/rhythm/beat/groove/
  progression/layer/then/hairpin/timeline), `songs.ts` (public-domain melodies, note-checked;
  one word part per sung note and whole bars after the `pickup` — `songProblems` in check.ts),
  `pieces.ts` (30 style + mood demos written as notes: march, waltz, blues, swing, hip hop, bossa,
  heroic, spooky…), `catalog.ts` (40 instruments + 25 drums: family, how played, range), `judge.ts`
  (taps vs. rhythm: echo is judged on SHAPE at any steady tempo; play-along forgives the tablet's
  delay), `check.ts` (beatFails/composeFails/chordFails/measureDone/strongSyllables — the SAME rules
  the screens use — plus `musicProblems` for the checker: the staff note IS the answer, every make
  challenge is solvable and not already solved, rhythms fill their bars), `song.ts` (StudioSong, its
  compiler and validation), `powers.ts` (Studio unlocks), `synth.ts` (Web Audio: every instrument
  synthesized — partials, filtered saws with vibrato, Karplus–Strong plucks, formant choir, a full kit;
  look-ahead scheduler with swing; `tapTime`/`timeOf` for timing; obeys the sound setting).
  **Content** `lib/learn/mus/content/{k1,g23,g45,g6,g78}.ts` → `lib/learn/music.ts` (ids `mus.*`,
  skills `u:<family>[:<detail>]`). Every world teaches → practices → creates: a stage's first level is
  `fixed` and opens with an `idea` (a sounding explainer); generators (`make.ts`) make the practice
  and the review; the last stage makes something (beatlab/compose/chords/measure/lyrics). Stages can
  carry `unlocks` ("drum:snare", "note:la", "inst:piano", "scale:minor", "groove:rock", "tool:chords"):
  passing the stage's last level adds it to the child's **Studio** (worlds before where a child
  starts count as learned); the finish screen shows "New in your Studio!" (`studio/UnlockCard.tsx`).
  **15 activity kinds** (types.ts `// ── Music`): idea, listen, rhythm (echo/read/beat/syllables),
  melody, staff, keys, measure, beatlab, compose, conduct, soundsort, wave, form, lyrics, chords —
  UI in `components/kiosk/learn/music/acts/*` on the kit `music/kit/*` (usePlayer = play + the beat
  being heard — it re-renders only when `step(beat)` changes, twelve steps a beat by default (every
  note starts on one); pass `step: false` only for something that glides; Staff/RhythmStrip notation
  drawn in SVG; Keyboard (multi-touch + glide), Bells, DrumPad, Ladder; MusicVisual lights
  notes/keys/beats in time; BeatGrid/MelodyGrid/ChordStrip shared with the Studio). Screen rules:
  music waits for the voice (`useWhenQuiet` from `acts/MelodyAct.tsx`, never `say().then(setTimeout)`
  — an interrupted line resolves early); play/hear toggles ignore double taps (`useTapGuard`,
  `kit/layout.ts`; PlayButton/MiniPlay have it built in); every screen fits 1280×720 (`useShortScreen`
  switches to compact sizes); a wrong or empty Check never costs a try twice (Check stays off until the
  answer changes; empty = "not finished", no miss). A `choice` can show music with
  `visual: { type: "music", m }`. Builders always have a Check button. Music levels are generated lazily
  (`buildWorlds(…, { lazy: true })`: a level's items are made when first read, same seed, same items).
  **The Studio** (`music/studio/*`, home tile when Music is on): Beat · Tune · Chords ·
  Words · Song sections · My Songs, tempo/swing/loop length/key — and a Concert (the boat is the stage,
  the pet dances, hatched aquarium friends are the audience). Songs are ledger `collect` events
  `song:<id>` with the JSON in `data.song` (newest save wins, empty = deleted; RPC caps 8000 chars;
  the snapshot returns `songs`), and the parent's Learn tab plays them (`components/app/kids/KidSongs.tsx`).
  A chord bar can be empty (`"-"` in `chords.romans`); `songMode` is the one major/minor rule for chord
  names, sound and the "fits" glow. The Studio keeps a song on ANY exit (unmount save), and taps that
  replace work (grooves, scales, a shorter loop, removing a drum) offer Undo. Level `unlocks` must be
  things the Studio can show (`unlockProblem` in `powers.ts`, run by both checkers — no 3/4 or 6/8
  grooves: the beat grid is 4/4).
  **How the Studio fits a wall**: Beat and Tune fill what's left of the screen (`.l-page--fit` + `Fill`, which
  hands the grid its height; `beatBoardMin`, `least` = the smallest a row may be), so nothing scrolls while a
  child is making something; drums, instruments, keys and scales are chosen on a `PickBoard`; a tool not
  learned yet says which island brings it (`LockNote`). `songPlan` / `sectionAtBeat` (song.ts) say which
  section is playing, for the whole-song play and the Concert (a night stage on the water). Shared pieces for
  the activities are in `music/kit/kit.tsx`: `HearFirst`, `EarButton`, `Remark`, `Turn`, `Tries`, `RuleChip`.
  The pet in a lesson grooves to any music playing (`useMusicPlaying`). Arcade Music tab: Rhythm Rush,
  Simon Sea, Note Ninja, Pitch Pirates (`music/games`). Instrument drawings: `music/art/instruments.ts`
  (`node scripts/learn-art.mjs instruments` renders a sheet). Check content with
  `node scripts/check-music.mjs [k1 g23 …]` (fast, per band) and the full `check-learn.mjs`; hear and
  see everything at `/dev/music` (`window.__music.meter()` reads the output level — the Browser
  pane can't play sound to you). Grades 6–8 read on their own (voice "keys").
- **Grounding = a switch (0094/0095/0097)**: the phone's "Ground" switch (`GroundSwitch` in
  `components/app/kids/KidTodayParts.tsx`, on each Today kid card and the kid page). Switching it ON opens
  "Until when?" (`GroundSheet` → `groundUntil` in hub-actions): until a grown-up switches it off (`ends_on`
  and `ends_at` null), or until a day and a time in the family's zone (**`ends_at`**, 0097); switching it OFF
  is one tap (`setGrounded(childId, false)`). The row has `pause_rewards`, `pause_screen_time` and `pause_fun`
  on. Groundings counted in days (`ends_on`) still work. **Who is grounded is ONE rule**:
  `activeGroundingFor(groundings, childId, now)` on the wall (pass `trustedNow(state)`, so a tablet clock set
  ahead can't end it) and `groundingInForce(row, now, todayKey)` for anything that reads rows (lib/today.ts,
  lib/kid.ts) — a grounding is over the minute `ends_at` passes, whatever its row says; the pulse then marks
  it `ended`. **The kid sees how long**: the banner says "Grounded until 6:00 PM" and "2 hours 10 minutes to
  go" (`untilWords` / `leftWords`: never seconds, it isn't a countdown), the ring round its mark drains
  (`groundingLeftShare`), an open-ended one says "A grown-up decides when it ends", their rewards say when they
  open again, and for two minutes after it ends the wall says "Your grounding is over"
  (`groundingJustOver`). **The way back** (`child/GroundedPath.tsx`, in the banner and in the store's time-off reward):
  the grounding drawn as one path from the grounded color to the kid's own, their face at the end, a sprout
  for "now" and a dot per hour, or per day, to go (`groundingRoute`, `routeMarks`). **Stars for time off (0098)**: a family's choice
  (phone: Rewards → "Time off for stars"; `households.settings.groundedTimeOff {on, stars, kind minutes|percent,
  amount}`, `readTimeOff`). The wall shows "Hold: take 1 hour off" or "12 more takes 1 hour off"
  (`timeOffOffer`, `child/useTimeOff.tsx`); the trade is ONE server call that needs the internet —
  `kiosk.groundTimeOff` → `/api/kiosk/time-off` → `kiosk_ground_time_off(secret, child, op)` (service role
  only): the price comes from the settings, never the wall; stars and the new `ends_at` move together;
  `groundings.earned_back_min` grows; at most HALF of the grounding as first set can be earned back; the
  same op twice does nothing. The finish line on the path moves closer and the far stretch turns the kid's
  color. It asks for the PIN when the family has a grown-up OK rewards (lib/rewards.ts); otherwise it's a
  press and hold and the grown-ups' phones are told ("moments"). **A trade is always whole (0099)**: never the
  last few minutes for the full price. With less than one trade left to go (or a share of what's left under
  15 minutes, `TIME_OFF_LEAST`) the offer's state is `soon` ("Almost there") and the server answers `soon`
  without charging. **Grounded, the store still OPENS** (`StoreView`): a grounding pauses a kid's REWARDS
  (`pause_rewards`; only the wall reads it), not the door. They sit on the shelf marked paused with when they
  open again (a tap says so), and time off is the one reward that's open, at the top
  (`child/TimeOffReward.tsx`: what it costs, "335 now, 235 after", the way back, then a hold or "Ask a
  grown-up"). No end time, or the choice switched off: just the paused shelf. Checks:
  `node scripts/check-schedule.mjs` (section 3). Preview: `/dev/wall?view=child&grounded=1&for=180&trade=20`
  (`for` = minutes to go, `-1` = just ended; `trade` = the price, `share=25` = a quarter of what's left instead
  of an hour, `stars` = their balance, `earned` = minutes earned back, `ask=1` = PIN, `rewards=N` = a store
  with N rewards); tap Store on it for the grounded store.
  Steps a parent marks **Fun** (`routine_steps.is_fun`; the editor's "Fun step" switch) are paused while
  `pause_fun`: ONE rule in `lib/kiosk/grounding.ts` (`funPausedFor`, `stepPaused`, `stepsToFinish`) used by
  ChildView, `childStatus.ts`, the Lantern (`routineProgress(…, childId)`) — and mirrored in `lib/kid.ts` +
  `lib/today.ts` for the phone. Paused steps show locked, can't be checked off, and never hold a routine open.
  While grounded the kid's whole screen turns amber (`GROUNDED_COLOR`), every step carries a reminder (🌱),
  the banner shows "Showing you're ready: X of Y steps today", and the coach speaks + shows a line per step
  (`lib/kiosk/coach.ts`: short, effort-praise, age-banded little ≤6 / middle 7–8 / big 9+, never shaming; three
  taps on paused fun in 30s → a breath line). Finishing EVERY routine that day sends the system request
  `grounded_done` (once per kid per day) → push "finished every routine today" → "Lift grounding" in Needs
  you (`decideRequest` approve ends it). System request kinds live in `SYSTEM_REQUEST_KINDS` (lib/command.ts),
  never in the kid's ask menu. Every coach line must be in the voice library: `node scripts/check-coach.mjs
  --write` then `node scripts/gen-voice-kokoro.mjs`. Preview: `/dev/wall?view=child&grounded=1`.
- **Tide — how the wall looks and moves (2026-12 polish)**. The kitchen wall is an **iPad** (Safari):
  check layouts at 1180×820 and 1080×810 (plus 1366×1024, portrait 820×1180, 1280×800/720). It keeps its
  screen on with a Wake Lock (`lib/kiosk/wakeLock.ts`; the tablet's own Auto-Lock should be Never — no page
  can wake a locked iPad). **Motion**: everything eases like water (`--ease-tide`, `--ease-drift`,
  `--spring-soft/pop`; `.tide-in/.tide-fade/.tide-side/.tab-in`, staggered by `--i`), ambient motion is
  slower than a breath and transform/opacity only, nothing flashes or turns red. A grown-up can turn it
  down per wall (Settings (behind the PIN; "Parent menu" in older notes) → Movement: `lib/kiosk/wallPrefs.ts` → `html[data-motion="gentle|still"]`; new
  ambient animations must be added to that list in globals.css) and switch the routine bells off.
  **Kit** (`components/kiosk/ui.tsx`; its small size is 44px tall like everything else; `KEmpty` is the one
  empty state, sized to read from across the room): `KPageHead` (every tab's title row), `KMeter`, `KColumns` (cards
  flow into columns and STAY in their column), button variant `panel` (a button sitting on the sky),
  `KSheet` (portals to the wall root). **fx/**: `CheckDot` (the one checkbox) + `useSoftChecks` (a tick can
  be taken back for 5s, then it's saved), `DrawCheck`, `Ring`, `Rolling`, `useGlide`, `useBox` (measure),
  `useSwipe`, `WallPortal`, `TouchWater`, `transition.ts` (`moveScreens` = View Transitions between the
  wall and a person's page; `zoomPhoto`). Gotchas: wrapper animations use fill-mode `backwards`; Tailwind's
  `translate-*` classes set the `translate` property, so never repeat that offset in an inline `transform`
  (the element moves twice); anything
  with `container-type`/filters/transforms traps `position: fixed` (portal it); `cn` drops `leading-*`
  that comes before a `text-[..px]`.
  **Right now** (`lib/kiosk/routineDay.ts`: `nowBoard`/`kidNow`/`stepPlan`/`routineBlocks`;
  `wall/RightNow.tsx`): while a routine's time is open, Today is every kid's next step with one button,
  the time left as water (the lane, with the kids' own boats on it), a soft bell at open / 10 / 2 minutes,
  and the wall stays lit. **A kid's
  own screen** (`child/*`, `step/StepStage.tsx` + `useStepBook`, `Voyage.tsx`): one big step, their own
  boat sailing to the lighthouse, the whole day down the side, "Oops" for 5s; visual timers
  (`lib/kiosk/kidTimer.ts`, `TransitionTimer`, `wall/KidTimers.tsx`) keep running on any screen; calm
  (`calm/*`: a sea that breathes). **Tabs**: Chores (`ChoresBoard`: a card per person), Kids (doors with
  each kid's boat + Learn), Lists (a long grocery list sorts by aisle — `lib/aisles.ts`, shared with the
  phone), Meals (a menu board), Calendar (the whole day fits, with room under the last thing; "now" is a tide line
  and its boat sits beside the hours, never on an event's words; swipe), Photos
  (`photos/PhotoStage.tsx`: never more than two photos decoded; a photo grows out of its tile).
  **At rest** (`components/kiosk/rest/*`, replaces the old screensaver): `RestScreen` = the family's
  photos, or `HarborScene` — the sky that's really outside (`lib/kiosk/sky.ts`: sunrise/sunset for the
  family's place, moon phase, palettes that drift through the day, weather as clouds/rain/snow/fog), the
  lighthouse coming on at dusk and each kid's boat as far along as their day; on top, the time, what's
  next and one quiet line (`restWords.ts`). `SleepScreen` (quiet hours / the Sleep button) = a dim
  wandering clock, "Morning is at 6:30", a 40-minute dawn, ocean sounds. `RestLayer` lingers 650ms as it
  fades (`useLinger`) so the waking touch can't land on the wall underneath; `data-stay-resting` on a
  control means touching it doesn't wake the wall; a pop from a phone wakes a resting wall.
- **Grown-ups and grandparents (0096)**: a grown-up's page on the wall (`ParentView.tsx`, engine
  `lib/kiosk/personDay.ts`) leads with the ONE next thing and one Done button, and every finished thing
  says WHEN ("Morning pills · 8:12 AM" — times live in `state.doneAt`, stamped by `completePersonStep` /
  `markChore`). The order is one rule (`personDay`): open now → overdue → any time → later. A person's
  routine may have `start_time`/`end_time` (phone: Family → their routine → "Time of day"): it's on
  Today's schedule and the resting screen (`routineBlocks` includes grown-ups, `grownUp: true`), and the
  wall wakes + rings when it opens (`openPersonRoutines`). `people.settings.easy` ("Larger, simpler
  screen") = bigger type, fewer things; role `grandparent`. **A home of one grown-up** gets their day as
  the Today tab (`ParentView embedded` + `HouseTiles`), and the Kids tab hides in any home without kids.
  **Sync**: `kiosk_snapshot.person_completions` is the COMPLETE last two days every pull (never a delta),
  so `applyPull` sets today's person steps to exactly server ∪ unsent-outbox — one un-marked on a phone
  comes off the wall (chore ids are left to `chore_completions`). Phone: Today's "Grown-ups" cards
  (`components/app/today/GrownupNow.tsx`; `TodayModel.grownups`), a sheet to mark/un-mark for them
  (`markPersonStep` in quick-actions — same `client_op_id` the wall writes), and "Needs you" raises a
  routine past its time (`NeedItem kind: "overdue"`). Steps typed without a picture get one
  (`lib/step-icon.ts`). **Running late → a push to whoever looks after them**: `lib/late.ts` (pure: `lateAlertOn`
  = a grown-up's choice per person, `people.settings.lateAlert`, else on for a grandparent or the larger
  screen; `routineStanding` over the ONE phase rule `routinePhase` in personDay.ts; news from 5 minutes to
  2 hours past; the words) and `lib/notifications/late.ts` (run by the pulse every 15 minutes: once per
  person, routine and day via `notification_dispatch_log` kind `late`; then `late_done` = "…is done" when
  it's finished the same day, replacing the alert on the phone through `notify`'s `tagKey`; the person's
  own login gets it in their own words; a wall that hasn't checked in for 10 minutes is said). Notification
  kind `grownups` ("A grown-up's routine runs late"); the switch is Family → the person →
  "Tell us when a routine runs late" (`setPersonLateAlert`). A new notification kind is on by default,
  except for someone who switched everything else off (`mergePrefs`). **After touching personDay.ts,
  lib/late.ts or the pull merge run `node scripts/check-person-day.mjs`.** Harbor is an organizer, not a
  medical device — never claim more.
- **What a kid can't do by mashing or guessing (2026-12)**: a second tick inside 10 seconds is a rush
  (`useStepBook`: `rushing`) and the big button becomes a **press and hold** (`fx/HoldButton`, `useHold`: water
  fills while the finger stays down; a quick tap just laps and sways) until 20 seconds pass without one.
  A watched grown-up's own steps take a hold too in a home with kids (`holdToCheckOn` in lib/late.ts;
  Family → the person → "Press and hold to check off"). **Ask**: one of each kind waiting at a time, three
  at most (`AskGrownup`; "I need you" comes back after 10 minutes, the rest after 2 hours), and the server
  doesn't push the same ask twice inside five minutes (`notify-request`). **PIN**: one count for the whole
  wall, kept across dialogs and reloads (`lib/kiosk/pinTries.ts`; five free tries, then 30 seconds
  doubling to five minutes). **Routines come first** (each kid's `settings.routinesFirst`, on by default;
  phone: kid → About → On the wall): while `kidNow` has a routine open with steps left nobody STARTS Learn.
  **Rewards**: the wall asks for the PIN before stars are spent when `rewardsNeedOk` says so (lib/rewards.ts:
  the family's choice on the phone's Rewards page, else on with 2+ kids; only when a PIN exists), so a
  sibling can't spend someone else's. **Lists**: 80 characters, no doubles, and "Clear these" has an Undo. Every tappable thing on the wall
  gives under the finger (`fx/PressFeel`, one listener, also mounted in the phone layout; opt out with
  `data-no-press`). The wall's tabs arrive from their side of the rail (`main.tab-in[data-from]`). Two
  siblings that swap an item between them must not share a `key` (React reuses the element and its
  entrance never plays: that was the grown-up page's "done at" line).
- **Rules of the day (2026-12 edge cases)** — each lives in ONE place:
  **A grounded kid's earlier bedtime**: `children.settings.groundedBedtime` (phone: kid → About → "Bedtime
  when grounded", needs a `bedtime`). While they're grounded `effectiveSchedule` (lib/kiosk/schedule.ts →
  `groundedBedtimeShift`) opens AND ends the routine that IS bedtime (its window holds their usual bedtime, or it's a
  bedtime routine by name ending within 45 minutes before it) that much sooner, and reports it as `earlier`; nothing else moves (not the late routine after a night
  out, not mornings). Server callers pass `{ children, grounded: [ids] }` in the schedule context (the
  family's day decides who's grounded); the wall passes its snapshot. **Days off school**
  (`households.settings.days_off` = `[{from,to,label?,who?}]`, lib/kiosk/dayOff.ts): on a day off a
  school-day routine (3+ weekdays, no weekend) rests, a weekend-only one runs, anything else keeps its own
  days — `runsToday(days, tz, date, { list, childId })`. Phone: Today → "Days off school" (one switch for
  today, a sheet for a break or one kid home; `setDayOffToday` / `addDaysOff` / `removeDaysOff`). The wall
  says so on Today and at rest. Grown-ups' routines ignore days off. **Grounded = no pure play**: the
  Arcade and free sailing in Learn rest (`LearnApp funPaused`), lessons stay open. **House modes do what
  they say**: a mode with `hidesPlay` (Homework, Bedtime, Screen-free) rests the Arcade, free sailing, the
  after-routine game and the store (`resting`); `pausesRewards` rests the store. The mode is named in the
  wall's rail (`WallRail mode`) and a kid's top row (`ModePill`) — icons in `components/ui/mode-icons.ts`.
  **Learn sleeps at night** (`settings.learnRestsAtNight`, default on): during the wall's quiet hours nobody
  starts Learn (`ChildView learnAsleepUntil`). **A photo frame with no photos to show** (offline, never
  fetched) becomes the harbor after 7s. **Birthdays** are said on Today, at rest and on the kid's own
  screen. **After touching schedule.ts, dayOff.ts or `runsToday` run `node scripts/check-schedule.mjs`.**
- **First run** (`PairingScreen` → `LightingMoment` → `PinSetup`) sits on `rest/NightHarbor` (the
  `HarborScene` with `lamp` forced dark, then lit). The lighthouse is lit for every tablet connected in
  this sitting (`justPaired` in KioskApp), also when the family already has a PIN and there's no PIN
  step. `HouseRules` is a real page; a pop from a phone is `.wall-pop` (line icon or the family's
  picture, never an emoji).
- **Harbor shows people around (2026-12)** — `components/kiosk/tour/*`, flags in `lib/kiosk/tour.ts`
  (kept on the device, like wallPrefs). ONE mechanism (`tour/spot.tsx`): `useSpot(selector)` finds a
  named part of the screen (parts carry `data-tour="tabs|utilities|people|main|kid-door|kid-stars|
  kid-break"`; several elements with one name are lit as one), `Lens` glides a clear window onto it
  while the rest dims, `TourCard` stands beside it (`place`: beside a small part, inside the corner of
  a big one, the middle when there's no part). CSS `.tour*` in globals.css; nothing pulses, the lens
  moving is the attention; the one moving extra (`.tour__tap`) is off under Movement gentle/still.
  **The wall's look around** (`WallTour`, steps built for THIS family by `wallTourSteps`: no people
  step for a home of one, no kids step without kids): offered once on a tablet that was just connected
  (`offerWallTour` at pairing → `wallTourWaiting`), replayed from the wall's Settings → "Show me
  around"; the wall underneath can't be touched meanwhile, idle steps it aside, and it counts as busy
  for the self-update. **A kid's first time** (`KidIntro`, in ChildView): four short lines (the button,
  the boat, the stars, the break), each read aloud and kept in `KID_INTRO_LINES` (lib/kiosk/coach.ts,
  so `check-coach` holds them in the voice library); automatic only for a kid with no stars, no streak
  and nothing ticked today who hasn't seen it on this tablet, or when a grown-up picks "<kid>'s screen"
  under Show me around; parts that aren't on screen are left out. A new part worth showing = a
  `data-tour` name + a step; never a second overlay system. Preview: `/dev/wall?tour=offer|replay`
  (`&fresh=1` = a wall with nobody added yet, `&solo=1`), `/dev/wall?view=child&now=1&intro=1`.
  The wall's Settings also says whether it's on the newest version (`VersionLine`: "Load it now" is the
  same plain reload the wall does by itself), and its Done button is the sheet's footer.
- **What a PIN is for (2026-12)**: kids fetch a grown-up, say "I need the PIN" and have forgotten why.
  So `ParentGate` takes an `ask` (`lib/kiosk/pinAsk.ts` → `PinAsk`: `whoId`, `lead` "Milo is asking for",
  `what`, `pic`/`icon`, `facts` ["10 stars", "290 left after"], `does`, `resume`) plus a `face`, and shows
  it before the keys (wide wall: reason left, pad right — `.pin-gate[data-ask]`, `.pin-ask*`). EVERY prompt
  passes one (store reward, time off, an approval step on a kid's screen / the Today board / a bedside
  screen, an approval chore, medicine, `SETTINGS_ASK`): a new PIN prompt without an `ask` is a bug.
  While a pad with a kid's ask is up the wall holds off resting for five minutes (`askPadOpen` in
  KioskShell's idle rule). A pad swept away unanswered (the wall went back to Today) is kept for half an
  hour (sessionStorage) and shown by `wall/WaitingAsks.tsx` above every tab: "Milo is waiting for a
  grown-up · Movie night · 10 stars · asked 6 minutes ago" → *Enter PIN* → `resume` (`PinResume`) opens
  that kid's screen with the same pad up (ChildView `resume`: step/chore → `approving`, reward →
  StoreView `resumeItemId`, time off → `timeOff.ask()`; a grown-up's chore just opens Chores). X (or
  closing the pad) puts it away. Preview: `/dev/wall?view=today&waiting=1`; the whole flow:
  scratch `ask-idle.mjs` (six minutes).
- **ADHD support (2026-12)** — one switch per kid: `children.settings.focus` (phone: Family → the kid →
  About → *ADHD support*, `KidFocusCard`; under it `focusClock` = *Time ring and bell* (on unless
  switched off: many of these kids are anxious too) and `focusTell` = *Tell me when they're stuck*;
  `setFocusForEveryKid`). It's off by default and **the wall never prints the word**.
  **The rules are pure** (`lib/kiosk/focus.ts`; its header says how sure the research is about each
  piece — one step said aloud and self-monitoring are well supported, the ring / bell / if-then plan are
  reasonable and less tested, and a short move break is NOT shown to help focus (≈20 minutes of exercise
  is): **say no more than that anywhere**, never "treats"). `node scripts/check-focus.mjs` checks them.
  **What changes for that kid**: (1) a routine starts with *Let's go* (`focus/FocusStart.tsx`;
  `markStarted`) — nothing is timed for a kid who isn't there; (2) the step is said aloud as it arrives;
  (3) timed kids get a clock per step (`lib/kiosk/focusClock.ts`, one per kid, held by the wall;
  `stepAllowMin`: the step's own minutes + 1, else a fair share of the routine's time, 2–5 minutes; none
  for a fun step or one done with a grown-up) drawn by `StepStage clock` as a ring + "4 min" (whole
  minutes, never seconds); (4) **the bell** (`focus/useFocusWatch.ts`, mounted in KioskShell and
  OutpostShell, so it works on any tab and wakes a resting wall): when the time is used up it plays the
  bell and says the step again (the step's own line, so it's the recorded voice; never a name in front,
  which nobody recorded), the card shows "Still doing this?" + *Still going* (answering = more
  time; a touch on their step answers too), three bells at most, three minutes apart, then ONE system
  request `focus_stuck` (`SYSTEM_REQUEST_KINDS`; once per kid, routine and day; `notify-request` →
  category `routines`; Today's Needs you shows it with *Got it*; only news for 45 minutes; never counts
  against the kid's asks, never pops on the wall). Quiet hours: seen, not heard; nothing rings during a
  calm-down. (5) Praise is for what they DID: `FOCUS_ONTIME`, or `FOCUS_BACK` after a bell ("You came
  back to it") — drifting is never named (`howItWent`; a tick inside 20 seconds gets the plain cheer).
  (6) On their own screen the day's list steps aside (`.kid-body--solo`; *My day* brings it back for 25
  seconds), the dock is Break · Move · My day while a routine step is up, and the Learn switch is gone
  while a routine comes first. (7) *Move* (`focus/MoveBreak.tsx`, `MOVES`): one counted move, slow ones
  from 6 PM or in Bedtime/Quiet mode, then the step is said again; it rests four minutes. The Today board
  (`RightNow`) does 1–5 on each kid's card (`FocusKeep` keeps a card's step timed). New spoken lines go
  in coach.ts (`check-coach --write`, then `gen-voice-kokoro`). Preview:
  `/dev/wall?view=child|today&now=1&focus=1` (`&zero=1` nobody has begun, `&bell=1` the bell rings a few
  seconds in), `/dev/kid?tab=about&focus=1`.
- **Slips, and the bin (0100, 2026-12-15)** — for a kid who keeps breaking rules or forgetting
  things. **ONE set of rules: `lib/slips.ts`** (pure; its header says how sure the research is about
  each piece — a few named daily goals with a reward are well supported; a visible list of mistakes,
  streaks and multi-day earn-backs are NOT tested; **say no more than that anywhere**, never "proven",
  never a treatment, the log is "a family's notes"). `node scripts/check-slips.mjs` checks them.
  **A slip** (`slips`: label + picture + `fix` = what makes it right, a grown-up's `note` that never
  reaches a wall, `happened_at`, `fixed_at`/`fixed_by`, `sent_back_at`, `level`) is by itself a RECORD.
  What it sets off is the family's plan, and what decides a good day is the day's score (next bullet). A family's named slips are `house_rules` rows of kind **`slip`** (title =
  what happened, detail = what makes it right); a slip can name an ordinary rule too; a family with
  none gets `SLIP_STARTERS` (`slipChoices`): Harbor's own list, about thirty, by area (`SLIP_AREAS`:
  picking up, routines, listening, kindness, screens, honesty, safety), each with a level; the phone's
  House rules has a picker (`StarterPicker`) and `SLIP_FIRST` is the nine a family starts with. The
  evening check is `goodDayMinute` (half an hour before bedtime, else 7 PM). A slip nobody fixed lapses from the kid's screen after 3
  days (`SLIP_OPEN_DAYS`); never more than 8 a day (`SLIP_DAY_MOST`, also in `slip_apply`); from 5
  the phone offers a calm breath instead. **The bin** (`bin_items`) ALWAYS has a clock: `ends_at`
  (3 days at most; the DB refuses more than 4), one decision of up to 3 things, nothing added while
  one runs, and `early_on_fix` brings it back once something was made right since it went in and
  nothing is left (`bin_settle` + the `slips_settle_bin_t` trigger = every writer; `binStatus` reads
  the rule the same way, so an offline wall is right too). A kid's things are
  `children.settings.things`; never a need. **Private**: slips show on the kid's OWN screen
  (`slips/SlipStrip` in ChildView → `slips/SlipsView`: cards with a press-and-hold "I made it right"
  and what each cost, the day as a score, the week as bars, "Working on" = `settings.slipFocus`, the bin
  `slips/Bin`); the Today board shows a count of what's left to make right ONLY when
  `households.settings.slipsOnBoard` (`slipsOnBoard`, off by default). **Sync**: the snapshot carries
  `slips` (15 days) and `bin_items` as COMPLETE lists every pull, without the note (`withUnsentSlips`
  keeps what the wall did and hasn't sent); push categories **`slip_ops:fix`** (the kid) and
  **`slip_ops:add`** (a grown-up at the wall: Settings → *Log a slip*, or the Slips page behind the
  PIN) are in `categoryOf` AND the RPC's `accepts`. **Phone**: Today row → *Slip* (`SlipSheet`:
  one tap per named slip with a *+1* star for "caught doing it right" beside each; *Something else*),
  kid page → *Slips* tab (`KidSlipsView` over `lib/slips-load.ts`: the score, to act on with what each slip
  set off, *Steps* = give one by hand or take one back, the bin `BinSheet`, *Keeps slipping* → a
  routine step `applyCue`, two weeks of patterns, the kid's own good-day line, *Share the notes*), House rules → *Slips* + the Today-board
  switch; actions in `app/app/(parent)/slips/slip-actions.ts`. Notification kind **`slips`**
  (`/api/cron/notify-slip` from the `slips_notify` trigger for a kid's fix and wall-logged slips;
  the action tells the other grown-ups; the pulse tells when a thing is due back and a good day).
  **The AI helper** (`lib/ai/slips.ts`, `/api/ai/slips`, UI `components/app/slips/Coach.tsx`): for the
  grown-up only; "Write it up" (a parent's own words → the two lines for the kid's screen, a guess at
  why, what to say, what to set up next time with one-tap applies checked against the kid's own
  routines) and "Read these two weeks". It only suggests; nothing is logged or changed by the model.
  Key: the family's `ai_config` or the server's **`ANTHROPIC_API_KEY`** (`serverEnv.anthropicApiKey`;
  `coachOn`), model `claude-opus-5-5` with structured output and a server-side fallback, 40 asks a
  day per family, the kid's name is never sent (`{name}`). New spoken lines: `SLIP_LINES` in coach.ts.
  Previews: `/dev/wall?view=child&slips=2&fixed=1&week=1&bin=1|2|back&board=1`,
  `/dev/kid?tab=slips&coach=1&bin=1`, `/dev/today`.
- **The behavior hub: what a slip brings, and the day's score (0101, 2026-12-16)** — two more pure
  modules beside `lib/slips.ts`, each with a header that says how sure the research is (**say no more
  than they do**: "the same every time", never "proven", never "works better than a parent"; the 60/40
  split, the sizes and the three parts of the day are Harbor's own choices). Checks:
  `node scripts/check-behavior.mjs` (and `check-slips`).
  **Levels**: `slips.level` / `house_rules.level` = 1 small (forgot it, left it undone) · 2 a rule ·
  3 serious (`SLIP_LEVELS`, `slipLevel`; an ordinary house rule logged as a slip is 2).
  **The plan** (`lib/discipline.ts`; `households.settings.discipline`, off until a family chooses one;
  phone: More → *Behavior* → *What a slip brings*, `PlanSheet`: *Notes only* / *Steady* / *Firm*, sized by
  `typicalStep` = what a finished step earns in THIS house, then every detail): `{on, stars {rule,
  serious, undone}, cap, fast, ladder off|ask|auto, rungs [{at, do}] (≤3), serious, jobs, until, from}`.
  **The DATABASE issues everything** (so a phone, a wall and any future writer do the same):
  `slips_discipline_t` → `slip_discipline` on insert (a rule or serious slip's stars via `slip_charge`:
  never below zero, never past the family's cap or a third of the kid's usual day, nothing from a kid
  who hasn't been earning or is under `from`, default 7; the day's steps when `ladder` is `auto`; a
  serious slip's own step) → `consequence_issue(slip, calm|job|bin|ground, rung)` (a calm-down =
  a `corners` row; a make-up job = a one-off 0-point approval chore, one a day, in turn; the bin = the
  first of the kid's `things` until `until` next morning, 3 hours under 8, one clock at a time, a job
  instead when they have none; grounded until morning). A SMALL slip costs nothing when logged;
  `slips_left_undone` (the pulse, at the evening check) charges one still not made right.
  `slips_discipline_u`: made right inside `fast` minutes gives half the stars back (never a serious
  one's), "not yet" takes them again, removing a slip undoes all it set off. Everything is a row in
  **`consequences`** (`kind`, `stars`/`back`, `label`, `ref_id`, `rung`, `undone_at`; read-only RLS) and
  can be taken back (`rpc_undo_consequence`) or given by hand (`rpc_issue_consequence`; phone actions
  `takeBack` / `giveStep`, also what the sheet's "ask" step uses when `ladder` is `ask`: `logSlip`
  returns `ask`). A consequence is over by the next morning by construction: never add a longer one.
  **The day's score** (`lib/grade.ts`; `households.settings.score {on, good, great, number}`, on by
  itself while a family is using slips: `scoreOn`): 60% DOING = done ÷ (done + came due and wasn't),
  from `countDay` over each surface's own routine rows (an open routine holds nothing against anyone;
  things with no time of day come due at the evening check) + 40% HOW IT WENT = the day in three parts
  (`DAY_PARTS`), each earning its point unless a slip takes some (a third / half / all by level, half
  of that back once it's made right). No score before anything has come due; never a letter or a
  failing word (`LEVEL_NAME`: great / good / close; under that, "Keep going"). A good day = at or over
  the kid's OWN line (`lineFor`: `children.settings.scoreLine`, else a little under their own last
  two weeks, 70 until five days are kept); a serious slip left open is never a good day. Adapters:
  the wall `lib/kiosk/dayScore.ts` (`kidDayScore`, works offline), the phone and the pulse
  `lib/today.ts` (`TodayKid.score`) and `lib/slips-load.ts`. The pulse (`settleSlips`) keeps each day
  in **`day_grades`** at the evening check (stars by level via `slip_good_day`, then `settled()` makes
  every screen say what was really given) and again as the day ends (`final`). Wall: `SlipStrip`
  carries the number, `SlipsView` = "My day so far" (`ScoreCard` ring with the line notched on it,
  `WeekCard` bars, what each slip cost or will cost, "What a slip brings" = `planLines(…, "kid")`,
  which says only what applies to THAT kid). The snapshot carries `consequences` (3 days) and
  `day_grades` (15 days) as COMPLETE lists. Phone: `/app/behavior` (`BehaviorHub` over
  `lib/behavior-load.ts`: every kid's ring, slips and standing consequences with *Take back*, the plan,
  the score's switches, and `easeSigns` = when a plan looks like too much for one kid — the page says
  ease off, never push harder). Previews: `/dev/wall?view=child&slips=3&fixed=1&week=1&plan=steady|firm&score=1|hide`,
  `/dev/settings?view=behavior&plan=off|steady|firm&score=0`, `/dev/kid?tab=slips&plan=firm`.
- **Colors that mean something, and the school color chart (0102, 2026-12-16)** — `lib/signal-colors.ts`
  is the ONE list of seven (`SIGNAL`: pink, purple, blue, green, yellow, orange, red; `sig(key)` = the
  `--sig-*` stylesheet variable with the hex as a fallback; check-behavior holds the stylesheet and the
  list together). They carry meaning only, never decoration or identity, and never alone: the word is
  always there (DESIGN.md §2). **Slips wear their level's color** (`SLIP_COLOR`, `slipColor` in
  lib/slips.ts: yellow small · orange a rule · red serious · green made right): the wall's slip card
  (`.slip[data-level]`, the level written in `.slip__level`, a green "I made it right"), the kid's band
  (the biggest thing still open), the parts-of-the-day chips, the plan's lines (`planLineLevel`), the
  wall's picker and the phone's `LevelTag` / `levelTint` (`components/app/behavior/parts.tsx`).
  **A school color chart** (`lib/color-chart.ts`, pure; its header says what the research supports: a
  report from school with a reward AT HOME is the daily report card, the best-supported thing here; the
  classroom clip chart itself is not tested — so a color can GIVE stars and never takes any, and Harbor
  adds no consequence for a hard color): a kid's own setting `children.settings.colorChart {on, board,
  colors [{key, name, stars}]}` (`readChart(settings, familyUses)`; the school's own names; `board` =
  show the week under their name on the wall's Today, on unless switched off). **Once ONE kid's chart is
  switched on, every kid has one by default** (`familyUsesColors`: pass it to `readChart` everywhere),
  until it's switched off for a kid; it works as a family's own "color of the day" as well as a school's + **`day_colors`** (one row per kid and day:
  `color` key, `stars` already given for that day; RLS: the family reads and writes). The phone sets it:
  Today → the kid's row → *Color today* (`SchoolColorRow`: one tap, tap again to clear) or any
  school day on the kid's Slips tab (`ColorChartCard`, which also has the chart's setup);
  `setDayColor` settles stars by the DIFFERENCE through `rpc_parent_adjust_points` (so changing a color
  never gives twice) and says a star-earning color on the wall like any praise. The wall only shows it:
  the snapshot carries `day_colors` (15 days, COMPLETE list), `chartWeek` = Monday to Friday (the week
  just ended, at the weekend), drawn by `slips/ColorWeek.tsx` (`ColorWeek` under the kid's row in
  TodayView and on their Right-now card when `board`; `ColorStrip` = the band on their own screen).
  **Every kid is always on Today**: `nowBoard` only holds the kids whose routine is open this minute,
  so the board draws everyone in the family's order: a card for a kid whose routine is open, their spot
  for one whose isn't (next bullet). Never let a kid drop off the Today screen because their routine's
  time has passed.
  Previews: `/dev/wall?view=child|today&colors=1|2`, `/dev/kid?tab=slips`, `/dev/today`.
- **Today is the kids' board (2026-12-15)** — kids live on Today, so everything of theirs is there and
  nobody has to open a screen (or get in someone's way) to do it. **A kid's spot** (`wall/KidSpot.tsx`;
  what's on it is pure: `spotDay` in `lib/kiosk/crew.ts`): theirs all day, in the family's order —
  face + ring (their day), stars, days in a row (`activeStreak`, from two), their week of colors, the
  chores that are theirs today AND ones anyone can take, each ticked right there (`ChoreLine`:
  the whole line is the button; `wall/useChoreMarks.tsx` = the Chores tab's rules: saved after five
  seconds, a tap takes it back, an approval chore opens the PIN pad with its `ask`; a check just made
  stays where it was, `fresh`, and goes to the end once saved), a routine to catch up on or one with no
  time ("3 steps left": that opens their own screen), what's next for them (the next routine, their
  next event), what they're saving for (`savingFor`: a goal, else the nearest reward out of reach, as
  its picture + a meter; nothing while a grounding pauses rewards) and their own boat at its berth
  when there's room. **The rows that are drawn are the rows that fit**: KidSpot measures itself
  (`useBox`) and counts with `SIZES` (dense · normal · roomy), which mirror `.spot[data-size]` in
  globals.css: change them together. A tap on the head opens their screen.
  **Between routines** (`Schedule` in TodayView, `.today`). **Three or four kids each get a full
  column of the wall** (`STACK_FROM`/`STACK_TO`, `.today[data-stack]`: the owner found spots squeezed
  beside the schedule "feel off", 2026-12-15): the spots across the whole width, and under them ONE
  band (`.today__band`, `--band` tall) holding the day as one line each (`BandLine`/`BandRoutine`:
  what's on now, next, then tomorrow), the family's day as ONE meter with a row per grown-up
  (`.crew-side`; `TeamCell`, `crewTotals`, `crewStreak`) and the house tiles two by two
  (`HouseTiles quad`). One or two kids keep the day at the side (`shares(kids)`; under ~470px it's
  `slim`), five or more are two rows beside it. A home with no kids keeps the old two cards.
  **While a routine is open** (`RightNow`): everyone in order, in one row up to four kids and two rows
  up to eight (`.now-rows` / `.now-grid`). **Every column is the same width, a card or a spot**: a
  kid's place on the wall never changes size when their routine opens or ends (nine or more: the
  resting kids are `.now-rest` rows). A card measures its own stage and shows one part of a step at a
  time when it's side by side but small. A kid who's finished sees "Still yours today": their chores on
  their card (`Finished`). Once everyone's ready the header says the crew's run.
  **The lane** (`Lane` in RightNow, replaces the old tide bar's single boat): the water is the time
  left; each kid's OWN boat (`wall/kidBoats.tsx`: their Shipyard boat once Learn's code has loaded,
  else a small boat in their color) is as far along as their own list (`lanePlaces`: further along is
  never behind, level boats sit together, finished boats moor at the lighthouse). **Nobody is ranked,
  anywhere on Today**: no first/second, no absolute counts side by side as a contest, one meter for the
  family. `lib/kiosk/crew.ts`'s header says what that's built on and how sure it is — say no more than
  it does, never "healthy competition", never "proven". A wall can leave the boats out (the wall's
  Settings → *Boats on Today*; `wallPrefs.boats`), which brings back the plain tide bar.
  **After touching crew.ts run `node scripts/check-today.mjs`.** Previews: `/dev/wall?view=today` with
  `&now=1` (everyone in a routine) `&open=N` (only the first N: the rest keep their spots)
  `&finish=N` (the first N have finished: chores on their card) `&approve=1` (a chore that needs the
  PIN) `&kids=1|2|4` `&eight=1` `&grounded=1` `&bday=1` `&empty=1`; the wall's mock keeps real time, so
  check the daytime schedule with the scratch driver's clock shift.
- **The voyage: a kid's rank, and the store's pace (0103, 2026-12-15)** — the progression system.
  **ONE set of rules: `lib/voyage.ts`** (pure; its header says what it's built on and how sure that
  is, and what it leaves out ON PURPOSE: no ranking of siblings, nothing that can be lost, no prizes
  by chance, no "Harbor is watching". **Say no more than it does anywhere**: never "proven", never
  "addictive", never that it treats anything). `node scripts/check-voyage.mjs` checks it.
  **Miles**: everything a kid finishes is worth sea miles (`MILES`: a step 1, a chore 2, a lesson 1,
  a grown-up's praise 3, a good day 5, a full week 10). They are COUNTED from the star records that
  already exist: the database's `reward_miles()` / `kid_miles()` / `kid_star_pace()` (the check
  holds the migration's CASE against `MILES`; change both together). Stars are spent and a slip can
  cost some; miles are never spent and nothing takes them away (un-ticking a step takes its own
  mile back). **Ranks**: twelve (`RANKS`, Deckhand to Keeper of the Light, the first two within a
  week), `standing(miles)`. **Wall**: the snapshot's `rewards` rows carry `miles` and `per_day`;
  `applyPull` keeps them in `state.miles` / `state.pace` (the stored snapshot's `rewards` list is
  never merged: don't read it), and `lib/kiosk/voyage.ts` adds the ticks not sent yet
  (`kidStanding`, `kidWeek`, `kidPace`), so the meter moves the moment a step is ticked and it
  works offline. Drawn by `voyage/RankMark.tsx` (`RankLine` on every kid's spot and routine card,
  a rank = a line icon + its name in the kid's own color; gold stays for stars), the rank pill in a
  kid's top row → `voyage/VoyageView.tsx` (*My voyage*: the stretch they're on with their own boat,
  what moves the boat, this week, the whole ladder with what each rank brings), and
  `voyage/RankUp.tsx` (a new rank said ONCE per wall: `lib/kiosk/rankSeen.ts` in localStorage, the
  first look only notes; one card, one sound, one recorded line, no confetti; it waits while the
  wall rests or someone is calming down, and is seen and not heard in quiet hours). Rank lines are
  `VOYAGE_LINES` in coach.ts (`check-coach --write`, then `gen-voice-kokoro`).
  **The family's choices**: `households.settings.voyage {on, perks {<rank>: text}, week {on, days,
  stars}}` (`readVoyage`; phone: Rewards → *Ranks*, `components/app/store/Ranks.tsx`,
  `saveVoyage`). **The week** (a goal with slack): good days Monday to Sunday from `day_grades`
  (so it needs the day's score), `weekStanding`; the pulse (`lib/notifications/voyage.ts`
  `settleVoyage`, after the score is settled) gives `voyage_week_bonus` once per kid and week
  (default five steps' worth: `stepWorth` over the routine steps, the same on the wall and the
  server) and tells the grown-ups of a new rank once (`notification_dispatch_log` kind `rank`; the
  first look only notes). **The store's pace**: a price is said in days of that kid's usual stars
  (`daysFor` / `paceWords` / `rewardSize` / `priceFor`): on the phone's reward rows and form
  (*Quick · Small · Medium · Big · Long haul* set a price) and on the wall's shelf ("120 more ·
  about 3 days"). Previews: `/dev/wall?view=today|child&miles=129` (one chore from a new rank)
  `&perks=1` `&ranks=0` (a server from before ranks) `&ranks=off`, `/dev/settings?view=rewards`.
- **Notifications, refined (0104, 2026-12-15)** — `lib/notifications/*`. A push is only delivered
  while it's still news (`CATEGORY_TTL`: "stuck on a step" 25 minutes, an ask 3 hours, a new rank
  12), wakes the phone only as hard as it should (`urgencyOf`), and replaces one still WAITING for
  an offline phone (`topicOf`, the push `topic`). The morning is ONE message (the briefing names
  what's on; the calendar's line goes only to someone with the briefing off: `notify({onlyIf})`).
  **Good news can wait**: `prefs.summary {enabled, at}` holds `SUMMARY_KINDS` (moments, learning)
  for one evening push (`sendEveningSummaries`, run by the pulse; the records land at once) and
  nothing that needs a grown-up ever waits (the check says so). **They put themselves away**:
  `notify({ref: "request:<id>"})` + the `requests_resolve_notifications` trigger mark what was said
  about an ask read for every grown-up once anyone answers it, anywhere; `notifications_age_out()`
  (hourly) stops news-only kinds older than two days counting as unread.
- **The AI helper's self-test** — `/api/cron/ai-check` (the pulse's bearer) runs the coach's own
  request with the key the server holds, on a made-up note, and says what the API answered at each
  step (`?deep=1` adds the two-weeks ask). Run it from the database so no key is ever pasted
  anywhere: `select net.http_post(url := '…/api/cron/ai-check', headers := jsonb_build_object(
  'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name =
  'harbor_pulse_secret')), body := '{}'::jsonb, timeout_milliseconds := 58000)`, then read
  `net._http_response`. A failed ask is logged as `[coach] ask failed {status, type, message}` and
  the phone's words name the real cause (no credit, key refused, model not reachable).
- **The Harbor voice heals itself (2026-12-14)** — `lib/kiosk/voice.ts`: a spoken line tries the tablet's
  saved copy (IndexedDB `harbor-voice`), then the shared library (`/voice-manifest.json` → `/voice/*.wav`,
  Kokoro "Bella", recorded by `scripts/gen-voice-kokoro.mjs`), then the tablet's own voice. Every tier must
  really PLAY or the next one is tried (`playBuffer` → played | stale | bad | blocked): a saved clip that
  won't read is dropped and fetched again. It used to be trusted, so one unreadable copy meant that step
  was silent for good — and Safari can hand back an unreadable saved Blob after a reload, which walls now
  do for every release. So: clips are saved as plain bytes (`ArrayBuffer`, never a Blob; old Blobs are
  converted or dropped on first read); the manifest is asked for by build (`?v=<BUILD>`, `no-cache`), so a
  new release's lines are known at once; audio is resumed from ANY state but "running" (Safari's
  "interrupted" too) and never awaited for good; the first touch after a load primes the device voice
  (`primeSpeech` in audioctx.ts). **A screen reports how its voice is doing**: `voiceHealthNote()` →
  `lib/kiosk/voiceHealth.ts` → `/api/kiosk/health` → `device_pairings.status_note` ("voice: said 14 (saved
  9, library 5, device voice 0) · replaced 31 unreadable · blocked 0 · … · iPadOS 17.5 Safari 17.5,
  installed") — READ THAT before guessing what a family's tablet is doing; nobody can hear it from here.
  Words the wall says by itself should be lines in the library (a made-up sentence falls to the device
  voice). To see what a screen says and when: scratch `voice-probe.mjs`; the unreadable-clip case:
  `voice-break.mjs`.
- **Guides and What's new (phone)**: `lib/help.ts` = every how-to (two to four steps that name the REAL
  buttons, written `*like this*` so they print bold, one `note`, one `go` link), shown by
  `components/app/help/HelpGuide.tsx` at `/app/help` (`?open=<id>` opens one), found from More's search
  ("How to" results), linked from a page's header with `GuideLink` and from the setup card's "Show me
  how". `lib/whats-new.ts` = what a family would notice, newest first (`/app/whats-new`; the newest
  shows once on Today as `NewsNote`, per phone) — **write an entry whenever a release changes what the
  wall does for a family without being asked** (a new guard, a new default) and say where to switch it.
  **After changing a button's label, a guide or What's new, run `node scripts/check-help.mjs`** (every
  bold name is a label in the app, every link is a page, every guide id that's pointed at exists).
  help.ts carries icon components: client components import it themselves. The setup card
  (`today/SetupCard.tsx`) shows the ONE next step with why it matters; steps are built in lib/today.ts
  (`cta`, `guide`). Previews: `/dev/settings?view=help|news`, `/dev/today?settled=1|first=1`.
- **Phone polish**: `Sheet` slides away on close (it keeps its last children for the 270ms) and can be
  pulled down by its handle on phones; the bottom nav has one gliding marker (`useGlide`); `Toggle`
  springs; `RealtimeRefresh` also refreshes when the app is looked at again (visibility/focus/online).
- **Stripe** (`lib/stripe/*`, `app/api/stripe/*`): guarded by `isStripeConfigured()`
  so the app runs keyless. Webhook → `plus_subscriptions` + `households.plus_active`.
  What Plus includes lives in ONE list: `PLUS_FEATURES` in `app/app/(parent)/billing/page.tsx` (extras only —
  phone editing, calendar sync and photos are free). Marketing copy (`app/page.tsx`, `/founders`, the
  founder intake) must say the same; the site shows REAL screens
  (`components/marketing/Shot.tsx` → `public/site/*.webp`): captured from the dev previews with their made-up
  family by `node scripts/site-shots.mjs` (dev server running; headless Edge/Chrome; each picture at a set
  time of day, under ~100 KB) — re-run it when a pictured screen changes shape, look, and commit. The
  pictures never show a medicine reminder (Harbor is an organizer).
- **How a wall gets a new release**: a wall's page never closes, so nothing loads a new build into it by
  itself (its service worker is registered as `/sw.js?v=<the build it started with>`, and re-checking that
  file only finds something when `public/sw.js` itself changed). So the wall ASKS: `lib/kiosk/autoUpdate.ts`
  (`useAutoUpdate` in KioskShell and the bedside LanternApp) reads `/api/version` every ten minutes and, when
  the live build isn't its own, does a plain reload — only while resting and untouched for a minute (or
  half an hour untouched on a wall that never rests), never with a routine open, a calm-down, a lesson or a
  kid's timer running, never twice for the same build inside six hours, and it comes back resting
  (`resumeRestOnce`). The rule is pure (`lib/kiosk/updateRule.ts`; `node scripts/check-update.mjs`). A
  bedside screen only does it between 9 AM and 5 PM. The phone's Screens → "Update now" (`nukeAndReload`)
  is still the manual way. When telling a family a release is "live", check `device_pairings.app_version`
  before saying their wall has it.
- **Types**: `lib/database.types.ts` is generated from the live schema (Supabase MCP
  `generate_typescript_types`); convenience aliases in `lib/types.ts`.

## Conventions
- Server Components fetch with the request-scoped client (RLS applies). Mutations are
  Server Actions in `actions.ts` files, bound with `.bind(null, id)`.
- Shared UI in `components/ui/primitives.tsx`. Brand tokens in `app/globals.css`
  (`@theme`): `harbor`, `water`, `beacon`, `seafoam`, `seafog`, `ink`, `muted`.
- Parent app (`/app`) is dark by default: use the semantic tokens (`bg-bg/surface/surface-2`,
  `border-line`, `text-fg/fg-muted`, `accent`). Hand-written CSS must use the runtime `--c-*`
  vars — Tailwind's `@theme inline` never emits `--color-*` as CSS variables.
- Parent-app forms use `ActionForm` (`components/ui/ActionForm.tsx`): it calls the action, shows
  the real outcome in a toast, and never wipes the page. Actions **return**
  `{ ok: false, error: "plain words" }` for expected problems (thrown messages are hidden in
  production). Add/edit flows open a `Sheet` (a long list to pick from keeps its button in reach with `SheetFooter`); pick values with `ChipGroup`/`ChildChips`,
  `Stepper`, `DayPicker`, `TimeList`, `EmojiPicker`, `ColorPicker`, `DateChips`/`TimeChips`
  (all in `components/ui`). One-tap buttons use `useQuickAction` (toast + Undo + optimistic).
  Chrome (rows, tiles, menus, empty states) uses lucide icons in the `bg-surface-2 text-accent` square —
  never emoji. A family's own pictures (a routine's, event's or screen's icon) are drawn with `Pic`, never
  printed as an emoji; empty states use `EmptyMark`; a score out of three is `Stars`.
- **The phone is short on purpose (2026-12 rework).** Today (`components/app/today/TodayView.tsx`) reads top
  to bottom: the state of the house as two chips (`TodayStatus`: house mode, days off — the same controls as
  before, now in sheets), the everyday tools as four tiles (`DAILY_TOOLS` in `lib/app-nav.ts` = the wall's own
  tabs: Lists, Chores, Meals, Photos; Lists says how many groceries are left, Meals says tonight's dinner),
  "Needs you", then ONE row per person (`KidsNow` in `today/KidNow.tsx`: tap a row and its actions open under
  it, one row open at a time; grown-ups are rows too), then today and tonight. Stars are ONE tap after that:
  `components/app/kids/QuickStars.tsx` (+1 / +2 / +5 with Undo, "More" opens the full sheet), also on each
  kid's page. The Family tab uses the same rows as links (`KidsDirectory`). More (`components/app/MoreHub.tsx`,
  a client component that reads `MORE_GROUPS` itself — a server page can't pass icon components to it) has a
  search box over every destination (name, description and each item's `find` words, matched from the start
  of a word), the everyday tools as tiles, then short groups. The "+" sheet is eight one-word tiles in two
  rows. A daily page's subtitle is one short line. Don't add a section to Today for something that's
  switched rarely: give it a chip or put it in More.
- Each `/app` area keeps its result-returning actions next to its page
  (`children/kid-actions.ts`, `plan/plan-actions.ts`, `medication/med-actions.ts`,
  `devices/device-actions.ts`, `settings/settings-actions.ts`, `quick-actions.ts` for Today and
  the "+"), and its view model in `lib/` (`today.ts`, `kid.ts`, `plan.ts`, `meds.ts`) computed in
  the family time zone with the wall's own helpers (`lib/kiosk/schedule.ts`, `calendar.ts`).
  Deletes are soft so the toast can offer Undo.
- The wall's mock: `/dev/wall?view=today|calendar|chores|lists|meals|photos|kids|child|parent|saver|sleep&theme=day|night`
  (`&photos=1` a made-up album, `&empty=1` a new family, `&now=1` a routine open, `&eight=1` / `&kids=N` family
  size, `&grounded=1`, `&med=1`, `&corner=1`, `&done=1`, `&long=1` a long grocery list, `&solo=1` a grandparent's
  own wall, `&easy=1` their larger screen, `&at=HH:MM` + `&sky=clear|fair|cloudy|fog|rain|snow` for saver/sleep,
  `&idle=N` rest after N seconds, `&off=1` no school, `&bday=1` a birthday, `&nap=1` quiet hours (Learn asleep),
  `&pop=1` a note arrives from a phone, `&mode=homework|bedtime|quiet|screen_free`, first run `view=pair|light|pin`, the bedside screen `view=lantern` and a kid's room device `view=outpost`; phone mocks `/dev/today`, `/dev/settings?view=grownups|photos|chores|calendars`).
  The mock draws only in the browser, so give a screenshot a few seconds. Check the iPad sizes (1180×820,
  1080×810) AND 1280×720, day AND night, and a family of one, three and eight.
- `/app` is auth-gated, so check UI with the dev-only mock pages (`/dev/today`, `/dev/kid`,
  `/dev/plan`, `/dev/settings`, `/dev/ui`, `/dev/learn` — they 404 in production).
- Run `get_advisors` after schema changes; keep `npm run build` clean.
