"use client";

import { useState } from "react";
import { Plus, Check, ShoppingCart, ListTodo, ListChecks, X, Trash2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskList, KioskListItem } from "@/lib/kiosk/types";
import { haptic, play, HAPTIC } from "@/lib/kiosk/feedback";
import { Pressable } from "./Pressable";
import { KButton, KEmpty } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** Until a wall has synced the family's lists (0090), the two it always had. */
const FALLBACK: KioskList[] = [
  { id: "kind:grocery", name: "Groceries", kind: "grocery", icon: "🛒", color: null, show_on_wall: true, sort_order: 0 },
  { id: "kind:todo", name: "To-do", kind: "todo", icon: "✅", color: null, show_on_wall: true, sort_order: 1 },
];
const KIND_ICON: Record<KioskList["kind"], LucideIcon> = { grocery: ShoppingCart, todo: ListTodo, custom: ListChecks };
const PLACEHOLDER: Record<KioskList["kind"], string> = { grocery: "Add to groceries…", todo: "Add a to-do…", custom: "Add an item…" };

/** Which list an item is on (older items only knew their kind). */
function belongs(item: KioskListItem, list: KioskList, lists: KioskList[]): boolean {
  if (item.list_id) return item.list_id === list.id;
  if (list.kind === "custom") return false;
  // An unfiled item goes on the first list of its kind.
  const first = lists.find((l) => l.kind === list.kind);
  return first?.id === list.id && (item.list_kind === list.kind || (list.kind === "grocery" && item.list_kind !== "todo"));
}

/** LISTS (Harbor 3) — every family list on the wall: pick one on the left, add, check off and
 *  remove items on the right, clear what's done. Everything syncs to the phones. */
