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
  /** pixels of the full-size file */
  readonly w: number;
  readonly h: number;
  /** pixels of the 800 px file */
  readonly h800: number;
  readonly title: string;
  readonly caption: string;
  readonly alt: string;
};

const s = (
  id: ShotId,
  dir: "product" | "developers",
  w: number,
  h: number,
  h800: number,
  title: string,
  caption: string,
  alt: string,
): ShotInfo => ({ id, dir, w, h, h800, title, caption, alt });

export const SHOTS: Record<ShotId, ShotInfo> = {
  "readiness-ready": s(
    "readiness-ready",
    "product",
    1600,
    900,
    450,
    "Format Readiness: is this week safe to air?",
    "Every day of the week is judged against the clocks, rotation, on-air events, sync, traffic and library. This is the all-clear state.",
    "The Format Readiness page of the Production app. A green READY banner says tomorrow can be built and should publish, with 0 blockers and 0 warnings. Seven day cards run across the top, tabs for clocks, rotation, on-air, changes and library sit below, and an overview checklist lists what was checked.",
  ),
  "clocks-hour-sheet": s(
    "clocks-hour-sheet",
    "product",
    1600,
    867,
    433,
    "A clock, position by position",
    "One hour of the format as a two-column sheet: kind, category or cut, and timing for every position, with the fill against 60:00 at the foot.",
    "The Clocks page of the Production app showing one hour of a clock in two columns of 28 positions each. Every row has an air time, a length, a kind such as Music, Cut or Command, and the category or cart it calls for. A list of clocks is on the left.",
  ),
  "clocks-week-paint": s(
    "clocks-week-paint",
    "product",
    1600,
    867,
    433,
    "The week, painted onto clocks",
    "Assign a clock to any hour of any day by painting the week grid. Staged changes are held until the PD saves them.",
    "The Clocks page with the week grid on the left: 24 rows of hours across seven days, each cell a coloured clock code, some outlined as staged changes. The clock being edited is open to the right.",
  ),
  "promotions-calendar": s(
    "promotions-calendar",
    "product",
    1600,
    1100,
    550,
    "The promotions calendar, month by month",
    "The station's promotional calendar imported from its Word document, shown as the month grid the sales and programming teams already use.",
    "The Promotions Calendar page showing February 2027 as a month grid with entries such as Valentine's giveaways, Presidents' Day, tax promos and Black History promos, and promotion, giveaway and remote boxes beneath it.",
  ),
  "imaging-calendar": s(
    "imaging-calendar",
    "product",
    1600,
    1100,
    550,
    "Imaging, with an order-by date for every occasion",
    "The next twelve months of holidays and station events, the day production must be ordered by, and how much imaging each already has.",
    "The Imaging page, Calendar tab. A table lists upcoming occasions such as Halloween, Veterans Day, Thanksgiving and Christmas with the day, the flight window, the order-by date and how many imaging items exist. Below it is the list of standard occasions with their rules and cart bands.",
  ),
  "traffic-orders": s(
    "traffic-orders",
    "product",
    1340,
    900,
    537,
    "Orders to place, against the week's avails",
    "Build Traffic shows the orders flighting this week, which are booked, and which still need a place, with a dry run before anything is written.",
    "The Build Traffic page of the Production app, Orders to place tab. Seven day cards run across the top, each showing spots and open avails. A table lists four orders with status, sold, booked and the lines of each. Buttons for plan, book and edit sit underneath.",
  ),
  "traffic-avails": s(
    "traffic-avails",
    "product",
    1340,
    900,
    537,
    "Avails straight from the clocks",
    "The stop sets the programming clocks declare, hour by hour: how many units, how many sold, how many free.",
    "The Build Traffic page, Avails tab, for one Monday. A table of stop sets by hour and break shows units, sold, free and over. The left rail lists the traffic section: orders, advertisers, agencies, rate cards, daily log, invoicing and reports.",
  ),
  "holds-guide": s(
    "holds-guide",
    "product",
    1600,
    1000,
    500,
    "Holds, with the Guide open beside them",
    "A song held from air stays held until a person releases it, with a reason written into an append-only journal. The Guide says what each step does.",
    "The Holds page of the Production app with the Guide panel open on the right. The panel is headed Affects air later, nothing plays now, and lists seven numbered steps, each with a Show me link. The music section of the left rail is expanded.",
  ),
  "deck-strip": s(
    "deck-strip",
    "product",
    1340,
    900,
    537,
    "Three decks, and the transition already armed",
    "The on-air player's deck strip in the Production app: what is on air, what is armed to follow, and the crossfade programmed on the player's own clock.",
    "The Deck Strip page under On-Air. Deck A is on air with its elapsed and remaining time, deck B is armed as coming up next with a crossfade at 6.5 seconds remaining, and deck C is free. Beneath are the armed transition and the cued-next list.",
  ),
  "manager-home": s(
    "manager-home",
    "product",
    1280,
    880,
    550,
    "Broadcast Copy Manager",
    "The station card, the plant's status in plain lines, and a bar that says two updates are available. Nothing installs until a person presses Review updates.",
    "The Broadcast Copy Manager window. A station card reads WCCG, Fayetteville NC, 104.5 FM. A Plant list shows tomorrow's log published as r1, traffic ok today and tomorrow. A bar at the top says two updates are available, with Later and Review updates buttons.",
  ),
  "vt-editor": s(
    "vt-editor",
    "product",
    1500,
    1080,
    576,
    "Voice tracks, cut against the records either side",
    "The VT / Segue editor shows each hour's scheduled audio, the junction rows, and the outgoing and incoming songs with the segue mark.",
    "The VT and Segue editor. A grid of 24 hours shows scheduled audio per hour. Below it a list of log rows has junction and VT placed markers, and at the bottom two waveforms, an outgoing song in brown and an incoming one in blue, meet at a segue point.",
  ),
  "log-validation-gate": s(
    "log-validation-gate",
    "developers",
    1481,
    833,
    450,
    "A gate before the log publishes",
    "Tomorrow's log is generated, checked and published as a numbered revision with its SHA-256. A day that fails a check is not published.",
    "Tomorrow's log screen in the Production app: the day shows PUBLISHED, with Generated, Validated and Published cards (revision r1, 1,154 rows, a SHA-256), and below them the checks, hour by hour, and the warnings the day still carries.",
  ),
  "log-change-record": s(
    "log-change-record",
    "developers",
    1340,
    754,
    450,
    "Every edit, on the record",
    "The Log Editor records each change against the signed-in profile with its reason, in an append-only change record.",
    "The Log Editor with a day's log in a grid; the side panel shows the reason field and the append-only list of who changed what, including one change flagged as made with no profile signed in.",
  ),
  "traffic-staged-week": s(
    "traffic-staged-week",
    "developers",
    1226,
    690,
    450,
    "Traffic staged beside your system",
    "The week's traffic files are staged and compared line by line with your current traffic system. Publishing stays off until the station switches it on.",
    "Build Traffic: seven day cards for the week, then a table of each day's file with its spot counts, the comparison result, staged, and publish_disabled on every day.",
  ),
  "ai-drafts-advisory": s(
    "ai-drafts-advisory",
    "developers",
    1600,
    900,
    450,
    "AI drafts, flagged and never saved alone",
    "The optional imaging writer offers drafts, marks anything that may be invented with a CHECK flag, and saves nothing until a person does.",
    "Imaging, Create and schedule: a Halloween sweeper with three AI drafts; the third is outlined and carries a CHECK flag because it names a day that was not in the notes.",
  ),
  "guide-panel": s(
    "guide-panel",
    "developers",
    1600,
    900,
    450,
    "A guide on every page",
    "The Guide button or F1 opens the page's own walkthrough: what it does to air, the steps in order, and Show me for each one.",
    "The Log Editor with the Guide panel open on the right: it says the page affects air later and nothing plays now, then lists numbered steps, each with a Show me link.",
  ),
  "manager-updates": s(
    "manager-updates",
    "developers",
    1108,
    623,
    450,
    "Updates checked against a checksum",
    "The Manager lists what is installed and what is available, and verifies every artifact against its published SHA-256 before installing it.",
    "The Broadcast Copy Manager's Updates window listing two installed modules with their versions and sizes; the Manager's own entry says every artifact is verified against its published sha256, installs per user without admin rights, and also runs headless.",
  ),
};

export const shotSrc = (s: ShotInfo, small = false): string =>
  `/images/${s.dir}/${s.id}${small ? "-800" : ""}.webp`;
