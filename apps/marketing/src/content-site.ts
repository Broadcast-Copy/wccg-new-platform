import type { ShotId } from "@/lib/shots";

/**
 * Copy for the 2026-12-14 redesign: products, the day timeline, roles, the
 * case study. Rule for everything here: only what content.ts, the product
 * sheet, the Developers page, or the suite's own docs (wccg-airsuite/docs)
 * already say. No invented numbers, customers, quotes, awards, integrations or
 * prices. Where a feature is optional or off until a station switches it on,
 * the sentence says so. The sources are named in REDESIGN-2026-12-14.md.
 */

/* ------------------------------------------------------------------ */
/*  Products                                                           */
/* ------------------------------------------------------------------ */

export type Product = {
  readonly slug: string;
  readonly name: string;
  /** one line for cards */
  readonly tagline: string;
  readonly title: string;
  readonly lede: string;
  /** items with `shots` become alternating text/image rows; the rest sit in a compact grid */
  readonly does: readonly { readonly h: string; readonly b: string; readonly shots?: readonly ShotId[] }[];
  /** the large image under the heading */
  readonly hero: ShotId;
  readonly who: readonly string[];
  readonly fits: string;
  readonly note?: string;
  readonly cardShot: ShotId;
};

export const PRODUCTS: readonly Product[] = [
  {
    slug: "airsuite-on-air",
    name: "AirSuite On-Air",
    tagline: "The playout: three decks, the program log, hotkeys and live copy in one window.",
    cardShot: "deck-strip",
    hero: "deck-strip",
    title: "Playout that runs beside your current automation until you trust it.",
    lede: "AirSuite On-Air is the on-air player. It plays the log the Production app publishes, hands one song to the next on the audio clock, and keeps a muted shadow mode so it can run next to the system you have now.",
    does: [
      {
        h: "Three decks and a program log",
        b: "The log shows air time projected from what is actually playing, not only what was scheduled. The next transition is already armed on the player's own clock, so a dropped message or a closed window cannot make it late.",
        shots: ["deck-strip"],
      },
      {
        h: "Sample-accurate segues",
        b: "Hand-overs are scheduled on the audio clock rather than on a timer, and voice tracks carry a copy of both records' own audio at their ends so the player can cut rather than fade.",
        shots: ["vt-editor"],
      },
      {
        h: "Hotkeys, imaging and live copy",
        b: "Pads found by colour, an effect on a pad in one press, and copy that arrives on its cue, with a pacing gutter. A break is assembled beat by beat with its running time.",
      },
      {
        h: "An audition bus that cannot reach the transmitter",
        b: "Listening to a row or a segue while you work happens on a monitor output. It is not on the air path.",
      },
      {
        h: "Muted shadow mode",
        b: "On-Air runs beside your current automation, silent, until you trust it. Nothing reaches air until you switch it on, one piece at a time.",
      },
    ],
    who: ["Board operators and jocks", "Program directors", "Engineers who commission the air chain"],
    fits: "On-Air pulls each published day from the Production app's library service and promotes it for future days only; it never rewrites today. Voice tracks come from the VT editor, spots from the traffic desk, and the plant's status shows in Studio Control and the Manager.",
    note: "The screens on this page are the Production app's On-Air and VT sections, which read the player. They are real captures with private details blurred or removed.",
  },
  {
    slug: "production",
    name: "Production",
    tagline: "The daily log, clocks, library, rotation and PD insights, as one native Windows app.",
    cardShot: "clocks-hour-sheet",
    hero: "readiness-ready",
    title: "The back half of the station: clocks, the library and tomorrow's log.",
    lede: "Production is the program director's app. Clocks and dayparts are built by rule, tomorrow's log is generated from them every evening, and nothing publishes until a validation gate passes. Every page has its own guide.",
    does: [
      {
        h: "Clocks and the week grid",
        b: "A clock is an hour as positions: kind, category or cut, timing. The week grid assigns a clock to any hour of any day, with staged changes held until the PD saves them and the fill checked against 60:00.",
        shots: ["clocks-hour-sheet", "clocks-week-paint"],
      },
      {
        h: "Tomorrow's log, built and gated",
        b: "Built every evening from the clocks, music rules and that day's traffic file, then checked hour by hour: structure, hours, hard times, restrictions, silence, traffic and network. It publishes as a numbered revision with its SHA-256, or it does not publish.",
        shots: ["log-validation-gate"],
      },
      {
        h: "Format Readiness",
        b: "Looks at the whole coming week and says which days will build and which would be refused, and why, before the evening arrives.",
        shots: ["readiness-ready", "readiness-checked"],
      },
      {
        h: "A log editor that re-checks every change",
        b: "Insert, move, replace, copy an hour, set a hard time. Buttons take two presses: the first says exactly what will happen. Every saved edit is re-validated and recorded against the signed-in profile with its reason.",
        shots: ["log-change-record"],
      },
      {
        h: "Library, rotation and holds",
        b: "Music rules, rotation and separation, rotating pools, bans that need the PD's priority, and holds that stay held until a person releases them with a written reason.",
        shots: ["holds-guide"],
      },
      {
        h: "Promotions, imaging and voice tracking",
        b: "A promotions calendar checked against the year's dates and exported to Word, an imaging calendar with an order-by date per occasion, an optional AI script writer whose drafts are advisory, and a VT editor.",
        shots: ["promotions-calendar", "imaging-calendar"],
      },
    ],
    who: ["Program directors and music directors", "Production and imaging staff", "Station owners who want the log to just happen"],
    fits: "Production is a client of the library service, which owns the format database. It feeds On-Air with published days, takes booked spots from the traffic desk, and shows its status in Studio Control and the Manager.",
  },
  {
    slug: "traffic",
    name: "Traffic desk",
    tagline: "Orders, copy, avails, as-run, make-goods and invoicing, beside your current system.",
    cardShot: "traffic-orders",
    hero: "traffic-orders",
    title: "A traffic desk that runs beside yours until the numbers agree.",
    lede: "The traffic section covers a traffic department's working day, from orders to invoices. It starts beside your current traffic system. The one step that writes spots into the air log stays off until you switch it on.",
    does: [
      {
        h: "Avails from the clocks",
        b: "The stop sets the programming clocks declare, hour by hour: units, sold, free and over. Selling against the real clock, not a spreadsheet copy of it.",
        shots: ["traffic-avails"],
      },
      {
        h: "Orders, planned and booked with a conflict review",
        b: "Orders are written against a rate card version, planned as a dry run first, then booked. Overselling and separation breaches are refused by default, and overriding takes a planner's extra rights.",
        shots: ["traffic-orders"],
      },
      {
        h: "Compared line by line",
        b: "Each week is staged and compared with what your existing traffic system produced for the same week. A parity tracker measures your own written criteria, so retiring the old system rests on numbers.",
        shots: ["traffic-staged-week"],
      },
      {
        h: "Copy, as-run and make-goods",
        b: "Copy is drafted, approved and assigned to an order with its length checked. What aired is imported, previewed and applied. What did not air is listed, and a make-good is proposed against a slot for a person to approve.",
      },
      {
        h: "Invoicing, payments and reports",
        b: "Invoices, payments, A/R, credit holds, political requests and reports, with as-run, affidavits and spot logs exportable as CSV.",
      },
    ],
    who: ["Traffic managers and traffic coordinators", "Sales managers who need the real avails", "Owners and GMs who want the old system retired on evidence"],
    fits: "Booked spots reach a day's log at the evening build, or are imported into a day being edited with a dry run first. Spots that overflow or lack audio are named, never quietly dropped.",
    note: "Advertiser names in the screens are test data. Publishing from this desk is off until a station turns it on.",
  },
  {
    slug: "studio-control",
    name: "Studio Control & Manager",
    tagline: "The plant on one native board, and one download that installs and updates the rest.",
    cardShot: "manager-updates",
    hero: "manager-home",
    title: "See the whole plant, and keep it current without surprises.",
    lede: "Studio Control puts every machine and service in the station on one native board. The Broadcast Copy Manager is the one download: it installs and updates each module from a release registry and checks every file against its published SHA-256.",
    does: [
      {
        h: "Every machine and service on one board",
        b: "Status for the plant in plain lines. Machine commands take two presses: the first states what will happen.",
      },
      {
        h: "Recorder, command table and a recycle bin",
        b: "A scheduled air-check recorder for airchecks and top-of-hour skims, the station command table, and library deletes that go to a recycle bin.",
      },
      {
        h: "One install, per user",
        b: "The Manager installs without administrator rights and adds no services, scheduled tasks or firewall rules. A module's installer prints what it touches and ships an uninstaller that reverses it.",
        shots: ["manager-home"],
      },
      {
        h: "Updates a person asks for",
        b: "The Updates window lists what is installed and what is available. Nothing installs itself: a person presses Update, or a script asks. A download that does not match its checksum is discarded.",
        shots: ["manager-updates"],
      },
      {
        h: "Scripted rollouts",
        b: "The same pipeline runs headless from a command line for an engineer's own rollout, exiting 0 when the module installed and verified and 1 when it did not.",
      },
    ],
    who: ["Chief engineers and IT", "Station owners who want to know what is installed where", "Anyone commissioning a new studio PC"],
    fits: "The Manager launches Production, On-Air and the other modules and shows tomorrow's log and traffic readiness on its status lines. Its downloads are on the Download page, each with its checksum beside it.",
    note: "Studio Control itself is not pictured: its captures carry machine names and addresses and were left out.",
  },
];

