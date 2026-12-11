"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Bell, CalendarDays, Gift, Heart, Pin, Star, Sunrise, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { useKiosk } from "../useKiosk";
import type { Member } from "@/lib/members";
import { firstName } from "@/lib/members";
import { childDayStatus } from "@/lib/kiosk/childStatus";
import { childColor } from "@/lib/kiosk/colors";
import { usePhotoUrls } from "@/lib/kiosk/media";
import { paletteAt, skyWeather, sunTimes, type SkyWeather } from "@/lib/kiosk/sky";
import { tzOf } from "@/lib/kiosk/time";
import { formatInTz, minutesIntoDayInTz } from "@/lib/tz";
import { WeatherGlyph } from "@/components/brand/WeatherGlyph";
import { MemberStack } from "../Member";
import { WallPortal } from "../fx/WallPortal";
import { useLearnModule } from "../learn/lazy";
import { PhotoStage } from "../photos/PhotoStage";
import { LittleBoat } from "../Voyage";
import { useWeather } from "../WeatherWidget";
import { HarborScene, type SceneBoat } from "./HarborScene";
import { restLines, restNext, type RestLine } from "./restWords";

type Kiosk = ReturnType<typeof useKiosk>;

/** How long a photo stays up, and how long one quiet line does. */
const PHOTO_MS = 20_000;
const LINE_MS = 13_000;

/** What the wall rests behind: over everything, coming up slowly and fading away at a touch. */
export function RestLayer({ leaving = false, children }: { leaving?: boolean; children: ReactNode }) {
  return (
    <WallPortal>
      <div className="rest" data-wall="night" data-leaving={leaving || undefined}>
        {children}
      </div>
    </WallPortal>
  );
}

/** THE RESTING WALL — the family's photos when they have some, and the harbor when they don't
 *  (under the sky that's really outside). On top: the time, what's next, and one quiet line at a
 *  time. A tap anywhere opens Harbor; a tap on a boat opens that kid's day. */
export function RestScreen({
  kiosk,
  now,
  members,
  byId,
  photoIds,
  links,
  sky,
  onWake,
  onOpenKid,
}: {
  kiosk: Kiosk;
  now: number;
  members: Member[];
  byId: Map<string, Member>;
  /** The family's own photos (favorites first), then any pasted links. */
  photoIds: string[];
  links: string[];
  /** Dev mocks only: this weather, whatever it's really doing. */
  sky?: SkyWeather;
  onWake: () => void;
  onOpenKid: (id: string) => void;
}) {
  const state = kiosk.state!;
  const tz = tzOf(state);
  const place = ((state.snapshot.household.settings ?? {}) as Record<string, unknown>).weather as { lat?: number; lon?: number } | undefined;
  const weather = useWeather(place?.lat, place?.lon);
  const { photo, onBroken } = useFrame(state.deviceSecret, photoIds, links);
  const min = minutesIntoDayInTz(now, tz);
  const sun = sunTimes(now, tz, place?.lat, place?.lon);
  const next = restNext(state, now, members, byId);
  const [hour, half] = formatInTz(now, tz, { hour: "numeric", minute: "2-digit" }).split(/\s/);

  return (
    <div className="rest__in" data-look={photo ? "photos" : "harbor"}>
      <button type="button" className="rest__wake" onClick={onWake} aria-label="Open Harbor" />
      {photo ? (
        <div className="rest__photos">
          <PhotoStage id={photo.id} src={photo.src} drift fade={2.8} onBroken={onBroken} />
          {/* Easier on the eyes once it's dark out. */}
          <span className="rest__dim" style={{ opacity: paletteAt(min, sun).dark * 0.34 }} />
        </div>
      ) : (
        <Scene kiosk={kiosk} now={now} min={min} sun={sun} weather={sky ?? skyWeather(weather?.code)} onOpenKid={onOpenKid} />
      )}
      <span className="rest__shade" />
      <div className="rest__words">
        <div>
          <p className="rest__clock">
            {hour}
            <small>{half}</small>
          </p>
          <p className="rest__date">
            {formatInTz(now, tz, { weekday: "long", month: "long", day: "numeric" })}
            {weather && (
              <span>
                <WeatherGlyph code={weather.code} isDay={weather.isDay} className="h-[1.35em] w-[1.35em]" />
                {weather.tempF}°
              </span>
            )}
          </p>
        </div>
        <div className="rest__day">
          {next && (
            <div key={next.key} className="rest__next">
              <i style={{ background: next.color } as CSSProperties} />
              <div className="min-w-0">
                <p>{next.name}</p>
                <span>{next.when}</span>
              </div>
              {next.who.length > 0 && <MemberStack members={next.who} size={38} />}
            </div>
          )}
          <QuietLine lines={restLines(state, now, members, byId)} />
        </div>
      </div>
      <p className="rest__hint">Tap anywhere to open</p>
    </div>
  );
}

