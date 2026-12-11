"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/** Show something over the whole wall from anywhere inside it (a PIN pad, a sheet): it lands on
 *  the wall's root, so a card's own clipping, sizing or animation can't trap it. */
export function WallPortal({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.querySelector(".kiosk-root") ?? document.body);
}
