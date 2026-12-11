"use client";

import { useCallback, useEffect, useState } from "react";
import { X, Mic, Loader2 } from "lucide-react";
import { haptic, HAPTIC, speak, stopSpeaking, play } from "@/lib/kiosk/feedback";
import { useTapToTalk } from "@/lib/kiosk/useTapToTalk";
import { BreathWords, CALM_PATTERN, useBreathing } from "./calm/Breathing";
import { CalmSea } from "./calm/CalmSea";
import { FeelingGrid, type Feeling } from "./calm/Feelings";
import { StepPic } from "./StepPic";
import { Pressable } from "./Pressable";

/** Anchor — "I need a break" (HARBOR_V2 §9.1.1). The wall recedes into a quiet night sea; a kid
 *  breathes along with the tide, can name a feeling, tries one small thing that helps, and comes
 *  back to a sunrise. One tap away on every kid's screen and from an active corner.
 *  Co-regulation, never punishment — every word is warm and in the present tense. */

const BREATHS = 5;

const STRATEGIES = [
  { emoji: "🤲", text: "Squeeze your hands tight… then let them go soft." },
  { emoji: "👀", text: "Name three things you can see right now." },
  { emoji: "🐢", text: "Push your feet into the floor, slow and steady." },
  { emoji: "💧", text: "Take a slow sip of water." },
  { emoji: "🍲", text: "Blow out like you're cooling warm soup." },
];

const FEELINGS: (Feeling & { big: boolean })[] = [
  { key: "Mad", emoji: "😡", label: "Mad", big: true },
  { key: "Sad", emoji: "😢", label: "Sad", big: false },
  { key: "Scared", emoji: "😟", label: "Scared", big: true },
  { key: "Too much", emoji: "😖", label: "Too much", big: true },
  { key: "Tired", emoji: "😴", label: "Tired", big: false },
  { key: "Okay", emoji: "🙂", label: "Okay", big: false },
];

