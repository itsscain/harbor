// The seven colors that MEAN something in Harbor, the way a classroom chart's do. One list, so a
// yellow slip, a yellow day at school and a yellow part of the day are the same yellow on the
// wall and on the phone. (Who someone is stays their own color: lib/kiosk/colors.ts.)
//
// The stylesheet has the same values as --sig-* (app/globals.css); scripts/check-behavior.mjs
// holds the two together.

export const SIGNAL = {
  pink: "#f178b6",
  purple: "#a78bfa",
  blue: "#4aa8f0",
  green: "#5fcb8e",
  yellow: "#f2c94c",
  orange: "#f2994a",
  red: "#eb5757",
} as const;
export type SignalKey = keyof typeof SIGNAL;
export const SIGNAL_KEYS = Object.keys(SIGNAL) as SignalKey[];

/** The color as a stylesheet variable (it follows the stylesheet, with the hex as a fallback). */
export const sig = (key: SignalKey): string => `var(--sig-${key}, ${SIGNAL[key]})`;
