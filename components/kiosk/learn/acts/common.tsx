"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Check, Volume2, X } from "lucide-react";
import type { Activity } from "@/lib/learn/types";
import type { VoiceLevel } from "@/lib/learn/script";
import type { BoatLook } from "@/lib/learn/meta";
import type { StudioSong } from "@/lib/learn/mus/song";
import { partsKey, say, speakingNow, subscribeVoice, type Part } from "@/lib/learn/audio";
import { cn } from "@/lib/cn";
import { sfx } from "@/lib/learn/sfx";
import { Chunk, Grow, SpeakerButton, toneStyle, type Tone } from "../kit";
import { GlyphRow, WithGlyphs } from "../art/Glyph";

// What every activity gets from the lesson player, and the small pieces most of them share.

export type LessonFx = {
  /** How much this child hears without asking: all (can't read yet) · core · keys (reads alone). */
  voice: VoiceLevel;
  /** The child's boat (it sails the coding puzzles). */
  look?: BoatLook;
  /** A miss without words (the activity says what went wrong itself): resets the combo. */
  miss: () => void;
  /** Show a short "here's why" bubble (spoken for children who need it); resolves when it's done. */
  explain: (text: string, parts?: Part[]) => Promise<void>;
  /** Speak (interrupts whatever was being said). */
  say: (parts: Part | Part[]) => Promise<boolean>;
  /** What the "hear it again" button replays. */
  setPrompt: (parts: Part[]) => void;
  /** A right answer: a combo-climbing chime, stars from the element, and praise (+ extra words). */
  right: (el?: Element | null, extra?: Part[]) => void;
  /** A miss: a soft boop, the combo resets, a gentle "try again" (then the re-prompt). */
  wrong: (el?: Element | null, reprompt?: Part[]) => void;
  /** Stars out of an element (no sound). */
  burst: (el?: Element | null, kind?: "star" | "sea" | "heart", count?: number) => void;
  /** First time this kind of activity shows up in this play (say the long instructions once). */
  firstTime: boolean;
  /** Seed for shuffles — different every play. */
  seed: string;
  reduced: boolean;
  /** Has this child finished a tutorial (e.g. "boat")? Unskippable tutorials run until they have. */
  tutorialDone: (id: string) => boolean;
  completeTutorial: (id: string) => void;
  /** Music: keep something the child made (a tune, a beat) in their Studio's My Songs. */
  saveSong?: (song: StudioSong) => void;
};

export type ActProps<K extends Activity["kind"]> = {
  act: Extract<Activity, { kind: K }>;
  fx: LessonFx;
  /** The activity is finished; how many misses it took (the player turns that into stars). */
  onDone: (mistakes: number) => void;
};

/** setTimeout that's cancelled automatically if the activity goes away. */
export function useLater() {
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const list = timers.current;
    return () => list.forEach((t) => window.clearTimeout(t));
  }, []);
  return useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);
}

/** Register the activity's spoken prompt and say it shortly after it appears (delay < 0: only
 *  register it for the replay button). */
