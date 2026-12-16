"use client";

import Link from "next/link";
import { useOptimistic, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Check, ChevronDown, ChevronRight, Compass, MessageSquare, Star, Ticket, Wind } from "lucide-react";
import { MiniAvatar } from "@/components/ui/Chips";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { useQuickAdd } from "@/components/app/quick/QuickAdd";
import { calmBreath } from "@/app/app/(parent)/quick-actions";
import { QuickStars } from "@/components/app/kids/QuickStars";
import { GroundSwitch } from "@/components/app/kids/KidTodayParts";
import type { TodayKid } from "@/lib/today";
import { SlipSheet } from "@/components/app/slips/SlipSheet";
import { SchoolColorRow } from "@/components/app/slips/SchoolColor";
import { slipChoices } from "@/lib/slips";
import { firstName } from "@/lib/members";

/** What a grown-up logs a slip from (the family's named slips and rules), and whether the AI
 *  helper is set up. The same for every row. */
export type SlipKit = { rules: NonNullable<import("@/lib/today").TodayModel["slipRules"]>; coach: boolean; plan?: import("@/lib/discipline").Plan };
import { cn } from "@/lib/cn";

/** Every kid, right now, as one short list: a row each (what they're on and how far, their
 *  chores, their stars). Tap a row and the things a parent does most open right under it —
 *  stars in ONE more tap, a note, a calm breath, the grounding switch, their whole day. One row
 *  is open at a time, so a family of six still fits on a screen. */
export function KidsNow({ kids, slipKit }: { kids: TodayKid[]; slipKit?: SlipKit }) {
  // (An only child has nothing to fold away for.)
  const [open, setOpen] = useState<string | null>(kids.length === 1 ? kids[0].id : null);
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {kids.map((k) => (
        <KidNow key={k.id} kid={k} slipKit={slipKit} open={open === k.id} onToggle={() => setOpen((o) => (o === k.id ? null : k.id))} />
      ))}
    </ul>
  );
}

