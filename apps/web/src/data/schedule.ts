/**
 * The week on 104.5, as it airs. Hours come from the Library clocks for the week
 * of January 4, 2027. Migration 127 puts the same hours in the database.
 */

export interface ScheduleBlock {
  showId: string;
  showName: string;
  hostNames: string;
  startTime: string; // "HH:mm" 24hr
  endTime: string;   // "HH:mm" 24hr
  crossesMidnight?: boolean;
}

export interface DaySchedule {
  day: string;
  dayShort: string;
  dayIndex: number; // 0 = Sunday, 1 = Monday, ..., 6 = Saturday
  blocks: ScheduleBlock[];
  /** Optional daily theme (weekday only) */
  dayPartTheme?: {
    name: string;
    description: string;
    mixShowTimes: string;
  };
}

// ─── Station Programming Notes ──────────────────────────────────────
export const PROGRAMMING_NOTES = {
  accuweather: "ACCUWEATHER — Up to the minute weather forecast at :30 after each hour till 5pm",
  abcNews: "ABC ONE NEWS — Hourly and Breaking News at :55 after each hour till 6pm",
};

function block(
  startTime: string,
  endTime: string,
  showId: string,
  showName: string,
  hostNames = "",
): ScheduleBlock {
  return { showId, showName, hostNames, startTime, endTime, crossesMidnight: endTime === "00:00" };
}

const MUSIC = "Hip Hop and R&B";

// ─── Weekdays ────────────────────────────────────────────────────

/** `mixDj` is whoever has the 5 PM Mix Squad set that day. */
function weekday(mixDj: string | null): ScheduleBlock[] {
  const music = "show_general_programming_weekday";
  return [
    block("00:00", "04:00", "show_bootleg_kev", "The Bootleg Kev Show", "Bootleg Kev"),
    block("04:00", "06:00", music, MUSIC),
    block("06:00", "10:00", "show_streetz_morning", "Streetz Morning Takeover", "Yung Joc, Mz Shyneka and Shawty Shawty"),
    block("10:00", "14:00", "show_way_up_angela_yee", "Way Up with Angela Yee", "Angela Yee"),
    ...(mixDj
      ? [
          block("14:00", "17:00", music, MUSIC),
          block("17:00", "19:00", "show_mixsquad_radio", "The Mix Squad", mixDj),
        ]
      : [block("14:00", "19:00", music, MUSIC)]),
    block("19:00", "00:00", "show_posted_corner", "Posted on the Corner", "Incognito"),
  ];
}

// ─── Weekday themes ─────────────────────────────────────────────

const WEEKDAY_THEMES: Record<number, { name: string; description: string }> = {
  1: { name: "More Music Mondays", description: "Music added from the weekend introduced to the work week." },
  2: { name: "Two for Tuesdays", description: "Two songs by your favorite artist or producer." },
  3: { name: "Women Crush Wednesdays", description: "Female positive and specific programming." },
  4: { name: "Throwback Thursdays", description: "Flashbacks, approximately 10 years back." },
  5: { name: "Free-Fall Fridays", description: "Introduction of new music. Open mix show playlists after 7pm." },
};

// ─── Saturday ────────────────────────────────────────────────────

const SATURDAY_BLOCKS: ScheduleBlock[] = [
  block("00:00", "08:00", "show_general_programming_sat_overnight", MUSIC),
  block("08:00", "10:00", "show_streetz_weekend_countdown", "Streetz Morning Takeover: Weekend", "Yung Joc, Mz Shyneka and Shawty Shawty"),
  block("10:00", "14:00", "show_general_programming_sat_overnight", MUSIC),
  block("14:00", "18:00", "show_deja_vu", "The Deja Vu Show"),
  block("18:00", "00:00", "show_general_programming_sat_overnight", MUSIC),
];

// ─── Sunday ──────────────────────────────────────────────────────

const SUNDAY_BLOCKS: ScheduleBlock[] = [
  block("00:00", "06:00", "show_general_programming_sunday", MUSIC),
  block("06:00", "08:00", "show_praise_mix", "Praise Mix"),
  block("08:00", "09:00", "show_grace_plus_nothing", "Grace Plus Nothing Ministries", "Apostle Anthony Monds"),
  block("09:00", "10:00", "show_praise_mix", "Sunday Gospel Caravan"),
  block("10:00", "12:00", "show_marvin_sapp", "The Marvin Sapp Radio Show", "Bishop Marvin Sapp"),
  block("12:00", "13:00", "show_family_fellowship", "Family Fellowship Worship Center"),
  block("13:00", "14:00", "show_progressive_mbc", "Progressive Missionary Baptist Church", "Rev. F. Bernard Fuller"),
  block("14:00", "15:00", "show_lewis_chapel", "Lewis Chapel Baptist Church", "Pastor Christopher Stackhouse"),
  block("15:00", "17:00", "show_general_programming_sunday", MUSIC),
  block("17:00", "18:00", "show_gogo_mix", "Crank", "Shorty Corleone"),
  block("18:00", "19:00", "show_general_programming_sunday", MUSIC),
  block("19:00", "00:00", "show_sunday_snacks", "Sunday Snacks", "The Wright Brothers"),
];

