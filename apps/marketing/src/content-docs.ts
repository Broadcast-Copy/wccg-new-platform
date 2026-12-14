import type { ShotId } from "@/lib/shots";

/**
 * The PUBLIC documentation (shown only while PUBLIC_DOCS_ENABLED in
 * content.ts is true). These are overviews, written from the member guides in
 * bc-member-docs/guides and docs.json, one per product area, each ending in a
 * link to the full step-by-step guide behind sign-in. They are deliberately
 * not the member guides: no click-by-click procedures, no settings keys.
 * Requirements in the Getting started guide match /download.
 */

export type DocSection = {
  readonly h: string;
  readonly p?: readonly string[];
  readonly list?: readonly string[];
  readonly steps?: readonly string[];
  readonly code?: string;
};

export type DocGuide = {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly audience: string;
  readonly sections: readonly DocSection[];
  readonly shots: readonly ShotId[];
  /** member guides this overview summarises, by title */
  readonly full: readonly string[];
};

export const DOC_GUIDES: readonly DocGuide[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    summary:
      "Install the Broadcast Copy Manager, install your modules from it, and find the Guide on every page of the Production app.",
    audience: "Whoever sets up the first studio PC, usually the engineer.",
    shots: ["manager-home", "manager-updates", "guide-panel"],
    full: ["Installing and updating with the Broadcast Copy Manager", "Page guides in the app"],
    sections: [
      {
        h: "Before you install",
        list: [
          "Windows 10 or 11, 64-bit. That is all the Manager needs: it carries its own runtime and installs for the current user, without administrator rights.",
          "Node.js 18 or newer (22 or 24 recommended) for AirSuite Sync, whose service runs on it. Its installer checks and says plainly if it is missing.",
          "Dante Controller, and Dante Virtual Soundcard set to ASIO at 48 kHz (or any Dante ASIO device), for AirSuite Console. The console never changes routing itself: a person subscribes it in Dante Controller.",
          "The AirSuite Library & Programming service, for AirSuite Production. Production is a client of that service, which owns the format database; you point it at yours when you install.",
        ],
      },
      {
        h: "Install the Manager",
        steps: [
          "Download the Manager from the Download page. Its version, size and SHA-256 checksum are printed beside the button.",
          "Check the file if you like: compare the hash PowerShell gives you with the one on the page.",
          "Unzip it and run the install script inside, Install-BroadcastCopyManager.ps1.",
          "It installs for the current user: the program, your station configuration (created once, never overwritten by a later install), a Start menu shortcut, and a desktop shortcut unless you decline it. It appears in Settings, Apps.",
        ],
        code: "Get-FileHash .\\BroadcastCopyManager-<version>.zip -Algorithm SHA256",
      },
      {
        h: "What the install does not do",
        p: [
          "It adds no services, no scheduled tasks and no firewall rules, puts nothing in Program Files, and changes no audio device or Dante setting. It starts with Windows only if you ask for that.",
        ],
      },
      {
        h: "Install your modules",
        p: [
          "Open the Manager's Updates window. It lists every module the release registry has published, with what is installed on this machine and what is available. Press Install or Update on the one you want.",
          "Each artifact is checked against its published SHA-256 before a single file lands; a missing or different checksum is a refusal. Each module's installer prints what it touches, and ships an uninstaller that reverses it. Nothing installs itself: a person asks, or a script does.",
        ],
      },
      {
        h: "First launch, and the Guide",
        p: [
          "Open Production from the Manager. On every page, press Guide in the title bar, or F1. It opens that page's own walkthrough: first, a coloured line saying whether the page can reach air, then what the page is for, the steps in order, who can do it, and what to be careful with.",
          "Steps that name a control carry Show me, which flashes the control for two seconds and never presses anything. Buttons that change something important take two presses: the first states what will happen, the second does it.",
        ],
      },
    ],
  },
  {
    slug: "daily-log",
    title: "The daily log",
    summary:
      "How tomorrow's log is built every evening, what the validation gate checks, and how a PD edits a day without breaking it.",
    audience: "Program directors, and anyone who wants to know why a day did or did not publish.",
    shots: ["log-validation-gate", "log-change-record", "guide-panel"],
    full: [
      "Build and publish a day's log",
      "Build a Day's Log, step by step",
      "Editing and validating a log",
      "Profiles and the log change record",
    ],
    sections: [
      {
        h: "What happens every evening",
        p: [
          "On a schedule your station sets, the suite generates tomorrow's log from your program clocks and music rules: category picks, rotation and separation, dayparts, rotating pools, imaging, and hard and soft time targets. It merges in the booked spots from that day's traffic file.",
          "It then runs the validation gate over the finished day and publishes it only if nothing fails. A day that already exists is never regenerated, so hand edits survive.",
        ],
      },
      {
        h: "What the gate checks",
        p: [
          "The gate replays each hour the way the player will actually time it, rather than adding up lengths. Every generated day gets every check.",
        ],
        list: [
          "Structure: a complete generated day for that date, every row whole.",
          "Hours: every hour is there, none loses a booked spot or its legal ID, and none runs out of audio early.",
          "Hard times, restrictions and silence: what is pinned stays pinned, what is banned stays out, and no gap is left on the air.",
          "Traffic and network: booked spots are placed or named, and network joins fall where they should.",
        ],
      },
      {
        h: "Looking at it, or stepping in",
        p: [
          "Under Programming, Schedule, the Tomorrow's log tab shows three cards: generated, validated, published, with the evening schedule and the last run beneath. Validate now runs the gate on demand and only reads. Generate tomorrow now builds the day immediately, after a first press that states the plan and a second that does it.",
          "Build a Day's Log is the guided page for building a day further ahead: pick the day, check traffic, generate, validate, edit, publish.",
        ],
      },
      {
        h: "Editing a day",
        p: [
          "The Log Editor changes a day before it airs; tomorrow onward is editable, and today and past days are read-only. You can insert, move, replace, copy an hour, set a hard time, undo and redo.",
          "It refuses what would hurt: rows are never renumbered, played, voice-tracked, hard-timed and stop-set rows cannot be moved or removed, removing a commercial asks for a revenue confirmation, and version checks stop two people overwriting each other.",
          "There is no separate validate-before-save step to forget. Shortly after each saved edit the day is re-validated by the same gate.",
        ],
      },
      {
        h: "Who changed what",
        p: [
          "A change is recorded against the signed-in profile with its reason, in an append-only record. The database itself refuses an update or a delete of that record.",
        ],
      },
    ],
  },
  {
    slug: "traffic",
    title: "Traffic",
    summary:
      "How booked spots reach a day's log, and a tour of the traffic desk from orders to invoices, running beside your current system.",
    audience: "Traffic managers and coordinators.",
    shots: ["traffic-avails", "traffic-orders", "traffic-staged-week"],
    full: ["Traffic section basics", "Inserting traffic"],
    sections: [
      {
        h: "Beside your current system first",
        p: [
          "Build Traffic shows a week's avails from your clocks: sold, free and over. It takes orders, plans and books them with a conflict review, then stages the week and compares it line by line with what your existing traffic system produced for the same week.",
          "The one step that writes into the air log, publish, stays off until the two agree week after week and your administrator enables it. A parity tracker measures your written criteria for retiring the old system, so that decision rests on numbers.",
        ],
      },
      {
        h: "The desk, area by area",
        list: [
          "Orders: new orders against a rate card version; add lines; approve, send back to proposal, promote to contract, or cancel.",
          "Booking rules: overselling and separation breaches are refused by default; overriding takes a planner's extra rights. Bookings for an account on credit hold are refused.",
          "Copy: drafted, approved or retired, assigned to an order with its length checked, with its audio attached.",
          "As-run: import what actually aired, preview it, then apply it.",
          "Make-goods: see what did not air, try a slot, and propose a make-good.",
          "Invoicing, payments and A/R, political requests, and reports.",
        ],
      },
      {
        h: "How spots reach the log",
        p: [
          "At the evening build, each booked spot is placed at its booked hour, break and position. Nothing is quietly dropped: a spot that did not fit its break is named as overflow, a booked spot with no audio in the library is flagged, and an unsold avail stays in the log as a silent row carrying its reason.",
          "A traffic change made on the day never reaches that day's log. Into a day you are editing, traffic is imported with a dry run first that lists every booking's outcome before anything changes.",
        ],
      },
    ],
  },
  {
    slug: "production",
    title: "Production",
    summary:
      "Imaging and its holiday calendar, the optional AI script writer, voice tracking in the VT editor, and scheduled airchecks.",
    audience: "Production directors, imaging staff and voice talent.",
    shots: ["imaging-calendar", "ai-drafts-advisory", "vt-editor"],
    full: ["Imaging with the AI script writer", "Voice tracking in the VT editor", "The recorder: airchecks and skims"],
    sections: [
      {
        h: "Imaging, by type and occasion",
        p: [
          "Every imaging category is a type crossed with an occasion. Types include station ID, sweeper, promo, open, tease, rejoin, closing, liner and stop-set bumper. Occasions are generic, the standard US holidays and observances, and any events your station adds.",
          "The holiday calendar shows the next twelve months with an order-by date for each occasion: its window's start less a lead time. A readiness report sorts upcoming occasions with no imaging into late, order now, in time and on air now. A holiday item never airs outside its dates.",
        ],
      },
      {
        h: "The AI script writer (optional)",
        p: [
          "Beside the script box, Write with AI offers one to five drafts in a tone and length you choose. Each draft shows its length and any CHECK flags: a station ID missing your legal-ID wording, or a number, day or month that is in neither your station facts nor your notes and may have been invented.",
          "A draft only fills the script box. Nothing is saved or sent until a person does it, and what the writer is sent is the station's facts and your request, with no listener or personal data.",
        ],
      },
      {
        h: "Voice tracking",
        p: [
          "The VT / Segue editor records a voice track against the record going out and the record coming up, trims it, and places it on that junction of a day's log. You can preview the whole transition, take and all. Placing a second take never overwrites the first: the old recording is kept and its cart released.",
        ],
      },
      {
        h: "Airchecks and skims",
        p: [
          "The recorder captures airchecks and skims on a schedule from an audio input. It is never in the air chain: it only reads an input and writes files to its own folder. A skim is a short slice at the window's start and at each top of the hour, made for legal-ID and top-of-hour checks. Old captures are pruned by a keep-for setting you choose.",
        ],
      },
    ],
  },
  {
    slug: "music",
    title: "Music",
    summary:
      "The MUSIC section of the Production app, the Music Director role, holds, and the current playlists mailed to DJs.",
    audience: "Music directors and the program directors who work with them.",
    shots: ["holds-guide", "clocks-week-paint"],
    full: ["The MUSIC section and DJ playlists"],
    sections: [
      {
        h: "A section of its own",
        p: [
          "The library and the rest of the music work sit in their own MUSIC section in the left rail, directly under Programming: Library, Holds, Audio Ingest, Bans, Artist Groups, Packets, Rotators, Analysis, Chart Research, the DJ Roster and DJ Playlists. Clocks, the linker, rules, dayparts and the schedule stay in Programming.",
        ],
      },
      {
        h: "The Music Director role",
        p: [
          "A Music Director manages the MUSIC pages and prepares and sends DJ playlists. It cannot edit clocks, rules, the schedule or dayparts, and it cannot generate, edit or publish a day's log.",
          "A ban does nothing until the program director puts it on the priority list in Rules & Goals, so the music director writes the bans and the program director decides whether they apply.",
        ],
      },
      {
        h: "Holds",
        p: [
          "A hold survives every importer: a song in HOLD stays off the air until it is released, and releasing is a deliberate act with a written reason in an append-only journal. The scheduler may pick the song again from the next generated day.",
        ],
      },
      {
        h: "DJ playlists",
        p: [
          "Current songs from the library's categories can be sent to each DJ by email as a playlist, prepared by the Music Director.",
        ],
      },
      {
        h: "Still arriving",
        p: [
          "The music documentation is written as the section is built. The member documentation lists what is covered today.",
        ],
      },
    ],
  },
];

export const guideBySlug = (slug: string): DocGuide | undefined =>
  DOC_GUIDES.find((g) => g.slug === slug);
