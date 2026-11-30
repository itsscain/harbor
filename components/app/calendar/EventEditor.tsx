"use client";

import { useState } from "react";
import { CalendarDays, Lock } from "lucide-react";
import { SheetActions, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup, ChildChips, type ChipChild } from "@/components/ui/Chips";
import { EmojiPicker } from "@/components/ui/EmojiPicker";
import { DayPicker } from "@/components/ui/DayPicker";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { Disclosure } from "@/components/app/Disclosure";
import { saveCalendarEvent, deleteCalendarEvent, undoDeleteCalendarEvent, type EditScope } from "@/app/app/(parent)/calendar/event-actions";
import { isLastWeekdayOfMonth, nthOfMonth, type EditorEvent } from "@/lib/calendar/editor";
import { civil, dayNumOfKey, keyOfDay, weekdayOf } from "@/lib/calendar/rrule";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORD = ["", "1st", "2nd", "3rd", "4th", "5th"];

function addMinutes(date: string, time: string, minutes: number): { date: string; time: string } {
  const [h, m] = time.split(":").map(Number);
  let total = h * 60 + m + minutes;
  let day = dayNumOfKey(date);
  while (total >= 1440) {
    total -= 1440;
    day++;
  }
  while (total < 0) {
    total += 1440;
    day--;
  }
  return { date: keyOfDay(day), time: `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}` };
}
function minutesBetween(d1: string, t1: string, d2: string, t2: string): number {
  const toMin = (d: string, t: string) => dayNumOfKey(d) * 1440 + Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return toMin(d2, t2) - toMin(d1, t1);
}

/** The one event editor (Harbor 3): add or change an event for any mix of kids and grown-ups,
 *  with real repeats. Editing a repeat asks how far the change reaches — this date, this and
 *  following, or every date. */
