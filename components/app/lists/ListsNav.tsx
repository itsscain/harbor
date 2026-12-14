"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Settings2 } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { createList, updateList, deleteList, restoreList } from "@/app/app/(parent)/lists/list-actions";
import { Pic } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

export type ListTab = { id: string; name: string; icon: string | null; kind: "grocery" | "todo" | "custom"; showOnWall: boolean; open: number };

/** The family's lists as one-tap chips, plus "New list". The list you're on carries its own
 *  settings button (it used to be a row of its own under the chips). */
export function ListsNav({ lists, currentId }: { lists: ListTab[]; currentId: string | null }) {
  const [sheet, setSheet] = useState<"new" | "edit" | null>(null);
  const current = lists.find((l) => l.id === currentId) ?? null;
  return (
    <>
      <nav aria-label="Lists" className="no-scrollbar -mx-4 mb-5 flex gap-2 overflow-x-auto px-4 pb-1">
        {lists.map((l) => {
          const on = l.id === currentId;
          if (on)
            return (
              <span key={l.id} aria-current="page" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-accent bg-accent/15 pl-4 pr-1 text-[15px] font-semibold text-fg">
                <Pic e={l.icon ?? "📝"} className="h-5 w-5" />
                {l.name}
                {l.open > 0 && <span className="rounded-full bg-surface-2 px-1.5 text-xs tabular-nums text-fg-muted">{l.open}</span>}
                <button type="button" onClick={() => setSheet("edit")} aria-label={`${l.name}: list settings`} className="tap grid h-10 w-10 place-items-center rounded-full text-fg-muted transition hover:bg-surface-2 hover:text-fg">
                  <Settings2 className="h-[18px] w-[18px]" />
                </button>
              </span>
            );
          return (
            <Link
              key={l.id}
              href={`/app/lists?list=${l.id}`}
              replace
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold transition",
                on ? "border-accent bg-accent/15 text-fg" : "border-line-strong bg-surface text-fg-muted hover:text-fg",
              )}
            >
              <Pic e={l.icon ?? "📝"} className="h-5 w-5" />
              {l.name}
              {l.open > 0 && <span className="rounded-full bg-surface-2 px-1.5 text-xs tabular-nums text-fg-muted">{l.open}</span>}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setSheet("new")}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border border-dashed border-line-strong px-4 text-[15px] font-semibold text-accent"
        >
          <Plus className="h-4 w-4" /> New list
        </button>
      </nav>
      <Sheet open={sheet === "new"} onClose={() => setSheet(null)} title="New list">
        {sheet === "new" && <ListForm list={null} />}
      </Sheet>
      <Sheet open={sheet === "edit"} onClose={() => setSheet(null)} title={current?.name ?? "List"}>
        {sheet === "edit" && current && <ListForm key={current.id} list={current} />}
      </Sheet>
    </>
  );
}

function ListForm({ list }: { list: ListTab | null }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [onWall, setOnWall] = useState(list?.showOnWall ?? true);
  const action = list ? updateList.bind(null, list.id) : createList;
  return (
    <ActionForm action={action} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} closeOnSuccess className="space-y-5">
      <div className="flex items-end gap-3">
        <EmojiPicker name="icon" defaultValue={list?.icon ?? "📝"} label="Icon" />
        <Field label="Name" htmlFor="ls-name" className="flex-1">
          <Input id="ls-name" name="name" required maxLength={40} defaultValue={list?.name ?? ""} placeholder="Beach trip" data-autofocus={!list || undefined} />
        </Field>
      </div>
      <div className="rounded-xl border border-line px-3.5">
        <Toggle checked={onWall} onChange={setOnWall} name="show_on_wall" label="Show on the wall" hint="Off keeps it on phones only" />
      </div>
      <FormError />
      <SheetActions className={list ? "sm:justify-between" : undefined}>
        {list && list.kind === "custom" && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() => run(() => deleteList(list.id), { undo: () => restoreList(list.id), onDone: () => close?.() })}
          >
            Delete list
          </Button>
        )}
        <SubmitButton size="lg" className={list ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {list ? "Save" : "Make list"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