export function usePrompt(fx: LessonFx, parts: Part[], delay = 380) {
  useEffect(() => {
    fx.setPrompt(parts);
    if (delay < 0) return;
    const t = window.setTimeout(() => void fx.say(parts), delay);
    return () => window.clearTimeout(t);
    // Spoken once on mount; the speaker button replays the registered prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** What to say for an item's prompt: its named voice keys, or its text for children who need
 *  everything read. `auto` = say it on arrival (a reader just gets the replay button). */
export function spoken(fx: LessonFx, say: Part[] | undefined, text: string): { parts: Part[]; auto: boolean } {
  if (say?.length) return { parts: say, auto: true };
  return { parts: text ? [text] : [], auto: fx.voice !== "keys" };
}
export function useSpokenPrompt(fx: LessonFx, say: Part[] | undefined, text: string, delay = 380) {
  const { parts, auto } = spoken(fx, say, text);
  usePrompt(fx, parts, auto ? delay : -1);
  return parts;
}

/** How much this child hears (set by the lesson player), so shared pieces can size themselves:
 *  a child who can't read gets bigger speaker buttons. */
export const VoiceCtx = createContext<VoiceLevel>("keys");

/** True while exactly these words are being spoken. */
export function useSpeaking(parts: Part[] | null | undefined): boolean {
  const now = useSyncExternalStore(subscribeVoice, speakingNow, () => null);
  return !!parts?.length && now === partsKey(parts);
}

/** A big "hear it" button. It lights up (rings ripple out) while its words play. */
export function HearButton({ parts, size = 64, label = "Hear this answer", className }: { parts: Part[]; size?: number; label?: string; className?: string }) {
  const on = useSpeaking(parts);
  return (
    <button
      type="button"
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        sfx("tap");
        void say(parts);
      }}
      className={cn("l-chunk relative flex shrink-0 items-center justify-center rounded-full", className)}
      style={toneStyle(on ? "violet" : "blue", { width: size, height: size })}
    >
      {on && <span className="l-hear-ring pointer-events-none absolute inset-0 rounded-full" aria-hidden />}
      <Volume2 style={{ width: size * 0.5, height: size * 0.5 }} strokeWidth={2.6} className={cn(on && "l-hear-wiggle")} />
    </button>
  );
}

/** An answer with its own "hear it" button OUTSIDE it — beside it (`left`) or under it (`below`),
 *  with a real gap — so a child who can't read can listen to every choice without picking one by
 *  accident. While its words play, the answer glows too, so the sound and the choice connect. */
export function Hearable({ parts, side = "left", children, className }: { parts: Part[] | null | undefined; side?: "left" | "below"; children: ReactNode; className?: string }) {
  const voice = useContext(VoiceCtx);
  const on = useSpeaking(parts);
  if (!parts?.length) return <div className={cn("relative", className)}>{children}</div>;
  const size = voice === "all" ? 64 : 56;
  return (
    <div className={cn("flex", side === "left" ? "flex-row items-center gap-3" : "flex-col items-center gap-2.5", className)}>
      {side === "left" && <HearButton parts={parts} size={size} />}
      <div className={cn("relative w-full min-w-0 flex-1 rounded-[24px] transition-shadow duration-200", on && "shadow-[0_0_0_3px_var(--l-violet),0_0_30px_-4px_rgba(146,120,249,0.6)]")}>{children}</div>
      {side === "below" && <HearButton parts={parts} size={size} />}
    </div>
  );
}

/** A little round "hear this one" button that sits on a card that ISN'T an answer (a sentence, a
 *  story line). Answers use Hearable, which keeps the button clear of the thing you tap to answer. */
export function MiniSpeaker({ parts, className, light }: { parts: Part[]; className?: string; light?: boolean }) {
  return (
    <button
      type="button"
      aria-label="Hear it"
      onClick={(e) => {
        e.stopPropagation();
        sfx("tap");
        void say(parts);
      }}
      className={cn("l-mini-hear absolute z-[2] flex h-11 w-11 items-center justify-center rounded-full", className)}
      data-light={light || undefined}
    >
      <Volume2 className="h-5 w-5" strokeWidth={2.6} />
    </button>
  );
}

/** Words that wrap leave their box as wide as it could have been, with a gap after the last word.
 *  This makes the box as wide as its longest line (measured again when the type arrives or the
 *  screen turns). */
function useHugLines() {
  const ref = useRef<HTMLParagraphElement>(null);
  const hug = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.width = "";
    const line = parseFloat(getComputedStyle(el).lineHeight) || 34;
    if (!el.offsetWidth || el.offsetHeight < line * 1.7) return;
    // (A stage that has been scaled, or an entrance, scales what's measured too.)
    const k = el.getBoundingClientRect().width / el.offsetWidth || 1;
    const range = document.createRange();
    range.selectNodeContents(el);
    let left = Infinity;
    let right = -Infinity;
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      left = Math.min(left, r.left);
      right = Math.max(right, r.right);
    }
    if (right > left) el.style.width = `${Math.ceil((right - left) / k) + 2}px`;
  }, []);
  // After every render: the words change in place (a prompt that becomes "How many in all?").
  useLayoutEffect(hug);
  useEffect(() => {
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) hug();
    });
    window.addEventListener("resize", hug);
    return () => {
      live = false;
      window.removeEventListener("resize", hug);
    };
  }, [hug]);
  return ref;
}

/** Things that belong together stay on one line: a short run of numbers ("8, 4, 2, 1"), and notes or
 *  chords joined by a dash ("mi–fa", "I–V–I"). Only how it looks: what's said and stored doesn't change. */
const together = (s: string) =>
  s.replace(/\d+(?:, \d+){1,5}/g, (run) => run.replace(/, /g, ",\u00a0")).replace(/([\p{L}\p{N}♯♭])–(?=[\p{L}\p{N}♯♭])/gu, "$1–\u2060");

