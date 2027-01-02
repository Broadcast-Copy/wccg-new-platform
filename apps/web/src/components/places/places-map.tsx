"use client";

import { useEffect, useRef, useState } from "react";

interface Pin {
  lat: number;
  lng: number;
  name: string;
  href?: string;
  /** Has a reward, so it gets the bigger pin. */
  big?: boolean;
}

/** OpenStreetMap through MapLibre, loaded from its CDN the first time a map is shown. */
export function PlacesMap({ pins, className }: { pins: Pin[]; className: string }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    let map: { remove: () => void } | null = null;
    void (async () => {
      if (!document.getElementById("maplibre-css")) {
        const link = Object.assign(document.createElement("link"), { id: "maplibre-css", rel: "stylesheet", href: "https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.css" });
        document.head.appendChild(link);
      }
      // @ts-expect-error CDN global
      if (!window.maplibregl) {
        const loaded = await new Promise<boolean>((done) => {
          const script = Object.assign(document.createElement("script"), { src: "https://unpkg.com/maplibre-gl@4/dist/maplibre-gl.js" });
          script.onload = () => done(true);
          script.onerror = () => done(false);
          document.head.appendChild(script);
        });
        if (!loaded) {
          if (!stopped) setFailed(true);
          return;
        }
      }
      if (stopped || !box.current) return;
      // @ts-expect-error CDN global
      const ml = window.maplibregl;
      const one = pins.length === 1;
      const made = new ml.Map({
        container: box.current,
        style: {
          version: 8,
          sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "© OpenStreetMap contributors" } },
          layers: [{ id: "osm", type: "raster", source: "osm" }],
        },
        center: one ? [pins[0].lng, pins[0].lat] : [-78.879, 35.054], // Fayetteville, NC
        zoom: one ? 14 : 11,
      });
      map = made;
      for (const pin of pins) {
        const el = document.createElement(pin.href ? "a" : "span");
        if (pin.href) el.setAttribute("href", pin.href);
        el.className = `block rounded-full border-2 border-white bg-[#e0141e] shadow ${pin.big ? "z-10 h-8 w-8" : "h-5 w-5"}`;
        el.title = pin.name;
        el.setAttribute("aria-label", pin.name);
        new ml.Marker({ element: el }).setLngLat([pin.lng, pin.lat]).addTo(made);
      }
    })();
    return () => {
      stopped = true;
      map?.remove();
    };
  }, [pins]);

  if (failed) return <p className="py-4 text-white/70">The map didn&apos;t load. Check your connection and reload the page.</p>;
  return <div ref={box} aria-label="Map" className={`overflow-hidden bg-white/10 ${className}`} />;
}
