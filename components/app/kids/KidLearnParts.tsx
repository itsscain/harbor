"use client";

import { useMemo, useOptimistic, useState } from "react";
import { Check, ChevronDown, ChevronRight, GraduationCap, Plus, Send, X, Target } from "lucide-react";
import { Sheet, SheetActions, SheetFooter, useSheetClose } from "@/components/ui/Sheet";
import { ActionForm, FormError } from "@/components/ui/ActionForm";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ChipGroup } from "@/components/ui/Chips";
import { Stepper } from "@/components/ui/Stepper";
import { Toggle } from "@/components/ui/Toggle";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useQuickAction } from "@/components/ui/useQuickAction";
import { saveLearnSettings, assignLesson, removeAssignment, restoreAssignment } from "@/app/app/(parent)/children/learn-actions";
import { GRADES, gradeIndex, type GradeId, type LearnProfile, type SubjectId } from "@/lib/learn/types";
import { COURSES, courseMap, lessonsForGrade } from "@/lib/learn/curriculum";
import { missionLesson } from "@/lib/learn/parent";
import { EmptyMark } from "@/components/ui/EmptyState";
import { Stars } from "@/components/ui/Stars";
import { cn } from "@/lib/cn";
import { Pic } from "@/components/ui/Pic";

/** Every subject, and what it teaches in a line (the settings sheet says it beside each switch). */
const SUBJECT_OPTIONS: { value: SubjectId; label: string; emoji: string; about: string }[] = [
  { value: "reading", label: "Reading", emoji: "📖", about: "Letters, words and stories" },
  { value: "math", label: "Math", emoji: "🔢", about: "Counting up to fractions" },
  { value: "code", label: "Code", emoji: "🧩", about: "Step puzzles, then Python" },
  { value: "science", label: "Discovery", emoji: "🔬", about: "Science, with hands-on labs" },
  { value: "music", label: "Music", emoji: "🎵", about: "Rhythm, notes and songs" },
  { value: "manners", label: "Captain's Code", emoji: "⚓", about: "Honesty, respect, manners" },
  { value: "faith", label: "Lighthouse", emoji: "🕊️", about: "Bible stories, KJV verses" },
];

/** The kid's learning settings as one calm row; the controls live in a sheet behind it. */
export function LearnSettingsRow({ kidId, kidName, profile, saved }: { kidId: string; kidName: string; profile: LearnProfile; saved: boolean }) {
  const [open, setOpen] = useState(false);
  const grade = GRADES.find((g) => g.id === profile.grade);
  const names = profile.subjects.map((s) => COURSES[s].title);
  const subjects = names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.join(", ");
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 text-left transition hover:bg-surface-2"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
          <GraduationCap className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">
            {grade?.label ?? "Kindergarten"} · {profile.daily_goal} a day{profile.daily_limit ? ` (max ${profile.daily_limit})` : ""}
          </span>
          <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-fg-muted">
            {saved ? `${subjects} · ${profile.earn_stars ? "stars on" : "stars off"}` : `Guessed from ${kidName}'s age. Tap to set.`}
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-fg-subtle" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`${kidName}'s learning`} description="Each subject starts a grade below theirs, so the first levels feel easy. Earlier islands stay open for review.">
        <LearnSettingsForm kidId={kidId} profile={profile} />
      </Sheet>
    </>
  );
}

