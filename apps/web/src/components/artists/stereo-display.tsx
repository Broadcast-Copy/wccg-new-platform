"use client";

import { useEffect, useRef, useState } from "react";

/** The lit amber window of a car stereo. Text that does not fit rolls past, as it does in the car. */
export function StereoDisplay({ text, className = "", bare = false }: { text: string; className?: string; bare?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);

  useEffect(() => {
    const measure = () => {
      if (!box.current || !line.current) return;
      const pad = getComputedStyle(box.current);
      const room = box.current.clientWidth - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight);
      const range = document.createRange(); // the text alone, without the gap added while rolling
      range.selectNodeContents(line.current);
      const width = range.getBoundingClientRect().width;
      setOverflow(width > room ? width : 0);
    };
    measure();
    void document.fonts?.ready.then(measure);
    const ro = new ResizeObserver(measure);
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [text]);

  return (
    <div
      ref={box}
      className={`flex items-center overflow-hidden whitespace-nowrap font-[family-name:var(--font-pixels)] font-black leading-none text-[#2b1200] [-webkit-text-stroke:0.02em_#2b1200] ${bare ? "" : "rounded-[3px] bg-[linear-gradient(#ffb13d,#f99a1c)] px-3 shadow-[inset_0_0_10px_#a85400] ring-4 ring-[#16120f] [print-color-adjust:exact]"} ${className}`}
    >
      <span
        className={`flex ${overflow ? "animate-[stereo-roll_linear_infinite] motion-reduce:animate-none" : ""}`}
        style={overflow ? { animationDuration: `${Math.max(7, overflow / 55)}s` } : undefined}
      >
        <span ref={line} className={overflow ? "pr-[3em]" : ""}>{text}</span>
        {overflow > 0 && <span aria-hidden className="pr-[3em]">{text}</span>}
      </span>
    </div>
  );
}
