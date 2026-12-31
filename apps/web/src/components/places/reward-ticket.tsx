import type { ReactNode } from "react";
import { points } from "@/lib/places";
import { display } from "./display-font";

/**
 * A reward drawn as an admission ticket: what you get on the body, what it
 * costs on the tear-off stub. The notches are cut from the shape itself, so it
 * sits on any background.
 */
export function RewardTicket({
  title,
  place,
  cost,
  detail,
  muted = false,
}: {
  title: string;
  place?: string;
  cost: number;
  detail?: ReactNode;
  muted?: boolean;
}) {
  const notch =
    "radial-gradient(circle 9px at calc(100% - 6.5rem) 0, transparent 98%, #000) top / 100% 51% no-repeat, radial-gradient(circle 9px at calc(100% - 6.5rem) 100%, transparent 98%, #000) bottom / 100% 51% no-repeat";
  return (
    <div
      className={`flex min-h-28 w-full text-left text-[#1b1230] ${muted ? "bg-[#cfc7da]" : "bg-[#ffcf33]"}`}
      style={{ mask: notch, WebkitMask: notch }}
    >
      <div className="flex min-w-0 flex-1 flex-col justify-center py-4 pl-5 pr-5">
        <p className={`${display.className} text-balance text-[1.7rem] font-extrabold leading-[0.95]`}>{title}</p>
        {place && <p className="mt-1.5 truncate text-sm font-semibold">{place}</p>}
        {detail && <div className="mt-1 text-sm leading-snug">{detail}</div>}
      </div>
      <div className="flex w-[6.5rem] shrink-0 flex-col items-center justify-center border-l-2 border-dashed border-[#1b1230]/45 px-2">
        <span className={`${display.className} text-[2rem] font-extrabold leading-none tabular-nums`}>
          {cost.toLocaleString("en-US")}
        </span>
        <span className="mt-0.5 text-sm font-semibold">{points(cost).split(" ")[1]}</span>
      </div>
    </div>
  );
}
