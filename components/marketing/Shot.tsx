import Image from "next/image";
import { cn } from "@/lib/cn";

/** Real screens of the product, in the device they run on. The pictures are captured from the
 *  preview screens with a made-up family (`public/site/*.webp`; see AGENTS.md to re-capture them
 *  when a screen changes shape). */
export function WallShot({
  src,
  alt,
  width = 1600,
  height = 1112,
  priority = false,
  sizes = "(min-width: 768px) 560px, 92vw",
  className,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  return (
    <span className={cn("block rounded-[22px] bg-[linear-gradient(160deg,#1d2733,#0b1017)] p-[7px] shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_34px_70px_-34px_rgba(4,18,28,0.75)] sm:rounded-[26px] sm:p-[9px]", className)}>
      <Image src={`/site/${src}.webp`} alt={alt} width={width} height={height} priority={priority} sizes={sizes} className="block h-auto w-full rounded-[15px] sm:rounded-[17px]" />
    </span>
  );
}

export function PhoneShot({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <span className={cn("block rounded-[26px] bg-[linear-gradient(160deg,#27323f,#0b1017)] p-[5px] shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_30px_60px_-24px_rgba(0,0,0,0.8)]", className)}>
      <Image src={`/site/${src}.webp`} alt={alt} width={660} height={1428} sizes="(min-width: 1024px) 190px, 28vw" className="block h-auto w-full rounded-[21px]" />
    </span>
  );
}
