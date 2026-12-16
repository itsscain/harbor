"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import { inkOn } from "@/lib/kiosk/colors";
import { ShowMore } from "./LearnReport";
import { hasChords, songColor, songScoreOf, type StudioSong } from "@/lib/learn/mus/song";
import { playScore, type Playback } from "@/lib/learn/mus/synth";
import { setSfx } from "@/lib/learn/sfx";
import { resumeAudioCtx } from "@/lib/kiosk/audioctx";

// The songs a child made in the wall's Music Studio, playable right here on a parent's phone —
// the same synth the wall uses, so it sounds exactly like what they heard when they made it.

export function KidSongs({ kidName, songs, tz }: { kidName: string; songs: StudioSong[]; tz: string }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const pb = useRef<Playback | null>(null);
  useEffect(() => () => pb.current?.stop(), []);
  const toggle = (s: StudioSong) => {
    if (playing === s.id) {
      pb.current?.stop();
      pb.current = null;
      setPlaying(null);
      return;
    }
    pb.current?.stop();
    resumeAudioCtx();
    setSfx(true, 1);
    pb.current = playScore(songScoreOf(s), { onEnd: () => setPlaying((p) => (p === s.id ? null : p)) });
    setPlaying(s.id);
  };
  if (!songs.length)
    return (
      <p className="rounded-2xl border border-line bg-surface p-4 text-sm leading-snug text-fg-muted">
        When {kidName} makes a song in the Studio on the wall, it shows up here, and you can play it from your phone.
      </p>
    );
  const shown = all ? songs : songs.slice(0, 4);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <ul className="divide-y divide-line">
        {shown.map((s) => {
          const on = playing === s.id;
          const parts = [s.beat.grid.some((g) => g.includes("x")) && "beat", s.melody.notes.some((n) => typeof n === "number") && "tune", hasChords(s) && "chords", s.lyrics.length > 0 && "words"].filter(Boolean).join(", ");
          const color = songColor(s.id);
          const day = s.at ? new Date(s.at).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: tz }) : null;
          return (
            <li key={s.id}>
              <button type="button" onClick={() => toggle(s)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-surface-2/50" aria-label={on ? `Stop ${s.title}` : `Play ${s.title}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: color, color: inkOn(color) }} aria-hidden>
                  {on ? <Square className="h-4 w-4" fill="currentColor" strokeWidth={0} /> : <Play className="ml-0.5 h-5 w-5" fill="currentColor" strokeWidth={0} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[15px] font-semibold leading-snug text-fg">{s.title}</span>
                  <span className="block truncate text-[13px] text-fg-muted">{[on ? "Playing" : day, parts].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {songs.length > 4 && <ShowMore open={all} n={songs.length} what="songs" onToggle={() => setAll((v) => !v)} />}
    </div>
  );
}
