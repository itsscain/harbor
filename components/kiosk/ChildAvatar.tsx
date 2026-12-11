"use client";

import { useState } from "react";
import { childColor } from "@/lib/kiosk/colors";
import { Face } from "@/components/ui/Pic";
import { cn } from "@/lib/cn";

type AvatarChild = {
  id: string;
  name: string;
  avatar: string | null;
  photo_url?: string | null;
  color?: string | null;
};

/** The one way to render a child's identity across the wall: their photo when there is one,
 *  else the character they chose (Harbor's drawing of it), else their initial — on a wash of
 *  their color. A photo that can't load (offline) falls back the same way. */
export function ChildAvatar({
  child,
  size = 44,
  className,
  rounded = "rounded-xl",
}: {
  child: AvatarChild;
  size?: number;
  className?: string;
  rounded?: string;
}) {
  const [broken, setBroken] = useState(false);
  const color = childColor(child);

  if (child.photo_url && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={child.photo_url}
        alt={child.name}
        onError={() => setBroken(true)}
        className={cn("shrink-0 object-cover ring-1 ring-white/10", rounded, className)}
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className={cn("flex shrink-0 items-center justify-center font-display font-bold", rounded, className)}
      style={{
        width: size,
        height: size,
        background: color + "24",
        boxShadow: `inset 0 0 0 1.5px ${color}`,
        color,
      }}
    >
      <Face avatar={child.avatar} name={child.name} size={size} />
    </span>
  );
}
