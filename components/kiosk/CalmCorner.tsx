"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { BookOpen, ChevronLeft, ChevronRight, Hand, Heart, Volume2, Wind, X, type LucideIcon } from "lucide-react";
import type { KioskCalmTool } from "@/lib/kiosk/types";
import { speak, stopSpeaking } from "@/lib/kiosk/feedback";
import { BreathWords, useBreathing } from "./calm/Breathing";
import { CalmSea } from "./calm/CalmSea";
import { FeelingGrid, type Feeling } from "./calm/Feelings";
import { Ring } from "./fx/Ring";
import { StepPic } from "./StepPic";
import { Pressable } from "./Pressable";

const FEELINGS: Feeling[] = [
  { key: "happy", emoji: "😊", label: "Happy" },
  { key: "calm", emoji: "😌", label: "Calm" },
  { key: "sad", emoji: "😢", label: "Sad" },
  { key: "angry", emoji: "😠", label: "Angry" },
  { key: "worried", emoji: "😟", label: "Worried" },
  { key: "tired", emoji: "😴", label: "Tired" },
  { key: "silly", emoji: "🤪", label: "Silly" },
  { key: "excited", emoji: "🤩", label: "Excited" },
];

/** Resolve any saved feeling key — known ones get their face, ones a parent added get a
 *  thought bubble and a friendly label. */
function feelingMeta(key: string): Feeling {
  return FEELINGS.find((f) => f.key === key.toLowerCase()) ?? { key, emoji: "💭", label: key.charAt(0).toUpperCase() + key.slice(1) };
}

const TOOLS: Record<KioskCalmTool["tool_type"], { label: string; blurb: string; icon: LucideIcon; hue: string }> = {
  breathing: { label: "Breathe", icon: Wind, blurb: "Slow breaths with the sea", hue: "#7fd0e6" },
  feelings: { label: "How do I feel?", icon: Heart, blurb: "Point to a face", hue: "#f2a7b4" },
  break: { label: "A quiet minute", icon: Hand, blurb: "Just sit and watch the water", hue: "#f3cd83" },
  social_story: { label: "A story", icon: BookOpen, blurb: "Read it together", hue: "#b7b3f2" },
};

/** Calm tools — the quiet room. Everything floats on the same night sea as the breathing break. */
export function CalmCorner({
  tools,
  onCheckIn,
  onClose,
  sound = true,
  haptics = true,
  voice = true,
}: {
  tools: KioskCalmTool[];
  onCheckIn: (feeling: string) => void;
  onClose: () => void;
  sound?: boolean;
  haptics?: boolean;
  voice?: boolean;
}) {
  const [open, setOpen] = useState<KioskCalmTool | null>(null);
  const enabled = tools.filter((t) => t.enabled);

  useEffect(() => () => stopSpeaking(), []);
  const back = () => {
    stopSpeaking();
    setOpen(null);
  };

  return (
    <div className="calm calm--in z-40" data-wall="night" role="dialog" aria-modal="true" aria-label="Calm tools">
      {open?.tool_type === "breathing" ? (
        <Breathing config={open.config} sound={sound} haptics={haptics} voice={voice} onDone={back} />
      ) : open?.tool_type === "break" ? (
        <QuietMinutes config={open.config} onDone={back} />
      ) : (
        <>
          <CalmSea level={open ? 0.1 : 0} secs={4} light={0.5} lantern={!open} />
          <div className={open ? "calm-mid" : "calm-mid calm-mid--high"}>
            {!open ? (
              enabled.length === 0 ? (
                <>
                  <h2 className="calm-title tide-in">No calm tools yet</h2>
                  <p className="calm-line tide-in">A grown-up can add some in the Harbor app.</p>
                </>
              ) : (
                <>
                  <h2 className="calm-title tide-in">What would help?</h2>
                  <div className="calm-tools">
                    {enabled.map((tool, i) => {
                      const t = TOOLS[tool.tool_type];
                      return (
                        <Pressable key={tool.id} haptics={haptics} fx="navigate-in" sound={sound} onClick={() => setOpen(tool)} className="calm-tool tide-in" style={{ "--i": i + 1, "--hue": t.hue } as CSSProperties}>
                          <span className="calm-tool__icon">
                            <t.icon className="h-8 w-8" strokeWidth={2} />
                          </span>
                          <span className="min-w-0">
                            <span className="block font-display text-[23px] font-bold leading-tight">{t.label}</span>
                            <span className="mt-1 block text-[16px] font-medium leading-snug text-white/65">{t.blurb}</span>
                          </span>
                        </Pressable>
                      );
                    })}
                  </div>
                </>
              )
            ) : open.tool_type === "feelings" ? (
              <Feelings config={open.config} onPick={onCheckIn} onDone={back} />
            ) : (
              <SocialStory config={open.config} voice={voice} />
            )}
          </div>
        </>
      )}
      {open && (
        <button type="button" onClick={back} aria-label="Back to calm tools" className="calm-x calm-x--back kiosk-tap">
          <ChevronLeft className="h-6 w-6" />
        </button>
      )}
      <button type="button" onClick={onClose} aria-label="Close calm tools" className="calm-x kiosk-tap">
        <X className="h-6 w-6" />
      </button>
    </div>
  );
}