function LearnSettingsForm({ kidId, profile }: { kidId: string; profile: LearnProfile }) {
  const [grade, setGrade] = useState<GradeId>(profile.grade);
  const [subjects, setSubjects] = useState<SubjectId[]>(profile.subjects);
  const flip = (id: SubjectId) => setSubjects((on) => (on.includes(id) ? on.filter((x) => x !== id) : SUBJECT_OPTIONS.map((o) => o.value).filter((x) => x === id || on.includes(x))));
  const [stars, setStars] = useState(profile.earn_stars);
  return (
    <ActionForm action={saveLearnSettings.bind(null, kidId)} success="Saved" className="space-y-5">
      <Field label="Grade level">
        <ChipGroup name="grade" options={GRADES.map((g) => ({ value: g.id, label: g.short }))} value={grade} onChange={(v) => v[0] && setGrade(v[0] as GradeId)} ariaLabel="Grade level" />
        <p className="mt-1.5 text-sm text-fg-muted">
          {GRADES.find((g) => g.id === grade)?.label} · {GRADES.find((g) => g.id === grade)?.age}
        </p>
      </Field>
      <Field label="Subjects">
        <div className="divide-y divide-line rounded-2xl border border-line px-3.5">
          {SUBJECT_OPTIONS.map((o) => (
            <Toggle key={o.value} className="rounded-none py-2.5" icon={<Pic e={o.emoji} className="h-8 w-8" />} label={o.label} hint={o.about} checked={subjects.includes(o.value)} onChange={() => flip(o.value)} />
          ))}
        </div>
        {subjects.map((id) => (
          <input key={id} type="hidden" name="subjects" value={id} />
        ))}
      </Field>
      <Field label="Daily goal" hint="Levels a day. Each takes about 3–6 minutes.">
        <Stepper name="daily_goal" defaultValue={profile.daily_goal} min={1} max={10} presets={[1, 2, 3, 5]} label="Levels a day" />
      </Field>
      <Field label="Daily limit" hint="Most levels a day. 0 means no limit. After that, the wall says “come back tomorrow.”">
        <Stepper name="daily_limit" defaultValue={profile.daily_limit} min={0} max={20} presets={[0, 4, 6, 10]} label="Most levels a day" />
      </Field>
      <div className="rounded-2xl border border-line px-3.5 py-2.5">
        <Toggle checked={stars} onChange={setStars} name="earn_stars" label="Earn wall stars" hint="1 star a passed level (2 for a perfect one), up to 10 a day, for the reward store." />
      </div>
      <FormError />
      <SheetActions>
        <SubmitButton size="lg" confirmSaved={false}>
          Save
        </SubmitButton>
      </SheetActions>
    </ActionForm>
  );
}

export type MissionRow = {
  id: string;
  lessonId: string;
  note: string | null;
  status: "assigned" | "done";
  when: string;
};