export function EventEditor({
  initial,
  members,
  calendars = [],
  onDeleted,
}: {
  initial: EditorEvent;
  members: ChipChild[];
  /** Connected Google calendars the family can write to (the "Calendar" choice). */
  calendars?: { id: string; name: string; color: string | null }[];
  /** Optimistically hide the tapped row when it's deleted. */
  onDeleted?: () => void;
}) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [allDay, setAllDay] = useState(initial.allDay);
  const [startDate, setStartDate] = useState(initial.startDate);
  const [startTime, setStartTime] = useState(initial.startTime);
  const [endDate, setEndDate] = useState(initial.endDate);
  const [endTime, setEndTime] = useState(initial.endTime);
  const [repeat, setRepeat] = useState<string>(initial.repeat);
  const [monthlyMode, setMonthlyMode] = useState<string>(initial.monthlyMode);
  const [ends, setEnds] = useState<string>(initial.ends);
  const [countdown, setCountdown] = useState(initial.countdown);
  const [isPrivate, setPrivate] = useState(initial.isPrivate);
  const [calendar, setCalendar] = useState(initial.calendarId ?? "");
  // A repeat defaults to changing just the tapped date — the safe choice (like Google's).
  const [scope, setScope] = useState<EditScope>(initial.isSeries ? "one" : "all");
  const isNew = !initial.id;
  const series = initial.isSeries;

  // Moving the start keeps the event's length.
  const length = Math.max(15, minutesBetween(initial.startDate, initial.startTime, initial.endDate, initial.endTime));
  const onStart = (d: string, t: string) => {
    setStartDate(d);
    setStartTime(t);
    if (allDay) {
      const span = dayNumOfKey(endDate) - dayNumOfKey(startDate);
      setEndDate(keyOfDay(dayNumOfKey(d) + Math.max(0, span)));
    } else {
      const e = addMinutes(d, t, length);
      setEndDate(e.date);
      setEndTime(e.time);
    }
  };

  const wd = weekdayOf(dayNumOfKey(startDate));
  const dom = civil(dayNumOfKey(startDate)).d;
  const domLabel = `On the ${dom}${dom % 10 === 1 && dom !== 11 ? "st" : dom % 10 === 2 && dom !== 12 ? "nd" : dom % 10 === 3 && dom !== 13 ? "rd" : "th"}`;
  const repeating = repeat !== "none";
  // With a repeat on a past-or-moved date, "all" re-anchors; the form says which date it means.
  const showScope = series && !isNew && !initial.isOverride;

  const doDelete = () => {
    const sc: EditScope = series ? scope : "all";
    run(() => deleteCalendarEvent(initial.id!, initial.occurrence, sc), {
      optimistic: onDeleted,
      undo: sc === "following" ? undefined : () => undoDeleteCalendarEvent(initial.id!, initial.occurrence, sc),
      onDone: () => close?.(),
    });
  };

  return (
    <ActionForm
      action={saveCalendarEvent.bind(null, initial.id, initial.occurrence)}
      success={(r) => (r as { message?: string } | null)?.message ?? "Saved"}
      closeOnSuccess
      className="space-y-5"
    >
      {showScope && (
        <Field label="Change which dates?" hint={scope === "all" ? "Every date of this repeating event changes." : undefined}>
          <ChipGroup
            name="scope"
            value={scope}
            onChange={(v) => setScope((v[0] as EditScope) ?? "one")}
            options={[
              { value: "one", label: "Just this one" },
              { value: "following", label: "This and later" },
              { value: "all", label: "Every date" },
            ]}
          />
        </Field>
      )}
      {!showScope && <input type="hidden" name="scope" value="all" />}

      <div className="flex items-end gap-3">
        <EmojiPicker name="emoji" defaultValue={initial.emoji ?? "📅"} />
        <Field label="What is it?" htmlFor="ev-title" className="flex-1">
          <Input id="ev-title" name="title" required maxLength={120} defaultValue={initial.title} placeholder="Soccer practice" data-autofocus={isNew || undefined} />
        </Field>
      </div>

      {members.length > 0 && (
        <Field label="Who's it for?" hint="Pick everyone it involves — or leave it on the whole family.">
          <ChildChips name="who" kids={members} multiple everyone everyoneLabel="Whole family" defaultValue={initial.who.length ? initial.who : [""]} />
        </Field>
      )}

      {calendars.length > 0 && !initial.isOverride && (!showScope || scope !== "one") ? (
        <Field label="Calendar" hint={calendar ? "It's in Google Calendar too — changes go both ways." : "Only in Harbor."}>
          <ChipGroup
            name="calendar"
            value={calendar}
            onChange={(v) => setCalendar(v[0] ?? "")}
            options={[
              { value: "", label: "Harbor only" },
              ...calendars.map((c) => ({ value: c.id, label: c.name })),
              // An event already in a calendar that's no longer listed keeps it.
              ...(initial.calendarId && !calendars.some((c) => c.id === initial.calendarId) ? [{ value: initial.calendarId, label: "Its calendar" }] : []),
            ]}
          />
        </Field>
      ) : (
        initial.calendarId && <input type="hidden" name="calendar" value={initial.calendarId} />
      )}

      <div className="rounded-xl border border-line px-3.5">
        <Toggle checked={allDay} onChange={setAllDay} name="all_day" label="All day" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Starts" htmlFor="ev-sd">
          <Input id="ev-sd" type="date" name="start_date" value={startDate} required onChange={(e) => e.target.value && onStart(e.target.value, startTime)} />
        </Field>
        {!allDay ? (
          <Field label="At" htmlFor="ev-st">
            <Input id="ev-st" type="time" name="start_time" value={startTime} required onChange={(e) => e.target.value && onStart(startDate, e.target.value)} />
          </Field>
        ) : (
          <div />
        )}
        <Field label="Ends" htmlFor="ev-ed">
          <Input id="ev-ed" type="date" name="end_date" value={endDate} min={startDate} onChange={(e) => e.target.value && setEndDate(e.target.value)} />
        </Field>
        {!allDay && (
          <Field label="At" htmlFor="ev-et">
            <Input id="ev-et" type="time" name="end_time" value={endTime} onChange={(e) => e.target.value && setEndTime(e.target.value)} />
          </Field>
        )}
      </div>

      {(!showScope || scope !== "one") && (
        <Field label="Repeats">
          <ChipGroup
            name="repeat"
            value={repeat}
            onChange={(v) => setRepeat(v[0] ?? "none")}
            options={[
              { value: "none", label: "Never" },
              { value: "daily", label: "Every day" },
              { value: "weekdays", label: "Weekdays" },
              { value: "weekly", label: "Every week" },
              { value: "biweekly", label: "Every 2 weeks" },
              { value: "monthly", label: "Every month" },
              { value: "yearly", label: "Every year" },
              ...(initial.repeat === "keep" ? [{ value: "keep", label: "Keep its repeat" }] : []),
            ]}
          />
        </Field>
      )}
      {showScope && scope === "one" && <input type="hidden" name="repeat" value="none" />}
      {initial.rawRule && <input type="hidden" name="rrule_raw" value={initial.rawRule} />}

      {repeating && (!showScope || scope !== "one") && (
        <div className="space-y-4 rounded-xl border border-line p-3.5">
          {(repeat === "weekly" || repeat === "biweekly") && (
            <Field label="On">
              <DayPicker key={wd} name="days" defaultValue={initial.days.includes(wd) ? initial.days : [...initial.days, wd]} />
            </Field>
          )}
          {repeat === "monthly" && (
            <Field label="Which day each month?">
              <ChipGroup
                name="monthly_mode"
                value={monthlyMode}
                onChange={(v) => setMonthlyMode(v[0] ?? "date")}
                options={[
                  { value: "date", label: domLabel },
                  { value: "nth", label: `The ${ORD[nthOfMonth(startDate)] ?? `${nthOfMonth(startDate)}th`} ${DAY_NAMES[wd]}` },
                  ...(isLastWeekdayOfMonth(startDate) ? [{ value: "last", label: `The last ${DAY_NAMES[wd]}` }] : []),
                ]}
              />
            </Field>
          )}
          {repeat !== "keep" && (
            <Field label="Until">
              <ChipGroup
                name="ends"
                value={ends}
                onChange={(v) => setEnds(v[0] ?? "never")}
                options={[
                  { value: "never", label: "No end" },
                  { value: "on", label: "A date" },
                  { value: "after", label: "A number of times" },
                ]}
              />
            </Field>
          )}
          {repeat !== "keep" && ends === "on" && (
            <Input type="date" name="until_date" defaultValue={initial.untilDate || keyOfDay(dayNumOfKey(startDate) + 90)} min={startDate} aria-label="Last date" />
          )}
          {repeat !== "keep" && ends === "after" && (
            <div className="flex items-center gap-2">
              <Input type="number" name="count" min={1} max={999} defaultValue={initial.count} className="w-24" aria-label="How many times" />
              <span className="text-sm text-fg-muted">times</span>
            </div>
          )}
        </div>
      )}

      <div className="rounded-xl border border-line">
        <Disclosure
          summary={<span className="text-[15px] font-semibold text-fg">Place, notes and more</span>}
          defaultOpen={!!(initial.location || initial.notes || initial.countdown || initial.isPrivate)}
          bodyClassName="space-y-4 px-4 pb-4"
        >
          <Field label="Where?" htmlFor="ev-loc">
            <Input id="ev-loc" name="location" maxLength={160} defaultValue={initial.location ?? ""} placeholder="Field 3" />
          </Field>
          <Field label="Notes" htmlFor="ev-notes">
            <Textarea id="ev-notes" name="notes" maxLength={2000} defaultValue={initial.notes ?? ""} placeholder="Bring shin guards" rows={3} />
          </Field>
          <Toggle
            checked={countdown}
            onChange={setCountdown}
            name="countdown"
            label="Count down on the wall"
            hint="“5 sleeps until…” — great for trips and parties"
          />
          <Toggle checked={isPrivate} onChange={setPrivate} name="private" label="Private" hint="The wall shows it as “Busy” — no name or place" />
        </Disclosure>
      </div>

      {calendar && calendars.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs text-fg-muted">
          <CalendarDays className="h-3.5 w-3.5" /> Also on Google Calendar — changes are sent there too.
        </p>
      )}
      {isPrivate && (
        <p className="flex items-center gap-1.5 text-xs text-fg-muted">
          <Lock className="h-3.5 w-3.5" /> Kids see “Busy” at this time on the wall.
        </p>
      )}

      <FormError />
      <SheetActions className={isNew ? undefined : "sm:justify-between"}>
        {!isNew && (
          <Button type="button" variant="ghost" className="text-error" disabled={pending} onClick={doDelete}>
            {series ? (scope === "one" ? "Delete this date" : scope === "following" ? "Delete this and later" : "Delete every date") : "Delete event"}
          </Button>
        )}
        <SubmitButton size="lg" className={isNew ? "w-full sm:w-auto" : undefined} confirmSaved={false}>
          {isNew ? "Add to calendar" : "Save"}
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}
