import type { SubjectId, LearnProfile, GradeId, LevelKind } from "./types";
import { GRADES, isGrade } from "./types";
import { COURSES, DEFAULT_SUBJECTS, SUBJECT_LOOK, courseMap, isPractice, isSubject, lessonById, levelLabel, unitById } from "./curriculum";
import { levelOf, streakFrom, xpFor } from "./progress";
import { skillPicture, skillsFromResults, type SkillInsight } from "./skills";
import { isMastered, strength, type Skills } from "./mastery";
import { VERSE_BY_ID } from "./bible";
import { dayKeyInTz } from "@/lib/tz";
import { songFrom, type StudioSong } from "./mus/song";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

// What a parent sees about a child's Harbor Learn: their settings, the missions they assigned,
// and a plain-English picture of progress built from the results the wall synced — where they
// are on each voyage, what's solid, and what needs a little practice.

export type LearnResultRow = {
  id: string;
  lesson_id: string;
  subject: SubjectId;
  stars: number;
  correct: number;
  total: number;
  duration_sec: number;
  sticker: string | null;
  completed_at: string;
  skills?: unknown;
  kind?: LevelKind | null;
  shells?: number;
};
export type LearnAssignRow = { id: string; lesson_id: string; note: string | null; status: "assigned" | "done"; created_at: string; completed_at: string | null };

export type KidLearnData = {
  profile: LearnProfile;
  /** False until a grown-up saves settings (the grade shown is then a guess from their age). */
  profileSaved: boolean;
  assignments: LearnAssignRow[];
  results: LearnResultRow[];
  skills: Skills;
  tz: string;
  /** Songs made in the Music Studio (newest first). */
  songs: StudioSong[];
};

/** The current time (a helper, so server components can stamp "now" outside render purity rules). */
export const nowDate = () => new Date();

export function gradeLabel(g: GradeId) {
  return GRADES.find((x) => x.id === g)?.label ?? "Kindergarten";
}

