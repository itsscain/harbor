import type { LucideIcon } from "lucide-react";
import {
  House,
  CalendarDays,
  ClipboardCheck,
  ListChecks,
  UtensilsCrossed,
  Images,
  Smile,
  Moon,
  Lock,
  CloudSun,
  Check,
  Users,
  MapPin,
  ShoppingBasket,
} from "lucide-react";

/** A high-fidelity, static render of the wall's Today screen (Harbor 3, its daytime look) — so
 *  buyers see the actual product above the fold: the rail, every member, the day with titles,
 *  everyone's progress and tonight's dinner. Pure markup; colors are the wall's day palette and
 *  the family palette (lib/kiosk/colors.ts). Decorative: one image to screen readers. */

const INK = "#18212B";
const MUTED = "#5F6B78";
const LINE = "#E4E1DA";
const ACCENT = "#0B7F95";

type Member = { name: string; color: string };
const SAM: Member = { name: "Sam", color: "#4AA8F0" };
const JESS: Member = { name: "Jess", color: "#A57BF0" };
const MIA: Member = { name: "Mia", color: "#FF7A66" };
const LEO: Member = { name: "Leo", color: "#5FCB8E" };
const FAMILY = [SAM, JESS, MIA, LEO];

const RAIL: { icon: LucideIcon; label: string }[] = [
  { icon: House, label: "Today" },
  { icon: CalendarDays, label: "Calendar" },
  { icon: ClipboardCheck, label: "Chores" },
  { icon: ListChecks, label: "Lists" },
  { icon: UtensilsCrossed, label: "Meals" },
  { icon: Images, label: "Photos" },
  { icon: Smile, label: "Kids" },
];

function Avatar({ m, size = 18 }: { m: Member; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold text-white"
      style={{ width: size, height: size, fontSize: size * 0.48, background: m.color, boxShadow: `0 0 0 1.5px #fff, 0 0 0 2.5px ${m.color}55` }}
    >
      {m.name[0]}
    </span>
  );
}

function Stack({ people }: { people: Member[] }) {
  return (
    <span className="flex -space-x-1">
      {people.map((m) => (
        <Avatar key={m.name} m={m} size={13} />
      ))}
    </span>
  );
}

function EventRow({ time, title, where, who, color, next }: { time: string; title: string; where?: string; who: Member[]; color: string; next?: boolean }) {
  return (
    <div className="flex items-stretch gap-2 rounded-lg px-1.5 py-1" style={next ? { background: `${ACCENT}12` } : undefined}>
      <span className="w-[3px] shrink-0 rounded-full" style={{ background: color }} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="text-[9px] font-semibold tabular-nums" style={{ color: MUTED }}>
            {time}
          </span>
          {next && (
            <span className="rounded-full px-1.5 text-[7.5px] font-bold uppercase tracking-wide text-white" style={{ background: ACCENT }}>
              Next
            </span>
          )}
        </div>
        <p className="truncate text-[11px] font-bold leading-tight" style={{ color: INK }}>
          {title}
        </p>
        {where && (
          <p className="flex items-center gap-0.5 truncate text-[8.5px]" style={{ color: MUTED }}>
            <MapPin className="h-2 w-2 shrink-0" /> {where}
          </p>
        )}
      </div>
      <span className="self-center">
        <Stack people={who} />
      </span>
    </div>
  );
}

function Person({ m, line, done, total }: { m: Member; line: string; done?: number; total?: number }) {
  const pct = total ? Math.round(((done ?? 0) / total) * 100) : null;
  return (
    <div className="flex items-center gap-1.5 rounded-lg bg-white px-1.5 py-1" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
      <Avatar m={m} size={20} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-bold" style={{ color: INK }}>
            {m.name}
          </span>
          {pct === 100 ? (
            <Check className="h-2.5 w-2.5" style={{ color: "#1F9D6B" }} />
          ) : total ? (
            <span className="text-[8.5px] font-semibold tabular-nums" style={{ color: MUTED }}>
              {done}/{total}
            </span>
          ) : null}
        </div>
        <p className="truncate text-[8.5px]" style={{ color: MUTED }}>
          {line}
        </p>
        {pct != null && (
          <span className="mt-0.5 block h-[3px] overflow-hidden rounded-full" style={{ background: LINE }}>
            <span className="block h-full rounded-full" style={{ width: `${pct}%`, background: m.color }} />
          </span>
        )}
      </div>
    </div>
  );
}

