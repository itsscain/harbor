"use client";

import { useOptimistic, useState } from "react";
import { Check, ChevronRight, Plus, RotateCw, ShieldCheck, Star, Users } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup, ChildChips, MiniAvatar } from "@/components/ui/Chips";
import { Stepper } from "@/components/ui/Stepper";
import { DayPicker } from "@/components/ui/DayPicker";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { saveFamilyChore, deleteFamilyChore, restoreFamilyChore, markFamilyChore } from "@/app/app/(parent)/chores/chore-actions";
import type { Member } from "@/lib/members";
import { Pic } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

export type ChoreRow = {
  id: string;
  title: string;
  icon: string | null;
  points: number;
  who: string[];
  mode: "each" | "rotate" | "anyone";
  days: number[] | null;
  dueDate: string | null;
  requiresApproval: boolean;
  when: string;
  active: boolean;
};
export type ChoreToday = {
  /** Each person with chores today, and which. */
  members: { memberId: string; chores: string[] }[];
  /** "Whoever gets to it" chores today. */
  anyone: string[];
  /** Who may take each anyone-chore. */
  claimers: Record<string, string[]>;
  /** chore id → who checked it off today. */
  done: Record<string, string[]>;
};

const MODE_LABEL = { each: "Each of them", rotate: "Take turns weekly", anyone: "Whoever gets to it" } as const;

