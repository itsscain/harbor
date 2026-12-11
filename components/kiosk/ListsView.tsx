"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ChevronDown, Pencil, Plus, ShoppingCart, ListTodo, ListChecks, Trash2, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import type { KioskList, KioskListItem } from "@/lib/kiosk/types";
import { byAisle } from "@/lib/aisles";
import { feedback } from "@/lib/kiosk/feedback";
import { Pressable } from "./Pressable";
import { StepPic } from "./StepPic";
import { CheckDot } from "./fx/CheckDot";
import { useGlide } from "./fx/useGlide";
import { useSoftChecks } from "./fx/useSoftChecks";
import { KButton, KColumns, KEmpty } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;

/** Until a wall has synced the family's lists (0090), the two it always had. */
const FALLBACK: KioskList[] = [
  { id: "kind:grocery", name: "Groceries", kind: "grocery", icon: "🛒", color: null, show_on_wall: true, sort_order: 0 },
  { id: "kind:todo", name: "To-do", kind: "todo", icon: "✅", color: null, show_on_wall: true, sort_order: 1 },
];
const KIND_ICON: Record<KioskList["kind"], LucideIcon> = { grocery: ShoppingCart, todo: ListTodo, custom: ListChecks };
const PLACEHOLDER: Record<KioskList["kind"], string> = { grocery: "Add to groceries", todo: "Add a to-do", custom: "Add something" };
/** A longer grocery list is laid out by aisle. */
const AISLES_AT = 9;
/** The longest thing you can write on a list from the wall. */
const ITEM_MAX = 80;
/** A checked item stays put this long (struck through) before it floats down to "Got it". */
const LINGER_MS = 1500;
const FOLD_MS = 640;

/** Which list an item is on (older items only knew their kind). */
function belongs(item: KioskListItem, list: KioskList, lists: KioskList[]): boolean {
  if (item.list_id) return item.list_id === list.id;
  if (list.kind === "custom") return false;
  // An unfiled item goes on the first list of its kind.
  const first = lists.find((l) => l.kind === list.kind);
  return first?.id === list.id && (item.list_kind === list.kind || (list.kind === "grocery" && item.list_kind !== "todo"));
}

/** LISTS — every family list on the wall: pick one on the left; add, check off and remove items
 *  on the right. A long grocery list lays itself out by aisle. Everything syncs to the phones. */
