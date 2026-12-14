"use client";

import { useEffect, useOptimistic, useState } from "react";
import { AlertTriangle, CalendarPlus, ChevronRight, EyeOff, Link2, Plus, RefreshCw } from "lucide-react";
import { Sheet, SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup, ChildChips } from "@/components/ui/Chips";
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
  listGoogleCalendars,
  saveGoogleCalendars,
  disconnectGoogleAccount,
  setNewEventCalendar,
  type GoogleListResult,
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
  readOnly: boolean;
  health: "pending" | "ok" | "error" | "auth_needed";
  lastError: string | null;
  lastSyncedAt: string | null;
  eventCount: number;
  /** ICS: the link's site · Google: the account's email. */
  host: string | null;
  accountId: string | null;
};
export type AccountRow = { id: string; email: string; health: "ok" | "auth_needed" };

function ago(iso: string | null): string {
  if (!iso) return "not yet";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} hr ago` : `${Math.round(h / 24)} d ago`;
}

const STATUS: Record<string, { cls: string; text: string }> = {
  connected: { cls: "bg-good/10 text-good", text: "Google is connected — pick which calendars to bring in." },
  error: { cls: "bg-error/10 text-error", text: "Couldn't connect to Google — please try again." },
  unconfigured: { cls: "bg-beacon/10 text-beacon", text: "Google sign-in isn't set up on this server yet." },
  denied: { cls: "bg-beacon/10 text-beacon", text: "Google wasn't allowed — you can connect anytime." },
};

/** Calendars from outside Harbor: Google accounts (two-way) and subscription links (iCloud,
 *  Outlook, school, teams — read-only). */
export function CalendarsView({
  sources,
  accounts,
  members,
  googleConfigured,
  newEventCalendar,
  writable,
  status,
  openAccount,
}: {
  sources: SourceRow[];
  accounts: AccountRow[];
  members: Member[];
  googleConfigured: boolean;
  newEventCalendar: string | null;
  writable: { id: string; name: string; color: string | null }[];
  status: string | null;
  openAccount: string | null;
}) {
  const [editing, setEditing] = useState<SourceRow | "new" | null>(null);
  const [picking, setPicking] = useState<AccountRow | null>(() => accounts.find((a) => a.id === openAccount) ?? null);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const [target, setTarget] = useState(newEventCalendar ?? "");
  const { run, pending } = useQuickAction();
  const chips = members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatar, photo_url: m.photoUrl, color: m.color }));
  const nameOf = (ids: string[]) =>
    ids
      .map((id) => members.find((m) => m.id === id)?.name)
      .filter(Boolean)
      .join(", ");
  const live = sources.filter((s) => !gone.includes(s.id));
  const note = status ? STATUS[status] : null;

  return (
    <>
      {note && <p className={cn("mb-5 rounded-xl px-3.5 py-2.5 text-sm font-medium", note.cls)}>{note.text}</p>}

      <section className="mb-7">
        <h2 className="text-eyebrow mb-2.5 text-fg-muted">Google</h2>
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {accounts.map((a) => {
            const count = sources.filter((s) => s.accountId === a.id).length;
            return (
              <li key={a.id}>
                {a.health === "auth_needed" ? (
                  <a href="/api/google/connect" className="flex min-h-16 items-center gap-3 px-4 py-3 transition hover:bg-surface-2">
                    <GoogleMark />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{a.email}</span>
                      <span className="flex items-center gap-1 text-sm font-medium text-beacon">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> Sign in again to keep it up to date
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold text-accent">Reconnect</span>
                  </a>
                ) : (
                  <button type="button" onClick={() => setPicking(a)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-surface-2">
                    <GoogleMark />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-fg">{a.email}</span>
                      <span className="block truncate text-sm text-fg-muted">
                        {count ? `${count} ${count === 1 ? "calendar" : "calendars"} · changes go both ways` : "Pick which calendars to bring in"}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
                  </button>
                )}
              </li>
            );
          })}
          <li>
            {googleConfigured ? (
              <a href="/api/google/connect" className="flex min-h-14 items-center gap-3 px-4 py-3 font-semibold text-accent transition hover:bg-surface-2">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/10">
                  <Plus className="h-5 w-5" />
                </span>
                {accounts.length ? "Connect another Google account" : "Connect Google Calendar"}
              </a>
            ) : (
              <p className="px-4 py-3.5 text-sm text-fg-muted">Google sign-in isn&apos;t set up on this server yet.</p>
            )}
          </li>
        </ul>
        {!accounts.length && googleConfigured && (
          <p className="mt-2 px-1 text-sm text-fg-subtle">Each grown-up can connect their own. Your Google sign-in stays on our server — never on the wall.</p>
        )}
      </section>

      {writable.length > 0 && (
        <section className="mb-7">
          <h2 className="text-eyebrow mb-2.5 text-fg-muted">New events go to</h2>
          <ChipGroup
            value={target}
            onChange={(v) => {
              const next = v[0] ?? "";
              setTarget(next);
              run(() => setNewEventCalendar(next || null));
            }}
            options={[{ value: "", label: "Harbor only" }, ...writable.map((c) => ({ value: c.id, label: c.name }))]}
          />
          <p className="mt-2 px-1 text-sm text-fg-muted">You can still pick a different calendar on any event.</p>
        </section>
      )}

      <section>
        <div className="mb-2.5 flex items-center justify-between gap-3">
          <h2 className="text-eyebrow text-fg-muted">Calendars</h2>
          <Button size="sm" variant="secondary" onClick={() => setEditing("new")}>
            <CalendarPlus className="h-4 w-4" /> Add by link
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
                      {s.kind === "google" ? (
                        <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[12px] font-bold tracking-wide text-fg-muted">GOOGLE</span>
                      ) : (
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-label="Subscribed by link" />
                      )}
                      {!s.showOnWall && <EyeOff className="h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-label="Not on the wall" />}
                    </span>
                    {s.health === "error" || s.health === "auth_needed" ? (
                      <span className="flex items-center gap-1 text-sm font-medium text-beacon">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{s.lastError ?? "Couldn't update"}</span>
                      </span>
                    ) : (
                      <span className="line-clamp-2 text-sm leading-snug text-fg-muted">
                        {[
                          s.who.length ? nameOf(s.who) : "Whole family",
                          s.kind === "google" && s.readOnly ? "view only" : null,
                          s.health === "pending" ? "bringing events in…" : `${s.eventCount} events`,
                          s.health === "pending" ? null : `updated ${ago(s.lastSyncedAt)}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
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
            <p>Calendars added by link are read-only in Harbor — change their events where they come from. Google calendars work both ways.</p>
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

      <Sheet open={!!picking} onClose={() => setPicking(null)} title="Google calendars" description={picking?.email}>
        {picking && <GooglePicker key={picking.id} account={picking} />}
      </Sheet>
    </>
  );
}