/** The Family tab's list: the same rows, and a tap goes straight to that kid's page. */
export function KidsDirectory({ kids }: { kids: TodayKid[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
      {kids.map((k) => (
        <li key={k.id}>
          <Link href={`/app/children/${k.id}`} className="tap flex items-center gap-3 px-4 py-3 transition hover:bg-surface-2/50">
            <KidSummary kid={k} stars={k.stars} />
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A kid in one line and a bar: who, what they're on and how far, their chores, their stars. */
function KidSummary({ kid, stars }: { kid: TodayKid; stars: number }) {
  const tint = kid.color ?? "#56c7e0";
  const r = kid.routine;
  const pct = r ? Math.round((r.done / Math.max(1, r.total)) * 100) : kid.allDone ? 100 : 0;

  let line: React.ReactNode;
  if (r) {
    const progress = r.state === "next" ? null : `${r.done} of ${r.total}`;
    line = (
      <>
        {r.name}
        {progress && <span className="text-fg"> · {progress}</span>}
        {r.hint && <span className={cn(r.state === "late" && "text-beacon")}> · {r.hint}</span>}
      </>
    );
  } else if (kid.allDone) {
    line = <Done>All done today</Done>;
  } else if (kid.routinesToday === 0) {
    line = "No routines today";
  } else {
    line = <Done>Routines done</Done>;
  }
  return (
    <>
      <MiniAvatar kid={kid} size={44} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-2">
          <span className="max-w-[62%] shrink-0 truncate text-[16px] font-semibold text-fg">{kid.name}</span>
          {kid.status === "calm" && <span className="min-w-0 truncate rounded-full bg-[#7c6cf0]/15 px-2 py-0.5 text-xs font-semibold text-[#a99cf7]">Calm-down break</span>}
          {kid.status === "grounded" && (
            <span className="shrink-0 rounded-full bg-beacon/15 px-2 py-0.5 text-xs font-semibold text-beacon">
              Grounded{!kid.groundedUntilLabel && kid.groundedDay && kid.groundedDay > 1 ? ` · day ${kid.groundedDay}` : ""}
            </span>
          )}
        </span>
        {/* (When it ends gets a line of its own: it never fits beside a name, and it's the thing a
            grown-up looks for.) */}
        {kid.status === "grounded" && kid.groundedUntilLabel && <span className="block truncate text-[13px] font-medium leading-snug text-beacon">until {kid.groundedUntilLabel}</span>}
        <span className="line-clamp-2 block text-sm leading-snug text-fg-muted">{line}</span>
        {(r || kid.allDone || kid.chores.total > 0) && (
          <span className="mt-1.5 flex items-center gap-2.5">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`${kid.name}'s progress`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span className="block h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: tint }} />
            </span>
            {kid.chores.total > 0 && (
              <span className="shrink-0 text-xs font-medium tabular-nums text-fg-muted">
                {kid.chores.done}/{kid.chores.total} {kid.chores.total === 1 ? "chore" : "chores"}
              </span>
            )}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-1 rounded-full bg-beacon/12 px-2.5 py-1 text-sm font-bold tabular-nums text-beacon">
        <Star className="h-3.5 w-3.5 fill-current" /> {stars}
      </span>
    </>
  );
}

function KidNow({ kid, slipKit, open, onToggle }: { kid: TodayKid; slipKit?: SlipKit; open: boolean; onToggle: () => void }) {
  const quick = useQuickAdd();
  const [slipping, setSlipping] = useState(false);
  const { run, pending } = useQuickAction();
  // Stars given from here show at once; the real total follows.
  const [stars, addStars] = useOptimistic(kid.stars, (cur: number, d: number) => cur + d);

  return (
    <li>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-label={`${kid.name}: ${open ? "hide" : "show"} quick actions`} className="tap flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2/50">
        <KidSummary kid={kid} stars={stars} />
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-subtle transition-transform duration-300", open && "rotate-180")} aria-hidden />
      </button>

      {open && (
        <div className="row-settle max-w-xl space-y-2 px-4 pb-4 pt-0.5">
          {kid.rank && (
            <p className="flex items-center gap-1.5 px-0.5 text-sm text-fg-muted">
              <Compass className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="truncate">
                <span className="font-semibold text-fg">{kid.rank.name}</span> · {kid.rank.next}
              </span>
            </p>
          )}
          <QuickStars kidId={kid.id} kidName={kid.name} optimistic={addStars} />
          <div className={cn("grid gap-2", slipKit ? "grid-cols-4" : "grid-cols-3")}>
            <QuickButton icon={MessageSquare} onClick={() => quick.open("note", kid.id)} label={`Send ${kid.name} a note`}>
              Note
            </QuickButton>
            <QuickButton
              icon={Wind}
              disabled={pending}
              onClick={() => run(() => calmBreath({ childId: kid.id }), { success: `Calm breath started on ${kid.name}'s wall` })}
              label={`Start a calm breath on ${kid.name}'s wall`}
            >
              Calm
            </QuickButton>
            {slipKit && (
              <QuickButton icon={Ticket} onClick={() => setSlipping(true)} label={`Log a slip for ${kid.name}, or a star for doing it right`}>
                Slip
              </QuickButton>
            )}
            <GroundSwitch kidId={kid.id} kidName={kid.name} grounded={kid.grounded} until={kid.groundedUntilLabel ?? null} compact />
          </div>
          {kid.chart && <SchoolColorRow kidId={kid.id} kidName={firstName(kid.name)} chart={kid.chart} />}
          {kid.slips && (kid.slips.today > 0 || kid.slips.open > 0 || kid.slips.bin || kid.score?.pct != null) && (
            <Link href={`/app/children/${kid.id}?tab=slips`} className="tap flex min-h-11 items-center justify-between gap-3 rounded-xl bg-surface-2/60 px-3.5 py-2 text-[15px] font-semibold leading-snug text-fg transition hover:bg-surface-2">
              <span className="min-w-0">
                {kid.score?.pct != null ? `${kid.score.pct}% so far · ` : ""}
                {kid.slips.today === 0 ? "no slips today" : kid.slips.today === 1 ? "1 slip today" : `${kid.slips.today} slips today`}
                <span className={cn("font-medium", kid.slips.open > 0 ? "text-beacon" : "text-fg-muted")}>
                  {kid.slips.open > 0 ? ` · ${kid.slips.open} to make right` : ""}
                  {kid.slips.cost.stars > 0 ? ` · cost ${kid.slips.cost.stars} ${kid.slips.cost.stars === 1 ? "star" : "stars"}` : ""}
                  {kid.slips.cost.steps.length ? ` · ${kid.slips.cost.steps.join(" · ")}` : ""}
                  {kid.slips.bin && !kid.slips.cost.steps.some((x) => x.includes("in the bin")) ? ` · ${kid.slips.bin}` : ""}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
            </Link>
          )}
          <Link href={`/app/children/${kid.id}`} className="tap flex min-h-11 items-center justify-between rounded-xl bg-surface-2/60 px-3.5 text-[15px] font-semibold text-fg transition hover:bg-surface-2">
            {kid.name}&apos;s day, routines and chores <ChevronRight className="h-4 w-4 text-fg-subtle" aria-hidden />
          </Link>
        </div>
      )}
      {slipKit && (
        <SlipSheet open={slipping} onClose={() => setSlipping(false)} kid={{ id: kid.id, name: firstName(kid.name) }} choices={slipChoices(slipKit.rules, kid.slips?.focus ?? [])} today={kid.slips?.today ?? 0} allowed={kid.slips?.allowed ?? true} coach={slipKit.coach} plan={slipKit.plan} />
      )}
    </li>
  );
}

/** "All done" — said with a check, in green. */
function Done({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 font-medium text-good">
      <Check className="h-4 w-4" strokeWidth={2.6} aria-hidden />
      {children}
    </span>
  );
}

function QuickButton({ children, icon: Icon, onClick, label, disabled }: { children: React.ReactNode; icon: LucideIcon; onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      disabled={disabled}
      className="tap flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl border border-line-strong bg-surface-2/50 text-[13px] font-semibold text-fg transition hover:border-accent/50 hover:bg-surface-2 active:scale-[0.97] disabled:opacity-50"
    >
      <Icon className="h-5 w-5 text-accent" aria-hidden />
      {children}
    </button>
  );
}
