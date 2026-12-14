import { SHOTS, shotSrc, type ShotId } from "@/lib/shots";

/**
 * The one frame every product screenshot sits in: a 1 px border, a soft
 * layered shadow (.bc-frame in globals.css) and a small caption. Plain <img>:
 * this is a static export and both sizes are made ahead of time. The full-size
 * file opens on tap, for zooming in. `priority` is for the one image above the
 * fold; everything else lazy-loads.
 */
export function Shot({
  id,
  caption = true,
  priority = false,
  sizes = "(min-width: 1024px) 560px, calc(100vw - 40px)",
  className = "",
}: {
  id: ShotId;
  caption?: boolean | "short";
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  const s = SHOTS[id];
  return (
    <figure className={`min-w-0 ${className}`}>
      <a
        href={shotSrc(s)}
        className="bc-frame group block transition-shadow hover:shadow-lg"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized WebPs */}
        <img
          src={shotSrc(s, true)}
          srcSet={`${shotSrc(s, true)} 800w, ${shotSrc(s)} ${s.w}w`}
          sizes={sizes}
          width={800}
          height={s.h800}
          alt={s.alt}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          className="block h-auto w-full"
        />
        <span className="sr-only"> (opens the full-size image)</span>
      </a>
      {caption ? (
        <figcaption className="mt-3 text-sm leading-relaxed text-dim">
          <b className="font-semibold text-fg">{s.title}.</b>
          {caption === "short" ? null : <> {s.caption}</>}
        </figcaption>
      ) : null}
    </figure>
  );
}