export const productBySlug = (slug: string): Product | undefined =>
  PRODUCTS.find((p) => p.slug === slug);

/* ------------------------------------------------------------------ */
/*  How a day runs itself                                              */
/* ------------------------------------------------------------------ */

export type DayStep = {
  /** one concrete sentence for the home page strip */
  readonly short: string;
  readonly n: string;
  readonly when: string;
  readonly h: string;
  readonly b: string;
};

export const DAY_STEPS: readonly DayStep[] = [
  {
    n: "01",
    when: "Evening, on your schedule",
    h: "Build",
    short: "Tomorrow's log is generated from your clocks, music rules and that day's traffic file.",
    b: "Tomorrow's log is generated from your clocks, music rules and that day's traffic file. A final pass tops up any local hour that would run out of audio before the clock reaches its top.",
  },
  {
    n: "02",
    when: "Straight after",
    h: "Validate",
    short: "The gate replays every hour as the player will time it, and a day that fails a check is not published.",
    b: "The gate replays every hour the way the player will time it, then checks structure, hours, hard times, restrictions, silence, traffic and network. A day that fails a check is not published, and the report says which check and where.",
  },
  {
    n: "03",
    when: "Only if it passes",
    h: "Publish",
    short: "A passing day is published as a numbered revision with its SHA-256; a refused run retries itself later that evening.",
    b: "The day is published as a numbered revision with its SHA-256. If a run is refused, the service retries by itself later the same evening. Nobody has to press a button.",
  },
  {
    n: "04",
    when: "Before it is needed",
    h: "On-air adoption",
    short: "The on-air player pulls each published day, future days only, and never rewrites today.",
    b: "The on-air player pulls each published day and promotes it for future days only. Today is never rewritten under the player.",
  },
  {
    n: "05",
    when: "After it airs",
    h: "Make-goods",
    short: "What aired is checked against what was booked; what did not air is listed, with a make-good for a person to approve.",
    b: "What aired is imported against the booked spots. What did not air is listed, and a make-good is proposed for a person to approve.",
  },
  {
    n: "06",
    when: "Whenever it matters",
    h: "Alerts",
    short: "If a day does not publish, the owner hears at once, with the stage and the reason.",
    b: "If a day does not publish, the owner hears at once, with the stage, the reason and the failed checks. Rechecks run at 23:30 for tomorrow and 06:00 for today, and a 14-day look-ahead warns when a clock position is about to have nothing to play.",
  },
];

