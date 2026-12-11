"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Checks that can be taken back: a tap shows right away and is saved a few seconds later, so a
 *  wrong one costs nothing. Leaving the screen (or the wall going to the background) saves it. */
export function useSoftChecks<T>(save: (key: string, item: T) => void, ms = 5000) {
  const [pending, setPending] = useState<ReadonlySet<string>>(() => new Set());
  const book = useRef(new Map<string, { item: T; t: number }>());
  const saver = useRef(save);
  useEffect(() => {
    saver.current = save;
  });

  const drop = useCallback((key: string) => {
    const e = book.current.get(key);
    if (!e) return null;
    window.clearTimeout(e.t);
    book.current.delete(key);
    setPending((p) => {
      const next = new Set(p);
      next.delete(key);
      return next;
    });
    return e;
  }, []);
  const check = useCallback(
    (key: string, item: T) => {
      if (book.current.has(key)) return;
      const t = window.setTimeout(() => {
        const e = drop(key);
        if (e) saver.current(key, e.item);
      }, ms);
      book.current.set(key, { item, t });
      setPending((p) => new Set(p).add(key));
    },
    [drop, ms],
  );
  const undo = useCallback((key: string) => void drop(key), [drop]);

  useEffect(() => {
    const b = book.current;
    const all = () => {
      for (const [key, e] of [...b]) {
        window.clearTimeout(e.t);
        b.delete(key);
        saver.current(key, e.item);
      }
    };
    const hide = () => {
      if (document.visibilityState !== "hidden") return;
      all();
      setPending(new Set());
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      all();
    };
  }, []);

  return { pending, check, undo };
}
