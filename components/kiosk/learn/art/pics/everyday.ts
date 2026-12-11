// Everyday family things the wall and the phone app show (a pill, a hot dog, the playground
// slide) that Harbor Learn's own content never needed. Same pen, same house style.

import { P, rr, softStar, type Ramp } from "../pen";
import type { PicDef } from "..";

const CRUST: Ramp = ["#ffdca2", "#eba552", "#b4642a"]; // buns
const ROAST: Ramp = ["#f3a777", "#c0602f", "#80361a"]; // roast chicken
const NOODLE: Ramp = ["#fff6c9", "#ffe07a", "#d9a92e"];
const BROTH: Ramp = ["#ffe3a8", "#eda94a", "#b56d1c"];
const FRANK: Ramp = ["#ff9d8a", "#e2553f", "#a12c1c"]; // the sausage
const SALMON: Ramp = ["#ffc3a6", "#ff8a5c", "#d2552b"];
const GLASS: Ramp = ["#ffffff", "#dff3ff", "#9fd2f0"];

/** A bowl seen from the side, front half only (its rim goes behind what's in it). */
const BOWL = "M9 46 A41 10 0 0 0 91 46 C91 74 74 89 50 89 C26 89 9 74 9 46 Z";

export const EVERYDAY: PicDef[] = [
  [
    "💊",
    "pill",
    (d) => {
      d.shadow(50, 88, 30, 4);
      d.g("rotate(-38 50 50)", (g) => {
        const cap = rr(10, 34, 80, 32, 16);
        g.path(cap, g.fill(P.white, "v"), { sw: 3.5 });
        g.clip(cap, (c) => c.rect(8, 32, 42, 36, 0, c.fill(P.red, "v"), { stroke: null }));
        g.path(cap, "none", { sw: 3.5 });
        g.line(50, 34, 50, 66, { sw: 3 });
        g.shine(27, 41.5, 9, 2.6, 0.6, 0);
        g.shine(68, 41.5, 9, 2.6, 0.8, 0);
      });
    },
  ],
  [
    "🍝",
    "spaghetti",
    (d) => {
      d.shadow(50, 91, 42, 4.5);
      d.ellipse(50, 72, 45, 15, d.fill(P.white, "v"), { sw: 3.5 });
      d.ellipse(50, 70, 33, 9, P.white[2], { stroke: null, op: 0.55 });
      const mound = "M17 68 Q13 44 35 34 Q50 27 65 34 Q87 44 83 68 Q68 79 50 79 Q32 79 17 68 Z";
      d.path(mound, d.fill(NOODLE), { sw: 3.5 });
      d.clip(mound, (c) => {
        for (const p of ["M14 60 Q34 46 54 58 T92 54", "M16 70 Q36 58 56 70 T90 66", "M22 50 Q40 38 58 48 T86 44", "M30 76 Q46 66 62 76"]) c.stroke(p, { color: NOODLE[2], sw: 2.4 });
      });
      d.path(mound, "none", { sw: 3.5 });
      d.path("M30 40 Q32 27 46 27 Q52 20 62 26 Q74 28 72 40 Q68 49 56 46 Q46 52 38 47 Q30 47 30 40 Z", d.fill(P.red), { sw: 3 });
      d.circle(44, 37, 6.5, d.fill(ROAST), { sw: 2.4 });
      d.circle(60, 35, 5.5, d.fill(ROAST), { sw: 2.4 });
      d.path("M50 22 Q58 12 68 17 Q62 27 50 22 Z", d.fill(P.green, "d"), { sw: 2.4 });
      d.shine(27, 50, 6, 2.6, 0.5, -30);
    },
  ],
  [
    "🍗",
    "chicken drumstick",
    (d) => {
      d.shadow(50, 91, 34, 4);
      d.tube("M54 58 L79 83", P.cream[1], 10, 3);
      d.circle(77, 89, 7, d.fill(P.cream), { sw: 3 });
      d.circle(87, 80, 7, d.fill(P.cream), { sw: 3 });
      d.circle(80.5, 83, 5.2, P.cream[1], { stroke: null });
      const meat = "M24 18 Q46 4 63 22 Q79 40 66 58 Q56 70 38 66 Q14 61 12 40 Q12 26 24 18 Z";
      d.path(meat, d.fill(ROAST), { sw: 3.5 });
      d.stroke("M30 52 Q40 58 52 54", { color: ROAST[2], sw: 2.2, op: 0.7 });
      d.shine(31, 26, 9, 4.6, 0.5, -32);
    },
  ],
  [
    "🌭",
    "hot dog",
    (d) => {
      d.shadow(50, 86, 42, 4.5);
      d.g("rotate(-10 50 52)", (g) => {
        g.path(rr(12, 40, 76, 26, 13), g.fill(CRUST, "v"), { sw: 3.5 });
        g.path(rr(5, 36, 90, 21, 10.5), g.fill(FRANK, "v"), { sw: 3.5 });
        g.stroke("M15 44 Q22 37 29 46 T43 46 T57 46 T71 46 T85 45", { color: P.gold[1], sw: 4.4 });
        g.path("M10 55 Q50 64 90 55 Q93 76 78 78 H22 Q7 76 10 55 Z", g.fill(CRUST, "v"), { sw: 3.5 });
        g.shine(26, 64, 9, 2.6, 0.5, 4);
      });
    },
  ],
  [
    "🍜",
    "noodle bowl",
    (d) => {
      d.shadow(50, 92, 30, 4.5);
      d.tube("M58 44 L84 8", P.wood[1], 4.2, 2.4);
      d.tube("M66 46 L93 14", P.wood[1], 4.2, 2.4);
      d.ellipse(50, 46, 41, 10, d.fill(P.red, "v"), { sw: 3.5 });
      d.ellipse(50, 47.5, 36, 7.4, d.fill(BROTH, "v"), { sw: 2, stroke: BROTH[2] });
      for (const p of ["M18 47 Q28 41 38 47 T58 47", "M24 51 Q34 45 44 51 T64 51", "M30 44 Q38 40 46 44"]) d.stroke(p, { color: NOODLE[1], sw: 3 });
      d.ellipse(66, 46.5, 8, 5, "#ffffff", { sw: 2 });
      d.ellipse(66, 46.5, 3.6, 2.4, P.gold[1], { stroke: null });
      for (const [x, y] of [[30, 51.5], [47, 44], [53, 51.5]]) d.circle(x, y, 2.2, P.green[1], { sw: 1.2, stroke: P.green[2] });
      d.path(BOWL, d.fill(P.red, "v"), { sw: 3.5 });
      d.clip(BOWL, (c) => c.path("M4 62 Q50 74 96 62 L96 68 Q50 80 4 68 Z", "#ffffff", { stroke: null, op: 0.85 }));
      d.path(BOWL, "none", { sw: 3.5 });
      d.shine(23, 61, 7, 3, 0.5, 30);
    },
  ],
  [
    "🍣",
    "sushi",
    (d) => {
      d.shadow(50, 86, 40, 4.5);
      d.path(rr(15, 48, 70, 30, 13), d.fill(P.white, "v"), { sw: 3.5 });
      for (const [x, y] of [[26, 68], [38, 71], [52, 69], [64, 71], [75, 67], [32, 62], [70, 61]]) d.ellipse(x, y, 2.4, 1.3, P.white[2], { stroke: null, op: 0.8 });
      const fish = "M9 44 Q10 29 30 27 Q54 20 78 29 Q93 36 91 49 Q87 59 70 57 Q48 52 24 59 Q8 59 9 44 Z";
      d.path(fish, d.fill(SALMON), { sw: 3.5 });
      d.clip(fish, (c) => {
        for (const x of [24, 41, 58, 75]) c.stroke(`M${x - 7} 64 Q${x} 44 ${x + 9} 20`, { color: "#ffffff", sw: 3, op: 0.7 });
      });
      d.path(fish, "none", { sw: 3.5 });
      d.shine(27, 35, 8, 2.8, 0.5, -10);
    },
  ],
  [
    "🥡",
    "takeout box",
    (d) => {
      d.shadow(50, 92, 28, 4);
      d.tube("M58 34 L77 6", P.wood[1], 3.8, 2.2);
      d.tube("M65 36 L86 11", P.wood[1], 3.8, 2.2);
      d.stroke("M27 34 Q50 2 73 34", { color: P.steel[2], sw: 5 });
      d.stroke("M27 34 Q50 2 73 34", { color: P.steel[0], sw: 2 });
      const box = "M18 36 H82 L72 86 Q71 90 67 90 H33 Q29 90 28 86 Z";
      d.path(box, d.fill(P.white, "v"), { sw: 3.5 });
      d.path("M13 30 H87 Q90 30 89 34 L88 39 H12 L11 34 Q10 30 13 30 Z", d.fill(P.white, "v"), { sw: 3 });
      d.circle(50, 63, 12, d.fill(P.red), { sw: 2.6 });
      d.path(softStar(50, 63, 6.5), "#ffffff", { stroke: null });
      d.shine(29, 54, 2.6, 10, 0.5, 8);
    },
  ],
  [
    "🫙",
    "jar",
    (d) => {
      d.shadow(50, 92, 28, 4);
      const body = "M27 30 Q20 34 20 44 V78 Q20 90 32 90 H68 Q80 90 80 78 V44 Q80 34 73 30 Z";
      d.path(body, d.fill(GLASS, "v"), { sw: 3.5 });
      d.clip(body, (c) => c.path("M14 58 Q32 52 50 58 T86 58 V94 H14 Z", P.sky[1], { stroke: null, op: 0.3 }));
      d.path(body, "none", { sw: 3.5 });
      d.path(rr(24, 11, 52, 19, 5), d.fill(P.gold, "v"), { sw: 3.5 });
      d.stroke("M30 21 H70", { color: P.gold[2], sw: 2 });
      d.shine(31, 54, 3.4, 15, 0.75, 0);
    },
  ],
  [
    "🛝",
    "playground slide",
    (d) => {
      d.shadow(52, 92, 42, 4);
      d.tube("M20 90 V22", P.blue[1], 4.5, 2.4);
      d.tube("M36 90 V22", P.blue[1], 4.5, 2.4);
      for (const y of [40, 54, 68, 82]) d.tube(`M20 ${y} H36`, P.blue[1], 3.2, 2);
      d.tube("M72 66 V90", P.blue[1], 4.5, 2.4);
      const chute = "M40 18 Q66 22 75 56 Q79 74 93 78 L93 90 Q69 88 61 62 Q55 38 40 32 Z";
      d.path(chute, d.fill(P.gold, "v"), { sw: 3.5 });
      d.stroke("M44 25 Q62 30 68 58 Q72 78 90 84", { color: P.gold[2], sw: 2, op: 0.7 });
      d.path(rr(14, 16, 30, 8, 3.5), d.fill(P.red, "v"), { sw: 3 });
      d.shine(57, 30, 5, 2, 0.6, 40);
    },
  ],
  [
    "🏥",
    "hospital",
    (d) => {
      d.shadow(50, 92, 44);
      d.rect(10, 34, 80, 56, 3, d.fill(P.white, "v"), { sw: 3.5 });
      d.rect(33, 10, 34, 28, 3, d.fill(P.white, "v"), { sw: 3.5 });
      d.path("M46 15 H54 V20 H59 V28 H54 V33 H46 V28 H41 V20 H46 Z", d.fill(P.red), { sw: 2.4 });
      for (const x of [17, 71]) {
        for (const y of [44, 62]) d.rect(x, y, 12, 11, 2, d.fill(P.sky, "v"), { sw: 2.4 });
      }
      for (const x of [36, 52]) d.rect(x, 44, 12, 11, 2, d.fill(P.sky, "v"), { sw: 2.4 });
      d.path("M40 90 V70 Q40 64 46 64 H54 Q60 64 60 70 V90 Z", d.fill(P.teal, "v"), { sw: 3 });
      d.stroke("M50 65 V90", { sw: 2 });
      d.shine(18, 39, 7, 1.3, 0.7, 0);
    },
  ],
  [
    "🏟️",
    "stadium",
    (d) => {
      d.shadow(50, 90, 45, 5);
      for (const x of [20, 80]) {
        d.tube(`M${x} 32 V9`, P.steel[1], 2.4, 1.8);
        d.path(`M${x + 1} 9 L${x + 13} 13 L${x + 1} 18 Z`, d.fill(P.red, "h"), { sw: 2 });
      }
      const wall = "M5 44 Q5 26 50 26 Q95 26 95 44 V64 Q95 84 50 84 Q5 84 5 64 Z";
      d.path(wall, d.fill(P.steel, "v"), { sw: 3.5 });
      d.clip(wall, (c) => {
        for (let x = 13; x < 92; x += 10.5) c.stroke(`M${x} 56 V88`, { color: P.steel[2], sw: 2.2 });
      });
      d.path(wall, "none", { sw: 3.5 });
      d.ellipse(50, 44, 45, 18, d.fill(P.grey, "v"), { sw: 3.5 });
      d.ellipse(50, 45.5, 32, 11, d.fill(P.green, "v"), { sw: 3 });
      d.stroke("M50 35 V56", { color: "#ffffff", sw: 1.6 });
      d.ellipse(50, 45.5, 5.5, 2.8, "none", { stroke: "#ffffff", sw: 1.6 });
      d.shine(22, 37, 9, 2, 0.6, -14);
    },
  ],
  [
    "🎟️",
    "ticket",
    (d) => {
      d.shadow(50, 86, 38, 4);
      d.g("rotate(-11 50 50)", (g) => {
        const t = "M9 29 H91 V42 A8 8 0 0 0 91 58 V71 H9 V58 A8 8 0 0 0 9 42 Z";
        g.path(t, g.fill(P.gold, "v"), { sw: 3.5 });
        g.stroke("M67 33 V67", { color: P.orange[2], sw: 2.4, dash: "3.5 5" });
        g.path(softStar(41, 50, 12), g.fill(P.red), { sw: 2.6 });
        g.stroke("M74 42 H84 M74 50 H84 M74 58 H84", { color: P.orange[2], sw: 2.2 });
        g.shine(22, 36, 8, 2, 0.6, 0);
      });
    },
  ],
  [
    "👚",
    "blouse",
    (d) => {
      const c = P.pink;
      const top = "M35 12 Q50 24 65 12 L86 22 Q92 26 90 32 L84 44 Q81 49 76 46 L72 44 Q74 64 78 84 Q79 90 73 90 H27 Q21 90 22 84 Q26 64 28 44 L24 46 Q19 49 16 44 L10 32 Q8 26 14 22 Z";
      d.path(top, d.fill(c, "v"), { sw: 3.5 });
      d.path("M35 12 Q50 24 65 12 Q50 8 35 12 Z", c[2], { sw: 2.4 });
      d.path("M35 12 Q40 24 50 23 Q44 30 34 26 Q30 18 35 12 Z M65 12 Q60 24 50 23 Q56 30 66 26 Q70 18 65 12 Z", "#ffffff", { sw: 2.2 });
      d.stroke("M50 26 V88", { color: c[2], sw: 1.8 });
      for (const y of [38, 52, 66, 80]) d.circle(50, y, 2.2, "#ffffff", { sw: 1.4 });
      d.stroke("M14.5 28 L21.5 42 M85.5 28 L78.5 42", { color: c[2], sw: 2.2 });
      d.shine(36, 36, 3.2, 8, 0.45, 12);
    },
  ],
  [
    "🪮",
    "hair comb",
    (d) => {
      d.shadow(50, 91, 36, 4);
      d.g("rotate(-16 50 50)", (g) => {
        for (let x = 19; x <= 81; x += 10.4) g.tube(`M${x} 42 V82`, P.teal[1], 5.4, 2.4);
        g.path(rr(11, 18, 78, 28, 11), g.fill(P.teal, "v"), { sw: 3.5 });
        g.stroke("M22 38 H78", { color: P.teal[2], sw: 2, op: 0.7 });
        g.shine(27, 25, 11, 2.8, 0.6, 0);
      });
    },
  ],
  [
    "🫧",
    "bubbles",
    (d) => {
      for (const [x, y, r] of [[38, 58, 29], [73, 29, 17], [78, 73, 10]]) {
        d.circle(x, y, r, d.rad([[0, "#ffffff", 0.95], [0.72, P.sky[0], 0.8], [1, P.sky[1], 0.95]]), { sw: 3 });
        d.shine(x - r * 0.42, y - r * 0.46, r * 0.27, r * 0.14, 0.95, -35);
        d.circle(x + r * 0.44, y + r * 0.46, r * 0.09, "#ffffff", { stroke: null, op: 0.85 });
      }
    },
  ],
];
