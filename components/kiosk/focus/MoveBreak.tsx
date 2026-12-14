"use client";

import { useEffect, useState } from "react";
import { Footprints } from "lucide-react";
import { KidScreen, useLeave } from "../child/KidScreen";
import { Ring } from "../fx/Ring";
import { DrawCheck } from "../fx/DrawCheck";
import { Pressable } from "../Pressable";
import { solidFill } from "../step/StepStage";
import { play, speak, speakAfter } from "@/lib/kiosk/feedback";
import { memberInk } from "@/lib/kiosk/colors";
import { FOCUS_MOVED } from "@/lib/kiosk/coach";
import { pickMove, type Move } from "@/lib/kiosk/focus";
import { holdClock, lastMove, noteMove } from "@/lib/kiosk/focusClock";

/** ADHD support: a move break. A body that needs to move gets to, on purpose and for a count,
 *  and then the wall brings them straight back: the step they were on is named again, aloud.
 *  One move, counted along with them (a different one each time; slow ones in the evening).
 *  Their step's bell holds off while they're here. */
export function MoveBreak({
  childId,
  tone,
  sound,
  readAloud,
  calmOnly,
  back,
  backSay,
  onClose,
}: {
  childId: string;
  tone: string;
  sound: boolean;
  readAloud: boolean;
  /** Evening, or the house is winding down: only the slow ones. */
  calmOnly: boolean;
  /** The step they go back to, on screen and said aloud. */
  back: string | null;
  backSay: string | null;
  onClose: () => void;
}) {
  const [move] = useState<Move>(() => {
    const l = lastMove(childId);
    return pickMove(l.id, calmOnly, l.n);
  });
  return (
    <KidScreen title="Move break" tone={tone} onClose={onClose}>
      <Count childId={childId} move={move} tone={tone} sound={sound} readAloud={readAloud} back={back} backSay={backSay} />
    </KidScreen>
  );
}

function Count({ childId, move, tone, sound, readAloud, back, backSay }: { childId: string; move: Move; tone: string; sound: boolean; readAloud: boolean; back: string | null; backSay: string | null }) {
  const leave = useLeave();
  const [n, setN] = useState(0);
  const [size] = useState(() => (typeof window !== "undefined" && window.innerHeight < 760 ? 200 : 260));
  const done = n >= move.reps;

  useEffect(() => {
    const now = Date.now();
    noteMove(childId, move.id, now);
    holdClock(childId, Math.round((move.reps * move.beat + 10) * 1000), now);
    if (readAloud) speak(move.say);
    let beat = 0;
    // (The count starts once the move has been said.)
    const lead = window.setTimeout(() => {
      beat = window.setInterval(() => setN((v) => Math.min(move.reps, v + 1)), move.beat * 1000);
    }, 2600);
    return () => {
      window.clearTimeout(lead);
      window.clearInterval(beat);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (n === 0) return;
    if (n < move.reps) {
      play("select", sound, 0.7);
      return;
    }
    play("step", sound, 1, 1);
    if (readAloud) {
      speak(FOCUS_MOVED);
      // (The step they go back to, once that line has finished.)
      if (backSay) speakAfter(backSay, true, 350);
    }
    const out = window.setTimeout(leave, 6400);
    return () => window.clearTimeout(out);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);

  return (
    <div className="flex w-full max-w-xl flex-col items-center text-center">
      <Ring value={done ? 1 : n / move.reps} size={size} stroke={13} color={tone} track="rgba(255,255,255,.1)">
        {done ? (
          <span style={{ color: memberInk(tone, 60) }}>
            <DrawCheck className="h-[104px] w-[104px]" strokeWidth={2.6} />
          </span>
        ) : n === 0 ? (
          <Footprints className="h-[34%] w-[34%]" strokeWidth={1.7} style={{ color: memberInk(tone, 60) }} aria-hidden />
        ) : (
          <span key={n} className="tide-fade font-display font-extrabold tabular-nums leading-none text-ktext" style={{ fontSize: Math.round(size * 0.44) }}>
            {n}
          </span>
        )}
      </Ring>
      <h3 key={done ? "done" : "move"} className="tide-in mt-7 text-balance font-display text-[34px] font-extrabold leading-tight tracking-tight text-ktext">
        {done ? "Nice moving" : move.name}
      </h3>
      <p className="mt-2 min-h-[28px] text-balance text-[20px] font-medium text-kmute" role="status">
        {done ? (back ? `Back to: ${back}` : "All set.") : n === 0 ? "Get ready" : move.reps - n === 0 ? "" : `${move.reps - n} to go`}
      </p>
      <div className="mt-6 flex items-center gap-2.5" aria-hidden>
        {Array.from({ length: move.reps }).map((_, i) => (
          <span key={i} className="h-3 w-3 rounded-full transition-[background-color,transform] duration-500" style={{ background: i < n ? tone : "rgba(255,255,255,.14)", transform: i < n ? "scale(1.12)" : "none" }} />
        ))}
      </div>
      {done && (
        <Pressable haptics onClick={leave} className="tide-in mt-8 flex min-h-[72px] w-full max-w-sm items-center justify-center rounded-[22px] px-6 font-display text-[23px] font-extrabold" style={solidFill(tone)}>
          Back to my step
        </Pressable>
      )}
    </div>
  );
}