// ── Breathing ────────────────────────────────────────────────────────────────
function Breathing({ config, sound, haptics, voice, onDone }: { config: Record<string, unknown>; sound: boolean; haptics: boolean; voice: boolean; onDone: () => void }) {
  const pattern = useMemo(() => {
    const parts = String(config.pattern ?? "4-4-4")
      .split("-")
      .map((n) => Number(n));
    return { in: parts[0] > 0 ? parts[0] : 4, hold: parts[1] > 0 ? parts[1] : 0, out: parts[2] > 0 ? parts[2] : 4 };
  }, [config]);
  const rounds = Math.min(10, Math.max(1, Number(config.rounds) || 4));
  const [done, setDone] = useState(false);
  const b = useBreathing({ running: !done, pattern, breaths: rounds, sound, haptics, voice, onDone: () => setDone(true) });
  return (
    <>
      <CalmSea level={done ? 0.34 : b.level} secs={done ? 4 : b.secs} light={done ? 0.9 : b.light} dawn={done} />
      {done ? (
        <div className="calm-mid calm-mid--high">
          <h2 className="calm-title calm-title--big tide-in" style={{ ["--i" as string]: 5 }}>
            Nice breathing
          </h2>
          <p className="calm-line tide-in" style={{ ["--i" as string]: 8 }}>
            {rounds} slow {rounds === 1 ? "breath" : "breaths"}.
          </p>
          <Pressable haptics={haptics} onClick={onDone} className="calm-btn tide-in" style={{ ["--i" as string]: 11 }}>
            All done
          </Pressable>
        </div>
      ) : (
        <BreathWords phase={b.phase} n={b.n} breaths={rounds} hold={pattern.hold} />
      )}
    </>
  );
}

// ── Feelings ─────────────────────────────────────────────────────────────────
function Feelings({ config, onPick, onDone }: { config: Record<string, unknown>; onPick: (feeling: string) => void; onDone: () => void }) {
  const [picked, setPicked] = useState<Feeling | null>(null);
  // Synchronous latch — a double-tap must log exactly one check-in.
  const sent = useRef(false);
  const keys = Array.isArray(config.options) && (config.options as string[]).length ? (config.options as string[]) : FEELINGS.slice(0, 6).map((f) => f.key);

  if (picked) {
    return (
      <>
        <span className="calm-pic tide-in">
          <StepPic e={picked.emoji} />
        </span>
        <h2 className="calm-title tide-in" style={{ ["--i" as string]: 2 }}>
          It&apos;s okay to feel {picked.label.toLowerCase()}.
        </h2>
        <p className="calm-line tide-in" style={{ ["--i" as string]: 3 }}>
          Thank you for telling me.
        </p>
        <Pressable haptics onClick={onDone} className="calm-btn tide-in" style={{ ["--i" as string]: 8 }}>
          Okay
        </Pressable>
      </>
    );
  }
  return (
    <>
      <h2 className="calm-title tide-in">How do you feel right now?</h2>
      <FeelingGrid
        feelings={keys.map(feelingMeta)}
        onPick={(f) => {
          if (sent.current) return;
          sent.current = true;
          setPicked(f);
          onPick(f.key);
        }}
      />
    </>
  );
}

