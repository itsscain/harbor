import { notFound } from "next/navigation";
import { WallPreview } from "./WallPreview";

// Development-only: the Harbor 3 wall (family organizer) on fixture data (404s in production).
// /dev/wall?view=today|calendar|chores|lists|kids|child|parent|saver|sleep  (first run: pair|light|pin)
//          &theme=day|night  (default: the household schedule)
//          &photos=1         (give the screensaver photos → the photo frame)
//          &empty=1          (a brand-new family with nothing planned)
//          &now=1            (a routine is open right now → Today is the routine board)
//          &med=1 · &corner=1 · &done=1 (Milo has medicine due / is in calm time / has finished everything)
//          &long=1           (a grocery list long enough to lay itself out by aisle)
//          &eight=1          (a family of eight: two grown-ups, six kids) · &kids=N  (only the first N kids)
//          &at=HH:MM · &sky=clear|fair|cloudy|fog|rain|snow  (view=saver|sleep at that time, in that weather)
//          &idle=N           (the wall rests after N seconds, to try waking it)
//          &solo=1           (a grandparent's own wall: one grown-up, no kids) · &easy=1 (their larger, simpler screen)
//          &off=1 (no school today) · &bday=1 (it's Ava's birthday) · &nap=1 (quiet hours: Learn is asleep)
//          &pop=1 (a note and a cheer arrive from a phone) · &mode=homework|bedtime|quiet|screen_free
//          &grounded=1 (Milo is grounded) · &for=N (it ends in N minutes; -1 = it just ended) · &trade=N (stars take an
//          hour off for N stars; &share=25 = a quarter of what's left instead) · &stars=N (his balance) · &earned=N
//          (minutes earned back) · &ask=1 (a grown-up OKs each reward: the PIN) · &rewards=N (N rewards in the store)
//          &fresh=1 (a wall connected before anyone was added: nobody, nothing)
//          &tour=offer|replay (the look around: as a new wall offers it / as Settings replays it)
//          &intro=1 (view=child: Milo's first-time guide; add &now=1 so there's a step to point at)
//          &focus=1 (ADHD support on for every kid; with &now=1) · &zero=1 (nobody has begun: "Let's go")
//          &bell=1 (the bell rings a few seconds in: "Still doing this?") · &waiting=1 (an ask waits for a grown-up's PIN)
//          &slips=N (Milo has N slips to make right today) · &fixed=N (and N made right) · &week=1 (slips on earlier
//          days too) · &bin=1|2 (his tablet, or two things, in the bin until tonight) · &bin=back (it just came back)
//          &board=1 (the family switched slips on for the Today board)
//          &plan=steady|firm (what a slip brings: costs on the slips, the plan on Milo's page) · &score=1|hide (his
//          day as a ring that fills; hide = no number for kids). A plan switches the score on too.
//          &colors=1|2 (Milo's school color chart: this week so far / with today's color in)
//          &now=1&open=2 (only the first two kids are in the routine: the others keep their spot beside the cards)
//          &now=1&finish=1 (the first kid has finished the routine: their chores are on their card)
export const dynamic = "force-dynamic";

export default async function DevWallPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const sp = await searchParams;
  const theme = sp.theme === "day" || sp.theme === "night" ? sp.theme : undefined;
  return <WallPreview view={sp.view ?? "today"} theme={theme} photos={sp.photos === "1"} empty={sp.empty === "1"} grounded={sp.grounded === "1"} nowOpen={sp.now === "1"} openCount={sp.open ? Number(sp.open) : null} finishCount={sp.finish ? Number(sp.finish) : 0} approve={sp.approve === "1"} names={sp.names ?? null} choreTitle={sp.chore ?? null} eight={sp.eight === "1"} kidCount={sp.kids ? Number(sp.kids) : null} med={sp.med === "1"} corner={sp.corner === "1"} done={sp.done === "1"} long={sp.long === "1"} at={sp.at ?? null} sky={sp.sky ?? null} idle={sp.idle ? Number(sp.idle) : null} solo={sp.solo === "1"} easy={sp.easy === "1"} off={sp.off === "1"} bday={sp.bday === "1"} nap={sp.nap === "1"} pop={sp.pop === "1"} mode={sp.mode ?? null} groundedFor={sp.for ? Number(sp.for) : null} trade={sp.trade ? Number(sp.trade) : null} stars={sp.stars ? Number(sp.stars) : null} earned={sp.earned ? Number(sp.earned) : null} ask={sp.ask === "1"} share={sp.share ? Number(sp.share) : null} rewards={sp.rewards ? Number(sp.rewards) : null} tour={sp.tour === "offer" || sp.tour === "replay" ? sp.tour : null} intro={sp.intro === "1"} fresh={sp.fresh === "1"} focus={sp.focus === "1"} zero={sp.zero === "1"} bell={sp.bell === "1"} waiting={sp.waiting === "1"} slips={sp.slips ? Number(sp.slips) : null} fixed={sp.fixed ? Number(sp.fixed) : null} week={sp.week === "1"} bin={sp.bin ?? null} board={sp.board === "1"} plan={sp.plan ?? null} score={sp.score ?? null} colors={sp.colors ?? null} milesFirst={sp.miles ? Number(sp.miles) : null} ranks={sp.ranks ?? null} perks={sp.perks === "1"} />;
}
