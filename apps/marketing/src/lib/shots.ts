/**
 * Every product image on the site, in one table, so a page names a shot by id
 * and never repeats its alt text, size or source.
 *
 * Two folders: public/images/product/ (new, 2026-12-14: see SOURCES.md there
 * for each source file and why it is safe) and public/images/developers/ (the
 * six sanitized renders the Developers page already carried). Each ships as a
 * full-size WebP (up to 1600 px wide) and an 800 px one.
 *
 * Alt text says what is on the screen, not what it proves.
 */

export type ShotId =
  | "readiness-ready"
  | "readiness-checked"
  | "clocks-hour-sheet"
  | "clocks-week-paint"
  | "promotions-calendar"
  | "imaging-calendar"
  | "traffic-orders"
  | "traffic-avails"
  | "holds-guide"
  | "deck-strip"
  | "manager-home"
  | "vt-editor"
  | "log-validation-gate"
  | "log-change-record"
  | "traffic-staged-week"
  | "ai-drafts-advisory"
  | "guide-panel"
  | "manager-updates";

export type ShotInfo = {
  readonly id: ShotId;
  readonly dir: "product" | "developers";
  /** pixels of the file shown (a CROP of one feature region at native resolution) */
  readonly w: number;
  readonly h: number;
  /** an -800.webp exists (only when the crop is wider than 800 px) */
  readonly small: boolean;
  /** stem of the whole-window image behind click-to-enlarge, if it is safe to show */
  readonly full: string | null;
  readonly title: string;
  readonly caption: string;
  readonly alt: string;
};

const s = (
  id: ShotId,
  dir: "product" | "developers",
  w: number,
  h: number,
  small: boolean,
  full: string | null,
  title: string,
  caption: string,
  alt: string,
): ShotInfo => ({ id, dir, w, h, small, full, title, caption, alt });

