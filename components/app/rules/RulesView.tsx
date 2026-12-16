"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Check, ChevronRight, Plus, Sparkles, ScrollText } from "lucide-react";
import { ChipGroup } from "@/components/ui/Chips";
import { LevelTag } from "@/components/app/behavior/parts";
import { SLIP_AREAS, SLIP_LEVELS, SLIP_STARTERS, slipLevel } from "@/lib/slips";
import { cn } from "@/lib/cn";
import { Toggle } from "@/components/ui/Toggle";
import { addStarterSlips, setSlipsOnBoard } from "@/app/app/(parent)/slips/slip-actions";
import { GuideLink } from "@/components/app/help/GuideLink";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { saveRule, moveRule, deleteRuleSoft, restoreRule, addStarterRules } from "@/app/app/(parent)/rules/rules-actions";
import { Pic } from "@/components/ui/Pic";
import { EmptyMark } from "@/components/ui/EmptyState";

export type Rule = { id: string; kind: "rule" | "consequence" | "slip"; title: string; detail: string | null; emoji: string | null; /** A slip's level: 1 small · 2 a rule · 3 serious. */ level?: number | null };

const LEVELS = SLIP_LEVELS.map((l) => ({ value: String(l.level), label: l.name }));
type Editing = { kind: Rule["kind"]; rule: Rule | null; index: number; count: number } | null;

const SHEET_TITLE: Record<Rule["kind"], [string, string]> = { rule: ["Add a rule", "Edit rule"], consequence: ["Add a step", "Edit step"], slip: ["Add a slip", "Edit slip"] };

