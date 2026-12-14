import { SHOTS, shotFull, shotSrc, type ShotId } from "@/lib/shots";

/**
 * The one frame every product screenshot sits in: a 1 px border, a soft
 * layered shadow (.bc-frame in globals.css) and a small caption.
 *
 * Each image is a CROP of one feature region at native resolution, so text
 * reads at its real size; it is never shown wider than its own pixels
 * (maxWidth = file width). Where a clean whole-window capture exists, the
 * crop links to it ("Open the full window", new tab) - no script, no library.
 * Plain <img>: static export, both sizes made ahead of time. `priority` is for
 * the single image above the fold; everything else lazy-loads.
 * `phoneCover` keeps a very wide crop legible on a phone by showing its
 * left part at a readable scale instead of shrinking the whole strip.
 */
export function Shot({
  id,
  caption = true,
  priority = false,
  sizes,
  className = "",
  phoneCover = false,
  grow = false,
}: {
  id: ShotId;
  caption?: boolean | "short";
  priority?: boolean;
  sizes?: string;
  className?: string;
  phoneCover?: boolean;
  /** inside a flex row: share space in proportion to the image's own width */
  grow?: boolean;
}) {
  const s = SHOTS[id];
  const full = shotFull(s);
  const img = (
    // eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized WebPs
    <img
      src={shotSrc(s, true)}
      srcSet={s.small ? `${shotSrc(s, true)} 800w, ${shotSrc(s)} ${s.w}w` : undefined}
      sizes={sizes ?? `(min-width: 1152px) ${s.w}px, calc(100vw - 40px)`}
      width={s.w}
      height={s.h}
      alt={s.alt}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      className={`block h-auto w-full ${phoneCover ? "max-sm:aspect-[5/4] max-sm:object-cover max-sm:object-left-top" : ""}`}
    />
  );
  return (
    <figure
      className={`min-w-0 ${className}`}
      style={{ maxWidth: s.w, ...(grow ? { flex: `${s.w} 1 ${Math.min(s.w, 300)}px` } : {}) }}
    >
      <div className={`bc-frame ${priority ? "" : "bc-settle"}`}>
        {full ? (
          <a href={full} target="_blank" rel="noopener" className="group relative block">
            {img}
            <span className="absolute right-2 bottom-2 rounded-md border border-line bg-elevated/95 px-2 py-1 text-[11px] font-medium text-fg2 opacity-100 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:group-focus-visible:opacity-100">
              Open the full window
            </span>
          </a>
        ) : (
          img
        )}
      </div>
      {caption ? (
        <figcaption className="mt-3 text-sm leading-relaxed text-dim">
          <b className="font-semibold text-fg">{s.title}.</b>
          {caption === "short" ? null : <> {s.caption}</>}
        </figcaption>
      ) : null}
    </figure>
  );
}
