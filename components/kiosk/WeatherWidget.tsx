"use client";

import { useEffect, useState } from "react";
import { fetchWeather, weatherLabel, type WeatherNow } from "@/lib/kiosk/weather";
import { WeatherGlyph } from "@/components/brand/WeatherGlyph";

const CACHE_KEY = "harbor-weather";

/** The latest reading (cached so it shows offline), refreshed every 30 minutes. */
export function useWeather(lat: number | null | undefined, lon: number | null | undefined): WeatherNow | null {
  const [w, setW] = useState<WeatherNow | null>(null);

  useEffect(() => {
    if (lat == null || lon == null) return;
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      // Show the last reading at once (offline too) — localStorage is client-only.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (cached) setW(JSON.parse(cached));
    } catch {
      /* ignore */
    }
    let alive = true;
    fetchWeather(lat, lon)
      .then((next) => {
        if (!alive) return;
        setW(next);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* keep cached value when offline */
      });
    const id = setInterval(() => {
      fetchWeather(lat, lon)
        .then((next) => {
          if (!alive) return;
          setW(next);
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(next));
          } catch {
            /* ignore */
          }
        })
        .catch(() => {});
    }, 30 * 60 * 1000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [lat, lon]);
  return w;
}

/** The wall's top-bar weather: glyph, now, and today's high/low. */
export function WeatherChip({ lat, lon, label }: { lat: number; lon: number; label?: string }) {
  const w = useWeather(lat, lon);
  if (!w) return null;
  const hasRange = w.hiF != null && w.loF != null;
  return (
    <div
      className="tide-fade flex items-center gap-2.5"
      role="img"
      aria-label={`${weatherLabel(w.code)}, ${w.tempF}°${hasRange ? `, high ${w.hiF}°, low ${w.loF}°` : ""}${label ? ` in ${label}` : ""}`}
    >
      <WeatherGlyph code={w.code} isDay={w.isDay} className="h-9 w-9 text-ktext/85" />
      <div className="leading-none">
        <p className="font-display text-[26px] font-bold tabular-nums text-ktext">{w.tempF}°</p>
        {hasRange && (
          <p className="mt-1 text-[13px] font-semibold tabular-nums text-kmute">
            {w.hiF}° / {w.loF}°
          </p>
        )}
      </div>
    </div>
  );
}
