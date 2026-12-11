"use client";

import { useEffect, useState } from "react";

/** Keeps the last thing shown for `ms` after it's gone, so it can fade away (and so the tap that
 *  ended it lands on it, not on whatever is underneath). */
export function useLinger<T extends string>(value: T | null, ms: number): { shown: T | null; leaving: boolean } {
  const [shown, setShown] = useState(value);
  if (value !== null && value !== shown) setShown(value);
  const leaving = value === null && shown !== null;
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setShown(null), ms);
    return () => window.clearTimeout(t);
  }, [leaving, ms]);
  return { shown, leaving };
}