// ── A quiet minute ───────────────────────────────────────────────────────────
function QuietMinutes({ config, onDone }: { config: Record<string, unknown>; onDone: () => void }) {
  const total = Math.max(1, Number(config.minutes) || 5) * 60;
  const [left, setLeft] = useState(total);
  useEffect(() => {
    if (left <= 0) return;
    const id = window.setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => window.clearTimeout(id);
  }, [left]);
  const over = left <= 0;
  const mins = Math.ceil(left / 60);
  return (
    <>
      {/* The tide goes out as the minutes pass; the sun comes up when they're over. */}
      <CalmSea level={over ? 0.34 : (left / total) * 0.6} secs={over ? 4 : 2} light={over ? 0.9 : 0.6} dawn={over} />
      <div className="calm-mid calm-mid--high">
        {over ? (
          <>
            <h2 className="calm-title calm-title--big tide-in">Feeling better?</h2>
            <Pressable haptics onClick={onDone} className="calm-btn tide-in" style={{ ["--i" as string]: 4 }}>
              Yes
            </Pressable>
          </>
        ) : (
          <>
            <Ring value={left / total} size={128} stroke={8} color="rgba(255,226,170,.9)" track="rgba(255,255,255,.14)" className="tide-in">
              <span className="font-display text-[34px] font-bold tabular-nums leading-none">{left >= 60 ? mins : left}</span>
              <span className="absolute bottom-[25px] text-[13px] font-semibold text-white/60">{left >= 60 ? "min" : "sec"}</span>
            </Ring>
            <h2 className="calm-title tide-in" style={{ ["--i" as string]: 1 }}>
              Take your time
            </h2>
            <p className="calm-line tide-in max-w-[24em] text-balance" style={{ ["--i" as string]: 2 }}>
              Get comfy and watch the water. You can stay as long as you need.
            </p>
          </>
        )}
      </div>
    </>
  );
}

// ── A story ──────────────────────────────────────────────────────────────────
function SocialStory({ config, voice }: { config: Record<string, unknown>; voice: boolean }) {
  const pages = Array.isArray(config.pages) ? (config.pages as string[]) : [];
  const [p, setP] = useState(0);
  if (!pages.length) return <p className="calm-line">This story has no pages yet.</p>;
  const turn = (d: number) => {
    stopSpeaking();
    setP((x) => Math.max(0, Math.min(pages.length - 1, x + d)));
  };
  return (
    <div className="flex w-full max-w-[760px] flex-col items-center">
      <p className="calm-line tide-in">{String(config.title ?? "A story")}</p>
      <div className="calm-page tide-in" style={{ ["--i" as string]: 1 }}>
        <p key={p} className="tide-fade text-balance font-display text-[clamp(24px,3.1vw,36px)] font-bold leading-snug">
          {pages[p]}
        </p>
      </div>
      <div className="mt-7 flex items-center gap-4">
        <button type="button" onClick={() => turn(-1)} disabled={p === 0} aria-label="Back a page" className="calm-btn calm-btn--quiet calm-btn--round kiosk-tap disabled:opacity-30">
          <ChevronLeft className="h-7 w-7" />
        </button>
        {voice && (
          <button type="button" onClick={() => speak(pages[p])} aria-label="Read this page to me" className="calm-btn calm-btn--quiet calm-btn--round kiosk-tap">
            <Volume2 className="h-6 w-6" />
          </button>
        )}
        <span className="flex min-w-[96px] items-center justify-center gap-2" role="img" aria-label={`Page ${p + 1} of ${pages.length}`}>
          {pages.map((_, i) => (
            <span key={i} className="h-2.5 rounded-full bg-white transition-all duration-500 ease-[var(--ease-tide)]" style={{ width: i === p ? 24 : 10, opacity: i === p ? 1 : 0.35 }} />
          ))}
        </span>
        <button type="button" onClick={() => turn(1)} disabled={p === pages.length - 1} aria-label="Next page" className="calm-btn calm-btn--round kiosk-tap disabled:opacity-30">
          <ChevronRight className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}