export function ListsView({ kiosk }: { kiosk: Kiosk; onHome?: () => void }) {
  const synced = (kiosk.state?.snapshot.lists ?? []).filter((l) => l.show_on_wall && !l.deleted_at);
  const lists = (synced.length ? synced : FALLBACK).slice().sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const [chosen, setChosen] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const list = lists.find((l) => l.id === chosen) ?? lists[0];
  const all = kiosk.state?.snapshot.list_items ?? [];

  const items = all
    .filter((i) => belongs(i, list, lists))
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.sort_order - b.sort_order);
  const open = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);
  const Icon = KIND_ICON[list.kind];
  const realList = !list.id.startsWith("kind:");

  function add(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    kiosk.addListItem(draft, realList ? { list_id: list.id } : { list_kind: list.kind });
    haptic(HAPTIC.tapLight);
    setFlash(name.toLowerCase());
    setTimeout(() => setFlash(null), 700);
    setDraft("");
  }

  function toggle(id: string, checked: boolean) {
    const next = !checked;
    if (next) {
      haptic(HAPTIC.tapMedium); // a satisfying "got it" on check
      play("step");
    }
    kiosk.checkListItem(id, next);
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-[17.5rem_minmax(0,1fr)] gap-4 p-4">
      {/* The lists */}
      <nav aria-label="Lists" className="no-scrollbar flex min-h-0 flex-col gap-2 overflow-y-auto">
        <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-[0.14em] text-kmute">Family lists</p>
        {lists.map((l) => {
          const left = all.filter((i) => !i.checked && belongs(i, l, lists)).length;
          const on = l.id === list.id;
          const KindIcon = KIND_ICON[l.kind];
          return (
            <Pressable
              key={l.id}
              haptics
              onClick={() => {
                setChosen(l.id);
                setEditing(false);
              }}
              aria-current={on ? "true" : undefined}
              className={cn(
                "kiosk-tap flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition",
                on ? "bg-kpanel shadow-k ring-2 ring-kwater/70" : "bg-kpanel/60 ring-1 ring-kline/60 hover:bg-kpanel",
              )}
            >
              <span
                className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl leading-none", on ? "bg-kwater/15 text-kwater" : "bg-kraise text-kmute")}
                aria-hidden
              >
                {l.icon ? l.icon : <KindIcon className="h-6 w-6" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[18px] font-bold text-ktext">{l.name}</span>
                <span className="block text-[14px] text-kmute">{left ? `${left} left` : "All done"}</span>
              </span>
            </Pressable>
          );
        })}
        <p className="px-2 pt-2 text-[13px] leading-snug text-ksubtle">New lists are made in the Harbor app — More → Lists.</p>
      </nav>

      {/* The chosen list */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
        <div className="border-b border-kline/60 px-5 pb-4 pt-4">
          <div className="flex items-center justify-between gap-3">
            <h1 className="min-w-0 truncate font-display text-[26px] font-bold tracking-tight text-ktext">{list.name}</h1>
            <div className="flex shrink-0 items-center gap-2">
              <span className="text-[15px] font-semibold tabular-nums text-kmute">{open.length} left</span>
              {items.length > 0 && (
                <KButton variant={editing ? "primary" : "ghost"} size="sm" onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
                  {editing ? "Done" : "Edit"}
                </KButton>
              )}
            </div>
          </div>
          <form onSubmit={add} className="mt-3 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={PLACEHOLDER[list.kind]}
              aria-label={PLACEHOLDER[list.kind]}
              enterKeyHint="done"
              className="min-w-0 flex-1 rounded-xl bg-kraise/70 px-4 py-3.5 text-[18px] text-ktext outline-none ring-1 ring-kline/60 transition placeholder:text-ksubtle focus:ring-2 focus:ring-kwater"
            />
            <KButton type="submit" variant="primary" size="lg" disabled={!draft.trim()} aria-label="Add item">
              <Plus className="h-6 w-6" /> Add
            </KButton>
          </form>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {items.length === 0 ? (
            <KEmpty icon={Icon} title={`${list.name} is empty`} hint="Add the first one above — it shows up on everyone's phone." />
          ) : (
            <>
              <ul className="grid gap-2 xl:grid-cols-2">
                {open.map((item) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    flash={flash === item.name.toLowerCase()}
                    editing={editing}
                    onToggle={toggle}
                    onRemove={(id) => kiosk.removeListItem(id)}
                  />
                ))}
              </ul>
              {done.length > 0 && (
                <>
                  <div className="mt-5 flex items-center justify-between px-2 pb-2">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-kmute">Got it · {done.length}</p>
                    {realList && (
                      <KButton variant="ghost" size="sm" onClick={() => kiosk.clearCheckedItems(list.id)}>
                        <Trash2 className="h-4 w-4" /> Clear checked
                      </KButton>
                    )}
                  </div>
                  <ul className="grid gap-2 xl:grid-cols-2">
                    {done.map((item) => (
                      <ItemRow key={item.id} item={item} flash={false} editing={editing} onToggle={toggle} onRemove={(id) => kiosk.removeListItem(id)} />
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function ItemRow({
  item,
  flash,
  editing,
  onToggle,
  onRemove,
}: {
  item: { id: string; name: string; category: string | null; quantity: string | null; checked: boolean; added_by_label: string | null };
  flash: boolean;
  editing: boolean;
  onToggle: (id: string, checked: boolean) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <li className="flex items-center gap-2">
      <button
        onClick={() => onToggle(item.id, item.checked)}
        aria-pressed={item.checked}
        className={cn(
          "kiosk-tap flex min-w-0 flex-1 items-center gap-3.5 rounded-xl px-4 py-3 text-left transition active:scale-[0.99]",
          item.checked ? "bg-transparent" : "bg-kraise/50 hover:bg-kraise",
          flash && "animate-pop",
        )}
      >
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition",
            item.checked ? "border-transparent bg-kgood text-white" : "border-kline bg-kpanel",
          )}
        >
          {item.checked && <Check className="h-5 w-5" strokeWidth={3} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block truncate text-[18px] font-semibold", item.checked ? "text-kmute line-through" : "text-ktext")}>
            {item.name}
            {item.quantity && <span className="ml-2 font-medium text-kmute">× {item.quantity}</span>}
          </span>
          {(item.category || item.added_by_label) && !item.checked && (
            <span className="block truncate text-[13px] text-kmute">
              {[item.category, item.added_by_label ? `added by ${item.added_by_label}` : null].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      </button>
      {editing && (
        <button
          type="button"
          onClick={() => onRemove(item.id)}
          aria-label={`Remove ${item.name}`}
          className="kiosk-tap grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-kraise text-kdanger ring-1 ring-kline/60"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </li>
  );
}
