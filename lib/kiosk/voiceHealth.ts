"use client";

import { useEffect } from "react";
import { voiceHealthNote } from "./voice";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID || "dev";

/** What this screen is, in a few words ("iPadOS 17.5 Safari 17.5, installed"): the voice behaves
 *  differently on each, and nobody can hear a family's tablet from here. */
function platformWords(): string {
  const ua = navigator.userAgent;
  const ver = /Version\/([\d.]+)/.exec(ua)?.[1];
  const installed = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
  const where = installed ? ", installed" : ", in a browser tab";
  const ios = /(?:iPad|iPhone); CPU (?:iPhone )?OS (\d+)_(\d+)/.exec(ua);
  if (ios) return `iPadOS ${ios[1]}.${ios[2]}${ver ? ` Safari ${ver}` : ""}${where}`;
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return `iPad${ver ? ` Safari ${ver}` : ""}${where}`;
  const chrome = /(?:Chrome|CriOS)\/(\d+)/.exec(ua)?.[1];
  const android = /Android (\d+)/.exec(ua)?.[1];
  if (android) return `Android ${android}${chrome ? ` Chrome ${chrome}` : ""}${where}`;
  if (chrome) return `Chrome ${chrome}${where}`;
  return ua.slice(0, 60);
}

/** Tells the server how the voice has been doing on this screen (kept as its status note), when
 *  there's something new to say: a little after the screen loads, then every five minutes. */
export function useVoiceHealthReport(secret: string | null | undefined) {
  useEffect(() => {
    if (!secret || BUILD === "dev") return;
    let sent = "";
    const send = () => {
      const said = voiceHealthNote();
      if (!said || !navigator.onLine) return;
      const note = `${said} · ${platformWords()} · build ${BUILD.slice(0, 7)}`;
      if (note === sent) return;
      sent = note;
      void fetch("/api/kiosk/health", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ secret, note }), keepalive: true }).catch(() => {
        sent = "";
      });
    };
    const first = window.setTimeout(send, 45_000);
    const every = window.setInterval(send, 5 * 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
    };
  }, [secret]);
}
