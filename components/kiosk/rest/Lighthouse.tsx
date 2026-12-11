"use client";

import { mixHex } from "@/lib/kiosk/sky";

/** The lighthouse on its island, with the keeper's cottage and a little dock. One picture for noon
 *  and for midnight: `dark` (0–1) takes every color from its daytime self to its night self, and
 *  `lamp` (0–1) brings up the windows, the light and its slow beam. `glow` is the color of the
 *  hour (sunrise pink, noon white), which the white walls pick up a little. */
export function Lighthouse({ dark, lamp, glow = "#ffffff", beam = true }: { dark: number; lamp: number; glow?: string; beam?: boolean }) {
  const at = (day: string, night: string) => mixHex(day, night, dark);
  const lit = (c: string) => mixHex(c, glow, 0.14 * (1 - dark));
  const rock = at("#7c8a8c", "#0f1b2c");
  const grass = at("#74a67c", "#15303a");
  const pine = at("#3f6f5a", "#0b1e28");
  const wall = lit(at("#f3ecdb", "#42526c"));
  const roof = at("#b9533f", "#4b2c3b");
  const tower = lit(at("#fcf8ef", "#8795ad"));
  const band = at("#d9634e", "#633649");
  const iron = at("#33465b", "#121d2e");
  const door = at("#5c4737", "#191c27");
  const wood = at("#8c6c4e", "#1c2230");
  const glass = mixHex(at("#a7c9d8", "#2b3d55"), "#fff0bd", lamp);
  const pane = mixHex(at("#5b7187", "#1d2a3e"), "#ffd98a", lamp);
  return (
    <div className="harbor__isle" aria-hidden>
      {beam && <span className="harbor__beam" style={{ opacity: lamp * 0.85 }} />}
      <span className="harbor__flare" style={{ opacity: lamp }} />
      <svg viewBox="0 0 400 430">
        <defs>
          <linearGradient id="isle-shade" x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.2" />
            <stop offset="0.42" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.55" stopColor="#0a1a30" stopOpacity="0" />
            <stop offset="1" stopColor="#0a1a30" stopOpacity="0.42" />
          </linearGradient>
        </defs>
        {/* Rock */}
        <path d="M0 410c10-22 34-38 62-48 34-12 58-22 98-26 50-6 102-2 140 10 36 11 72 32 92 64v20H0Z" fill={rock} />
        <path d="m30 394 24-21 30-7-14 23-26 11ZM104 388l22-20 34-5-10 21-28 12Zm196-14 26 4 22 18-30 2Z" fill="#fff" opacity="0.1" />
        <path d="m70 408 30-13 26 8-8 16H72Zm166-6 34-15 30 9 12 18h-70Z" fill="#000" opacity="0.16" />
        {/* Grass */}
        <path d="M62 364c34-14 64-26 106-30 46-4 94-1 132 11 18 6 34 15 46 23-28-8-60-10-96-8-30 2-54-4-86-2-36 2-68 8-102 6Z" fill={grass} />
        <path d="M96 352c36-12 76-18 118-19 42 0 72 7 92 14-36-5-66-6-100-5-38 1-74 4-110 10Z" fill="#fff" opacity="0.13" />
        {/* Pines */}
        <g fill={pine}>
          <path d="m282 290 14 27h-7l13 25h-40l13-25h-7Z" />
          <path d="m308 306 11 21h-5l10 20h-32l10-20h-5Z" />
          <path d="m330 322 8 16h-4l8 16h-25l8-16h-4Z" />
          <path d="M280 342h4v8h-4Zm26 4h4v8h-4Z" />
        </g>
        {/* The keeper's cottage */}
        <path d="M104 351v-46h56v46c-18 2-38 2-56 0Z" fill={wall} />
        <path d="M146 280h10v24h-10Z" fill={roof} />
        <path d="m95 309 37-31 37 31Z" fill={roof} />
        <rect x="113" y="319" width="15" height="15" rx="2" fill={pane} />
        <path d="M120.5 319v15M113 326.5h15" stroke={wall} strokeWidth="1.6" />
        <path d="M138 351v-23a7 7 0 0 1 14 0v23Z" fill={door} />
        {/* The tower */}
        <path d="M180 345 193 126h42l13 219q-34 8-68 0Z" fill={tower} />
        <path d="M190.3 172q23.7 6 47.4 0l2.4 40q-26 7-52.2 0Z" fill={band} />
        <path d="M185.1 258q29 7 57.8 0l2.5 42q-31 8-62.8 0Z" fill={band} />
        <path d="M180 345 193 126h42l13 219q-34 8-68 0Z" fill="url(#isle-shade)" />
        <rect x="208" y="140" width="12" height="19" rx="6" fill={pane} />
        <rect x="208" y="226" width="12" height="19" rx="6" fill={pane} />
        <path d="M203 347v-25a11 11 0 0 1 22 0v25q-11 2-22 0Z" fill={door} />
        {/* The gallery and the lamp */}
        <path d="M184 124h60l-6 10h-48Z" fill={iron} />
        <rect x="180" y="116" width="68" height="9" rx="4.5" fill={iron} />
        <path d="M184 116v-16m12 16v-16m36 16v-16m12 16v-16M182 100h64" stroke={iron} strokeWidth="2.4" />
        <rect x="198" y="82" width="32" height="34" rx="3" fill={glass} />
        <path d="M206 82v34m8-34v34m8-34v34" stroke={iron} strokeWidth="1.8" />
        <path d="M192 84q22-35 44 0Z" fill={roof} />
        <rect x="190" y="81" width="48" height="6" rx="3" fill={iron} />
        <circle cx="214" cy="60" r="4.5" fill={roof} />
        <path d="M214 57V42" stroke={iron} strokeWidth="2.4" strokeLinecap="round" />
        <circle cx="214" cy="99" r="8" fill="#fff8e0" opacity={lamp} />
        {/* The dock */}
        <path d="M6 372h66l-2 8H4Z" fill={wood} />
        <path d="M12 380h5v34h-5Zm22 0h5v34h-5Zm22 0h5v30h-5Z" fill={wood} />
        <path d="M22 372v-27" stroke={wood} strokeWidth="3" strokeLinecap="round" />
        <circle cx="22" cy="342" r="5" fill={pane} />
      </svg>
    </div>
  );
}