export function Anchor({
  childName,
  accent,
  haptics,
  readAloud,
  reducedMotion,
  sound = true,
  onClose,
  onFeeling,
  onSoften,
  deviceSecret,
  childId,
  voiceChat = false,
}: {
  childName: string;
  accent: string;
  haptics: boolean;
  readAloud: boolean;
  reducedMotion: boolean;
  sound?: boolean;
  onClose: () => void;
  onFeeling?: (feeling: string) => void;
  /** Called when the child is still dysregulated at re-entry → auto-soften the day. */
  onSoften?: () => void;
  /** AI-led co-regulation (Voice §3.2): when voiceChat is on, the child can talk and Harbor
   *  leads adaptive, bounded co-regulation (distress → escalates to the parent). */
  deviceSecret?: string;
  childId?: string;
  voiceChat?: boolean;
}) {
  const [stage, setStage] = useState<"breathe" | "feelings" | "strategy" | "done">("breathe");
  const [strategy] = useState(() => STRATEGIES[Math.floor(Math.random() * STRATEGIES.length)]);
  const name = childName.split(/\s+/)[0];

  // AI-led co-regulation (Voice §3.2) — the child can talk; Harbor leads bounded, adaptive
  // co-regulation through /api/ai/voice (anchor mode), and distress escalates to the parent.
  const aiOn = voiceChat && !!deviceSecret && !!childId;
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSaid, setAiSaid] = useState<string | null>(null);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiDistress, setAiDistress] = useState(false);

  const runAnchorVoice = useCallback(
    async (text: string) => {
      if (!deviceSecret || !childId) return;
      setAiBusy(true);
      setAiSaid(text);
      setAiReply(null);
      try {
        const res = await fetch("/api/ai/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ device_secret: deviceSecret, child_id: childId, text, anchor: true }),
        });
        const data = (await res.json().catch(() => ({}))) as { speech?: string; distress?: boolean; disabled?: boolean };
        const reply = data.speech || (data.disabled ? "" : "I'm right here with you.");
        if (reply) {
          setAiReply(reply);
          stopSpeaking(); // don't talk over a breathing cue
          speak(reply);
        }
        if (data.distress) {
          setAiDistress(true);
          onSoften?.(); // a hard moment → soften the rest of the day too
        }
      } catch {
        const fb = "Let's just breathe together.";
        setAiReply(fb);
        stopSpeaking();
        speak(fb);
      } finally {
        setAiBusy(false);
      }
    },
    [deviceSecret, childId, onSoften],
  );
  const talk = useTapToTalk(runAnchorVoice);

  const breathing = useBreathing({
    running: stage === "breathe",
    breaths: BREATHS,
    sound,
    haptics,
    voice: readAloud,
    onDone: () => setStage("feelings"),
  });

  useEffect(() => () => stopSpeaking(), []);

  function pick(f: Feeling) {
    haptic(HAPTIC.select, haptics);
    play("select", sound);
    onFeeling?.(f.label);
    if (FEELINGS.find((x) => x.key === f.key)?.big) onSoften?.();
    setStage("strategy");
    if (readAloud) speak("I'm right here with you", true);
  }
  function finish() {
    setStage("done");
    haptic(HAPTIC.arrive, haptics);
    play("arrive", sound);
    if (readAloud) speak("Welcome back", true);
  }

  const breathe = stage === "breathe";
  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      className="calm calm--in z-[80]"
      data-wall="night"
      role="dialog"
      aria-modal="true"
      aria-label="A calm break"
      style={{ ["--tone" as string]: accent }}
    >
      <CalmSea
        level={breathe ? breathing.level : stage === "done" ? 0.34 : 0.1}
        secs={breathe ? breathing.secs : 4}
        light={breathe ? breathing.light : stage === "done" ? 0.9 : 0.4}
        lantern={breathe || stage === "done"}
        dawn={stage === "done"}
        still={reducedMotion}
      />
      <button type="button" onClick={onClose} aria-label="Close" className="calm-x kiosk-tap">
        <X className="h-6 w-6" />
      </button>

      {breathe && (
        <>
          <BreathWords phase={breathing.phase} n={breathing.n} breaths={BREATHS} hold={CALM_PATTERN.hold} />
          <div className="calm-foot">
            {aiOn && talk.supported && (
              <>
                {(talk.interim || aiSaid || aiReply) && (
                  <div className="max-w-md rounded-2xl bg-white/10 px-4 py-2.5 text-center">
                    {(talk.interim || aiSaid) && <p className="text-sm text-white/55">{talk.interim || aiSaid}</p>}
                    {aiReply && <p className={"mt-0.5 text-base " + (aiDistress ? "text-kwarn" : "text-white/90")}>{aiReply}</p>}
                  </div>
                )}
                <button type="button" onClick={() => talk.start()} disabled={talk.listening || aiBusy} aria-label="Talk to Harbor" className="calm-btn calm-btn--quiet kiosk-tap disabled:opacity-70">
                  {aiBusy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mic className="h-5 w-5" />}
                  {talk.listening ? "Listening…" : aiBusy ? "…" : "Talk to me"}
                </button>
              </>
            )}
            <button type="button" onClick={() => setStage("feelings")} className="calm-btn calm-btn--quiet kiosk-tap">
              I&apos;m ready
            </button>
          </div>
        </>
      )}

      {stage === "feelings" && (
        <div className="calm-mid">
          <h2 className="calm-title tide-in">How are you feeling, {name}?</h2>
          <p className="calm-line tide-in" style={{ ["--i" as string]: 1 }}>
            Any way is okay.
          </p>
          <FeelingGrid feelings={FEELINGS} onPick={pick} />
          <button type="button" onClick={finish} className="calm-btn calm-btn--quiet kiosk-tap tide-in" style={{ ["--i" as string]: 9 }}>
            I just wanted to breathe
          </button>
        </div>
      )}

      {stage === "strategy" && (
        <div className="calm-mid">
          <p className="calm-line tide-in">One thing that can help</p>
          <span className="calm-pic tide-in" style={{ ["--i" as string]: 1 }}>
            <StepPic e={strategy.emoji} />
          </span>
          <h2 className="calm-title tide-in max-w-[18em] text-balance" style={{ ["--i" as string]: 2 }}>
            {strategy.text}
          </h2>
          <Pressable haptics={haptics} onClick={finish} className="calm-btn tide-in" style={{ ["--i" as string]: 8 }}>
            I did it
          </Pressable>
        </div>
      )}

      {stage === "done" && (
        <div className="calm-mid calm-mid--high">
          <h2 className="calm-title calm-title--big tide-in" style={{ ["--i" as string]: 6 }}>
            Welcome back, {name}
          </h2>
          <p className="calm-line tide-in" style={{ ["--i" as string]: 9 }}>
            A fresh start.
          </p>
          <Pressable haptics={haptics} onClick={onClose} className="calm-btn tide-in" style={{ ["--i" as string]: 12 }}>
            I&apos;m ready
          </Pressable>
        </div>
      )}
    </div>
  );
}
