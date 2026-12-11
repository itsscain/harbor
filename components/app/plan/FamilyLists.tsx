"use client";

import { useOptimistic, useState } from "react";
import { Check, Plus, X } from "lucide-react";
import { Sheet, SheetActions } from "@/components/ui/Sheet";
import { Button, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { addListItems, setListItemChecked, renameListItem, deleteListItems, restoreListItems } from "@/app/app/(parent)/plan/plan-actions";
import { byAisle } from "@/lib/aisles";
import { cn } from "@/lib/cn";
import { Pic } from "@/components/ui/Pic";

export type ListItem = { id: string; name: string; checked: boolean; addedBy: string | null; category?: string | null };

/** A grocery list this long sorts itself by aisle, in the order you walk the store (the wall does the same). */
const AISLES_AT = 12;

type Op = { t: "add"; items: ListItem[] } | { t: "check"; id: string; checked: boolean } | { t: "remove"; ids: string[] } | { t: "rename"; id: string; name: string };

/** One family list (Groceries, To-do or any the family made). Add several at once with commas;
 *  check off in a tap; remove with Undo. Everything shows on the wall within a second. */
export function FamilyList({
  listId,
  kind,
  icon,
  items,
}: {
  /** The list (its id), or — for older callers — just its kind. */
  listId?: string;
  kind: "grocery" | "todo" | "custom";
  icon?: string | null;
  items: ListItem[];
}) {
  const { run } = useQuickAction();
  const [text, setText] = useState("");
  const [renaming, setRenaming] = useState<ListItem | null>(null);
  const [name, setName] = useState("");
  const [list, apply] = useOptimistic<ListItem[], Op>(items, (cur, op) => {
    switch (op.t) {
      case "add":
        return [...cur, ...op.items];
      case "check":
        return cur.map((i) => (i.id === op.id ? { ...i, checked: op.checked } : i));
      case "remove":
        return cur.filter((i) => !op.ids.includes(i.id));
      case "rename":
        return cur.map((i) => (i.id === op.id ? { ...i, name: op.name } : i));
    }
  });
  const open = list.filter((i) => !i.checked);
  const done = list.filter((i) => i.checked);
  // Once it's sorted it stays sorted while you shop it down (nothing reshuffles under your thumb).
  const [sorting, setSorting] = useState(false);
  if (!sorting && kind === "grocery" && open.length >= AISLES_AT) setSorting(true);
  const aisles = sorting && open.length > 0 ? byAisle(open) : null;
  const noun = kind === "todo" ? "to-do" : "item";

  const add = () => {
    const t = text.trim();
    if (!t) return;
    const temps = t
      .split(/[,\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n, i) => ({ id: `temp-${Date.now()}-${i}`, name: n, checked: false, addedBy: "Phone" }));
    setText("");
    run(() => addListItems(listId ?? kind, t), { optimistic: () => apply({ t: "add", items: temps }) });
  };
  const toggle = (i: ListItem) => {
    if (i.id.startsWith("temp-")) return;
    run(() => setListItemChecked(i.id, !i.checked), { optimistic: () => apply({ t: "check", id: i.id, checked: !i.checked }), success: false });
  };
  const remove = (ids: string[], label: string) =>
    run(() => deleteListItems(ids), { optimistic: () => apply({ t: "remove", ids }), undo: () => restoreListItems(ids), success: label });

  const row = (i: ListItem) => {
    const temp = i.id.startsWith("temp-");
    return (
      <li key={i.id} className={cn("row-settle flex items-center", temp && "opacity-60")}>
        <button
          type="button"
          onClick={() => toggle(i)}
          aria-label={i.checked ? `Uncheck ${i.name}` : `Check off ${i.name}`}
          className="grid h-14 w-14 shrink-0 place-items-center"
        >
          <span
            className={cn(
              "grid h-6 w-6 place-items-center rounded-full border-2 transition",
              i.checked ? "border-good bg-good text-white" : "border-line-strong text-transparent hover:border-good",
            )}
          >
            <Check className="h-3.5 w-3.5" strokeWidth={3} />
          </span>
        </button>
        <button
          type="button"
          disabled={temp}
          onClick={() => {
            setRenaming(i);
            setName(i.name);
          }}
          className="min-h-14 min-w-0 flex-1 py-2 text-left"
        >
          <span className={cn("block truncate text-[15px]", i.checked ? "text-fg-muted line-through" : "font-medium text-fg")}>{i.name}</span>
          {i.addedBy && i.addedBy !== "Phone" && <span className="block text-xs text-fg-subtle">Added on the {i.addedBy.toLowerCase()}</span>}
        </button>
        <button
          type="button"
          disabled={temp}
          onClick={() => remove([i.id], `Removed ${i.name}`)}
          aria-label={`Remove ${i.name}`}
          className="grid h-14 w-12 shrink-0 place-items-center text-fg-subtle transition hover:text-error"
        >
          <X className="h-4 w-4" />
        </button>
      </li>
    );
  };

  return (
    <>
      <form
        className="mb-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={400}
          placeholder={kind === "grocery" ? "Milk, eggs, bananas…" : kind === "todo" ? "Add a to-do…" : "Add items — commas for several"}
          aria-label={`Add ${noun}s`}
          className="min-w-0 flex-1"
        />
        <Button type="submit" disabled={!text.trim()}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </form>

      {open.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line-strong p-6 text-center">
          <span className="flex justify-center" aria-hidden>
            <Pic e={icon ?? (kind === "grocery" ? "🛒" : kind === "todo" ? "✅" : "📝")} className="h-10 w-10" />
          </span>
          <p className="mt-1 font-semibold text-fg">{done.length ? "All done" : "Nothing on the list"}</p>
          <p className="mt-0.5 text-sm text-fg-muted">Add a few at once with commas. The wall shows it right away.</p>
        </div>
      ) : aisles ? (
        <div className="space-y-4">
          {aisles.map(({ aisle, items: here }) => (
            <section key={aisle.key}>
              <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-sm font-semibold text-fg-muted">
                {aisle.name}
                <span className="text-xs font-medium tabular-nums text-fg-subtle">{here.length}</span>
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{here.map(row)}</ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">{open.map(row)}</ul>
      )}

      {done.length > 0 && (
        <section className="mt-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-fg-muted">
              {kind === "todo" ? "Done" : "Got it"} · {done.length}
            </h2>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                remove(
                  done.map((i) => i.id),
                  `Cleared ${done.length} ${done.length === 1 ? noun : `${noun}s`}`,
                )
              }
            >
              Clear
            </Button>
          </div>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface/60">{done.map(row)}</ul>
        </section>
      )}

      <Sheet open={!!renaming} onClose={() => setRenaming(null)} title={kind === "todo" ? "Edit to-do" : "Edit item"}>
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            const r = renaming;
            const n = name.trim();
            if (!r || !n) return;
            setRenaming(null);
            if (n !== r.name) run(() => renameListItem(r.id, n), { optimistic: () => apply({ t: "rename", id: r.id, name: n }) });
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Name" data-autofocus />
          <SheetActions className="sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="text-error"
              onClick={() => {
                const r = renaming;
                setRenaming(null);
                if (r) remove([r.id], `Removed ${r.name}`);
              }}
            >
              Remove
            </Button>
            <Button type="submit" size="lg" disabled={!name.trim()}>
              Save
            </Button>
          </SheetActions>
        </form>
      </Sheet>
    </>
  );
}
