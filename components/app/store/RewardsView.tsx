"use client";

import { useOptimistic, useState } from "react";
import { ChevronRight, Hourglass, Plus, Sparkles, Gift, Tv, Banknote, Trophy } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup, ChildChips, type ChipChild } from "@/components/ui/Chips";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { Disclosure } from "@/components/app/Disclosure";
import { saveReward, deleteRewardSoft, restoreReward, addStarterRewards, saveFamilyGoal, saveTimeOff, setRewardsNeedOk } from "@/app/app/(parent)/store/store-actions";
import { spanWords, TIME_OFF_DEFAULT, type TimeOffSetting } from "@/lib/kiosk/grounding";
import { cn } from "@/lib/cn";
import { Pic } from "@/components/ui/Pic";
import { EmptyMark } from "@/components/ui/EmptyState";
import { RanksCard } from "./Ranks";
import { SIZE_HINT, SIZE_NAME, daysFor, paceWords, priceFor, readVoyage, rewardSize, type RewardSize, type VoyageSettings } from "@/lib/voyage";
import type { KidVoyage } from "@/lib/voyage-load";

export type Reward = { id: string; label: string; emoji: string | null; cost: number; kind: string; childId: string | null; enabled: boolean };
export type FamilyGoal = { label: string; emoji: string | null; target: number; reward: string | null; active: boolean } | null;

const KIND_LABEL: Record<string, string> = { reward: "Reward", screen_time: "Screen time", allowance: "Allowance", goal: "Saving up" };

