"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useStreamPlayer } from "@/components/player/stream-player-overlay";
import { SongArt } from "@/components/requests/song-art";
import { AppImage as Image } from "@/components/ui/app-image";
import { getUpNext, resolveNowPlaying, type ScheduleBlock } from "@/data/schedule";
import { hasShowPage, lookFor, type ShowLook } from "@/data/show-looks";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { useNowPlaying } from "@/hooks/use-now-playing";
import { track } from "@/lib/analytics";
import { DEFAULT_STATION } from "@/lib/stations";
import { cn } from "@/lib/utils";

const NEXT_COUNT = 4;

function hourLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  const minutes = m ? `:${String(m).padStart(2, "0")}` : "";
  return `${h % 12 || 12}${minutes} ${h < 12 ? "AM" : "PM"}`;
}

/** Music that runs past midnight is two blocks in the schedule and one to a listener. */
function joinRepeats(blocks: ScheduleBlock[]): ScheduleBlock[] {
  const joined: ScheduleBlock[] = [];
  for (const block of blocks) {
    const last = joined.at(-1);
    if (last && last.showName === block.showName && last.endTime === block.startTime) {
      joined[joined.length - 1] = { ...last, endTime: block.endTime };
    } else {
      joined.push(block);
    }
  }
  return joined;
}

/**
 * The station's day as color bands: the show that's on now stands open, the
 * next four wait beside it. Tap one to open it. The page is built ahead of
 * time, so the first paint is just the station until the clock is known.
 */
