import type { ReactNode } from "react";
import Link from "next/link";

/** One place in a list. No photo means no picture, never a stand-in. */
export function PlaceRow({ name, detail, photo, href, side }: { name: string; detail: string; photo?: string | null; href?: string; side?: ReactNode }) {
  const label = <span className="block text-[1.1875rem] font-bold leading-tight tracking-[-0.01em] [overflow-wrap:anywhere]">{name}</span>;
  return (
    <div className="relative flex min-h-19 items-center gap-3.5 border-b border-white/15 py-3">
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" loading="lazy" className="h-18 w-18 shrink-0 rounded-xl object-cover" />
      )}
      <div className="min-w-0 flex-1">
        {href ? <Link href={href} className="after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-white">{label}</Link> : label}
        <span className="mt-0.5 block text-[0.9375rem] text-white/65">{detail}</span>
      </div>
      {side && <div className="relative shrink-0 text-right">{side}</div>}
    </div>
  );
}
