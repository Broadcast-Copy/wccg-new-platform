import { Radio_Canada_Big } from "next/font/google";
import localFont from "next/font/local";

/** Drawn for a broadcaster. Everything on the business pages is set in it. */
export const text = Radio_Canada_Big({ subsets: ["latin"] });

/** The date a camera burns into a photo. Times and counts only: its Y, % and ' are hard to read. */
export const stamp = localFont({ src: "./dseg14.woff2", display: "block" });