export function OnAir() {
  const [blocks, setBlocks] = useState<ScheduleBlock[] | null>(null);
  const [openIndex, setOpenIndex] = useState(0);

  useEffect(() => {
    let shown = "";
    const refresh = () => {
      const now = resolveNowPlaying();
      const next = joinRepeats([...(now ? [now] : []), ...getUpNext(NEXT_COUNT * 2)]).slice(0, NEXT_COUNT + 1);
      const key = next.map((b) => b.showId + b.startTime).join();
      if (key === shown) return;
      shown = key;
      setBlocks(next);
      setOpenIndex(0);
    };
    const first = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  return (
    <section
      aria-label="On the air"
      className="-mx-4 -mt-8 sm:-mx-6 lg:-mx-8 2xl:-mx-12"
    >
      <h1 className="bg-black px-4 pb-3 pt-5 font-display text-2xl text-white sm:px-6 sm:text-3xl lg:px-8 2xl:px-12">
        Right now on 104.5
      </h1>
      {blocks ? (
        <ol className="flex flex-col lg:h-[34rem] lg:flex-row">
          {blocks.map((block, i) => (
            <Band
              key={`${block.showId}-${block.startTime}-${i}`}
              block={block}
              isNow={i === 0}
              isOpen={i === openIndex}
              onOpen={() => setOpenIndex(i)}
            />
          ))}
        </ol>
      ) : (
        <div className="flex h-[52rem] flex-col justify-start bg-[#E6151B] px-4 pt-10 text-white sm:px-6 lg:h-[34rem] lg:justify-center lg:px-8 lg:pt-0 2xl:px-12">
          <p className="font-display text-6xl leading-none sm:text-8xl">WCCG 104.5</p>
          <p className="mb-6 mt-3 text-lg">Fayetteville&apos;s hip hop and R&amp;B station</p>
          <ListenButton className="bg-black text-white" />
        </div>
      )}
    </section>
  );
}

function Band({ block, isNow, isOpen, onOpen }: {
  block: ScheduleBlock;
  isNow: boolean;
  isOpen: boolean;
  onOpen: () => void;
}) {
  const look = lookFor(block);
  return (
    <li
      style={{ backgroundColor: look.bg, color: look.fg }}
      className={cn(
        "relative overflow-hidden lg:min-w-0 lg:transition-[flex-grow] lg:duration-300 lg:motion-reduce:transition-none",
        isOpen ? "lg:grow-[5] lg:basis-0" : "h-20 lg:h-auto lg:grow lg:basis-0",
      )}
    >
      {isOpen ? (
        <OpenBand block={block} look={look} isNow={isNow} />
      ) : (
        <>
          {look.image && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-2/5 lg:inset-x-0 lg:bottom-0 lg:top-auto lg:h-3/5 lg:w-full"
            >
              <Image
                src={look.image.src}
                alt=""
                fill
                sizes="(min-width: 1024px) 15vw, 40vw"
                style={{ objectPosition: look.image.position ?? "top" }}
                className="object-cover"
              />
            </div>
          )}
          <button
            type="button"
            onClick={onOpen}
            className="absolute inset-0 flex w-full items-center gap-4 px-4 text-left focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-current sm:px-6 lg:flex-col lg:items-start lg:gap-2 lg:px-5 lg:pt-6"
          >
            <span className="w-20 shrink-0 font-display text-3xl leading-none lg:w-auto lg:text-4xl">
              {isNow ? "Now" : hourLabel(block.startTime)}
            </span>
            <span className={cn("font-bold leading-tight lg:max-w-full", look.image && "max-w-[30%] sm:max-w-[45%]")}>
              {look.title}
            </span>
          </button>
        </>
      )}
    </li>
  );
}

/** Phone: words, picture, controls, top to bottom. Desktop: picture on the right. */
function OpenBand({ block, look, isNow }: { block: ScheduleBlock; look: ShowLook; isNow: boolean }) {
  const { data } = useNowPlaying(isNow, DEFAULT_STATION.streamUrl);
  const song = isNow && data?.title && !data.isAd ? data : null;
  // Music hours have no host, so the record is the picture.
  const cover = look.image ? null : song?.albumArt;
  return (
    <div className="h-full lg:grid lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)] lg:grid-rows-[auto_1fr]">
      <div className="px-4 pt-6 sm:px-6 lg:px-8 2xl:pl-12">
        <p className="text-lg font-bold">
          {hourLabel(block.startTime)} to {hourLabel(block.endTime)}
        </p>
        <h2 className="mt-2 text-balance font-display text-5xl leading-none sm:text-6xl xl:text-7xl">{look.title}</h2>
        {block.hostNames && !look.title.includes(block.hostNames) && (
          <p className="mt-3 text-balance text-lg font-semibold leading-snug">{block.hostNames}</p>
        )}
      </div>

      {look.image && (
        <div aria-hidden="true" className="relative mt-4 h-48 sm:h-80 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:h-auto">
          <Image
            src={look.image.src}
            alt=""
            fill
            priority={isNow}
            sizes="(min-width: 1024px) 35vw, 100vw"
            style={look.image.kind === "photo" ? { objectPosition: look.image.position ?? "50% 15%" } : undefined}
            className={
              look.image.kind === "photo"
                ? "object-cover"
                : "object-contain object-bottom lg:object-right-bottom lg:pt-8"
            }
          />
        </div>
      )}
      {cover && (
        <div className="mt-5 px-4 sm:px-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-center lg:justify-self-center">
          <SongArt src={cover} className="aspect-square w-48 lg:w-80 xl:w-96" />
        </div>
      )}

      <div className="lg:col-start-1 lg:row-start-2 lg:flex lg:flex-col lg:justify-end lg:gap-4 lg:px-8 lg:pb-8 lg:pt-6 2xl:pl-12">
        {song && (
          <div className="flex items-center gap-3 bg-black p-2 px-4 text-white lg:pl-2">
            {!cover && <SongArt src={song.albumArt} className="h-14 w-14" />}
            <p className="min-w-0">
              <span className="block truncate font-bold">{song.title}</span>
              <span className="block truncate text-sm">{song.artist}</span>
            </p>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-5 sm:px-6 lg:p-0">
          <ListenButton style={{ backgroundColor: look.fg, color: look.bg }} />
          {hasShowPage(block.showId) && (
            <Link
              href={`/shows/${block.showId}`}
              className="text-lg font-bold underline decoration-2 underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-current"
            >
              About the show
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function ListenButton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const { open } = useStreamPlayer();
  const { isPlaying, currentStream, pause } = useAudioPlayer();
  const playing = isPlaying && !!currentStream?.startsWith(DEFAULT_STATION.streamUrl);
  const Icon = playing ? Pause : Play;
  return (
    <button
      type="button"
      style={style}
      onClick={() => {
        if (playing) return pause();
        void track("play_clicked", { source: "home_on_air" });
        open();
      }}
      className={cn(
        "inline-flex h-14 items-center gap-3 self-start px-6 text-lg font-bold focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-current",
        className,
      )}
    >
      <Icon className="h-5 w-5" fill="currentColor" aria-hidden="true" />
      {playing ? "Pause" : "Listen live"}
    </button>
  );
}
