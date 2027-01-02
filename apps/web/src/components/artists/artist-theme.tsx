import { Archivo, Doto } from "next/font/google";

const wide = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--font-wide" });
const pixels = Doto({ subsets: ["latin"], weight: ["900"], variable: "--font-pixels" });

/** The car stereo is the idea: headings in the wide face of an old faceplate,
 *  plays in the amber of its display. Amber means "this aired" and nothing else. */
export function ArtistTheme({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${wide.variable} ${pixels.variable} [--aired:#b45309] dark:[--aired:#ffa62b] [&_.wide]:font-[family-name:var(--font-wide)] [&_.wide]:[font-stretch:125%]`}>
      {children}
    </div>
  );
}