export function RulesView({ rules, slipsOnBoard = false }: { rules: Rule[]; /** Slips show on the wall's Today board (off unless a family switches it on). */ slipsOnBoard?: boolean }) {
  const { run, pending } = useQuickAction();
  const [editing, setEditing] = useState<Editing>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const [onBoard, setOnBoard] = useOptimistic(slipsOnBoard, (_: boolean, next: boolean) => next);
  const list = (kind: Rule["kind"]) => rules.filter((r) => r.kind === kind && !gone.includes(r.id));
  const slips = list("slip");
  const [picking, setPicking] = useState(false);

  // The family's named slips: what gets logged with one tap, and what makes each one right.
  const slipSection = (
    <section className="mb-7">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-title text-fg">Slips</h2>
        <Button size="sm" variant="secondary" onClick={() => setEditing({ kind: "slip", rule: null, index: slips.length, count: slips.length })}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
      <p className="mb-3 text-sm text-fg-muted">
        The things that get logged with one tap: what makes each one right, and how big it is. Keep it short: a few named things work better than a long list.
      </p>
      {slips.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong px-4 py-4">
          <p className="text-sm text-fg-muted">None of your own yet. Until you add some, logging a slip offers Harbor&apos;s starters.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => addStarterSlips())}>
              <Sparkles className="h-4 w-4" /> Start with nine of ours
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPicking(true)}>
              Pick from Harbor&apos;s list
            </Button>
          </div>
        </div>
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {slips.map((r, i) => (
            <li key={r.id}>
              <button type="button" onClick={() => setEditing({ kind: "slip", rule: r, index: i, count: slips.length })} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                <Pic e={r.emoji ?? "📝"} className="h-8 w-8" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="min-w-0 truncate font-semibold text-fg">{r.title}</span>
                    <LevelTag level={slipLevel(r)} />
                  </span>
                  <span className="block truncate text-sm text-fg-muted">{r.detail ?? "Talk it over with a grown-up."}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
              </button>
            </li>
          ))}
        </ol>
      )}
      {slips.length > 0 && (
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setPicking(true)}>
          <Plus className="h-4 w-4" /> From Harbor&apos;s list
        </Button>
      )}
      <Link href="/app/behavior" className="tap mt-3 flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 transition hover:bg-surface-2/50">
        <span className="min-w-0">
          <span className="block text-[15px] font-semibold text-fg">What a slip brings</span>
          <span className="block text-sm text-fg-muted">The family&apos;s plan and each kid&apos;s day, in Behavior.</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
      </Link>
      {picking && <StarterPicker have={slips.map((r) => r.title)} onClose={() => setPicking(false)} />}
      <div className="mt-3 rounded-2xl border border-line bg-surface px-4 py-2">
        <Toggle
          checked={onBoard}
          onChange={(next) => run(() => setSlipsOnBoard(next), { optimistic: () => setOnBoard(next) })}
          label="Show on the wall's Today"
          hint="Off: slips and scores stay on each kid's own screen. On: Today also shows how many each kid still has to make right and their score, never the list."
        />
      </div>
      <div className="mt-3">
        <GuideLink guide="slips" label="How slips work" />
      </div>
    </section>
  );

  if (rules.filter((r) => r.kind !== "slip").length === 0) {
    return (
      <>
      <div className="mb-7 rounded-2xl border border-dashed border-line-strong p-6 text-center">
        <EmptyMark icon={ScrollText} />
        <p className="mt-1 font-semibold text-fg">No house rules yet</p>
        <p className="mx-auto mt-0.5 max-w-sm text-sm text-fg-muted">A few clear rules on the wall — and calm, predictable steps if one is broken.</p>
        <div className="mt-4 flex flex-col items-center gap-2">
          <Button disabled={pending} onClick={() => run(() => addStarterRules())}>
            <Sparkles className="h-4 w-4" /> Start with ours
          </Button>
          <button type="button" onClick={() => setEditing({ kind: "rule", rule: null, index: 0, count: 0 })} className="min-h-10 text-sm font-semibold text-accent">
            Write my own
          </button>
        </div>
        <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? SHEET_TITLE[editing.kind][editing.rule ? 1 : 0] : "Add a rule"}>
          {editing && <RuleForm key={editing.rule?.id ?? `new:${editing.kind}`} editing={editing} onDelete={hide} />}
        </Sheet>
      </div>
      {slipSection}
      </>
    );
  }

  const section = (kind: Rule["kind"], title: string, sub: string) => {
    const items = list(kind);
    return (
      <section className="mb-7">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 className="text-title text-fg">{title}</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing({ kind, rule: null, index: items.length, count: items.length })}>
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
        <p className="mb-3 text-sm text-fg-muted">{sub}</p>
        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line-strong px-4 py-4 text-sm text-fg-muted">Nothing here yet.</p>
        ) : (
          <ol className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {items.map((r, i) => (
              <li key={r.id}>
                <button type="button" onClick={() => setEditing({ kind, rule: r, index: i, count: items.length })} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                  {kind === "consequence" && <span className="w-5 shrink-0 text-center text-sm font-bold tabular-nums text-fg-subtle">{i + 1}</span>}
                  <Pic e={r.emoji ?? (kind === "rule" ? "⭐" : "➡️")} className="h-8 w-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-fg">{r.title}</span>
                    {r.detail && <span className="block truncate text-sm text-fg-muted">{r.detail}</span>}
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                </button>
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  };

  return (
    <>
      {section("rule", "Our rules", "Short and positive works best — say what to do.")}
      {section("consequence", "If a rule is broken", "The same calm steps every time, in order.")}
      {slipSection}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing ? SHEET_TITLE[editing.kind][editing.rule ? 1 : 0] : "Add a rule"}>
        {editing && <RuleForm key={editing.rule?.id ?? `new:${editing.kind}`} editing={editing} onDelete={hide} />}
      </Sheet>
    </>
  );
}

function RuleForm({ editing, onDelete }: { editing: NonNullable<Editing>; onDelete: (id: string) => void }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const { kind, rule, index, count } = editing;
  return (
    <ActionForm action={saveRule.bind(null, rule?.id ?? null, kind)} className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={rule?.emoji ?? (kind === "rule" ? "💛" : kind === "slip" ? "📝" : "💬")} label="Picture" />
        <Field label={kind === "rule" ? "Rule" : kind === "slip" ? "What happened" : "What happens"} htmlFor="hr-title" className="flex-1">
          <Input id="hr-title" name="title" required maxLength={80} defaultValue={rule?.title ?? ""} placeholder={kind === "rule" ? "Be kind with words and hands" : kind === "slip" ? "Plate left out" : "Gentle reminder"} data-autofocus />
        </Field>
      </div>
      <Field label={kind === "slip" ? "What makes it right" : "A few more words (optional)"} htmlFor="hr-detail" hint={kind === "slip" ? "One thing they can do now. It shows on their screen under the slip." : undefined}>
        <Input id="hr-detail" name="detail" maxLength={kind === "slip" ? 120 : 200} defaultValue={rule?.detail ?? ""} placeholder={kind === "rule" ? "We use gentle hands and kind words." : kind === "slip" ? "Take it to the sink." : "A calm heads-up about the choice."} />
      </Field>
      {kind === "slip" && (
        <Field label="How big" hint="Small: forgot it or left it undone. A rule: broke a house rule. Serious: hurt someone, broke something on purpose, didn't tell the truth.">
          <ChipGroup name="level" defaultValue={String(slipLevel(rule ?? {}))} options={LEVELS} ariaLabel="How big a slip" />
        </Field>
      )}
      {rule && count > 1 && (
        <div className="flex gap-2">
          <Button type="button" variant="secondary" disabled={pending || index === 0} onClick={() => run(() => moveRule(rule.id, "up"), { onDone: () => close?.() })}>
            <ArrowUp className="h-4 w-4" /> Move up
          </Button>
          <Button type="button" variant="secondary" disabled={pending || index === count - 1} onClick={() => run(() => moveRule(rule.id, "down"), { onDone: () => close?.() })}>
            <ArrowDown className="h-4 w-4" /> Move down
          </Button>
        </div>
      )}
      <FormError />
      <SheetActions className={rule ? "sm:justify-between" : undefined}>
        {rule && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() => run(() => deleteRuleSoft(rule.id), { optimistic: () => onDelete(rule.id), undo: () => restoreRule(rule.id), onDone: () => close?.() })}
          >
            Remove
          </Button>
        )}
        <SubmitButton size="lg" className={rule ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {rule ? "Save" : "Add"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}

/** Harbor's own list, by area: tick the ones a house runs into. Each comes with what makes it
 *  right and its level, and can be reworded once it's on the family's list. */
function StarterPicker({ have, onClose }: { have: string[]; onClose: () => void }) {
  const { run, pending } = useQuickAction();
  const [picked, setPicked] = useState<string[]>([]);
  const mine = new Set(have.map((t) => t.trim().toLowerCase()));
  return (
    <Sheet open onClose={onClose} title="Harbor's list of slips" description="Tick the ones your house runs into. Each comes with what makes it right, and you can change the words after.">
      <div className="space-y-5">
        {SLIP_AREAS.map((a) => (
          <section key={a.key}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">{a.name}</h3>
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
              {SLIP_STARTERS.filter((x) => x.area === a.key).map((x) => {
                const had = mine.has(x.title.toLowerCase());
                const on = picked.includes(x.title);
                return (
                  <li key={x.title}>
                    <button
                      type="button"
                      disabled={had}
                      aria-pressed={on || had}
                      onClick={() => setPicked((p) => (on ? p.filter((t) => t !== x.title) : [...p, x.title]))}
                      className="tap flex min-h-14 w-full items-center gap-3 px-3.5 py-2 text-left transition hover:bg-surface-2/50 disabled:opacity-55"
                    >
                      <Pic e={x.emoji} className="h-7 w-7 shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-[15px] font-semibold leading-snug text-fg">{x.title}</span>
                          <LevelTag level={x.level} />
                        </span>
                        <span className="block text-[13px] leading-snug text-fg-muted">{had ? "On your list" : x.fix}</span>
                      </span>
                      <span className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border", on || had ? "border-accent bg-accent text-accent-fg" : "border-line-strong")}>{(on || had) && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <p className="text-[13px] leading-relaxed text-fg-subtle">A kid works on a few at a time. Pick what matters now; the rest can wait.</p>
        <Button type="button" className="w-full" disabled={pending || picked.length === 0} onClick={() => run(() => addStarterSlips(picked), { onDone: onClose })}>
          {picked.length ? `Add ${picked.length}` : "Tick some first"}
        </Button>
      </div>
    </Sheet>
  );
}
