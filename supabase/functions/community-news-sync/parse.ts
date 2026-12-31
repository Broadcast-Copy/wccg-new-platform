// Pure parsing for community-news-sync, kept free of Deno APIs so
// supabase/tests/community_news.test.ts can run it under Node.
//
// Only the headline, date and link are read. See migration 124 for why.

export interface NewsItem {
  external_id: string;
  title: string;
  url: string;
  /** Calendar date in Fayetteville, YYYY-MM-DD */
  published_on: string;
  /** Exact time, when the source gives one */
  published_at: string | null;
}

export type SourceKey = "county" | "schools" | "pwc";

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…",
};

export function cleanText(html: string): string {
  return html
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (whole, dec, hex, name) => {
      if (name) return NAMED[name.toLowerCase()] ?? whole;
      const code = dec ? Number(dec) : parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "December 18, 2026" or "Dec. 30, 2026" → "2026-12-18" */
export function parseLongDate(text: string): string | null {
  const m = text.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),\s*(\d{4})/);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) + 1 : 0;
  if (!m || !month) return null;
  return `${m[3]}-${String(month).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
}

const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });

function unique(items: NewsItem[]): NewsItem[] {
  const byId = new Map<string, NewsItem>();
  for (const i of items) if (i.title && !byId.has(i.external_id)) byId.set(i.external_id, i);
  return [...byId.values()];
}

export function parseCounty(html: string): NewsItem[] {
  // The page repeats every entry inside HTML comments; drop those first.
  const live = html.replace(/<!--[\s\S]*?-->/g, "");
  const link = /<a\s[^>]*href=['"]([^'"]*\/news-release-full-story\/(\d{4})\/(\d{2})\/(\d{2})\/([^'"?#]+))['"][^>]*>([\s\S]*?)<\/a>/gi;
  return unique([...live.matchAll(link)].map(([, href, y, mo, d, slug, text]) => ({
    external_id: `${y}-${mo}-${d}/${slug}`,
    title: cleanText(text), // empty for the picture link, which unique() drops
    url: new URL(href.replace(/^https?:\/\/[^/]+/, ""), "https://www.cumberlandcountync.gov").href,
    published_on: `${y}-${mo}-${d}`,
    published_at: null,
  })));
}

export function parseSchools(html: string): NewsItem[] {
  const entry = /<h2[^>]*>\s*<a\s[^>]*href="[^"]*\/article\/(\d+)"[^>]*>([\s\S]*?)<\/a>\s*<\/h2>\s*<\/div>\s*<div class="article-date"[^>]*>([^<]*)</g;
  return unique([...html.matchAll(entry)].flatMap(([, id, title, date]) => {
    const published_on = parseLongDate(date);
    return published_on
      ? [{ external_id: id, title: cleanText(title), url: `https://www.ccs.k12.nc.us/article/${id}`, published_on, published_at: null }]
      : [];
  }));
}

export function parsePwc(xml: string): NewsItem[] {
  return unique([...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const tag = (name: string) => cleanText(item.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");
    const when = new Date(tag("pubDate"));
    const url = tag("link");
    if (Number.isNaN(when.getTime()) || !url.startsWith("https://www.faypwc.com/")) return [];
    return [{
      external_id: tag("guid") || url,
      title: tag("title"),
      url,
      published_on: localDate.format(when),
      published_at: when.toISOString(),
    }];
  }));
}

export const SOURCES: Record<SourceKey, {
  feedUrl: string;
  parse: (body: string) => NewsItem[];
  /** True when a page with no posts is a normal answer rather than a broken one */
  emptyIsNormal?: (body: string) => boolean;
}> = {
  county: {
    feedUrl: "https://www.cumberlandcountync.gov/departments/public-information-group/public-information/news-releases",
    parse: parseCounty,
    // The county lists the current month only, so the 1st often starts empty.
    emptyIsNormal: (body) => body.includes("lstMonth") && body.includes("lstYear"),
  },
  schools: { feedUrl: "https://www.ccs.k12.nc.us/news/", parse: parseSchools },
  pwc: { feedUrl: "https://www.faypwc.com/category/news/feed/", parse: parsePwc },
};

/**
 * Stored posts the source has taken down: missing from the page although newer
 * than the oldest post still on it. (Older ones have only scrolled off.)
 * More than three at once looks like a broken page, so nothing is withdrawn.
 */
export function findWithdrawn(
  listed: Pick<NewsItem, "external_id" | "published_on">[],
  stored: Pick<NewsItem, "external_id" | "published_on">[],
): string[] {
  if (listed.length < 5) return [];
  const ids = new Set(listed.map((i) => i.external_id));
  const oldest = listed.reduce((min, i) => (i.published_on < min ? i.published_on : min), listed[0].published_on);
  const gone = stored.filter((s) => s.published_on > oldest && !ids.has(s.external_id)).map((s) => s.external_id);
  return gone.length > 3 ? [] : gone;
}
