import { ArtistTheme } from "@/components/artists/artist-theme";

export const metadata = {
  title: "For independent artists",
  description: "Send your music to WCCG 104.5 FM and see every time your song plays on the air.",
};

export default function ArtistsLayout({ children }: { children: React.ReactNode }) {
  return <ArtistTheme>{children}</ArtistTheme>;
}