/** The photo that's up now: they take turns, skipping any that won't open. Only this one and the
 *  next are ever fetched, so a big album costs the wall nothing. (One that can't be fetched
 *  leaves the last one up.) */
function useFrame(secret: string | undefined, ids: string[], links: string[]) {
  const [turn, setTurn] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const frames = [...ids.map((id) => ({ id, link: null as string | null })), ...links.map((link) => ({ id: link, link }))].filter((f) => !broken.has(f.id));
  const cur = frames.length ? frames[turn % frames.length] : null;
  const next = frames.length > 1 ? frames[(turn + 1) % frames.length] : null;
  const kept = usePhotoUrls(secret, [cur, next].flatMap((f) => (f && !f.link ? [f.id] : [])), "display");
  const many = frames.length > 1;
  useEffect(() => {
    if (!many) return;
    const t = window.setInterval(() => setTurn((n) => n + 1), PHOTO_MS);
    return () => window.clearInterval(t);
  }, [many]);
  const src = cur ? (cur.link ?? kept[cur.id] ?? "") : "";
  // A wall that's offline and never fetched its photos would sit on a dark frame all day: after a
  // few seconds with nothing to show, it's the harbor instead (and the photos, once one arrives).
  const [seen, setSeen] = useState(false);
  const [waited, setWaited] = useState(false);
  if (src && !seen) setSeen(true);
  const waiting = !!cur && !seen;
  useEffect(() => {
    if (!waiting) return;
    const t = window.setTimeout(() => setWaited(true), 7000);
    return () => window.clearTimeout(t);
  }, [waiting]);
  return { photo: cur && (seen || !waited) ? { id: cur.id, src } : null, onBroken: (id: string) => setBroken((b) => new Set(b).add(id)) };
}

function Scene({ kiosk, now, min, sun, weather, onOpenKid }: { kiosk: Kiosk; now: number; min: number; sun: { rise: number; set: number }; weather: SkyWeather; onOpenKid: (id: string) => void }) {
  const state = kiosk.state!;
  const learn = useLearnModule(false);
  const Boat = learn?.SideBoat;
  const night = paletteAt(min, sun).dark > 0.5;
  const boats: SceneBoat[] = [...state.snapshot.children]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => {
      const s = childDayStatus(state, c.id);
      const look = learn ? learn.kidLearnView(state, c).kid.look : null;
      return {
        id: c.id,
        name: firstName(c.name),
        at: s.total ? s.done / s.total : 0.3,
        boat: Boat && look ? <Boat look={look} size={140} bob={false} still night={night} /> : <LittleBoat tone={childColor(c)} uid={`rest-${c.id}`} />,
      };
    });
  return <HarborScene now={now} min={min} sun={sun} weather={weather} boats={boats} onBoat={onOpenKid} />;
}

const ICON: Record<RestLine["kind"], LucideIcon> = { dinner: UtensilsCrossed, today: CalendarDays, tomorrow: Sunrise, count: Gift, note: Pin, bell: Bell, team: Star, kind: Heart };

/** One line, then another: they melt into each other. */
function QuietLine({ lines }: { lines: RestLine[] }) {
  const [turn, setTurn] = useState(0);
  const many = lines.length > 1;
  useEffect(() => {
    if (!many) return;
    const t = window.setInterval(() => setTurn((n) => n + 1), LINE_MS);
    return () => window.clearInterval(t);
  }, [many]);
  return (
    <div className="rest__line">
      {[0, 1].map((slot) => {
        const on = turn % 2 === slot;
        const n = on ? turn : turn - 1;
        const line = n >= 0 ? lines[n % lines.length] : null;
        const Icon = line ? ICON[line.kind] : null;
        return (
          <p key={slot} data-on={on || undefined} aria-hidden={!on}>
            {Icon && <Icon strokeWidth={2.1} />}
            <span>{line?.text}</span>
          </p>
        );
      })}
    </div>
  );
}
