import { Barlow_Condensed } from "next/font/google";

const heading = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "700"], variable: "--font-agency" });

/** Headings and figures in a condensed face, plus the board's two colors: the
 *  red of the station's logo for what aired, and a quiet tint for what is ordered. */
export function AgencyTheme({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`${heading.variable} [--on-air:#d3121a] [--ordered:#cfe9e4] dark:[--on-air:#ff4d4a] dark:[--ordered:#1f4a45] [&_h1]:font-[family-name:var(--font-agency)] [&_h2]:font-[family-name:var(--font-agency)] [&_h3]:font-[family-name:var(--font-agency)] [&_.figure]:font-[family-name:var(--font-agency)] ${className}`}>
      {children}
    </div>
  );
}