export const SHOTS: Record<ShotId, ShotInfo> = {
  "readiness-ready": s(
    "readiness-ready",
    "product",
    956,
    228,
    true,
    "readiness-ready",
    "Format Readiness: is this week safe to air?",
    "Every day of the week is judged against the clocks, rotation, on-air events, sync, traffic and library. This is the all-clear state.",
    "The top of the Format Readiness page: a green READY banner saying tomorrow can be built and should publish, with 0 blockers and 0 warnings, then day cards for Monday to Thursday and tabs for overview, clocks, rotation, on-air, changes and library.",
  ),
  "readiness-checked": s(
    "readiness-checked",
    "product",
    630,
    230,
    false,
    "readiness-ready",
    "What was checked",
    "When nothing needs you, the page lists exactly what it looked at: clocks, rotation, on-air, sync, traffic, integrity, library and dayparts.",
    "The Format Readiness checklist: a green tick and the words Nothing needs you, then eight lines for clocks, rotation, on-air, sync, traffic, integrity, library and dayparts, each with what was found.",
  ),
  "clocks-hour-sheet": s(
    "clocks-hour-sheet",
    "product",
    705,
    392,
    false,
    null,
    "A clock, position by position",
    "One hour of the format: air time, length, kind, and the category or cart each position calls for.",
    "Part of the Clocks page: a table of positions 29 to 45 of a 56-position hour with air time, length, kind (Music, Cut or Command), the category or cart called for, and group, at and after columns.",
  ),
  "clocks-week-paint": s(
    "clocks-week-paint",
    "product",
    297,
    610,
    false,
    null,
    "The week, painted onto clocks",
    "Give any hour of any day a clock by painting the week grid. Changes stay staged until the PD saves them.",
    "The Clocks week grid: 24 hour rows by seven days, each cell a coloured clock code, a few outlined as staged changes, with the note 168 of 168 hours assigned, 5 staged, not saved, and Save grid and Discard staged paint buttons.",
  ),
  "promotions-calendar": s(
    "promotions-calendar",
    "product",
    945,
    520,
    true,
    "promotions-calendar",
    "The promotions calendar, month by month",
    "The station's promotional calendar imported from its Word document, shown as the month grid sales and programming already use.",
    "The Promotions Calendar page showing February 2027, Black History, as a month grid with entries such as Valentines give aways begin, Presidents' Day, Tax promos begin and Black History promos end.",
  ),
  "imaging-calendar": s(
    "imaging-calendar",
    "product",
    985,
    395,
    true,
    null,
    "Imaging, with an order-by date for every occasion",
    "The next twelve months of holidays and events, the flight window, the day production must be ordered by, and how much imaging each already has.",
    "The Imaging page Calendar tab: a table listing Halloween, Veterans Day, Thanksgiving, Christmas, Kwanzaa, New Year's and more, each with the day, flight dates, order-by date and how many imaging items exist.",
  ),
  "traffic-orders": s(
    "traffic-orders",
    "product",
    1095,
    415,
    true,
    "traffic-orders",
    "Orders to place, against the week's avails",
    "Build Traffic shows the days of the week with their open avails, and the orders that still need a place, before anything is written.",
    "The Build Traffic page, Orders to place tab: seven day cards each showing 196 of 198 avails free, then a table of four orders with status, sold, booked and spot lines, and plan and book buttons.",
  ),
  "traffic-avails": s(
    "traffic-avails",
    "product",
    1095,
    415,
    true,
    "traffic-avails",
    "Avails straight from the clocks",
    "The stop sets the programming clocks declare, hour by hour: units, sold, free and over.",
    "The Build Traffic page, Avails tab, for one Monday: seven day cards, then a table of stop sets by hour and break showing units, sold, free and over.",
  ),
  "holds-guide": s(
    "holds-guide",
    "product",
    985,
    325,
    true,
    "holds-guide",
    "Holds, kept until a person releases them",
    "A song held from air stays held until it is released, with the reason written into an append-only journal.",
    "The Holds page: an empty holds list, a release form asking why this cart may air again, a checkbox confirming the owner's instruction and a Release hold button.",
  ),
  "deck-strip": s(
    "deck-strip",
    "product",
    1015,
    335,
    true,
    "deck-strip",
    "Three decks, and the transition already armed",
    "The player's deck strip: what is on air, what is armed to follow, and the crossfade programmed on the player's own clock.",
    "The Deck Strip page: Deck A on air with elapsed and remaining time, Deck B armed and coming up next with a crossfade at 6.5 seconds remaining, Deck C free, and a panel describing the armed transition.",
  ),
  "manager-home": s(
    "manager-home",
    "product",
    1200,
    182,
    true,
    null,
    "Broadcast Copy Manager",
    "The station card, and a bar that says two updates are available. Nothing installs until a person presses Review updates.",
    "The Broadcast Copy Manager home: a station card reading WCCG, Fayetteville NC, 104.5 FM, and a bar saying two updates are available with Later and Review updates buttons.",
  ),
  "vt-editor": s(
    "vt-editor",
    "product",
    1200,
    204,
    true,
    "vt-editor",
    "Voice tracks, cut against the records either side",
    "The segue editor shows the outgoing and incoming songs with the segue mark between them.",
    "The VT and Segue editor waveform view: an outgoing song in brown and an incoming song in blue overlapping at a vermilion segue mark, with a ramp-ends marker and a voice-track lane between.",
  ),
  "log-validation-gate": s(
    "log-validation-gate",
    "product",
    1097,
    300,
    true,
    "log-validation-gate",
    "A gate before the log publishes",
    "Tomorrow's log is generated, checked and published as a numbered revision with its SHA-256. A day that fails a check is not published.",
    "Tomorrow's log screen: the day shows PUBLISHED, with Generated, Validated and Published cards (revision r1, 1,154 rows, a SHA-256), and buttons to generate now, validate now and refresh.",
  ),
  "log-change-record": s(
    "log-change-record",
    "product",
    1190,
    290,
    true,
    "log-change-record",
    "Every edit, on the record",
    "The Log Editor records each change against the signed-in profile with its reason, in an append-only record.",
    "The Log Editor with a day's log rows and, on the right, a Who changed what list showing two removals, one flagged as made with no profile signed in.",
  ),
  "traffic-staged-week": s(
    "traffic-staged-week",
    "product",
    1095,
    525,
    true,
    "traffic-staged-week",
    "Traffic staged beside your system",
    "The week's traffic files are staged and compared line by line with your current system. Publishing stays off until switched on.",
    "Build Traffic, Stage and publish tab: seven day cards, then a table of each day's file with spot counts, compare result, staged and current, and publish_disabled on every day.",
  ),
  "ai-drafts-advisory": s(
    "ai-drafts-advisory",
    "product",
    820,
    485,
    true,
    "ai-drafts-advisory",
    "AI drafts, flagged and never saved alone",
    "The optional imaging writer offers drafts, marks anything possibly invented with a CHECK flag, and saves nothing until a person does.",
    "Imaging, Create and schedule: three AI drafts for a Halloween sweeper with Use this buttons; the third is outlined and carries a CHECK flag because it names a day not in the notes.",
  ),
  "guide-panel": s(
    "guide-panel",
    "product",
    360,
    600,
    false,
    "guide-panel",
    "A guide on every page",
    "The Guide button or F1 opens the page's own walkthrough: what it does to air, and the steps in order.",
    "The Guide panel for the Log Editor: a line saying Affects air later, nothing plays now, a short description, and numbered Do this steps each with a Show me link.",
  ),
  "manager-updates": s(
    "manager-updates",
    "product",
    995,
    330,
    true,
    null,
    "Updates checked against a checksum",
    "The Manager lists what is installed and what is available, and verifies every artifact against its published SHA-256 before installing it.",
    "The Broadcast Copy Manager's Updates window listing two installed modules with versions and sizes; the Manager's own entry says every artifact is verified against its published sha256, installs per user without admin rights, and also runs headless.",
  ),
};

export const shotSrc = (s: ShotInfo, small = false): string =>
  `/images/${s.dir}/${s.id}${small && s.small ? "-800" : ""}.webp`;

/** The whole-window image, or the crop itself when no clean full window exists. */
export const shotFull = (s: ShotInfo): string | null =>
  s.full ? `/images/${s.dir}/${s.full}-full.webp` : null;