/** The family's chores on the phone (Harbor 3 · P3). */
export function ChoresApp({ chores, members, today }: { chores: ChoreRow[]; members: Member[]; today: ChoreToday }) {
  const [editing, setEditing] = useState<ChoreRow | "new" | null>(null);
  const [claiming, setClaiming] = useState<ChoreRow | null>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  // Optimistic ticks: "<member>:<chore>" → true (done) / false (undone).
  const [ticks, tick] = useOptimistic<Record<string, boolean>, { key: string; on: boolean }>({}, (cur, t) => ({ ...cur, [t.key]: t.on }));
  const { run, pending } = useQuickAction();
  const byId = new Map(members.map((m) => [m.id, m]));
  const choreById = new Map(chores.map((c) => [c.id, c]));
  const chips = members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }));
  const isDone = (memberId: string, choreId: string) => {
    const k = `${memberId}:${choreId}`;
    return k in ticks ? ticks[k] : (today.done[choreId] ?? []).includes(memberId);
  };
  const toggle = (memberId: string, chore: ChoreRow) => {
    const on = !isDone(memberId, chore.id);
    run(() => markFamilyChore(chore.id, memberId, on), {
      optimistic: () => tick({ key: `${memberId}:${chore.id}`, on }),
      success: false,
    });
  };
  const doersOf = (choreId: string) => members.filter((m) => isDone(m.id, choreId));
  const live = chores.filter((c) => !gone.includes(c.id));

  return (
    <>
      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-eyebrow text-fg-muted">Today</h2>
          <Button size="sm" onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" /> Chore
          </Button>
        </div>
        {today.members.length === 0 && today.anyone.length === 0 ? (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="tap w-full rounded-2xl border border-dashed border-line bg-surface p-5 text-left text-sm text-fg-muted"
          >
            No chores today. Add one for a kid, a grown-up, or “whoever gets to it” — they show on the wall in each person&apos;s color.
          </button>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {today.members.map(({ memberId, chores: ids }) => {
              const m = byId.get(memberId);
              if (!m) return null;
              const rows = ids.map((id) => choreById.get(id)).filter((c): c is ChoreRow => !!c && !gone.includes(c.id));
              const n = rows.filter((c) => isDone(m.id, c.id)).length;
              return (
                <div key={memberId} className="overflow-hidden rounded-2xl border border-line bg-surface">
                  <div className="flex items-center gap-3 px-4 pb-2.5 pt-3.5">
                    <MiniAvatar kid={{ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }} size={32} />
                    <span className="min-w-0 flex-1 truncate font-semibold text-fg">{m.name}</span>
                    <span className={cn("text-sm font-semibold tabular-nums", n === rows.length ? "text-good" : "text-fg-muted")}>
                      {n === rows.length ? "All done" : `${n} of ${rows.length}`}
                    </span>
                  </div>
                  <ul className="divide-y divide-line border-t border-line">
                    {rows.map((c) => (
                      <TodayRow key={c.id} chore={c} done={isDone(m.id, c.id)} color={m.color} stars={m.earnsPoints} disabled={pending} onToggle={() => toggle(m.id, c)} />
                    ))}
                  </ul>
                </div>
              );
            })}
            {today.anyone.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="flex items-center gap-3 px-4 pb-2.5 pt-3.5">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-surface-2 text-fg-muted">
                    <Users className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1 font-semibold text-fg">Anyone</span>
                </div>
                <ul className="divide-y divide-line border-t border-line">
                  {today.anyone
                    .map((id) => choreById.get(id))
                    .filter((c): c is ChoreRow => !!c && !gone.includes(c.id))
                    .map((c) => {
                      const doer = doersOf(c.id)[0];
                      return (
                        <TodayRow
                          key={c.id}
                          chore={c}
                          done={!!doer}
                          color={doer?.color ?? "var(--c-accent)"}
                          stars
                          note={doer ? `Done by ${doer.name}` : undefined}
                          disabled={pending}
                          onToggle={() => (doer ? toggle(doer.id, c) : setClaiming(c))}
                        />
                      );
                    })}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <h2 className="text-eyebrow mb-3 text-fg-muted">All chores</h2>
        {live.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-5 text-sm text-fg-muted">No chores yet.</p>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {live.map((c) => {
              const who = c.who.map((id) => byId.get(id)).filter(Boolean) as Member[];
              return (
                <li key={c.id}>
                  <button type="button" onClick={() => setEditing(c)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2" aria-hidden>
                      <Pic e={c.icon ?? "✅"} className="h-7 w-7" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{c.title}</span>
                      <span className="flex items-center gap-1.5 truncate text-sm text-fg-muted">
                        {c.mode === "anyone" ? (
                          <Users className="h-3.5 w-3.5 shrink-0" />
                        ) : c.mode === "rotate" ? (
                          <RotateCw className="h-3.5 w-3.5 shrink-0" />
                        ) : null}
                        <span className="truncate">
                          {[c.mode === "anyone" && !who.length ? "Anyone" : who.map((m) => m.name).join(", "), c.when, c.points ? `${c.points}★` : null].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "New chore" : "Edit chore"}>
        {editing && (
          <ChoreForm key={editing === "new" ? "new" : editing.id} chore={editing === "new" ? null : editing} chips={chips} onDeleted={(id) => hide(id)} />
        )}
      </Sheet>

      <Sheet open={!!claiming} onClose={() => setClaiming(null)} title={claiming ? `Who did “${claiming.title}”?` : ""}>
        {claiming && (
          <div className="grid grid-cols-2 gap-2 pb-1 sm:grid-cols-3">
            {(today.claimers[claiming.id] ?? [])
              .map((id) => byId.get(id))
              .filter((m): m is Member => !!m)
              .map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={pending}
                  onClick={() => {
                    const c = claiming;
                    setClaiming(null);
                    toggle(m.id, c);
                  }}
                  className="tap flex min-h-14 items-center gap-2.5 rounded-xl border border-line bg-surface px-3 text-left font-semibold text-fg"
                >
                  <MiniAvatar kid={{ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }} size={28} />
                  <span className="truncate">{m.name}</span>
                </button>
              ))}
          </div>
        )}
      </Sheet>
    </>
  );
}

function TodayRow({
  chore,
  done,
  color,
  stars,
  note,
  disabled,
  onToggle,
}: {
  chore: ChoreRow;
  done: boolean;
  color: string;
  stars: boolean;
  note?: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        disabled={disabled}
        aria-pressed={done}
        aria-label={`${chore.title}${done ? " — done (tap to undo)" : ""}`}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2 disabled:opacity-60"
      >
        <Pic e={chore.icon ?? "✅"} className="h-7 w-7" />
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[15px] font-medium", done ? "text-fg-muted line-through" : "text-fg")}>{chore.title}</span>
          {(note || (stars && chore.points > 0) || chore.requiresApproval) && (
            <span className="flex items-center gap-2 text-xs text-fg-muted">
              {note && <span>{note}</span>}
              {!note && stars && chore.points > 0 && (
                <span className="inline-flex items-center gap-0.5 font-semibold text-beacon">
                  <Star className="h-3 w-3 fill-current" /> {chore.points}
                </span>
              )}
              {chore.requiresApproval && !done && (
                <span className="inline-flex items-center gap-0.5">
                  <ShieldCheck className="h-3 w-3" /> Grown-up&apos;s OK
                </span>
              )}
            </span>
          )}
        </span>
        <span
          className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border-2 transition", done ? "border-transparent" : "border-line-strong")}
          style={done ? { background: color } : undefined}
          aria-hidden
        >
          {done && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
        </span>
      </button>
    </li>
  );
}

function ChoreForm({
  chore,
  chips,
  onDeleted,
}: {
  chore: ChoreRow | null;
  chips: { id: string; name: string; avatar: string | null; photo_url: string | null; color: string | null }[];
  onDeleted: (id: string) => void;
}) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [who, setWho] = useState<string[]>(chore?.who ?? []);
  const [mode, setMode] = useState<ChoreRow["mode"]>(chore?.mode ?? "each");
  const [when, setWhen] = useState<"repeat" | "once">(chore?.dueDate ? "once" : "repeat");
  const [approval, setApproval] = useState(chore?.requiresApproval ?? false);
  const action = saveFamilyChore.bind(null, chore?.id ?? null);

  return (
    <ActionForm action={action} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} closeOnSuccess className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="icon" defaultValue={chore?.icon ?? "✅"} label="Icon" />
        <Field label="Chore" htmlFor="fc-title" className="flex-1">
          <Input id="fc-title" name="title" required maxLength={80} defaultValue={chore?.title ?? ""} placeholder="Empty the dishwasher" data-autofocus={!chore || undefined} />
        </Field>
      </div>

      <Field label="How?">
        <ChipGroup
          name="mode"
          value={mode}
          onChange={(v) => setMode((v[0] as ChoreRow["mode"]) ?? "each")}
          options={[
            { value: "each", label: MODE_LABEL.each },
            { value: "rotate", label: MODE_LABEL.rotate },
            { value: "anyone", label: MODE_LABEL.anyone },
          ]}
        />
      </Field>

      <Field
        label={mode === "anyone" ? "Who can do it?" : "Who does it?"}
        hint={
          mode === "anyone"
            ? who.length
              ? "Whoever of them gets to it first — done once a day."
              : "Anyone in the family — done once a day."
            : mode === "rotate"
              ? "One person a week, in turn."
              : "Each person checks off their own."
        }
      >
        <ChildChips name="who" kids={chips} multiple value={who} onChange={setWho} />
      </Field>

      <Field label="Stars" hint="Kids earn these when they check it off. Grown-ups don't.">
        <Stepper name="points" defaultValue={chore?.points ?? 2} max={50} presets={[0, 1, 3, 5]} suffix="★" label="Stars" />
      </Field>

      <Field label="When?">
        <ChipGroup
          name="when"
          value={when}
          onChange={(v) => setWhen((v[0] as "repeat" | "once") ?? "repeat")}
          options={[
            { value: "repeat", label: "Repeats" },
            { value: "once", label: "Just once" },
          ]}
        />
      </Field>
      {when === "repeat" ? (
        <Field label="On" hint="None picked = every day.">
          <DayPicker name="days" defaultValue={chore?.days ?? null} />
        </Field>
      ) : (
        <Field label="Day" htmlFor="fc-date">
          <Input id="fc-date" type="date" name="due_date" required defaultValue={chore?.dueDate ?? ""} />
        </Field>
      )}

      <div className="rounded-xl border border-line px-3.5">
        <Toggle checked={approval} onChange={setApproval} name="requires_approval" label="Needs a grown-up's OK" hint="A kid checking it off on the wall asks for the PIN." />
      </div>

      <FormError />
      <SheetActions className={chore ? "sm:justify-between" : undefined}>
        {chore && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() =>
              run(() => deleteFamilyChore(chore.id), {
                optimistic: () => onDeleted(chore.id),
                undo: () => restoreFamilyChore(chore.id),
                onDone: () => close?.(),
              })
            }
          >
            Delete
          </Button>
        )}
        <SubmitButton size="lg" className={chore ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {chore ? "Save" : "Add chore"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