/** The question card: the replay button and the question, on white so it reads on any sea. */
export function PromptRow({ parts, children, className }: { parts: Part[] | null; children: ReactNode; className?: string }) {
  // A child who can't read leans on this button the most: make it big.
  const voice = useContext(VoiceCtx);
  const words = useHugLines();
  return (
    <div className={cn("l-prompt l-paper l-prompt-in", className)}>
      <SpeakerButton parts={parts} size={voice === "all" ? 70 : voice === "core" ? 62 : 56} />
      <p ref={words} className="l-prompt__words">{typeof children === "string" ? <WithGlyphs text={together(children)} /> : children}</p>
    </div>
  );
}

/** Is the question the sum itself ("3 + 4 = ?")? Then it's written once (SumRow), not in a pill and
 *  again on a card under it. */
export const isSum = (prompt: string, v?: { type: string; text?: unknown }) => v?.type === "equation" && v.text === prompt;
/** A question that IS a sum: one card, large, with the way to hear it beside it. What's being typed
 *  (`entry`) goes where its "?" is. */
export function SumRow({ parts, sum, entry }: { parts: Part[] | null; sum: string; entry?: ReactNode }) {
  const voice = useContext(VoiceCtx);
  return (
    <div className="l-prompt l-prompt--sum l-paper l-prompt-in">
      <SpeakerButton parts={parts} size={voice === "all" ? 70 : voice === "core" ? 62 : 56} />
      <p className="l-sum">{entry ? sum.replace(/\s*\?\s*$/, "") : sum}</p>
      {entry}
    </div>
  );
}

