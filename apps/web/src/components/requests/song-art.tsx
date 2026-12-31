import { Music2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** Cover art, or a plain tile when there is none. The title always sits beside it. */
export function SongArt({ src, className }: { src: string | null; className?: string }) {
  if (!src) {
    return (
      <span className={cn("grid shrink-0 place-items-center bg-neutral-800 text-neutral-400", className)}>
        <Music2 className="h-1/3 w-1/3" aria-hidden="true" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- remote cover, static export
  return <img src={src} alt="" loading="lazy" className={cn("shrink-0 bg-neutral-800 object-cover", className)} />;
}