export const DAY_CAVEATS = [
  "Hand edits survive: a day that already exists is never regenerated by the evening build.",
  "Alerts are always recorded. They are mailed to the owner once the station arms the mail, which ships switched off.",
  "A rebuild when categories change is available too, and is off until the station turns it on.",
  "People still decide what airs. The software does the rounds, and tells someone when it cannot.",
] as const;

/* ------------------------------------------------------------------ */
/*  Roles                                                              */
/* ------------------------------------------------------------------ */

export type Role = {
  readonly id: string;
  readonly name: string;
  readonly headline: string;
  readonly body: string;
  readonly points: readonly string[];
  readonly links: readonly { readonly href: string; readonly label: string }[];
};

export const ROLES: readonly Role[] = [
  {
    id: "program-directors",
    name: "For program directors",
    headline: "Your format, written down once, and tomorrow's log built from it.",
    body: "Clocks and dayparts are rules you edit, not a log you rebuild by hand. The log is built every evening, and you see what would be refused days before it matters.",
    points: [
      "Clocks, the week grid, rules and goals in one app",
      "Format Readiness warns about a week's risks ahead of the evening build",
      "A log editor that re-checks every change and records who made it",
      "Rotation, holds and song-by-song spin counts in PD Insights",
    ],
    links: [
      { href: "/products/production/", label: "The Production app" },
      { href: "/documentation/daily-log/", label: "Daily log guide" },
    ],
  },
  {
    id: "traffic-managers",
    name: "For traffic managers",
    headline: "Run the desk beside your current system, and retire it on evidence.",
    body: "Avails come straight from the clocks. Weeks are staged and compared line by line with your existing system, and publishing into the log stays off until you decide.",
    points: [
      "Orders, copy, as-run, make-goods and invoicing in one desk",
      "Overselling and separation breaches refused by default",
      "Spots that overflow or lack audio are named in the log, not dropped",
      "Reports and affidavits export as CSV",
    ],
    links: [
      { href: "/products/traffic/", label: "The traffic desk" },
      { href: "/documentation/traffic/", label: "Traffic guide" },
    ],
  },
  {
    id: "engineers",
    name: "For engineers",
    headline: "Native apps, local services, and a record of everything that changed.",
    body: "The studio apps are native Windows programs and the services run on your own network. Installs are per user with a checksum on every artifact, and changes to the log are kept in an append-only record.",
    points: [
      "No administrator rights, no services or firewall rules added by the Manager",
      "Headless installs for scripted rollouts, with exit codes",
      "Console outputs ship switched off, and the audition bus cannot reach the transmitter",
      "Studio Control, a scheduled air-check recorder and the station command table",
    ],
    links: [
      { href: "/products/studio-control/", label: "Studio Control and Manager" },
      { href: "/developers/", label: "The Developers page" },
      { href: "/security/", label: "Security" },
    ],
  },
  {
    id: "owners-and-gms",
    name: "For owners and GMs",
    headline: "A station that keeps its own log, and tells you when it cannot.",
    body: "The point is fewer 6 a.m. surprises. The log is validated before it publishes, a refused day alerts you the same evening, and you move over one piece at a time with the old system still running.",
    points: [
      "Validation before publish, and an owner alert when a day does not",
      "Runs beside your current automation and traffic until you switch each on",
      "White-glove onboarding for early customers",
      "Your own domain, your stream host and your first-party audience data",
    ],
    links: [
      { href: "/how-a-day-runs-itself/", label: "How a day runs itself" },
      { href: "/case-studies/wccg-1045-fm/", label: "WCCG 104.5 FM" },
      { href: "/pricing/", label: "Pricing and onboarding" },
    ],
  },
];