// ─── Full week ───────────────────────────────────────────────────

function weekdaySchedule(day: string, dayIndex: number, mixDj: string | null): DaySchedule {
  return {
    day,
    dayShort: day.slice(0, 3),
    dayIndex,
    blocks: weekday(mixDj),
    dayPartTheme: { ...WEEKDAY_THEMES[dayIndex], mixShowTimes: "5pm" },
  };
}

export const WEEKLY_SCHEDULE: DaySchedule[] = [
  { day: "Sunday", dayShort: "Sun", dayIndex: 0, blocks: SUNDAY_BLOCKS },
  weekdaySchedule("Monday", 1, "DJ Vi"),
  weekdaySchedule("Tuesday", 2, "DJ Killa Ko"),
  weekdaySchedule("Wednesday", 3, null),
  weekdaySchedule("Thursday", 4, "DJ Wolf"),
  weekdaySchedule("Friday", 5, "DJ Chuck T"),
  { day: "Saturday", dayShort: "Sat", dayIndex: 6, blocks: SATURDAY_BLOCKS },
];

/**
 * Get what's on now for the main WCCG stream.
 * Uses America/New_York timezone.
 */
export function resolveNowPlaying(): ScheduleBlock | null {
  const now = new Date();
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const dayIndex = et.getDay(); // 0 = Sunday
  const hours = et.getHours();
  const minutes = et.getMinutes();
  const currentMinutes = hours * 60 + minutes;

  const daySchedule = WEEKLY_SCHEDULE.find((d) => d.dayIndex === dayIndex);
  if (!daySchedule) return null;

  for (const block of daySchedule.blocks) {
    const [sh, sm] = block.startTime.split(":").map(Number);
    const [eh, em] = block.endTime.split(":").map(Number);
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;

    if (block.crossesMidnight) {
      // Show crosses midnight — check if we're after start OR before end
      if (currentMinutes >= startMin || currentMinutes < endMin) {
        return block;
      }
    } else {
      if (currentMinutes >= startMin && currentMinutes < endMin) {
        return block;
      }
    }
  }

  return null;
}

/**
 * Get the next N upcoming shows after the current one.
 */
export function getUpNext(limit: number = 3): ScheduleBlock[] {
  const now = new Date();
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const dayIndex = et.getDay();
  const hours = et.getHours();
  const minutes = et.getMinutes();
  const currentMinutes = hours * 60 + minutes;

  const results: ScheduleBlock[] = [];
  let searchDay = dayIndex;
  let searchMinutes = currentMinutes;
  let daysSearched = 0;

  while (results.length < limit && daysSearched < 7) {
    const daySchedule = WEEKLY_SCHEDULE.find((d) => d.dayIndex === searchDay);
    if (daySchedule) {
      for (const block of daySchedule.blocks) {
        if (results.length >= limit) break;
        const [sh, sm] = block.startTime.split(":").map(Number);
        const startMin = sh * 60 + sm;
        if (startMin > searchMinutes || daysSearched > 0) {
          results.push(block);
        }
      }
    }
    searchDay = (searchDay + 1) % 7;
    searchMinutes = 0;
    daysSearched++;
  }

  return results;
}

/**
 * Get today's day part theme (weekdays only).
 */
export function getTodayTheme(): { name: string; description: string; mixShowTimes: string } | null {
  const now = new Date();
  const et = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const dayIndex = et.getDay();
  const daySchedule = WEEKLY_SCHEDULE.find((d) => d.dayIndex === dayIndex);
  return daySchedule?.dayPartTheme ?? null;
}

// ─── Station Info ────────────────────────────────────────────────

export const STATION_SOCIAL = {
  facebook: "https://facebook.com/TheRealWCCG1045fm/",
  twitter: "https://x.com/WCCG1045FM",
  instagram: "https://instagram.com/wccg1045fm/",
  tiktok: "https://tiktok.com/@wccg1045fm",
  youtube: "https://youtube.com/@WCCG1045FM",
  spotify: "https://open.spotify.com/artist/wccg1045fm",
};

export const STATION_INFO = {
  name: "WCCG 104.5 FM",
  tagline: "Hip Hop, Sports, Reactions & Podcasts",
  owner: "Carson Communications",
  address: "P.O. Box 53567, Fayetteville, NC 28305",
  phone: "(910) 483-6111",
  email: "info@wccg1045fm.com",
  website: "https://wccg1045fm.com",
  timezone: "America/New_York",
};