// ── Explainers: an idea told in a few frames (code concepts, music ideas, Boat School, stories) ──
/** What this is about: a pill over the picture, lit by the subject's color. */
export function Topic({ e, children }: { e?: string; children: ReactNode }) {
  return (
    <span className="l-topic l-pop-in">
      {e && (
        <span className="l-topic__pic" aria-hidden>
          <GlyphRow s={e} size={[...e].length > 2 ? 18 : 25} />
        </span>
      )}
      {children}
    </span>
  );
}
/** Where we are in it. */
export function FrameDots({ at, of, label }: { at: number; of: number; label?: string }) {
  return (
    <span className="l-dots" role="img" aria-label={label ?? `Part ${at + 1} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} data-at={i === at ? "now" : i < at ? "done" : undefined} />
      ))}
    </span>
  );
}
/** The sentence being said, with a button to hear it again. */
export function Caption({ parts, children }: { parts: Part[]; children: ReactNode }) {
  return (
    <div className="l-caption l-paper l-card-in">
      <p className="l-caption__words">{typeof children === "string" ? <WithGlyphs text={together(children)} /> : children}</p>
      <HearButton parts={parts} size={56} label="Hear it again" />
    </div>
  );
}
/** On to the next frame, or done. */
export function FrameNext({ last, pulse, onClick }: { last: boolean; pulse?: boolean; onClick: () => void }) {
  return (
    <Chunk tone={last ? "green" : "blue"} onClick={onClick} className={cn("flex h-16 items-center gap-2.5 rounded-full px-9 font-display text-[22px] font-extrabold", pulse && "l-pulse")}>
      {last ? "Got it" : "Next"}
      {last ? <Check className="h-6 w-6" strokeWidth={3} aria-hidden /> : <ArrowRight className="h-6 w-6" strokeWidth={2.8} aria-hidden />}
    </Chunk>
  );
}

/** An idea told in frames: its name, a picture that fills its card, the sentence, and the way on. From one
 *  frame to the next only the picture and the words change: the card keeps its size (the picture is sized to
 *  it), the sentence has room for two lines, and Next stays under the same finger. `corner` sits in the
 *  card's top right (a play button). A kind that uses it belongs in LessonPlayer's FILL_KINDS. */
export function FrameStage({ e, title, note, text, at, of, pulse, onNext, corner, fresh = false, children }: { e: string; title: ReactNode; note?: ReactNode; text: string; at: number; of: number; pulse?: boolean; onNext: () => void; corner?: ReactNode; /** Every frame is a picture of its own (else it's one picture going on). */ fresh?: boolean; children: ReactNode }) {
  return (
    <div className="l-frames">
      <Topic e={e}>{title}</Topic>
      {note}
      <div className="l-frames__card l-paper l-mat" data-corner={corner ? "" : undefined}>
        <Grow key={fresh ? at : 0} most={1.8} least={0.55} steady={!fresh}>
          {children}
        </Grow>
        {corner && <div className="l-frames__corner">{corner}</div>}
      </div>
      <div className="l-frames__words" data-long={text.length > 112 || undefined}>
        <Caption key={`t${at}`} parts={[text]}>{text}</Caption>
      </div>
      <div className="l-frames__on">
        <FrameDots at={at} of={of} />
        <FrameNext last={at >= of - 1} pulse={pulse} onClick={onNext} />
      </div>
    </div>
  );
}

/** A sound shown inside a prompt line ("starts with  m"). */
export function SoundChip({ text }: { text: string }) {
  return <span className="l-sound font-reading">{text.replace("_", "–")}</span>;
}

/** Choice state for "tap the right one" activities: the found answer, misses, which tile to shake.
 *  After a miss, the right answer comes with its "why" (that's when it teaches the most). */
export function useChoice(answer: string, fx: LessonFx, onDone: (mistakes: number) => void, opts?: { extra?: Part[]; reprompt?: Part[]; doneDelay?: number; why?: string; whyParts?: Part[] }) {
  const [found, setFound] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [shake, setShake] = useState<{ id: string; n: number } | null>(null);
  const [wrongIds, setWrongIds] = useState<string[]>([]);
  const later = useLater();
  const choose = (id: string, el: Element | null) => {
    if (found) return;
    // Tapping an answer that already turned out wrong just wiggles it — it isn't another guess.
    if (wrongIds.includes(id)) {
      setShake((s) => ({ id, n: (s?.n ?? 0) + 1 }));
      sfx("soft-fail");
      return;
    }
    if (id === answer) {
      setFound(id);
      fx.right(el, opts?.extra);
      if (misses > 0 && opts?.why) {
        const why = opts.why;
        later(() => void fx.explain(why, opts.whyParts).then(() => onDone(misses)), 1100);
      } else later(() => onDone(misses), opts?.doneDelay ?? 1250);
    } else {
      setMisses((m) => m + 1);
      setWrongIds((w) => (w.includes(id) ? w : [...w, id]));
      setShake((s) => ({ id, n: (s?.n ?? 0) + 1 }));
      fx.wrong(el, opts?.reprompt);
    }
  };
  return { found, misses, shake, wrongIds, choose, hint: misses >= 2 && !found };
}

export type TileState = "idle" | "right" | "wrong" | "tried" | "hint" | "dim";

/** A big answer tile. */
export function ChoiceTile({
  state,
  shakeKey,
  onPick,
  children,
  className,
  style,
  tone = "white",
  label,
}: {
  state: TileState;
  shakeKey?: number;
  onPick: (el: HTMLElement) => void;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  tone?: Tone;
  label?: string;
}) {
  // An answer that's out of play sits back as quiet glass (see "SITS BACK" in globals.css).
  const out = state === "dim" || state === "wrong" || state === "tried";
  const t: Tone = state === "right" ? "green" : out ? "glass" : tone;
  return (
    <Chunk
      tone={t}
      data-out={out || undefined}
      aria-label={label}
      disabled={state === "dim"}
      onClick={(e) => onPick(e.currentTarget)}
      className={cn(
        "l-tile relative flex items-center justify-center transition-[opacity,filter] duration-200",
        state === "right" && "l-boing",
        state === "hint" && "l-hint",
        className,
      )}
      style={style}
    >
      <span key={shakeKey} className={cn("flex h-full w-full items-center justify-center", state === "wrong" && !!shakeKey && "l-shake")}>
        {children}
      </span>
      {/* Right: a check, in green. Not that one: a small quiet mark (never red, never loud). */}
      {state === "right" && (
        <span className="l-mark l-mark--right l-pop-in" aria-hidden>
          <Check className="h-7 w-7" strokeWidth={3.4} />
        </span>
      )}
      {(state === "wrong" || state === "tried") && (
        <span className="l-mark l-mark--tried l-pop-in" aria-hidden>
          <X className="h-5 w-5" strokeWidth={3} />
        </span>
      )}
    </Chunk>
  );
}

export function tileState(id: string, c: { found: string | null; shake: { id: string; n: number } | null; hint: boolean; wrongIds: string[] }, answer: string): TileState {
  if (c.found) return id === c.found ? "right" : "dim";
  if (c.hint && id === answer) return "hint";
  if (c.shake?.id === id) return "wrong";
  if (c.wrongIds.includes(id)) return "tried";
  return "idle";
}

/** A big picture on a tile (the drawing for the content's emoji) — drawn pictures have their own
 *  margin, so they're shown a good deal bigger than the emoji font was. */
export function Picture({ emoji, size = 112 }: { emoji: string; size?: number }) {
  return <GlyphRow s={emoji} size={size * 1.32} />;
}