function GoogleMark() {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2" aria-hidden>
      <svg viewBox="0 0 24 24" className="h-5 w-5">
        <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z" />
        <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z" />
        <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14Z" />
        <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10C7.2 7.7 9.4 5.9 12 5.9Z" />
      </svg>
    </span>
  );
}

/** Which of an account's Google calendars come into Harbor (and Disconnect). */
function GooglePicker({ account }: { account: AccountRow }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [res, setRes] = useState<GoogleListResult | null>(null);
  const [on, setOn] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    let alive = true;
    listGoogleCalendars(account.id)
      .then((r) => {
        if (!alive) return;
        setRes(r);
        if (r.ok) setOn(new Set(r.calendars.filter((c) => c.on).map((c) => c.id)));
      })
      .catch(() => alive && setRes({ ok: false, error: "Couldn't reach Google. Try again in a moment." }));
    return () => {
      alive = false;
    };
  }, [account.id]);

  const flip = (id: string, v: boolean) =>
    setOn((cur) => {
      const next = new Set(cur);
      if (v) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <div className="space-y-5 pb-1">
      {!res ? (
        <ul className="space-y-2" aria-busy>
          {[0, 1, 2].map((i) => (
            <li key={i} className="h-14 animate-pulse rounded-xl bg-surface-2" />
          ))}
        </ul>
      ) : !res.ok ? (
        <p className="rounded-xl bg-error/10 px-3.5 py-3 text-sm text-error">{res.error}</p>
      ) : res.calendars.length === 0 ? (
        <p className="text-sm text-fg-muted">This Google account has no calendars to bring in.</p>
      ) : (
        <div className="divide-y divide-line rounded-xl border border-line px-3.5">
          {res.calendars.map((c) => (
            <div key={c.id} className="flex items-center gap-3">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: c.color ?? "#56c7e0" }} aria-hidden />
              <div className="min-w-0 flex-1">
                <Toggle
                  checked={on.has(c.id)}
                  onChange={(v) => flip(c.id, v)}
                  label={c.name}
                  hint={[c.primary ? "Main calendar" : null, c.writable ? null : "View only — its events can't be changed from Harbor"].filter(Boolean).join(" · ") || undefined}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-sm text-fg-subtle">Picked calendars show on the wall in their own color. Events you change in Harbor update in Google too.</p>
      <SheetActions className="sm:justify-between">
        <Button
          type="button"
          variant="ghost"
          className="text-error"
          disabled={pending}
          onClick={() => {
            if (!confirm) {
              setConfirm(true);
              return;
            }
            run(() => disconnectGoogleAccount(account.id), { onDone: () => close?.() });
          }}
        >
          {confirm ? "Tap again to disconnect" : "Disconnect account"}
        </Button>
        <Button
          type="button"
          size="lg"
          disabled={pending || !res?.ok}
          onClick={() => run(() => saveGoogleCalendars(account.id, [...on]), { onDone: () => close?.() })}
        >
          {pending ? "Saving…" : "Save"}
        </Button>
      </SheetActions>
    </div>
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
  const isGoogle = source?.kind === "google";

  return (
    <ActionForm action={action} success={(r) => (r as { message?: string } | null)?.message ?? "Saved"} className="space-y-5">
      <Field label="Name" htmlFor="cs-name">
        <Input id="cs-name" name="name" required maxLength={60} defaultValue={source?.name ?? ""} placeholder="Lincoln Elementary" data-autofocus={!source || undefined} />
      </Field>
      {isGoogle ? (
        <p className="rounded-xl bg-surface-2 px-3.5 py-3 text-sm text-fg-muted">
          From Google{source?.host ? ` · ${source.host}` : ""}
          {source?.readOnly ? " — view only." : " — changes go both ways."}
        </p>
      ) : (
        <Field
          label="Calendar link"
          htmlFor="cs-url"
          hint={source ? `Now from ${source.host ?? "a saved link"} — paste a new link only to change it.` : "Starts with webcal:// or https:// — usually ends in .ics"}
        >
          <Input id="cs-url" name="url" required={!source} inputMode="url" autoComplete="off" placeholder="webcal://…" />
        </Field>
      )}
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
