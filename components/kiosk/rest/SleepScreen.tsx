"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Moon, Waves } from "lucide-react";
import { startSoundMachine } from "@/lib/kiosk/feedback";
import { formatClock } from "@/lib/kiosk/calendar";
import { formatInTz, minutesIntoDayInTz } from "@/lib/tz";
import { Lighthouse } from "./Lighthouse";

/** The last of the night is a slow sunrise this long. */
const DAWN_MIN = 40;

/** THE WALL ASLEEP — nearly dark: a dim clock that wanders a little, the lighthouse keeping its
 *  light on, and (for a kid who's up too early) when morning is. Then a slow dawn. */
export function SleepScreen({ now, tz, wakesAt, onWake }: { now: number; tz: string; wakesAt: string | null; onWake: () => void }) {
  const [sound, setSound] = useState(false);
  const stop = useRef<null | (() => void)>(null);
  useEffect(() => () => stop.current?.(), []);
  const toggle = () => {
    stop.current?.();
    stop.current = sound ? null : startSoundMachine();
    setSound(!sound && !!stop.current);
  };

  let dawn = 0;
  if (wakesAt) {
    const [h, m] = wakesAt.split(":").map(Number);
    const left = (h * 60 + (m || 0) - minutesIntoDayInTz(now, tz) + 1440) % 1440;
    if (left <= DAWN_MIN) dawn = 1 - left / DAWN_MIN;
  }
  const morning = wakesAt ? formatClock(wakesAt).replace(/ [AP]M$/, "") : null;

  return (
    <div className="rest__in asleep" style={{ "--dawn": dawn.toFixed(3) } as CSSProperties}>
      <button type="button" className="rest__wake" onClick={onWake} aria-label="Wake Harbor" />
      <span className="asleep__stars" />
      <span className="asleep__dawn" />
      <div className="asleep__isle">
        <Lighthouse dark={1} lamp={1} beam={false} />
      </div>
      <div className="asleep__words">
        <p className="asleep__clock">{formatInTz(now, tz, { hour: "numeric", minute: "2-digit" }).replace(/\s?[AP]M$/i, "")}</p>
        <p className="asleep__line">{dawn > 0 ? "Almost morning" : wakesAt ? "Good night" : "Resting"}</p>
        {morning && <p className="asleep__morning">{dawn > 0 ? `Time to get up at ${morning}` : `Morning is at ${morning}`}</p>}
      </div>
      <div className="asleep__foot">
        {/* (data-stay-resting: touching this doesn't wake the wall.) */}
        <button type="button" className="asleep__sound pressable" onClick={toggle} data-on={sound || undefined} data-stay-resting>
          {sound ? <Waves /> : <Moon />}
          {sound ? "Ocean sounds on" : "Ocean sounds"}
        </button>
      </div>
    </div>
  );
}
