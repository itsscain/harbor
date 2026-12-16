import "server-only";
import { createHash } from "node:crypto";
import webpush from "web-push";
import { env, serverEnv, isPushConfigured } from "@/lib/env";

/** Web Push transport — VAPID-signed, encrypted end-to-end by the push protocol. Server-only.
 *  The app runs fine without VAPID keys (isPushConfigured() === false → sends are a graceful no-op). */

let configured = false;
function ensure() {
  if (configured) return;
  webpush.setVapidDetails(serverEnv.vapidSubject, env.vapidPublicKey, serverEnv.vapidPrivateKey);
  configured = true;
}

export type WebPushSub = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Send one push. Returns { ok } on success, and { gone: true } for a dead subscription
 *  (404/410) so the caller can prune it. Never throws. */
export type PushOptions = {
  /** Seconds this push is still worth delivering (default a day). */
  ttl?: number;
  /** How hard to try to wake the phone. */
  urgency?: "high" | "normal" | "low";
  /** Pushes with the same topic replace each other WHILE THEY WAIT for an offline phone, so it
   *  wakes up to the newest one, not a stack. (Letters, digits, - and _ only, 32 at most.) */
  topic?: string;
};

/** A push topic from any text: 32 safe characters, the same for the same text. */
export function topicOf(text: string): string {
  return createHash("sha256").update(text).digest("base64url").slice(0, 32);
}

export async function sendPush(sub: WebPushSub, payload: Record<string, unknown>, opts: PushOptions = {}): Promise<{ ok: boolean; gone: boolean }> {
  if (!isPushConfigured()) return { ok: false, gone: false };
  ensure();
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: opts.ttl ?? 60 * 60 * 24, ...(opts.urgency ? { urgency: opts.urgency } : {}), ...(opts.topic ? { topic: opts.topic } : {}) });
    return { ok: true, gone: false };
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    return { ok: false, gone: status === 404 || status === 410 };
  }
}
