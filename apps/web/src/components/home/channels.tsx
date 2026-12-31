"use client";

import { Pause, Play } from "lucide-react";
import { AppImage as Image } from "@/components/ui/app-image";
import { useAudioPlayer } from "@/hooks/use-audio-player";
import { track } from "@/lib/analytics";
import { DEFAULT_STATION, STATIONS } from "@/lib/stations";

const CHANNELS = STATIONS.filter((s) => s.status === "ACTIVE" && s.id !== DEFAULT_STATION.id);

/** The other streams, playable from here. */
export function Channels() {
  const { play, pause, isPlaying, currentStream } = useAudioPlayer();
  return (
    <section aria-labelledby="channels">
      <h2 id="channels" className="font-display text-3xl sm:text-4xl">More from 104.5</h2>
      <p className="mt-1 text-muted-foreground">Our online channels, all music, all day.</p>
      <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
        {CHANNELS.map((channel) => {
          const playing = isPlaying && !!currentStream?.startsWith(channel.streamUrl);
          const Icon = playing ? Pause : Play;
          return (
            <li key={channel.id} className="border-t border-border">
              <button
                type="button"
                onClick={() => {
                  if (playing) return pause();
                  void track("play_clicked", { source: "home_channels", channel: channel.slug });
                  play(channel.streamUrl, { streamName: channel.name });
                }}
                aria-label={`${playing ? "Pause" : "Play"} ${channel.name}`}
                className="flex w-full items-center gap-4 py-3 text-left hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-[#E6151B]"
              >
                <span className="relative h-14 w-20 shrink-0 bg-white">
                  <Image src={channel.logo} alt="" fill sizes="80px" className="object-contain p-1.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{channel.name}</span>
                  <span className="block text-sm text-muted-foreground">{channel.description}</span>
                </span>
                <Icon className="mr-2 h-6 w-6 shrink-0" fill="currentColor" aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
