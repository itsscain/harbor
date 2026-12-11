"use client";

import type { CSSProperties } from "react";
import { StepPic } from "../StepPic";

export type Feeling = { key: string; emoji: string; label: string };

/** Big friendly faces to point at when there aren't words yet. */
export function FeelingGrid({ feelings, onPick }: { feelings: Feeling[]; onPick: (f: Feeling) => void }) {
  return (
    <div className="calm-faces" data-many={feelings.length > 6 || undefined}>
      {feelings.map((f, i) => (
        <button key={f.key} type="button" onClick={() => onPick(f)} className="calm-face kiosk-tap tide-in" style={{ "--i": i + 2 } as CSSProperties}>
          <StepPic e={f.emoji} className="calm-face__pic" />
          <span>{f.label}</span>
        </button>
      ))}
    </div>
  );
}