export function RewardsView({
  rewards,
  kids,
  goal,
  familyStars,
  needOk = false,
  timeOff = TIME_OFF_DEFAULT,
  voyage = readVoyage(null),
  kidsVoyage = {},
  step = 1,
}: {
  rewards: Reward[];
  kids: ChipChild[];
  goal: FamilyGoal;
  familyStars: number;
  /** The wall asks for the PIN before stars are spent. */
  needOk?: boolean;
  /** Stars for time off a grounding. */
  timeOff?: TimeOffSetting;
  /** Ranks: the family's choices, and where each kid stands (their miles, their usual day of stars). */
  voyage?: VoyageSettings;
  kidsVoyage?: Record<string, KidVoyage>;
  /** What a finished step earns in this house. */
  step?: number;
}) {
  const { run, pending } = useQuickAction();
  const [ok, setOk] = useState(needOk);
  const [timeOffOpen, setTimeOffOpen] = useState(false);
  const timeOffWhat = timeOff.kind === "percent" ? (timeOff.amount === 50 ? "half of what's left" : timeOff.amount === 25 ? "a quarter of what's left" : `${timeOff.amount}% of what's left`) : spanWords(timeOff.amount);
  const [editing, setEditing] = useState<Reward | "new" | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const shown = rewards.filter((r) => !gone.includes(r.id));
  const nameOf = (id: string | null) => (id ? (kids.find((k) => k.id === id)?.name ?? "One kid") : "All kids");
  const pct = goal ? Math.min(100, Math.round((familyStars / Math.max(1, goal.target)) * 100)) : 0;
  // What a price means in days: each kid's usual day of stars, and the family's middle one.
  const paces = kids.map((k) => ({ id: k.id, name: k.name.split(" ")[0], perDay: kidsVoyage[k.id]?.perDay ?? 0 })).filter((p) => p.perDay > 0);
  const familyPace = paces.length ? [...paces].sort((a, b) => a.perDay - b.perDay)[Math.floor((paces.length - 1) / 2)].perDay : 0;
  const paceOf = (r: Reward) => paceWords(daysFor(r.cost, r.childId ? (kidsVoyage[r.childId]?.perDay ?? 0) : familyPace));

  return (
    <>
      <section className="mb-7">
        <h2 className="mb-2 text-title text-fg">Family goal</h2>
        <button type="button" onClick={() => setGoalOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left transition hover:bg-surface-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2" aria-hidden>
            <Pic e={goal?.emoji ?? "🎉"} className="h-7 w-7" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold text-fg">{goal?.label ?? "Set a goal everyone works toward"}</span>
              {goal && !goal.active && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-bold text-fg-muted">Off</span>}
            </span>
            {goal ? (
              <span className="mt-1.5 flex items-center gap-2 text-sm text-fg-muted">
                <span className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-beacon" style={{ width: `${pct}%` }} />
                </span>
                {familyStars} of {goal.target} ★
              </span>
            ) : (
              <span className="block text-sm text-fg-muted">Everyone&apos;s stars fill it together</span>
            )}
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
        </button>
      </section>

      <section className="mb-7">
        <h2 className="mb-2 text-title text-fg">Ranks</h2>
        <RanksCard kids={kids.map((k) => ({ id: k.id, name: k.name, miles: kidsVoyage[k.id]?.miles ?? null }))} voyage={voyage} step={step} />
      </section>

      <section className="mb-3">
        <h2 className="mb-2 text-title text-fg">While grounded</h2>
        <button type="button" onClick={() => setTimeOffOpen(true)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left transition hover:bg-surface-2">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surface-2 text-accent" aria-hidden>
            <Hourglass className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold text-fg">Time off for stars</span>
              {!timeOff.on && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-bold text-fg-muted">Off</span>}
            </span>
            <span className="block text-sm text-fg-muted">
              {timeOff.on ? `${timeOff.stars} stars takes ${timeOffWhat} off a grounding` : "A grounded kid can trade stars for time off"}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
        </button>
      </section>

      <section className="mb-7 rounded-2xl border border-line bg-surface px-4">
        <Toggle
          checked={ok}
          onChange={(on) => {
            setOk(on);
            run(() => setRewardsNeedOk(on));
          }}
          label="A grown-up OKs each reward"
          hint="The wall asks for its PIN before stars are spent, so nobody spends a sister's or a brother's. Off: kids spend their own."
          className="py-3"
        />
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-title text-fg">Rewards</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
        {shown.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
            <EmptyMark icon={Gift} />
            <p className="mt-1 font-semibold text-fg">Nothing to spend stars on yet</p>
            <p className="mx-auto mt-0.5 max-w-sm text-sm text-fg-muted">Add something they&apos;ll really want — or start with a few favorites.</p>
            <Button className="mt-4" disabled={pending} onClick={() => run(() => addStarterRewards())}>
              <Sparkles className="h-4 w-4" /> Add 5 favorites
            </Button>
          </div>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {shown.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setEditing(r)} className={cn("flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2", !r.enabled && "opacity-60")}>
                  <Pic e={r.emoji ?? "🎁"} className="h-8 w-8" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-semibold text-fg">{r.label}</span>
                      {!r.enabled && <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[12px] font-bold text-fg-muted">Off</span>}
                    </span>
                    <span className="block truncate text-sm text-fg-muted">
                      {nameOf(r.childId)}
                      {r.kind !== "reward" && ` · ${KIND_LABEL[r.kind] ?? r.kind}`}
                      {paceOf(r) && ` · ${paceOf(r)}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-bold text-beacon">★ {r.cost}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Add a reward" : "Edit reward"}>
        {editing && <RewardForm key={editing === "new" ? "new" : editing.id} reward={editing === "new" ? null : editing} kids={kids} paces={paces} familyPace={familyPace} onDelete={hide} />}
      </Sheet>
      <Sheet open={goalOpen} onClose={() => setGoalOpen(false)} title="Family goal" description="A shared reward — everyone's stars fill it together, on the wall's home screen.">
        <GoalForm goal={goal} />
      </Sheet>
      <Sheet open={timeOffOpen} onClose={() => setTimeOffOpen(false)} title="Time off for stars" description="A grounded kid can spend stars to end their grounding sooner. It's the one reward open in their store while they're grounded; their other rewards stay paused.">
        <TimeOffForm timeOff={timeOff} pinAsked={ok} />
      </Sheet>
    </>
  );
}

/** Sizes a store is usually built from, as days of a kid's usual stars. */
const SIZE_DAYS: Record<RewardSize, number> = { quick: 1, small: 3, medium: 9, big: 25, long: 75 };
const SIZES: RewardSize[] = ["quick", "small", "medium", "big", "long"];

function RewardForm({ reward, kids, paces, familyPace, onDelete }: { reward: Reward | null; kids: ChipChild[]; paces: { id: string; name: string; perDay: number }[]; familyPace: number; onDelete: (id: string) => void }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [enabled, setEnabled] = useState(reward?.enabled ?? true);
  const [kind, setKind] = useState(reward?.kind ?? "reward");
  // A new reward starts at about three of their days (a price means little until it's said in days).
  const [cost, setCost] = useState(reward?.cost ?? (familyPace > 0 ? priceFor(SIZE_DAYS.small, familyPace) : 20));
  const size = rewardSize(daysFor(cost, familyPace));
  return (
    <ActionForm action={saveReward.bind(null, reward?.id ?? null)} className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={reward?.emoji ?? "🎁"} label="Picture" />
        <Field label="Reward" htmlFor="rw-label" className="flex-1">
          <Input id="rw-label" name="label" required maxLength={60} defaultValue={reward?.label ?? ""} placeholder="Ice cream trip" data-autofocus />
        </Field>
      </div>
      <Field label={kind === "goal" ? "Stars to save up" : "Costs"}>
        <Stepper name="cost_points" value={cost} onChange={setCost} max={10000} presets={familyPace > 0 ? undefined : [10, 20, 50, 100]} suffix="★" label="Stars" />
        {familyPace > 0 && (
          <div className="mt-3 space-y-2.5">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Set the price by how long it should take">
              {SIZES.map((s) => (
                <button key={s} type="button" aria-pressed={size === s} onClick={() => setCost(priceFor(SIZE_DAYS[s], familyPace))} className={cn("inline-flex min-h-11 items-center rounded-full border px-4 text-[15px] font-semibold transition active:scale-[0.97]", size === s ? "border-accent bg-accent/15 text-fg" : "border-line-strong bg-surface text-fg-muted hover:border-accent/50 hover:text-fg")}>
                  {SIZE_NAME[s]}
                </button>
              ))}
            </div>
            <p className="text-sm leading-relaxed text-fg-muted" aria-live="polite">
              {paces.map((p) => `${p.name}: ${paceWords(daysFor(cost, p.perDay))}`).join(" · ")}
              {size ? `. ${SIZE_HINT[size]}` : ""}
            </p>
          </div>
        )}
      </Field>
      {kids.length > 0 && (
        <Field label="For">
          <ChildChips name="child_id" kids={kids} everyone everyoneLabel="All kids" defaultValue={reward?.childId ?? ""} />
        </Field>
      )}
      <div className="rounded-xl border border-line">
        <Disclosure summary={<span className="text-[15px] font-semibold text-fg">More options</span>} bodyClassName="space-y-4 px-4 pb-4">
          <Field label="Type" hint={kind === "goal" ? "A big thing they save toward — it fills up as they earn, instead of being bought." : undefined}>
            <ChipGroup
              name="kind"
              value={kind}
              onChange={(v) => v[0] && setKind(v[0])}
              options={[
                { value: "reward", label: "Reward", icon: Gift },
                { value: "screen_time", label: "Screen time", icon: Tv },
                { value: "allowance", label: "Allowance", icon: Banknote },
                { value: "goal", label: "Saving up", icon: Trophy },
              ]}
            />
          </Field>
          {reward && <Toggle checked={enabled} onChange={setEnabled} name="enabled" label="Show in the store" hint={enabled ? "Kids can see it" : "Hidden for now"} />}
        </Disclosure>
      </div>
      <FormError />
      <SheetActions className={reward ? "sm:justify-between" : undefined}>
        {reward && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() => run(() => deleteRewardSoft(reward.id), { optimistic: () => onDelete(reward.id), undo: () => restoreReward(reward.id), onDone: () => close?.() })}
          >
            Remove
          </Button>
        )}
        <SubmitButton size="lg" className={reward ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {reward ? "Save" : "Add reward"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}

function TimeOffForm({ timeOff, pinAsked }: { timeOff: TimeOffSetting; pinAsked: boolean }) {
  const [on, setOn] = useState(timeOff.on);
  return (
    <ActionForm action={saveTimeOff} className="space-y-5">
      <div className="rounded-xl border border-line px-3.5">
        <Toggle checked={on} onChange={setOn} name="on" label="Let a grounded kid trade stars for time off" hint="It's in their store and on their own screen, with a path to the end and how many more stars it takes." className="py-2.5" />
      </div>
      <Field label="Costs">
        <Stepper name="stars" defaultValue={timeOff.stars} min={1} max={100000} presets={[20, 50, 100, 200]} suffix="★" label="Stars" />
      </Field>
      <Field label="Takes off" hint="An hour is easy for a kid to picture. A share of what's left suits a grounding that lasts days.">
        <ChipGroup
          name="amount"
          defaultValue={`${timeOff.kind === "percent" ? "p" : "m"}${timeOff.amount}`}
          options={[
            { value: "m30", label: "30 minutes" },
            { value: "m60", label: "1 hour" },
            { value: "m120", label: "2 hours" },
            { value: "p25", label: "A quarter of what's left" },
            { value: "p50", label: "Half of what's left" },
          ]}
        />
      </Field>
      <ul className="space-y-1.5 text-sm text-fg-muted">
        <li>Only for a grounding with an end time (set one on the Ground switch).</li>
        <li>At most half of a grounding can be earned back.</li>
        <li>It&apos;s always the whole amount. In the last stretch, with less than that left, there&apos;s nothing to buy.</li>
        <li>{pinAsked ? "The wall asks for its PIN each time, like any reward (\"A grown-up OKs each reward\" is on)." : "They can do it themselves with a press and hold, and your phone is told each time."}</li>
      </ul>
      <FormError />
      <SheetActions>
        <SubmitButton size="lg" className="w-full sm:w-auto" confirmSaved={false}>
          Save
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}

function GoalForm({ goal }: { goal: FamilyGoal }) {
  const [active, setActive] = useState(goal?.active ?? true);
  return (
    <ActionForm action={saveFamilyGoal} className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={goal?.emoji ?? "🍕"} label="Picture" />
        <Field label="Goal" htmlFor="fg-label" className="flex-1">
          <Input id="fg-label" name="label" required maxLength={60} defaultValue={goal?.label ?? ""} placeholder="Family movie night" data-autofocus />
        </Field>
      </div>
      <Field label="Stars needed">
        <Stepper name="target" defaultValue={goal?.target ?? 100} min={1} max={100000} presets={[50, 100, 200, 500]} suffix="★" label="Stars" />
      </Field>
      <Field label="What you'll do together (optional)" htmlFor="fg-reward">
        <Input id="fg-reward" name="reward" maxLength={80} defaultValue={goal?.reward ?? ""} placeholder="Pizza and a movie" />
      </Field>
      <div className="rounded-xl border border-line px-3.5">
        <Toggle checked={active} onChange={setActive} name="active" label="Show on the wall" hint={active ? "Everyone can watch it fill" : "Saved, but hidden for now"} />
      </div>
      <FormError />
      <SheetActions>
        <SubmitButton size="lg" className="w-full sm:w-auto" confirmSaved={false}>
          Save
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
