"use client";

import { useEffect, useState } from "react";

/** A ticking "now" for clocks and now/next markers. Ticks on the minute boundary (plus a
 *  periodic `everyMs` refresh) so the wall's clock never lags a minute behind. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let t: number | undefined;
    const tick = () => {
      setNow(Date.now());
      const msToMinute = 60_000 - (Date.now() % 60_000) + 50;
      t = window.setTimeout(tick, Math.min(everyMs, msToMinute));
    };
    t = window.setTimeout(tick, Math.min(everyMs, 60_000 - (Date.now() % 60_000) + 50));
    return () => window.clearTimeout(t);
  }, [everyMs]);
  return now;
}
