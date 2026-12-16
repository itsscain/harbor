"use client";

import { Play } from "lucide-react";
import { Chunk } from "../../kit";
import { Glyph } from "../../art/Glyph";
import { sfx } from "@/lib/learn/sfx";
import { isDrum, isInst } from "@/lib/learn/mus/catalog";
import { NOTE_ORDER, powerName } from "@/lib/learn/mus/powers";
import { playDrum, playNote, playScore } from "@/lib/learn/mus/synth";
import { groove, type Groove } from "@/lib/learn/mus/score";
import { scale as scaleOf, type ScaleKind } from "@/lib/learn/mus/theory";
import { InstrumentPic } from "../kit/kit";

// "New in your Studio" — the finish-screen card when a music level unlocks something: a new drum,
// note, instrument, scale, groove or tool. Tap it to hear it. Learning grows the Studio.

/** Play a taste of an unlock. */
export function tasteOf(key: string) {
  const [kind, id] = key.split(":");
  if (kind === "drum" && isDrum(id)) return playDrum(id, 1);
  if (kind === "inst" && isInst(id)) {
    [60, 64, 67, 72].forEach((p, i) => window.setTimeout(() => playNote(id, p, 0.5, 0.85), i * 180));
    return;
  }
  if (kind === "note") {
    const n = NOTE_ORDER.find((x) => x.syl === id);
    if (n) playNote("bells", 60 + n.semis, 1, 0.9);
    return;
  }
  if (kind === "scale") {
    try {
      scaleOf(60, id as ScaleKind).forEach((p, i) => window.setTimeout(() => playNote("piano", p, 0.35, 0.8), i * 150));
    } catch {
      /* unknown scale: nothing to play */
    }
    return;
  }
  if (kind === "groove") {
    try {
      playScore(groove(id as Groove, 2, 100));
    } catch {
      /* unknown groove */
    }
    return;
  }
  sfx("sticker");
}

function iconFor(key: string) {
  const [kind, id] = key.split(":");
  if ((kind === "drum" && isDrum(id)) || (kind === "inst" && isInst(id))) return <InstrumentPic id={id} size={38} />;
  if (kind === "note") return <span className="flex h-[34px] min-w-[34px] items-center justify-center rounded-full bg-[var(--l-pink)] px-2 font-display text-[16px] font-extrabold text-[#3a0a24]">{id}</span>;
  if (kind === "groove") return <InstrumentPic id="drumkit" size={38} />;
  if (kind === "tool" && id === "chords") return <InstrumentPic id="piano" size={38} />;
  if (kind === "tool" && id === "lyrics") return <Glyph e="🎤" size={34} />;
  return <InstrumentPic id="mixer" size={38} />;
}

/** A row of the finish screen's list (LessonDone `Prizes`). */
export function UnlockCard({ keys, delay = 0, onStudio }: { keys: string[]; delay?: number; onStudio?: () => void }) {
  return (
    <div className="l-prize l-panel l-rise !flex-col !items-stretch !gap-2.5" data-wide style={{ animationDelay: `${delay}ms` }}>
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="l-kicker">New in your Studio</span>
        {onStudio && (
          <Chunk tone="violet" onClick={() => (sfx("pick"), onStudio())} className="flex h-11 items-center rounded-full px-5 font-display text-[16px] font-bold">
            Open the Studio
          </Chunk>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {keys.map((k) => (
          <button key={k} type="button" onClick={() => tasteOf(k)} className="l-chunk l-paper flex min-h-12 items-center gap-2 rounded-full py-1 pl-2 pr-3.5" aria-label={`Hear ${powerName(k)}`}>
            {iconFor(k)}
            <span className="font-display text-[17px] font-bold leading-tight">{powerName(k)}</span>
            <Play className="h-[18px] w-[18px] text-[var(--l-pink-ink)]" fill="currentColor" strokeWidth={0} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}
