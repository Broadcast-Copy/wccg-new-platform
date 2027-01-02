import type { ReactNode } from "react";
import css from "./flash.module.css";
import { stamp, text } from "./fonts";

/** The date stamp a camera burns into a photo. Screen readers get the plain words. */
export function Stamp({ children, className = "" }: { children: string; className?: string }) {
  return (
    <span className={`${css.stamp} ${stamp.className} ${className}`}>
      <span aria-hidden>{children.toUpperCase()}</span>
      <span className="sr-only">{children}</span>
    </span>
  );
}

/** A photo that fills its box. `lit` is the earned share from 0 to 1; the rest stays dark. */
export function Shot({ src, lit = 1, shade = "", focus = "", eager = false }: { src: string; lit?: number; shade?: string; /** An object-position class, when the middle is the wrong part to keep. */ focus?: string; eager?: boolean }) {
  const part = lit < 1;
  const image = (className: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" loading={eager ? "eager" : "lazy"} className={`absolute inset-0 h-full w-full object-cover ${focus} ${className}`} />
  );
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#050505]" style={{ "--lit": `${Math.round(Math.max(0, lit) * 100)}%` } as React.CSSProperties}>
      {image(part ? css.dark : "")}
      {part && (
        <>
          {image(css.lit)}
          <span className={`${css.edge} absolute inset-y-0 w-0.5 bg-white`} />
        </>
      )}
      <div className={`absolute inset-0 ${shade}`} />
    </div>
  );
}

/** One white pop when a code opens or is accepted. */
export const Flash = () => <span aria-hidden className={`${css.flash} pointer-events-none absolute inset-0 z-20 bg-white`} />;

/** The black page these photos sit on, in both of the site's themes, edge to edge. */
export function Night({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`${text.className} dark -mx-4 -mt-8 mb-[calc(-12.5rem-env(safe-area-inset-bottom,0px))] bg-[#080808] pb-[calc(12.5rem+env(safe-area-inset-bottom,0px))] text-white sm:-mx-6 lg:-mx-8 2xl:-mx-12 ${className}`}>
      {children}
    </div>
  );
}

export const HEAD = "font-bold leading-[0.98] tracking-[-0.035em] text-balance";
export const PAD = "px-5 lg:px-14";
const BUTTON =
  "inline-flex h-14 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-6 text-[1.1875rem] font-bold transition-transform active:scale-[0.98] focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-white disabled:opacity-60";
export const RED = `${BUTTON} bg-[#e0141e] text-white hover:bg-[#c50f18]`;
export const WHITE = `${BUTTON} bg-white text-black hover:bg-white/85`;
export const MUTED = `${BUTTON} bg-white/15 text-white backdrop-blur-sm hover:bg-white/25`;
/** Darkens the top of a photo. The words bring their own shade, however many lines they run to. */
export const SHADE = "bg-[linear-gradient(#0006,#0000_18%)]";
export const WORDS = "relative z-10 bg-[linear-gradient(#0000,#000a_6rem,#000d_60%,#000)] px-5 pb-5 pt-20";
export const feed = css.feed;