/* ------------------------------------------------------------------ */
/*  Case study: WCCG 104.5 FM                                          */
/* ------------------------------------------------------------------ */

export const CASE_STUDY = {
  station: "WCCG 104.5 FM",
  place: "Fayetteville, NC",
  /** what runs there, each line already stated in content.ts or the docs */
  runs: [
    "Playout through AirSuite On-Air on the station's own on-air machine.",
    "The station's website on its own domain, with a player, programming grid and on-demand library.",
    "Tomorrow's log built every evening in the Production app, gated, and published as a numbered revision.",
    "Streams, shows and hosts managed in one grid that drives the site and the player.",
    "Listener loyalty and community tools whose balances are server-authoritative.",
  ],
  learned: [
    {
      h: "A gate catches what a person would find at 6 a.m.",
      b: "The validation gate replays each hour as the player will time it, so a short hour or a spot that would be cut at the top of the hour is found the evening before, not on air.",
    },
    {
      h: "A refused day has to reach someone",
      b: "Owner alerts and the 14-day look-ahead came from the station's own refused days: a day that does not publish now says so the same evening, with the reason.",
    },
    {
      h: "Hours that ran out of audio",
      b: "The hour top-up pass was written after the generator produced hours that ended before the clock reached its top. It now fills them with songs chosen by the generator's own rules, before the gate looks.",
    },
  ],
} as const;