/** Grade from age (as of Sept 1, US school year) until a parent picks one. */
export function guessGrade(birthday: string | null | undefined, now = new Date()): GradeId {
  if (!birthday) return "k";
  const b = new Date(`${birthday.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(b.getTime())) return "k";
  const schoolYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  const age = schoolYear - b.getFullYear() - (b.getMonth() > 8 || (b.getMonth() === 8 && b.getDate() > 1) ? 1 : 0);
  if (age <= 4) return "prek";
  const g: GradeId[] = ["k", "1", "2", "3", "4", "5", "6", "7", "8"];
  return g[Math.min(g.length - 1, age - 5)];
}

/** A mission's lesson: a real level, a Practice Cove for a subject, or one that no longer exists. */
export function missionLesson(id: string): { kind: "lesson"; title: string; emoji: string; subject: SubjectId; label: string } | { kind: "practice"; title: string; emoji: string; subject: SubjectId; label: string } | null {
  const l = lessonById(id);
  if (l) return { kind: "lesson", title: l.title, emoji: l.emoji, subject: l.subject, label: levelLabel(l) };
  const m = /^practice:([a-z]+)$/.exec(id);
  if (m && isSubject(m[1])) return { kind: "practice", title: "Practice Cove", emoji: "🏝️", subject: m[1], label: "Practice" };
  return null;
}

export async function loadKidLearn(db: SupabaseClient<Database>, kid: { id: string; birthday: string | null }, tz: string): Promise<KidLearnData> {
  const [p, a, r, sg] = await Promise.all([
    db.from("learn_profiles").select("grade, subjects, daily_goal, earn_stars, daily_limit").eq("child_id", kid.id).maybeSingle(),
    db.from("learn_assignments").select("id, lesson_id, note, status, created_at, completed_at").eq("child_id", kid.id).is("deleted_at", null).order("created_at", { ascending: false }).limit(40),
    db.from("learn_results").select("id, lesson_id, subject, stars, correct, total, duration_sec, sticker, completed_at, skills, kind, shells").eq("child_id", kid.id).order("completed_at", { ascending: false }).limit(1000),
    db.from("learn_ledger").select("item, data, at").eq("child_id", kid.id).eq("type", "collect").like("item", "song:%").order("at", { ascending: false }).limit(200),
  ]);
  // The newest save of each song wins; an empty one was deleted.
  const seen = new Set<string>();
  const songs: StudioSong[] = [];
  for (const row of (sg.data ?? []) as { item: string | null; data: unknown; at: string }[]) {
    const id = row.item?.slice(5);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const raw = (row.data as { song?: string } | null)?.song;
    if (!raw) continue;
    try {
      const song = songFrom({ ...JSON.parse(raw), id });
      if (song) songs.push({ ...song, at: song.at ?? row.at });
    } catch {
      /* a damaged save is skipped */
    }
  }
  const row = p.data;
  const subjects = (row?.subjects ?? DEFAULT_SUBJECTS).filter(isSubject);
  const results = (r.data ?? []) as LearnResultRow[];
  return {
    profile: {
      child_id: kid.id,
      grade: row && isGrade(row.grade) ? row.grade : guessGrade(kid.birthday),
      subjects: subjects.length ? subjects : DEFAULT_SUBJECTS,
      daily_goal: row?.daily_goal ?? 2,
      earn_stars: row?.earn_stars ?? true,
      daily_limit: row?.daily_limit ?? 0,
    },
    profileSaved: !!row,
    assignments: (a.data ?? []) as LearnAssignRow[],
    results,
    skills: skillsFromResults(results),
    tz,
    songs,
  };
}

type UnitChip = { id: string; title: string; emoji: string; done: number; total: number; state: "done" | "doing" | "next" | "later" };
export type IslandName = { title: string; emoji: string };
export type SubjectSummary = {
  subject: SubjectId;
  title: string;
  emoji: string;
  color: string;
  /** The island they're on, out of how many (null = every island finished). */
  island: (IslandName & { n: number; of: number; done: number; total: number }) | null;
  /** The very next level: "3-4 Shell sweep". */
  next: string | null;
  finished: IslandName[];
  ahead: IslandName[];
  /** Reading: the letter sounds they have down. */
  letters: string[] | null;
  lessonsDone: number;
  stars: number;
  strong: SkillInsight[];
  shaky: SkillInsight[];
  mastered: number;
  practiced: number;
};

export type VerseRow = { id: string; ref: string; text: string; meaning: string; pic: string; strength: number; mastered: boolean; at: string | null };
export type TalkPrompt = { unit: string; title: string; emoji: string; subject: SubjectId; questions: string[]; challenge: string | null };

/** One of the last seven days: what they finished, how long it took, and in which subjects. */
export type LearnDay = { key: string; name: string; short: string; today: boolean; levels: number; minutes: number; subjects: string[] };

export type LearnSummary = {
  streak: number;
  /** The last seven days, oldest first (today is last). The week's numbers below are their sum. */
  days: LearnDay[];
  todayCount: number;
  weekLessons: number;
  weekMinutes: number;
  weekPassed: number;
  level: number;
  totalLessons: number;
  shells: number;
  bySubject: SubjectSummary[];
  recent: { id: string; title: string; label: string; emoji: string; subject: SubjectId; stars: number; passed: boolean; practice: boolean; at: string; minutes: number; score: string }[];
  lastActive: string | null;
  /** Memory verses met on the Lighthouse voyage, strongest first. */
  verses: VerseRow[];
  /** Dinner-table questions (and the island's real-world challenge) from what they learned lately. */
  talk: TalkPrompt[];
  /** Bible hero cards won. */
  heroCards: number;
};

export function summarize(d: KidLearnData, now = new Date()): LearnSummary {
  const todayKey = dayKeyInTz(now, d.tz);
  const dayKeys = d.results.map((r) => dayKeyInTz(new Date(r.completed_at), d.tz));
  const bestMap = new Map<string, number>();
  for (const r of d.results) bestMap.set(r.lesson_id, Math.max(bestMap.get(r.lesson_id) ?? 0, r.stars));
  const best = (id: string) => (bestMap.has(id) ? bestMap.get(id)! : null);
  const passed = (id: string) => (bestMap.get(id) ?? 0) >= 1;
  const assigned = new Set(d.assignments.filter((a) => a.status === "assigned").map((a) => a.lesson_id));
  const xp = d.results.reduce((s, r) => s + xpFor(r.stars), 0);
  // Seven calendar days ending today, in the family's own time: the bars and the week's totals.
  const days: LearnDay[] = Array.from({ length: 7 }, (_, i) => {
    const noon = new Date(Date.parse(`${todayKey}T12:00:00Z`) + (i - 6) * 86400_000);
    const key = noon.toISOString().slice(0, 10);
    const rows = d.results.filter((_r, k) => dayKeys[k] === key);
    const today = key === todayKey;
    return {
      key,
      today,
      name: today ? "Today" : noon.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" }),
      short: today ? "Today" : noon.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
      levels: rows.length,
      minutes: rows.length ? Math.max(1, Math.round(rows.reduce((s, r) => s + r.duration_sec, 0) / 60)) : 0,
      subjects: [...new Set(rows.map((r) => COURSES[r.subject]?.title).filter((t): t is string => !!t))],
    };
  });
  const week = d.results.filter((_r, k) => dayKeys[k] >= days[0].key);
  // Letter sounds they have down: mastered, or right 80%+ over 2+ tries.
  const letters = Object.entries(d.skills)
    .filter(([k, s]) => /^r:sound:[a-z]$/.test(k) && (isMastered(s) || (s.total >= 2 && s.right / s.total >= 0.8)))
    .map(([k]) => k.slice(8));

  const bySubject: SubjectSummary[] = d.profile.subjects.map((subject) => {
    const map = courseMap(subject, d.profile.grade, best, assigned);
    let sawCurrent = false;
    const units: UnitChip[] = map.map(({ unit, lessons, complete }) => {
      const n = lessons.filter((l) => l.state === "done").length;
      const hasNext = lessons.some((l) => l.state === "next");
      let state: UnitChip["state"];
      if (complete) state = "done"; // all passed, or tested out by beating the boss
      else if (hasNext && !sawCurrent) {
        state = n > 0 ? "doing" : "next";
        sawCurrent = true;
      } else state = n > 0 ? "doing" : "later";
      return { id: unit.id, title: unit.title, emoji: unit.emoji, done: n, total: lessons.length, state };
    });
    const current = units.find((u) => u.state === "doing" || u.state === "next") ?? null;
    const at = current ? units.indexOf(current) : units.length;
    const name = (u: UnitChip): IslandName => ({ title: u.title, emoji: u.emoji });
    const nextL = map.flatMap((u) => u.lessons).find((l) => l.state === "next");
    const ids = new Set(COURSES[subject].units.flatMap((u) => u.lessons.map((l) => l.id)));
    const pic = skillPicture(d.skills, subject);
    return {
      subject,
      title: COURSES[subject].title,
      emoji: SUBJECT_LOOK[subject].island,
      color: SUBJECT_LOOK[subject].to,
      island: current ? { ...name(current), n: map[at].unit.n, of: units.length, done: current.done, total: current.total } : null,
      finished: units.filter((u) => u.state === "done").map(name),
      ahead: units.slice(at + 1).filter((u) => u.state !== "done").slice(0, 2).map(name),
      letters: subject === "reading" ? letters : null,
      next: nextL ? `${nextL.label} ${nextL.lesson.title}` : null,
      lessonsDone: [...bestMap.keys()].filter((id) => ids.has(id) && passed(id)).length,
      stars: [...bestMap.entries()].filter(([id]) => ids.has(id)).reduce((s, [, v]) => s + v, 0),
      strong: pic.strong.slice(0, 8),
      shaky: pic.shaky.slice(0, 8),
      mastered: pic.mastered,
      practiced: pic.practiced,
    };
  });

  const verses: VerseRow[] = Object.entries(d.skills)
    .filter(([k]) => k.startsWith("f:verse:"))
    .map(([k, s]) => {
      const v = VERSE_BY_ID.get(k.slice(8));
      return v ? { id: v.id, ref: v.ref, text: v.text, meaning: v.meaning, pic: v.pic, strength: strength(s), mastered: isMastered(s), at: s.last } : null;
    })
    .filter((x): x is VerseRow => !!x)
    .sort((a, b) => Number(b.mastered) - Number(a.mastered) || b.strength - a.strength);

  // The islands they've been on in the last few days → questions worth asking at dinner.
  const since = now.getTime() - 4 * 86400_000;
  const seenUnits: string[] = [];
  for (const r of d.results) {
    if (new Date(r.completed_at).getTime() < since) break;
    const l = lessonById(r.lesson_id);
    if (l && !seenUnits.includes(l.unit)) seenUnits.push(l.unit);
  }
  const talk: TalkPrompt[] = seenUnits
    .map((id) => unitById(id))
    .filter((u): u is NonNullable<typeof u> => !!u && !!(u.talk?.length || u.challenge))
    .slice(0, 3)
    .map((u) => ({ unit: u.id, title: u.title, emoji: u.emoji, subject: u.subject, questions: u.talk ?? [], challenge: u.challenge ?? null }));
  const cardIds = new Set(d.results.filter((r) => r.stars >= 1).map((r) => lessonById(r.lesson_id)?.card).filter(Boolean));

  return {
    streak: streakFrom([...new Set(dayKeys)].sort().reverse(), todayKey),
    days,
    todayCount: days[6].levels,
    weekLessons: week.length,
    weekPassed: week.filter((r) => r.stars >= 1).length,
    weekMinutes: Math.round(week.reduce((s, r) => s + r.duration_sec, 0) / 60),
    level: levelOf(xp),
    totalLessons: d.results.length,
    shells: d.results.reduce((s, r) => s + (r.shells ?? 0), 0),
    bySubject,
    recent: d.results.slice(0, 10).map((r) => {
      const l = lessonById(r.lesson_id);
      const practice = isPractice(r.lesson_id);
      const boost = r.lesson_id.startsWith("practice:mix");
      return {
        id: r.id,
        title: boost ? "Brain Boost (mixed review)" : practice ? "Practice Cove" : l?.title ?? "Earlier lesson",
        label: l ? levelLabel(l) : practice ? "🏝️" : "",
        emoji: boost ? "⚡" : practice ? "🏝️" : l?.emoji ?? "📘",
        subject: r.subject,
        stars: r.stars,
        passed: r.stars >= 1,
        practice,
        at: r.completed_at,
        minutes: Math.max(1, Math.round(r.duration_sec / 60)),
        score: r.total ? `${r.correct}/${r.total}` : "",
      };
    }),
    lastActive: d.results[0]?.completed_at ?? null,
    verses,
    talk,
    heroCards: cardIds.size,
  };
}
