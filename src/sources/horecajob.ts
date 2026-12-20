// Source: the public horecajob.md feed (schema.org JobPosting).
// Look at it live: curl 'https://horecajob.md/api/feed/jobs?lang=ru'

const FEED_URL = "https://horecajob.md/api/feed/jobs";

/** A raw posting exactly as the feed returns it. Fields that can be missing are optional. */
export type HorecajobPosting = {
  title: string;
  description: string; // plain text, RO or RU, ~500 chars
  datePosted: string;
  validThrough?: string;
  url: string;
  identifier: { value: string };
  hiringOrganization: { name: string; url?: string };
  jobLocation?: { address?: { addressLocality?: string; addressRegion?: string } };
  employmentType?: string; // FULL_TIME, PART_TIME, ...
  occupationalCategory?: string; // BARTENDER, WAITER, COOK, ...
  baseSalary?: {
    currency: string;
    value: { minValue?: number; maxValue?: number; unitText?: string };
  };
};

type Feed = { numberOfItems: number; itemListElement: HorecajobPosting[] };

export async function fetchHorecajob(lang: "ru" | "ro" = "ru"): Promise<HorecajobPosting[]> {
  const res = await fetch(`${FEED_URL}?lang=${lang}`, {
    headers: { "User-Agent": "job-search-agent (open source)" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`horecajob feed: HTTP ${res.status}`);
  const feed = (await res.json()) as Feed;
  return feed.itemListElement;
}
