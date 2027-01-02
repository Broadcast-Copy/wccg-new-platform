/**
 * How each show looks on the homepage. Colors come from WCCG's own show
 * graphics, so the site, the posts and the street all match.
 */
export interface ShowLook {
  /** Short name in the big lettering. */
  title: string;
  bg: string;
  fg: string;
  image?: {
    src: string;
    /** A cut-out stands on the color; a photo fills the side of the band. */
    kind: "cutout" | "photo";
    position?: string;
  };
}

const BLACK = "#000000";
const WHITE = "#ffffff";

const LOOKS: Record<string, ShowLook> = {
  show_bootleg_kev: { title: "Bootleg Kev", bg: "#2626F0", fg: WHITE, image: { src: "/images/on-air/bootleg-kev.webp", kind: "cutout" } },
  show_streetz_morning: { title: "Yung Joc and Streetz", bg: "#FFD400", fg: BLACK, image: { src: "/images/on-air/streetz.webp", kind: "cutout" } },
  show_streetz_weekend_countdown: { title: "Streetz Weekend", bg: "#FFD400", fg: BLACK, image: { src: "/images/on-air/streetz.webp", kind: "cutout" } },
  show_way_up_angela_yee: { title: "Way Up", bg: "#FF2E88", fg: BLACK, image: { src: "/images/on-air/angela-yee.webp", kind: "cutout" } },
  show_mixsquad_radio: { title: "The Mix Squad", bg: "#E6151B", fg: WHITE },
  show_posted_corner: { title: "Posted on the Corner", bg: "#3B0F5C", fg: WHITE, image: { src: "/images/hosts/incognito.png", kind: "photo", position: "35% 20%" } },
  show_deja_vu: { title: "Deja Vu", bg: "#1CBFAE", fg: BLACK },
  show_gogo_mix: { title: "Crank", bg: "#FF6A00", fg: BLACK, image: { src: "/images/on-air/shorty-corleone.webp", kind: "cutout" } },
  show_sunday_snacks: { title: "Sunday Snacks", bg: "#1B2A6B", fg: WHITE, image: { src: "/images/WRIGHT-BROS.png", kind: "photo" } },
  show_marvin_sapp: { title: "Marvin Sapp Radio", bg: "#5A0F1C", fg: WHITE, image: { src: "/images/on-air/marvin-sapp.webp", kind: "photo" } },
  show_grace_plus_nothing: { title: "Grace Plus Nothing", bg: "#FFD400", fg: BLACK },
  show_progressive_mbc: { title: "Progressive Missionary Baptist Church", bg: "#1CBFAE", fg: BLACK },
  show_lewis_chapel: { title: "Lewis Chapel Baptist Church", bg: "#5A0F1C", fg: WHITE },
  show_praise_mix: { title: "Praise Mix", bg: "#FF6A00", fg: BLACK },
};

const SUNDAY_SERVICE: Pick<ShowLook, "bg" | "fg"> = { bg: "#1B2A6B", fg: WHITE };
const MUSIC: Pick<ShowLook, "bg" | "fg"> = { bg: WHITE, fg: BLACK };

/** The 5 PM set takes the face of whoever is mixing. */
const MIX_DJ_PHOTOS: Record<string, string> = {
  "DJ Killa Ko": "/images/hosts/dj-killako.png",
  "DJ Wolf": "/images/hosts/dj-wolf.png",
  "DJ Chuck T": "/images/hosts/dj-chuck-t.png",
};

export function lookFor(block: { showId: string; showName: string; hostNames: string }): ShowLook {
  if (block.showId === "show_mixsquad_radio") {
    const photo = MIX_DJ_PHOTOS[block.hostNames];
    return { ...LOOKS.show_mixsquad_radio, image: photo ? { src: photo, kind: "photo" } : undefined };
  }
  if (block.showName === "Sunday Gospel Caravan") return { ...LOOKS.show_praise_mix, title: block.showName };
  const base = block.showId.startsWith("show_general_programming") ? MUSIC : SUNDAY_SERVICE;
  return LOOKS[block.showId] ?? { title: block.showName, ...base };
}

/** Music hours have no show page of their own. */
export function hasShowPage(showId: string): boolean {
  return !showId.startsWith("show_general_programming");
}