/** Missions: levels (or a Practice Cove) a grown-up picked. They show up first on the wall's Learn screen. */
export function MissionsCard({ kidId, kidName, grade, missions, bestStars, shaky }: { kidId: string; kidName: string; grade: GradeId; missions: MissionRow[]; bestStars: Record<string, number>; shaky: Partial<Record<SubjectId, number>> }) {
  const { run, pending } = useQuickAction();
  const [open, setOpen] = useState(false);
  const [gone, hide] = useOptimistic<string[], string>([], (cur, id) => [...cur, id]);
  const active = missions.filter((m) => m.status === "assigned" && !gone.includes(m.id));
  const done = missions.filter((m) => m.status === "done").slice(0, 3);
  const remove = (m: MissionRow) => run(() => removeAssignment(m.id), { optimistic: () => hide(m.id), undo: () => restoreAssignment(m.id) });

  return (
    <section>
      <div className="mb-2.5 mt-6 flex items-center justify-between gap-3">
        <h2 className="text-title text-fg">Missions</h2>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> Assign
        </Button>
      </div>
      {active.length === 0 && done.length === 0 ? (
        <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl border border-dashed border-line-strong p-6 text-center transition hover:bg-surface">
          <EmptyMark icon={Target} />
          <p className="mt-1 font-semibold text-fg">No missions yet</p>
          <p className="mt-0.5 text-sm text-fg-muted">Pick a level, or practice on what&rsquo;s tricky. It&rsquo;s the first thing {kidName} sees on Learn.</p>
        </button>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {active.map((m) => {
            const l = missionLesson(m.lessonId);
            return (
              <li key={m.id} className="flex min-h-16 items-center gap-3 px-4 py-3">
                <Pic e={l?.emoji ?? "🗂️"} className="h-8 w-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-fg">{l ? `${l.kind === "lesson" ? `${l.label} ` : ""}${l.title}` : "An older lesson"}</span>
                  <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-fg-muted">
                    {l ? `${COURSES[l.subject].title} · ${m.note ? `“${m.note}”` : `assigned ${m.when}`}` : "Learn was updated. Remove this and pick a new level."}
                  </span>
                </span>
                <button type="button" aria-label="Remove mission" disabled={pending} onClick={() => remove(m)} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-fg-muted transition hover:bg-surface-2 hover:text-fg">
                  <X className="h-4 w-4" />
                </button>
              </li>
            );
          })}
          {done.map((m) => {
            const l = missionLesson(m.lessonId);
            if (!l) return null;
            return (
              <li key={m.id} className="flex min-h-14 items-center gap-3 px-4 py-2.5 opacity-80">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-good/15 text-good">
                  <Check className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] text-fg">
                  <Pic e={l.emoji} className="mr-1.5 inline-block h-5 w-5 align-[-4px]" />
                  {l.kind === "lesson" ? `${l.label} ` : ""}
                  {l.title}
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-sm text-fg-muted">
                  {l.kind === "lesson" && (bestStars[m.lessonId] ?? 0) > 0 && <Stars value={bestStars[m.lessonId] ?? 0} size={13} />}
                  {m.when}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title="Assign a mission" description={`It shows up first on ${kidName}'s wall.`} size="lg">
        <AssignForm kidId={kidId} kidName={kidName} grade={grade} bestStars={bestStars} assignedIds={active.map((m) => m.lessonId)} shaky={shaky} />
      </Sheet>
    </section>
  );
}

function AssignForm({ kidId, kidName, grade, bestStars, assignedIds, shaky }: { kidId: string; kidName: string; grade: GradeId; bestStars: Record<string, number>; assignedIds: string[]; shaky: Partial<Record<SubjectId, number>> }) {
  const close = useSheetClose();
  const { run, pending } = useQuickAction();
  const [subject, setSubject] = useState<SubjectId>("reading");
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [allGrades, setAllGrades] = useState(false);
  const map = useMemo(() => courseMap(subject, grade, (id) => (id in bestStars ? bestStars[id] : null), new Set(assignedIds)), [subject, grade, bestStars, assignedIds]);
  const fit = useMemo(() => new Set(lessonsForGrade(subject, grade).map((u) => u.id)), [subject, grade]);
  const units = allGrades ? map : map.filter((u) => fit.has(u.unit.id));
  const currentUnit = map.find((u) => u.lessons.some((l) => l.state === "next"))?.unit.id ?? units[0]?.unit.id;
  const [openUnit, setOpenUnit] = useState<string | null>(null);
  const shownUnit = openUnit ?? currentUnit;
  const pickedInfo = picked ? missionLesson(picked) : null;
  const practiceId = `practice:${subject}`;
  const tricky = shaky[subject] ?? 0;

  return (
    <div className="space-y-4 pb-1">
      {/* Focus lands here (not the note field), so a phone keyboard doesn't cover the list. */}
      <div data-autofocus tabIndex={-1} className="outline-none">
        <ChipGroup
          options={SUBJECT_OPTIONS}
          value={subject}
          onChange={(v) => {
            if (!v[0]) return;
            setSubject(v[0] as SubjectId);
            setOpenUnit(null);
            setPicked(null);
          }}
          ariaLabel="Subject"
        />
      </div>
      <button
        type="button"
        onClick={() => setPicked(picked === practiceId ? null : practiceId)}
        aria-pressed={picked === practiceId}
        className={cn("flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition", picked === practiceId ? "border-accent bg-accent/15" : "border-line hover:bg-surface-2")}
      >
        <Pic e="🏝️" className="h-8 w-8" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-fg">Practice Cove: what&rsquo;s tricky</span>
          <span className="block text-sm text-fg-muted">{tricky ? `Builds a level from the ${tricky} ${COURSES[subject].title.toLowerCase()} skill${tricky === 1 ? "" : "s"} ${kidName} is still working on.` : `Brings back what's due for review. Nothing is shaky right now.`}</span>
        </span>
        {picked === practiceId && <Check className="h-4 w-4 shrink-0 text-accent" />}
      </button>
      <div className="flex items-center justify-between gap-3 px-1 text-sm">
        <span className="text-fg-muted">{allGrades ? "Every grade" : `Levels near ${GRADES.find((g) => g.id === grade)?.label ?? "their grade"}`}</span>
        <button type="button" onClick={() => setAllGrades((a) => !a)} className="min-h-10 shrink-0 font-semibold text-accent">
          {allGrades ? "Fit to grade" : "Show every grade"}
        </button>
      </div>
      <div className="overflow-hidden rounded-2xl border border-line">
        {units.map(({ unit, lessons }) => {
          const isOpen = unit.id === shownUnit;
          const doneN = lessons.filter((l) => l.state === "done").length;
          const far = Math.abs(gradeIndex(unit.grade) - gradeIndex(grade)) > 1;
          return (
            <div key={unit.id} className="border-b border-line last:border-b-0">
              <button type="button" onClick={() => setOpenUnit(isOpen ? "" : unit.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2" aria-expanded={isOpen}>
                <Pic e={unit.emoji} className="h-6 w-6" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-fg">
                    Island {unit.n}: {unit.title}
                  </span>
                  <span className="block text-[13px] text-fg-muted">
                    {GRADES.find((g) => g.id === unit.grade)?.short}
                    {far ? " · outside their grade" : ""} · {doneN} of {lessons.length} passed
                  </span>
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-fg-subtle transition-transform", isOpen && "rotate-180")} />
              </button>
              {isOpen && (
                <ul className="pb-2">
                  {lessons.map(({ lesson: l, state, label, stars }) => {
                    const on = picked === l.id;
                    return (
                      <li key={l.id}>
                        <button
                          type="button"
                          onClick={() => setPicked(on ? null : l.id)}
                          aria-pressed={on}
                          className={cn("mx-2 flex min-h-12 w-[calc(100%-1rem)] items-center gap-3 rounded-xl px-3 py-2 text-left transition", on ? "bg-accent/15 ring-1 ring-accent" : "hover:bg-surface-2")}
                        >
                          <span className="w-9 shrink-0 text-[13px] font-semibold tabular-nums text-fg-muted">{label}</span>
                          <Pic e={l.kind === "boss" ? "🐙" : l.kind === "review" ? "🗺️" : l.emoji} className="h-6 w-6" />
                          <span className="min-w-0 flex-1 truncate text-[15px] text-fg">{l.title}</span>
                          {state === "done" ? (
                            <Stars value={stars} size={12} />
                          ) : state === "next" ? (
                            <span className="shrink-0 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">Up next</span>
                          ) : null}
                          {on && <Check className="h-4 w-4 shrink-0 text-accent" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {/* Once something is picked, what to do with it stays in reach however long the list is. */}
      {picked && pickedInfo && (
        <SheetFooter className="space-y-2.5">
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={140} placeholder="Add a note for the wall (optional)" aria-label="A note that shows under the mission on the wall (optional)" />
          <Button size="lg" className="w-full" disabled={pending} onClick={() => run(() => assignLesson(kidId, picked, note || null), { onDone: () => close?.() })}>
            <Send className="h-4 w-4 shrink-0" aria-hidden /> <span className="truncate">Send “{pickedInfo.title}” to {kidName}</span>
          </Button>
        </SheetFooter>
      )}
    </div>
  );
}
