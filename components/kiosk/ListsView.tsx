"use client";

import { useState } from "react";
import { Plus, Check, ShoppingCart, ListTodo } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { useKiosk } from "./useKiosk";
import { haptic, play, HAPTIC } from "@/lib/kiosk/feedback";
import { Pressable } from "./Pressable";
import { KButton, KEmpty } from "./ui";
import { cn } from "@/lib/cn";

type Kiosk = ReturnType<typeof useKiosk>;
type Kind = "grocery" | "todo";

const KINDS: { key: Kind; label: string; icon: LucideIcon; placeholder: string; empty: string }[] = [
  { key: "grocery", label: "Groceries", icon: ShoppingCart, placeholder: "Add to groceries…", empty: "The grocery list is empty" },
  { key: "todo", label: "To-do", icon: ListTodo, placeholder: "Add a to-do…", empty: "Nothing to do — nice" },
];

/** LISTS (Harbor 3, P1) — the family's shared lists on the wall: pick a list on the left,
 *  add and check items on the right. Everything syncs to the phone. */
export function ListsView({ kiosk }: { kiosk: Kiosk; onHome?: () => void }) {
  const [kind, setKind] = useState<Kind>("grocery");
  const [draft, setDraft] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const meta = KINDS.find((k) => k.key === kind)!;
  const all = kiosk.state?.snapshot.list_items ?? [];

  const items = all
    .filter((i) => i.list_kind === kind)
    .sort((a, b) => Number(a.checked) - Number(b.checked) || a.sort_order - b.sort_order);
  const open = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);

  function add(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    kiosk.addListItem(draft, { list_kind: kind });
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
      <nav aria-label="Lists" className="flex min-h-0 flex-col gap-2 overflow-y-auto">
        <p className="px-2 pb-1 pt-1 text-xs font-bold uppercase tracking-[0.14em] text-kmute">Family lists</p>
        {KINDS.map((k) => {
          const left = all.filter((i) => i.list_kind === k.key && !i.checked).length;
          const on = k.key === kind;
          const Icon = k.icon;
          return (
            <Pressable
              key={k.key}
              haptics
              onClick={() => setKind(k.key)}
              aria-current={on ? "true" : undefined}
              className={cn(
                "kiosk-tap flex items-center gap-3 rounded-2xl px-4 py-3.5 text-left transition",
                on ? "bg-kpanel shadow-k ring-2 ring-kwater/70" : "bg-kpanel/60 ring-1 ring-kline/60 hover:bg-kpanel",
              )}
            >
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-xl", on ? "bg-kwater/15 text-kwater" : "bg-kraise text-kmute")}>
                <Icon className="h-6 w-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[18px] font-bold text-ktext">{k.label}</span>
                <span className="block text-[14px] text-kmute">{left ? `${left} left` : "All done"}</span>
              </span>
            </Pressable>
          );
        })}
      </nav>

      {/* The chosen list */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl bg-kpanel shadow-k ring-1 ring-kline/60">
        <div className="border-b border-kline/60 px-5 pb-4 pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="font-display text-[26px] font-bold tracking-tight text-ktext">{meta.label}</h1>
            <span className="text-[15px] font-semibold tabular-nums text-kmute">{open.length} left</span>
          </div>
          <form onSubmit={add} className="mt-3 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={meta.placeholder}
              aria-label={meta.placeholder}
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
            <KEmpty icon={meta.icon} title={meta.empty} hint="Add the first one above — it shows up on everyone's phone." />
          ) : (
            <>
              <ul className="grid gap-2 xl:grid-cols-2">
                {open.map((item) => (
                  <ItemRow key={item.id} item={item} flash={flash === item.name.toLowerCase()} onToggle={toggle} />
                ))}
              </ul>
              {done.length > 0 && (
                <>
                  <p className="mt-5 px-2 pb-2 text-xs font-bold uppercase tracking-[0.14em] text-kmute">Got it · {done.length}</p>
                  <ul className="grid gap-2 xl:grid-cols-2">
                    {done.map((item) => (
                      <ItemRow key={item.id} item={item} flash={false} onToggle={toggle} />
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
  onToggle,
}: {
  item: { id: string; name: string; category: string | null; quantity: string | null; checked: boolean; added_by_label: string | null };
  flash: boolean;
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <li>
      <button
        onClick={() => onToggle(item.id, item.checked)}
        aria-pressed={item.checked}
        className={cn(
          "kiosk-tap flex w-full items-center gap-3.5 rounded-xl px-4 py-3 text-left transition active:scale-[0.99]",
          item.checked ? "bg-transparent" : "bg-kraise/50 hover:bg-kraise",
          flash && "animate-pop",
        )}
      >
        <span
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition",
            item.checked ? "border-transparent bg-emerald-500 text-white" : "border-kline bg-kpanel",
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
    </li>
  );
}