export function ListsView({ kiosk }: { kiosk: Kiosk }) {
  const synced = (kiosk.state?.snapshot.lists ?? []).filter((l) => l.show_on_wall && !l.deleted_at);
  const lists = (synced.length ? synced : FALLBACK).slice().sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const all = kiosk.state?.snapshot.list_items ?? [];
  const [chosen, setChosen] = useState<string | null>(null);
  const list = lists.find((l) => l.id === chosen) ?? lists[0];
  const { host, pill } = useGlide<HTMLElement>(list.id);

  return (
    <div className="grid h-full min-h-0 grid-cols-[minmax(210px,264px)_minmax(0,1fr)] gap-x-5 px-5 pb-5 pt-1 portrait:grid-cols-1 portrait:grid-rows-[auto_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col">
        <h1 className="tide-fade flex min-h-[60px] shrink-0 items-center pl-1 font-display text-[30px] font-extrabold leading-tight tracking-tight text-ktext portrait:hidden">Lists</h1>
        <nav ref={host} aria-label="Lists" className="no-scrollbar relative flex min-h-0 flex-col gap-1.5 overflow-y-auto pt-3.5 portrait:flex-row portrait:overflow-x-auto portrait:pb-3 portrait:pt-1">
          <span ref={pill} aria-hidden className="glide rounded-[24px] bg-kpanel shadow-k ring-1 ring-kline/50" />
          {lists.map((l, i) => {
            const left = all.filter((x) => !x.checked && belongs(x, l, lists)).length;
            const KindIcon = KIND_ICON[l.kind];
            return (
              <Pressable
                key={l.id}
                haptics
                fx="select"
                data-glide={l.id}
                onClick={() => setChosen(l.id)}
                aria-current={l.id === list.id ? "true" : undefined}
                className="tide-in relative flex min-h-[74px] shrink-0 items-center gap-3.5 rounded-[24px] py-2 pl-3.5 pr-4 text-left"
                style={{ "--i": i } as CSSProperties}
              >
                {l.icon ? <StepPic e={l.icon} className="h-11 w-11 text-[34px]" /> : <KindIcon className="h-8 w-8 shrink-0 text-kmute" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-display text-[20px] font-bold leading-tight text-ktext">{l.name}</span>
                  <span className={cn("block text-[15px] font-medium leading-snug", left ? "text-kmute" : "text-kgood")}>{left ? `${left} left` : all.some((x) => belongs(x, l, lists)) ? "All done" : "Nothing yet"}</span>
                </span>
              </Pressable>
            );
          })}
        </nav>
      </div>
      <OneList key={list.id} kiosk={kiosk} list={list} items={all.filter((i) => belongs(i, list, lists))} />
    </div>
  );
}

type Leaving = Record<string, "struck" | "folding">;
const without = (m: Leaving, id: string): Leaving => {
  const next = { ...m };
  delete next[id];
  return next;
};

function OneList({ kiosk, list, items }: { kiosk: Kiosk; list: KioskList; items: KioskListItem[] }) {
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [showDone, setShowDone] = useState(false);
  // Just checked off: still in its place for a moment, then it folds away.
  const [leaving, setLeaving] = useState<Leaving>({});
  const timers = useRef(new Map<string, number[]>());
  const removing = useSoftChecks<string>((id) => kiosk.removeListItem(id));
  // "Clear these" can be taken back for a few seconds too (it used to be gone at once).
  const clearing = useSoftChecks<string>((id) => kiosk.clearCheckedItems(id));
  const [double, setDouble] = useState<string | null>(null);
  useEffect(() => {
    const t = timers.current;
    return () => t.forEach((ids) => ids.forEach((id) => window.clearTimeout(id)));
  }, []);

  const sorted = items.slice().sort((a, b) => a.sort_order - b.sort_order);
  const open = sorted.filter((i) => !i.checked || leaving[i.id]);
  const done = sorted.filter((i) => i.checked && !leaving[i.id]);
  const left = sorted.filter((i) => !i.checked).length;
  // Once it's laid out by aisle it stays that way while you shop it down.
  const [sorting, setSorting] = useState(false);
  if (!sorting && list.kind === "grocery" && open.length >= AISLES_AT) setSorting(true);
  const aisles = sorting && open.length > 0 ? byAisle(open) : null;
  const Icon = KIND_ICON[list.kind];
  const realList = !list.id.startsWith("kind:");

  function add(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.replace(/\s+/g, " ").trim().slice(0, ITEM_MAX);
    if (!name) return;
    // Already on the list and not crossed off: don't write it twice (it's cleared so they see why).
    if (sorted.some((i) => !i.checked && i.name.trim().toLowerCase() === name.toLowerCase())) {
      feedback("soft-error");
      setDouble(name);
      window.setTimeout(() => setDouble((d) => (d === name ? null : d)), 2600);
      setDraft("");
      return;
    }
    kiosk.addListItem(name, realList ? { list_id: list.id } : { list_kind: list.kind });
    feedback("select");
    setDraft("");
  }
  function toggle(item: KioskListItem) {
    for (const t of timers.current.get(item.id) ?? []) window.clearTimeout(t);
    timers.current.delete(item.id);
    if (item.checked) {
      feedback("undo");
      setLeaving((m) => without(m, item.id));
      kiosk.checkListItem(item.id, false);
      return;
    }
    feedback("step-complete", { progress: items.length ? (items.length - left + 1) / items.length : 0 });
    kiosk.checkListItem(item.id, true);
    setLeaving((m) => ({ ...m, [item.id]: "struck" }));
    timers.current.set(item.id, [
      window.setTimeout(() => setLeaving((m) => (m[item.id] ? { ...m, [item.id]: "folding" } : m)), LINGER_MS),
      window.setTimeout(() => {
        timers.current.delete(item.id);
        setLeaving((m) => without(m, item.id));
      }, LINGER_MS + FOLD_MS),
    ]);
  }
  const row = (item: KioskListItem, i = 0, showAisle = true) => (
    <ItemRow
      key={item.id}
      i={i}
      item={item}
      note={showAisle ? [item.category, item.added_by_label && `from ${item.added_by_label}`].filter(Boolean).join(" · ") : ""}
      folding={leaving[item.id] === "folding"}
      editing={editing}
      removed={removing.pending.has(item.id)}
      onToggle={() => toggle(item)}
      onRemove={() => {
        feedback("tap");
        removing.check(item.id, item.id);
      }}
      onKeep={() => {
        feedback("undo");
        removing.undo(item.id);
      }}
    />
  );

  return (
    <section className="flex min-h-0 flex-col gap-3.5" aria-label={list.name}>
      <div className="tide-fade flex min-h-[60px] shrink-0 items-center gap-3">
        <form onSubmit={add} className="flex h-[60px] min-w-0 flex-1 items-center gap-3 rounded-[20px] bg-kpanel pl-5 pr-2 shadow-k ring-1 ring-kline/50 transition-shadow duration-300 focus-within:ring-2 focus-within:ring-kwater">
          <Plus className="h-6 w-6 shrink-0 text-kmute" aria-hidden />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={double ? `${double} is already on the list` : PLACEHOLDER[list.kind]}
            aria-label={PLACEHOLDER[list.kind]}
            maxLength={ITEM_MAX}
            enterKeyHint="done"
            className="h-full min-w-0 flex-1 bg-transparent text-[19px] font-medium text-ktext outline-none placeholder:text-kmute"
          />
          <Pressable type="submit" disabled={!draft.trim()} className="h-11 shrink-0 rounded-[14px] bg-kwater px-5 text-[17px] font-bold text-konwater transition-opacity duration-300 disabled:opacity-0">
            Add
          </Pressable>
        </form>
        {items.length > 0 && (
          <KButton variant={editing ? "primary" : "panel"} className="h-[60px] rounded-[20px]" onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
            {editing ? (
              "Done"
            ) : (
              <>
                <Pencil className="h-[18px] w-[18px]" /> Edit
              </>
            )}
          </KButton>
        )}
      </div>

      <div className="soft-scroll -mx-2 min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-2">
        {items.length === 0 ? (
          <div className="grid h-full place-items-center">
            <KEmpty icon={Icon} title="Nothing here yet" hint="Add something above. It shows up on everyone's phone." />
          </div>
        ) : aisles ? (
          <KColumns items={aisles} min={236} keyOf={(a) => a.aisle.key} weight={(a) => 78 + a.items.length * 54}>
            {({ aisle, items: here }, i) => (
              <div className="tide-in rounded-[24px] bg-kpanel px-2 pb-2.5 pt-3 shadow-k ring-1 ring-kline/50" style={{ "--i": i } as CSSProperties}>
                <h2 className="flex items-center gap-3 px-3 pb-1.5">
                  <StepPic e={aisle.icon} className="h-9 w-9 text-[28px]" />
                  <span className="min-w-0 flex-1 truncate font-display text-[19px] font-bold text-ktext">{aisle.name}</span>
                  <span className="text-[16px] font-semibold tabular-nums text-kmute">{here.filter((x) => !x.checked).length || ""}</span>
                </h2>
                <ul>{here.map((x) => row(x, 0, false))}</ul>
              </div>
            )}
          </KColumns>
        ) : open.length > 0 ? (
          <ul className="tide-in rounded-[24px] bg-kpanel p-2 shadow-k ring-1 ring-kline/50">{open.map((x, i) => row(x, i))}</ul>
        ) : (
          <KEmpty icon={Icon} title="All done" className="py-14" />
        )}

        {done.length > 0 && clearing.pending.has(list.id) && (
          <div className="tide-fade mt-4 flex min-h-12 items-center justify-between gap-3 rounded-full bg-kpanel/70 pl-5 pr-1.5 text-[17px] font-semibold text-kmute">
            <span>
              Cleared {done.length} {done.length === 1 ? "thing" : "things"}
            </span>
            <KButton
              variant="ghost"
              size="sm"
              onClick={() => {
                feedback("undo");
                clearing.undo(list.id);
              }}
            >
              Undo
            </KButton>
          </div>
        )}
        {done.length > 0 && !clearing.pending.has(list.id) && (
          <div className="mt-4">
            <div className="flex items-center justify-between pl-1">
              <Pressable haptics fx="select" onClick={() => setShowDone((v) => !v)} aria-expanded={showDone} className="flex min-h-12 items-center gap-2 rounded-full px-3 text-[17px] font-semibold text-kmute">
                <ChevronDown className={cn("h-5 w-5 transition-transform duration-500", !showDone && "-rotate-90")} /> Got it · {done.length}
              </Pressable>
              {realList && (
                <KButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    feedback("tap");
                    clearing.check(list.id, list.id);
                  }}
                >
                  <Trash2 className="h-4 w-4" /> Clear these
                </KButton>
              )}
            </div>
            <div className="fold" data-open={showDone || undefined} inert={!showDone}>
              <div>
                <ul className="rounded-[24px] bg-kpanel/60 p-2">{done.map((x) => row(x))}</ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function ItemRow({
  i,
  item,
  note,
  folding,
  editing,
  removed,
  onToggle,
  onRemove,
  onKeep,
}: {
  i: number;
  item: KioskListItem;
  note: string;
  folding: boolean;
  editing: boolean;
  /** Removed a moment ago — it can still be kept. */
  removed: boolean;
  onToggle: () => void;
  onRemove: () => void;
  onKeep: () => void;
}) {
  const off = item.checked || removed;
  return (
    <li className="fold" data-open={!folding || undefined}>
      <div>
        <div className="tide-in flex items-center" style={{ "--i": i } as CSSProperties}>
          <Pressable haptics onClick={onToggle} disabled={removed} aria-pressed={item.checked} className="flex min-h-[54px] min-w-0 flex-1 items-center gap-3.5 rounded-[16px] px-3 py-1.5 text-left disabled:opacity-100">
            <CheckDot on={item.checked} size={28} />
            <span className="min-w-0 flex-1 text-[18px] font-semibold leading-snug">
              <span className={cn("strike", off ? "text-kmute" : "text-ktext")} data-on={off || undefined}>
                {item.name}
              </span>
              {item.quantity && <span className="ml-2 text-[16px] font-medium text-kmute">× {item.quantity}</span>}
              {note && !off && <span className="block truncate text-[14px] font-medium leading-snug text-kmute">{note}</span>}
            </span>
          </Pressable>
          {removed ? (
            <button type="button" onClick={onKeep} className="tide-fade kiosk-tap ml-1 mr-1 shrink-0 rounded-full bg-kraise px-4 text-[15px] font-bold text-ktext">
              Keep
            </button>
          ) : (
            editing && (
              <button type="button" onClick={onRemove} aria-label={`Remove ${item.name}`} className="tide-fade kiosk-tap mr-1 grid w-11 shrink-0 place-items-center rounded-full text-kdanger">
                <X className="h-5 w-5" />
              </button>
            )
          )}
        </div>
      </div>
    </li>
  );
}
