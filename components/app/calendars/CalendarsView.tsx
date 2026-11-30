"use client";

import Link from "next/link";
import { useOptimistic, useState } from "react";
import { AlertTriangle, CalendarPlus, ChevronRight, EyeOff, RefreshCw } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChildChips } from "@/components/ui/Chips";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { Disclosure } from "@/components/app/Disclosure";
import {
  addIcsCalendar,
  updateCalendarSource,
  removeCalendarSource,
  restoreCalendarSource,
  syncCalendarNow,
} from "@/app/app/(parent)/calendars/calendar-source-actions";
import type { Member } from "@/lib/members";
import { cn } from "@/lib/cn";

export type SourceRow = {
  id: string;
  kind: "ics" | "google";
  name: string;
  color: string | null;
  who: string[];
  showOnWall: boolean;
  busyOnly: boolean;
  health: "pending" | "ok" | "error" | "auth_needed";
  lastError: string | null;
  lastSyncedAt: string | null;
  eventCount: number;
  host: string | null;
};

function ago(iso: string | null): string {
  if (!iso) return "not yet";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
}

/** Calendars from outside Harbor: Google, and subscription links (iCloud, Outlook, school, teams). */
export function CalendarsView({
  sources,
  members,
  google,
}: {
  sources: SourceRow[];
  members: Member[];
  google: { email: string | null; lastSyncedAt: string | null };
}) {
  const [editing, setEditing] = useState<SourceRow | "new" | null>(null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const { run, pending } = useQuickAction();
  const chips = members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }));
  const nameOf = (ids: string[]) =>
    ids
      .map((id) => members.find((m) => m.id === id)?.name)
      .filter(Boolean)
      .join(", ");
  const live = sources.filter((s) => !gone.includes(s.id));

  return (
    <>
      <section className="mb-7">
        <h2 className="text-eyebrow mb-2.5 text-fg-muted">Google</h2>
        <Link href="/app/settings?open=google" className="tap flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-lg" aria-hidden>
            📅
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold text-fg">Google Calendar</span>
            <span className="block truncate text-sm text-fg-muted">
              {google.email ? `Connected · ${google.email}${google.lastSyncedAt ? ` · synced ${ago(google.lastSyncedAt)}` : ""}` : "Not connected — two-way sync with Google"}
            </span>
          </span>
          <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
        </Link>
      </section>

      <section>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 className="text-eyebrow text-fg-muted">Subscribed calendars</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
            <CalendarPlus className="h-4 w-4" /> Add
          </Button>
        </div>
        {live.length === 0 ? (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className="tap w-full rounded-2xl border border-dashed border-line bg-surface p-5 text-left text-sm text-fg-muted"
          >
            Add your school calendar, a sports team schedule, or an iCloud or Outlook calendar with its link. They update on their own every 15 minutes.
          </button>
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {live.map((s) => (
              <li key={s.id} className="flex items-center">
                <button type="button" onClick={() => setEditing(s)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                  <span className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: s.color ?? "#56c7e0" }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 font-semibold text-fg">
                      <span className="truncate">{s.name}</span>
                      {!s.showOnWall && <EyeOff className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-label="Not on the wall" />}
                    </span>
                    {s.health === "error" ? (
                      <span className="flex items-center gap-1 text-sm font-medium text-beacon">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{s.lastError ?? "Couldn't update"}</span>
                      </span>
                    ) : (
                      <span className="block truncate text-sm text-fg-muted">
                        {[s.who.length ? nameOf(s.who) : "Whole family", `${s.eventCount} events`, `updated ${ago(s.lastSyncedAt)}`].join(" · ")}
                      </span>
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => run(() => syncCalendarNow(s.id))}
                  aria-label={`Update ${s.name} now`}
                  className="grid h-14 w-14 shrink-0 place-items-center text-fg-subtle transition hover:text-accent disabled:opacity-50"
                >
                  <RefreshCw className={cn("h-4 w-4", pending && "animate-spin")} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 rounded-2xl border border-line bg-surface">
          <Disclosure summary={<span className="text-[15px] font-semibold text-fg">Where do I find a calendar&apos;s link?</span>} bodyClassName="space-y-3 px-4 pb-4 text-sm text-fg-muted">
            <p>
              <strong className="text-fg">Apple iCloud</strong> — on iCloud.com or a Mac, open Calendar, tap the share icon next to a calendar, turn on
              “Public Calendar” and copy the link (it starts with webcal://).
            </p>
            <p>
              <strong className="text-fg">Outlook</strong> — Settings → Calendar → Shared calendars → Publish a calendar → copy the ICS link.
            </p>
            <p>
              <strong className="text-fg">School, sports and activity apps</strong> — look for “Subscribe”, “Add to calendar”, “iCal” or “webcal”.
            </p>
            <p>Subscribed calendars are read-only in Harbor — change their events where they come from.</p>
          </Disclosure>
        </div>
      </section>

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === "new" ? "Add a calendar" : (editing?.name ?? "")}>
        {editing && (
          <SourceForm
            key={editing === "new" ? "new" : editing.id}
            source={editing === "new" ? null : editing}
            chips={chips}
            onRemoved={(id) => hide(id)}
          />
        )}
      </Sheet>
    </>
  );
}

function SourceForm({
  source,
  chips,
  onRemoved,
}: {
  source: SourceRow | null;
  chips: { id: string; name: string; avatar: string | null; photo_url: string | null; color: string | null }[];
  onRemoved: (id: string) => void;
}) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [show, setShow] = useState(source?.showOnWall ?? true);
  const [busy, setBusy] = useState(source?.busyOnly ?? false);
  const action = source ? updateCalendarSource.bind(null, source.id) : addIcsCalendar;

  return (
    <ActionForm action={action} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} className="space-y-5">
      <Field label="Name" htmlFor="cs-name">
        <Input id="cs-name" name="name" required maxLength={60} defaultValue={source?.name ?? ""} placeholder="Lincoln Elementary" data-autofocus={!source || undefined} />
      </Field>
      <Field
        label="Calendar link"
        htmlFor="cs-url"
        hint={source ? `Now from ${source.host ?? "a saved link"} — paste a new link only to change it.` : "Starts with webcal:// or https:// — usually ends in .ics"}
      >
        <Input id="cs-url" name="url" required={!source} inputMode="url" autoComplete="off" placeholder="webcal://…" />
      </Field>
      <Field label="Who's it for?" hint="Its events show in these people's colors and columns on the wall.">
        <ChildChips name="who" kids={chips} multiple everyone everyoneLabel="Whole family" defaultValue={source?.who.length ? source.who : [""]} />
      </Field>
      <Field label="Its color">
        <ColorPicker name="color" defaultValue={source?.color} />
      </Field>
      <div className="divide-y divide-line rounded-xl border border-line px-3.5">
        <Toggle checked={show} onChange={setShow} name="show_on_wall" label="Show on the wall" hint="Off keeps it on your phone only" />
        <Toggle checked={busy} onChange={setBusy} name="busy_only" label="Hide event names on the wall" hint="Shows “Busy” — good for a work calendar" />
      </div>
      <FormError />
      <SheetActions className={source ? "sm:justify-between" : undefined}>
        {source && (
          <Button
            type="button"
            variant="ghost"
            className="text-error"
            disabled={pending}
            onClick={() =>
              run(() => removeCalendarSource(source.id), {
                optimistic: () => onRemoved(source.id),
                undo: () => restoreCalendarSource(source.id),
                onDone: () => close?.(),
              })
            }
          >
            Remove calendar
          </Button>
        )}
        <SubmitButton size="lg" className={source ? undefined : "w-full sm:w-auto"} confirmSaved={false}>
          {source ? "Save" : "Add calendar"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
