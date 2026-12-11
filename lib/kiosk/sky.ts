// The sky over the harbor, for the resting wall: where the sun or moon really is right now for
// this family, and the colors that go with it. Pure (no clock of its own, works offline).

import { minutesIntoDayInTz } from "@/lib/tz";

/** Sunrise and sunset, in minutes into the family's day. */
export type Sun = { rise: number; set: number };

const ORDINARY: Sun = { rise: 6 * 60 + 45, set: 18 * 60 + 45 };

/** NOAA's sunrise equations (good to a couple of minutes). Without a place, an ordinary day. */
export function sunTimes(ms: number, tz: string, lat?: number | null, lon?: number | null): Sun {
  if (lat == null || lon == null) return ORDINARY;
  const d = new Date(ms);
  const day = Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * day;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const rad = Math.PI / 180;
  const half = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
  if (!Number.isFinite(half)) return ORDINARY; // the far north, in summer or winter
  const off = minutesIntoDayInTz(ms, tz) - (d.getUTCHours() * 60 + d.getUTCMinutes());
  const local = (utc: number) => (((Math.round(utc + off) % 1440) + 1440) % 1440);
  const sun = { rise: local(720 - 4 * (lon + half) - eq), set: local(720 - 4 * (lon - half) - eq) };
  return sun.rise < sun.set ? sun : ORDINARY;
}

/** 0 new · 0.25 first quarter · 0.5 full · 0.75 last quarter. */
export function moonPhase(ms: number): number {
  const p = ((ms / 86_400_000 - 10_962.76) / 29.530588853) % 1;
  return p < 0 ? p + 1 : p;
}

/** The sun by day, the moon by night: across the sky (0 → 1) and up it (0 on the horizon, 1 at its highest). */
export function orbAt(min: number, sun: Sun): { body: "sun" | "moon"; across: number; up: number } {
  const day = (min - sun.rise) / (sun.set - sun.rise);
  if (day > -0.02 && day < 1.02) return { body: "sun", across: day, up: Math.sin(Math.PI * day) };
  const since = min >= sun.set ? min - sun.set : min + 1440 - sun.set;
  const night = since / (sun.rise + 1440 - sun.set);
  return { body: "moon", across: night, up: Math.sin(Math.PI * night) };
}

type Three = [string, string, string];
/** Sky top → horizon · hills far → near · sea horizon → deep · the light · how dark (0–1) · mist (0–1). */
export type Palette = { sky: Three; hills: Three; sea: Three; glow: string; dark: number; mist: number };

const NIGHT: Palette = { sky: ["#060d1d", "#10203b", "#28456a"], hills: ["#22395c", "#182a48", "#0e1b30"], sea: ["#2c4c70", "#14304f", "#071423"], glow: "#cfe0ff", dark: 1, mist: 0.1 };
const DUSK: Palette = { sky: ["#1b2148", "#57507f", "#bb8f9a"], hills: ["#6c5d82", "#49476f", "#272c4c"], sea: ["#8c7c97", "#3b496c", "#101d33"], glow: "#f1cdf0", dark: 0.72, mist: 0.16 };
const DAWN: Palette = { sky: ["#32426f", "#a98394", "#f4be95"], hills: ["#99809a", "#6d6583", "#3b4563"], sea: ["#cc9c90", "#5c7188", "#142c3f"], glow: "#ffd0a0", dark: 0.28, mist: 0.34 };
const MORNING: Palette = { sky: ["#2c709f", "#7fb9d0", "#e9eddb"], hills: ["#93b9c2", "#5f93a1", "#33656f"], sea: ["#a3cfd0", "#3a8499", "#113c52"], glow: "#fff0c6", dark: 0, mist: 0.2 };
const MIDDAY: Palette = { sky: ["#2b78ab", "#72b6d6", "#d6ebea"], hills: ["#8ab9c3", "#549199", "#2f6670"], sea: ["#92cdd5", "#2f7f97", "#0f3a50"], glow: "#fffbe6", dark: 0, mist: 0.08 };
const AFTERNOON: Palette = { sky: ["#336f9b", "#8fb6c4", "#eddfbc"], hills: ["#9cb4ab", "#678f8f", "#375f68"], sea: ["#b3c6bb", "#3f7c8c", "#123849"], glow: "#ffe3a8", dark: 0, mist: 0.1 };
const GOLDEN: Palette = { sky: ["#453f76", "#c98779", "#f8bb7c"], hills: ["#ad7a7c", "#775a77", "#403a5c"], sea: ["#dc9f7c", "#6a6682", "#172a3f"], glow: "#ffb877", dark: 0.14, mist: 0.18 };

const hex = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16);
export function mixHex(a: string, b: string, f: number): string {
  return `#${[1, 3, 5].map((i) => Math.round(hex(a, i) + (hex(b, i) - hex(a, i)) * f).toString(16).padStart(2, "0")).join("")}`;
}
const mix3 = (a: Three, b: Three, f: number) => a.map((c, i) => mixHex(c, b[i], f)) as Three;

/** The colors of this minute. They drift from one part of the day to the next, around the family's
 *  own sunrise and sunset, so nothing ever visibly changes. */
export function paletteAt(min: number, { rise, set }: Sun): Palette {
  const noon = (rise + set) / 2;
  const keys: [number, Palette][] = [
    [rise - 100, NIGHT],
    [rise - 42, DUSK],
    [rise + 12, DAWN],
    [rise + 95, MORNING],
    [noon, MIDDAY],
    [set - 130, AFTERNOON],
    [set - 18, GOLDEN],
    [set + 28, DUSK],
    [set + 92, NIGHT],
  ];
  if (min <= keys[0][0] || min >= keys[keys.length - 1][0]) return NIGHT;
  const i = keys.findIndex(([t]) => t > min) - 1;
  const [ta, a] = keys[i];
  const [tb, b] = keys[i + 1];
  const x = Math.max(0, Math.min(1, (min - ta) / Math.max(1, tb - ta)));
  const f = x * x * (3 - 2 * x);
  const n = (p: number, q: number) => p + (q - p) * f;
  return { sky: mix3(a.sky, b.sky, f), hills: mix3(a.hills, b.hills, f), sea: mix3(a.sea, b.sea, f), glow: mixHex(a.glow, b.glow, f), dark: n(a.dark, b.dark), mist: n(a.mist, b.mist) };
}

export type SkyWeather = "clear" | "fair" | "cloudy" | "fog" | "rain" | "snow";
/** A weather code (WMO, from Open-Meteo) as something the sky can wear. */
export function skyWeather(code: number | null | undefined): SkyWeather {
  if (code == null) return "fair";
  if (code <= 1) return "clear";
  if (code === 2) return "fair";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 51) return "rain";
  return "cloudy";
}
