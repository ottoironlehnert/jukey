// Thin wrapper around the YouTube Data API v3.
// We do two calls per search:
//   1. search.list  → IDs ranked by relevance
//   2. videos.list  → durations + thumbnails for those IDs
// duration arrives as ISO-8601 ("PT3M42S") so we parse it to seconds.

const SEARCH_ENDPOINT = 'https://www.googleapis.com/youtube/v3/search';
const VIDEOS_ENDPOINT = 'https://www.googleapis.com/youtube/v3/videos';

export type YouTubeResult = {
  externalId: string;
  title: string;
  artist: string;
  durationSeconds: number;
  thumbnailUrl: string | null;
};

function isoDurationToSeconds(iso: string): number {
  // PT[#H][#M][#S]
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return 0;
  const [, h, mn, s] = m;
  return (Number(h ?? 0) * 3600) + (Number(mn ?? 0) * 60) + Number(s ?? 0);
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export async function searchYouTube(
  query: string,
  opts: { apiKey?: string; max?: number } = {},
): Promise<YouTubeResult[]> {
  const apiKey = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error('YOUTUBE_API_KEY not configured');

  const searchUrl = new URL(SEARCH_ENDPOINT);
  searchUrl.searchParams.set('key', apiKey);
  searchUrl.searchParams.set('q', query);
  searchUrl.searchParams.set('part', 'snippet');
  searchUrl.searchParams.set('type', 'video');
  searchUrl.searchParams.set('videoCategoryId', '10'); // Music
  searchUrl.searchParams.set('maxResults', String(opts.max ?? 20));
  searchUrl.searchParams.set('safeSearch', 'moderate');

  const searchRes = await fetch(searchUrl.toString());
  if (!searchRes.ok) {
    throw new Error(`YouTube search failed: ${searchRes.status} ${await searchRes.text()}`);
  }
  const searchJson = (await searchRes.json()) as {
    items: Array<{
      id: { videoId: string };
      snippet: { title: string; channelTitle: string; thumbnails: { default: { url: string } } };
    }>;
  };

  const ids = searchJson.items.map((i) => i.id.videoId).filter(Boolean);
  if (ids.length === 0) return [];

  const videosUrl = new URL(VIDEOS_ENDPOINT);
  videosUrl.searchParams.set('key', apiKey);
  videosUrl.searchParams.set('part', 'contentDetails');
  videosUrl.searchParams.set('id', ids.join(','));

  const videosRes = await fetch(videosUrl.toString());
  if (!videosRes.ok) {
    throw new Error(`YouTube videos failed: ${videosRes.status} ${await videosRes.text()}`);
  }
  const videosJson = (await videosRes.json()) as {
    items: Array<{ id: string; contentDetails: { duration: string } }>;
  };
  const durations = new Map(videosJson.items.map((v) => [v.id, isoDurationToSeconds(v.contentDetails.duration)]));

  return searchJson.items.map((item) => ({
    externalId: item.id.videoId,
    title: decodeHtmlEntities(item.snippet.title),
    artist: decodeHtmlEntities(item.snippet.channelTitle),
    durationSeconds: durations.get(item.id.videoId) ?? 0,
    thumbnailUrl: item.snippet.thumbnails?.default?.url ?? null,
  }));
}

// Internal export for tests.
export const _internal = { isoDurationToSeconds, decodeHtmlEntities };