export function KioskMockup() {
  return (
    <div className="relative mx-auto w-full max-w-md">
      <span className="absolute inset-0 -z-10 mx-auto my-auto h-72 w-72 beacon-ring" aria-hidden />
      <div
        role="img"
        aria-label="The Harbor wall's Today screen: the family's day with titles, everyone's routines and chores, and tonight's dinner"
        className="rounded-[2rem] border-[10px] border-harbor-900 bg-harbor-900 shadow-pop"
      >
        <div className="flex overflow-hidden rounded-[1.1rem] bg-[#F5F4F0]">
          {/* The rail */}
          <div className="flex w-10 shrink-0 flex-col items-center gap-1 border-r bg-white py-2" style={{ borderColor: LINE }}>
            {RAIL.map(({ icon: Icon, label }, i) => (
              <span
                key={label}
                className="flex w-8 flex-col items-center gap-px rounded-md py-1"
                style={i === 0 ? { background: `${ACCENT}18`, color: ACCENT } : { color: MUTED }}
              >
                <Icon className="h-3 w-3" />
                <span className="text-[6px] font-semibold leading-none">{label}</span>
              </span>
            ))}
            <span className="mt-auto flex flex-col items-center gap-2 pb-0.5" style={{ color: "#9AA3AD" }}>
              <Moon className="h-2.5 w-2.5" />
              <Lock className="h-2.5 w-2.5" />
            </span>
          </div>

          <div className="min-w-0 flex-1 p-2">
            {/* Top bar: clock, date, weather, everyone */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <span className="font-display text-xl font-extrabold tabular-nums leading-none" style={{ color: INK }}>
                  7:42
                </span>
                <span className="text-[9px] font-semibold" style={{ color: MUTED }}>
                  Saturday, June 20
                </span>
              </div>
              <span className="flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
                <CloudSun className="h-3 w-3" style={{ color: "#C98A12" }} />
                <span className="text-[9px] font-bold" style={{ color: INK }}>
                  68°
                </span>
                <span className="text-[8px]" style={{ color: MUTED }}>
                  74 / 59
                </span>
              </span>
            </div>
            <div className="mt-1.5 flex items-center gap-1">
              <span className="rounded-full px-2 py-0.5 text-[8.5px] font-bold text-white" style={{ background: ACCENT }}>
                Everyone
              </span>
              {FAMILY.map((m) => (
                <span key={m.name} className="flex items-center gap-1 rounded-full bg-white py-0.5 pl-0.5 pr-1.5" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
                  <Avatar m={m} size={12} />
                  <span className="text-[8.5px] font-semibold" style={{ color: INK }}>
                    {m.name}
                  </span>
                </span>
              ))}
            </div>

            <div className="mt-2 grid grid-cols-[58fr_42fr] gap-1.5">
              {/* The day */}
              <div className="rounded-xl bg-white p-1.5" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
                <p className="flex items-center gap-1 px-1 text-[10px] font-extrabold" style={{ color: INK }}>
                  <CalendarDays className="h-3 w-3" style={{ color: ACCENT }} /> Today
                  <span className="ml-auto text-[8.5px] font-semibold" style={{ color: MUTED }}>
                    5
                  </span>
                </p>
                <p className="mx-1 mt-1 truncate rounded-md px-1.5 py-0.5 text-[8.5px] font-bold" style={{ background: `${MIA.color}22`, color: "#B3473A" }}>
                  All day · Mia&apos;s birthday week
                </p>
                <div className="mt-0.5 space-y-px">
                  <EventRow time="8:30" title="Swim lessons" where="YMCA pool" who={[MIA]} color={MIA.color} next />
                  <EventRow time="12:00" title="Lunch at Grandma's" who={FAMILY} color={ACCENT} />
                  <EventRow time="4:00" title="Soccer practice" where="Riverside Park" who={[LEO, SAM]} color={LEO.color} />
                  <EventRow time="6:30" title="Family dinner" who={FAMILY} color={ACCENT} />
                </div>
              </div>

              {/* Everyone + tiles */}
              <div className="flex min-w-0 flex-col gap-1">
                <p className="flex items-center gap-1 px-0.5 text-[10px] font-extrabold" style={{ color: INK }}>
                  <Users className="h-3 w-3" style={{ color: ACCENT }} /> Family
                </p>
                <Person m={MIA} line="Morning routine" done={4} total={4} />
                <Person m={LEO} line="Morning routine" done={2} total={5} />
                <Person m={JESS} line="Chores · 1 of 2" done={1} total={2} />
                <Person m={SAM} line="Next · 4:00 Soccer" />
                <div className="grid grid-cols-2 gap-1">
                  <div className="rounded-lg bg-white px-1.5 py-1" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
                    <p className="flex items-center gap-0.5 text-[7.5px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>
                      <UtensilsCrossed className="h-2 w-2" /> Dinner
                    </p>
                    <p className="truncate text-[9.5px] font-bold" style={{ color: INK }}>
                      Tacos
                    </p>
                  </div>
                  <div className="rounded-lg bg-white px-1.5 py-1" style={{ boxShadow: `inset 0 0 0 1px ${LINE}` }}>
                    <p className="flex items-center gap-0.5 text-[7.5px] font-bold uppercase tracking-wide" style={{ color: MUTED }}>
                      <ShoppingBasket className="h-2 w-2" /> Groceries
                    </p>
                    <p className="truncate text-[9.5px] font-bold" style={{ color: INK }}>
                      6 to get
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
