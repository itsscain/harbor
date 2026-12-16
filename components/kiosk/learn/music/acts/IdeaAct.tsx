"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { say } from "@/lib/learn/audio";
import { sfx } from "@/lib/learn/sfx";
import type { ActProps } from "../../acts/common";
import { FrameStage } from "../../acts/common";
import { WithGlyphs } from "../../art/Glyph";
import { usePlayer } from "../kit/player";
import { Bells, DrumPad, Keyboard, PlayButton, SoundOffNote } from "../kit/kit";
import { MusicVisual, soundingPitches } from "../kit/visual";
import { useWhenQuiet } from "./MelodyAct";

// A music idea, taught with sound: each frame is one sentence (spoken for kids who can't read yet)
// and a picture of the idea that PLAYS — the notes glow on the staff as they sound, the beat hearts
// pulse, the keys light up. Some frames put a drum, bells or a piano right there to try it. Hearing
// the idea happen is what makes the names and symbols mean something.

/** A keyboard that fits a frame's notes: from the C at or below the lowest to the B/C above the highest
 *  (at least an octave and a half, at most three octaves). */
const keyLo = (pads?: number[]) => (pads?.length ? Math.floor(Math.min(...pads) / 12) * 12 : 60);
const keyHi = (pads?: number[]) => {
  const lo = keyLo(pads);
  const top = pads?.length ? Math.max(...pads) : 76;
  return Math.min(lo + 36, Math.max(lo + 16, Math.ceil((top + 1) / 12) * 12));
};

export function IdeaAct({ act, fx, onDone }: ActProps<"idea">) {
  const [frame, setFrame] = useState(0);
  const [heard, setHeard] = useState(false);
  const f = act.frames[frame];
  const last = act.frames.length - 1;
  const player = usePlayer();
  const voiced = fx.voice !== "keys";
  const whenQuiet = useWhenQuiet();

  useEffect(() => {
    let live = true;
    fx.setPrompt([f.text]);
    const go = () => {
      if (!live) return;
      if (f.sound) player.play(f.sound, { onEnd: () => live && setHeard(true) });
      else setHeard(true);
    };
    const t = window.setTimeout(() => {
      if (voiced) void say(f.text).then(() => whenQuiet(go, 150));
      else go();
    }, frame === 0 ? 450 : 250);
    return () => {
      live = false;
      window.clearTimeout(t);
      player.stop();
    };
    // Each frame speaks its sentence, then plays its sound, once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame]);

  const next = () => {
    sfx("tap");
    player.stop();
    if (frame < last) {
      setHeard(false);
      setFrame(frame + 1);
    } else {
      sfx("star");
      onDone(0);
    }
  };
  const pads = f.pads?.length ? f.pads : [60, 62, 64, 67, 69];
  // Where the picture IS the thing to play (bells with bells, keys with keys, a drum), there's one of it, and the
  // notes being heard light up on the very bells a child taps.
  const twin = (f.pad === "bells" && f.show?.show === "bells") || (f.pad === "keys" && f.show?.show === "keyboard") || (f.pad === "drum" && f.show?.show === "pics" && f.show.emoji === "🥁");
  const show = twin ? undefined : f.show;
  const sounding = twin ? soundingPitches(player.score, player.beat) : [];
  const keys = f.show?.show === "keyboard" ? f.show : null;
  // (A ladder is tall: what there is to play stands beside it, not under it.)
  const beside = show?.show === "ladder" && !!f.pad;
  return (
    <FrameStage
      e="🎵"
      title={<WithGlyphs text={act.title} />}
      note={<SoundOffNote />}
      text={f.text}
      at={frame}
      of={last + 1}
      pulse={heard}
      onNext={next}
      fresh
      corner={f.sound && <PlayButton size={68} playing={player.playing} onClick={() => (player.playing ? player.stop() : player.play(f.sound!, { onEnd: () => setHeard(true) }))} />}
    >
      <div className={cn("l-scene-in flex max-w-[960px] items-center", beside ? "gap-10" : "flex-col gap-5")}>
        {show && <MusicVisual m={show} beat={player.beat} score={player.score} size={f.pad ? "md" : "lg"} />}
        {f.pad === "drum" && <DrumPad size={show ? 170 : 230} drum="snare" />}
        {f.pad === "bells" && (
          <div style={{ width: Math.min(640, pads.length * 112) }}>
            <Bells pitches={pads} tonic={60} lit={sounding} height={show && !beside ? 170 : 230} />
          </div>
        )}
        {f.pad === "keys" && (
          <div className="w-[720px]">
            <Keyboard lo={keys?.lo ?? keyLo(f.pads)} hi={keys?.hi ?? keyHi(f.pads)} lit={[...(keys?.lit ?? f.pads ?? []), ...sounding]} held={sounding} labels={keys?.labels && keys.labels !== "none" ? keys.labels : "letters"} tonic={keys?.tonic} marks={keys?.marks} height={show ? 150 : 210} />
          </div>
        )}
      </div>
    </FrameStage>
  );
}
