import AsyncStorage from '@react-native-async-storage/async-storage';
import { FeedGroup } from '../config/categories';
import { getCategoryVisual } from '../config/categoryVisuals';
import { normalizeRawEntry } from '../data/rss/normalizer';
import { asArray, extractNodeText, parseRawXml } from '../data/rss/parser';
import { NewsArticle } from '../types';
import { extractYouTubeId, getYouTubeThumbnailUrl, sanitizeVideoUrl } from '../utils/content';
import type { HomeVideoEntry } from './homeSectionsService';

export interface YouTubeNewsChannel {
  id: string;
  channelId: string;
  label: string;
  categoryKey: string;
  fallbackColor: string;
}

/**
 * Verified official Thai News, Tech, Mobile, and EV YouTube channels.
 * YouTube Atom RSS feeds (`youtube.com/feeds/videos.xml?channel_id=...`) provide
 * real `yt:videoId`, real YouTube watch URLs, real playable embeds, and HD thumbnails.
 */
export const OFFICIAL_THAI_VIDEO_CHANNELS: readonly YouTubeNewsChannel[] = [
  {
    id: 'yt-thairath',
    channelId: 'UCrFDdD-EE05N7gjwZho2wqw',
    label: 'ไทยรัฐทีวี',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-thaipbs',
    channelId: 'UCOFvLl4bKwCIZg0r4EBQLug',
    label: 'Thai PBS News',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-thestandard',
    channelId: 'UCk1v3FzlMu3r34LYgoHpH2w',
    label: 'THE STANDARD',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-pptv',
    channelId: 'UC7FCQJFK1sfwD_uobB45Xng',
    label: 'PPTV HD 36',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-morningnews',
    channelId: 'UC5wKpLWxAZBZrunls3mzwEw',
    label: 'เรื่องเล่าเช้านี้',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-matichon',
    channelId: 'UC3S5gtXjd522gCtjOkYRUwg',
    label: 'Matichon TV',
    categoryKey: 'thai-news',
    fallbackColor: '#D946EF',
  },
  {
    id: 'yt-beartai',
    channelId: 'UC5P5NlgQmjinm_M4OCzbOHA',
    label: 'beartai แบไต๋',
    categoryKey: 'tech-business',
    fallbackColor: '#2F6FED',
  },
  {
    id: 'yt-spin9',
    channelId: 'UCovADuA7KBuMFORurTzL86A',
    label: 'Spin9',
    categoryKey: 'tech-business',
    fallbackColor: '#2F6FED',
  },
  {
    id: 'yt-droidsans',
    channelId: 'UCsbSEW758I5Uow-5cCMUSow',
    label: 'DroidSans',
    categoryKey: 'mobile',
    fallbackColor: '#17A673',
  },
  {
    id: 'yt-imod',
    channelId: 'UCC1hWOd-EtRNuqVKkOyPLXQ',
    label: 'iMoD Official',
    categoryKey: 'ev-vehicles',
    fallbackColor: '#10B981',
  },
  {
    id: 'yt-autolife',
    channelId: 'UCvCXZWs1uoHnph2p4Dp8Q6w',
    label: 'Autolife Thailand',
    categoryKey: 'ev-vehicles',
    fallbackColor: '#10B981',
  },
];

interface CachedVideoFeedPayload {
  updatedAt: number;
  items: Array<{
    article: NewsArticle;
    categoryKey: string;
    channelLabel: string;
    fallbackColor: string;
  }>;
}

const VIDEO_FEED_CACHE_KEY = '@it_news_live_youtube_videos_v1';
const VIDEO_FEED_TTL_MS = 1000 * 60 * 15; // 15 minutes
const FETCH_TIMEOUT_MS = 7000;

let memoryCache: CachedVideoFeedPayload | null = null;
let inFlightPromise: Promise<CachedVideoFeedPayload['items']> | null = null;

async function fetchChannelVideos(
  channel: YouTubeNewsChannel,
): Promise<CachedVideoFeedPayload['items']> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channel.channelId}`;
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
        Accept: 'application/atom+xml, application/xml, text/xml, */*',
      },
    });
    if (!res.ok) return [];

    const xml = await res.text();
    if (!xml || !xml.includes('<entry>')) return [];

    const parsed = parseRawXml(xml);
    const feed = parsed.feed as Record<string, unknown> | undefined;
    const rawEntries = asArray<Record<string, unknown>>(
      feed?.entry as Record<string, unknown> | Record<string, unknown>[] | undefined,
    );

    const results: CachedVideoFeedPayload['items'] = [];
    for (const rawEntry of rawEntries.slice(0, 6)) {
      const normalized = normalizeRawEntry(rawEntry, true);
      if (!normalized) continue;

      const ytVideoId =
        extractNodeText(rawEntry['yt:videoId']).trim() ||
        extractYouTubeId(normalized.videoUrl || normalized.link);
      if (!ytVideoId || !/^[a-zA-Z0-9_-]{11}$/.test(ytVideoId)) continue;

      const realWatchUrl = `https://www.youtube.com/watch?v=${ytVideoId}`;
      const realEmbedUrl = sanitizeVideoUrl(`https://www.youtube.com/embed/${ytVideoId}`);
      if (!realEmbedUrl) continue;

      const thumbUrl =
        getYouTubeThumbnailUrl(realWatchUrl) ||
        normalized.imageUrl;

      results.push({
        article: {
          ...normalized,
          id: `yt:${ytVideoId}`,
          link: realWatchUrl,
          videoUrl: realEmbedUrl,
          imageUrl: thumbUrl,
          author: channel.label,
        },
        categoryKey: channel.categoryKey,
        channelLabel: channel.label,
        fallbackColor: channel.fallbackColor,
      });
    }

    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timeoutId);
  }
}

function hydrateEntriesWithGroups(
  items: CachedVideoFeedPayload['items'],
  groups: FeedGroup[],
  language: 'th' | 'en',
): HomeVideoEntry[] {
  const groupMap = new Map(groups.map((g) => [g.key, g]));
  return items.map((item) => {
    const group = groupMap.get(item.categoryKey);
    const visual = getCategoryVisual(
      item.categoryKey,
      group?.label,
      group?.color || item.fallbackColor,
      language,
    );
    return {
      article: item.article,
      categoryKey: item.categoryKey,
      categoryLabel: visual.shortLabel || group?.label || item.channelLabel,
      categoryColor: group?.color || item.fallbackColor || visual.color,
    };
  });
}

function balanceChannelVideos(
  buckets: CachedVideoFeedPayload['items'][],
  maxTotal: number = 24,
): CachedVideoFeedPayload['items'] {
  const seenIds = new Set<string>();
  const balanced: CachedVideoFeedPayload['items'] = [];

  // Sort each channel newest first
  const sortedBuckets = buckets
    .filter((b) => b.length > 0)
    .map((b) =>
      [...b].sort((a, bItem) => (bItem.article.publishedMillis ?? 0) - (a.article.publishedMillis ?? 0)),
    );

  // Round-robin pick so Home shows diverse channels (News, Tech, Mobile, EV)
  let round = 0;
  while (balanced.length < maxTotal) {
    let addedInRound = false;
    for (const bucket of sortedBuckets) {
      if (round < bucket.length && balanced.length < maxTotal) {
        const entry = bucket[round];
        if (!seenIds.has(entry.article.id)) {
          seenIds.add(entry.article.id);
          balanced.push(entry);
          addedInRound = true;
        }
      }
    }
    if (!addedInRound) break;
    round++;
  }

  return balanced;
}

export const videoFeedService = {
  /**
   * Read cached real YouTube news videos immediately (instant Home display before network completes).
   */
  async getCachedLiveVideos(
    groups: FeedGroup[],
    language: 'th' | 'en' = 'th',
  ): Promise<HomeVideoEntry[]> {
    if (memoryCache?.items?.length) {
      return hydrateEntriesWithGroups(memoryCache.items, groups, language);
    }
    try {
      const raw = await AsyncStorage.getItem(VIDEO_FEED_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CachedVideoFeedPayload;
        if (parsed?.items && Array.isArray(parsed.items) && parsed.items.length > 0) {
          const validItems = parsed.items.filter((i) => sanitizeVideoUrl(i?.article?.videoUrl));
          if (validItems.length > 0) {
            memoryCache = { updatedAt: parsed.updatedAt || 0, items: validItems };
            return hydrateEntriesWithGroups(validItems, groups, language);
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    }
    return [];
  },

  /**
   * Fetch fresh real playable videos from official Thai News, Tech, Mobile, and EV YouTube channels.
   */
  async fetchLiveVideos(
    groups: FeedGroup[],
    language: 'th' | 'en' = 'th',
    force: boolean = false,
  ): Promise<HomeVideoEntry[]> {
    const now = Date.now();
    if (!force && memoryCache && memoryCache.items.length > 0 && now - memoryCache.updatedAt < VIDEO_FEED_TTL_MS) {
      return hydrateEntriesWithGroups(memoryCache.items, groups, language);
    }

    if (!inFlightPromise) {
      inFlightPromise = (async () => {
        const settled = await Promise.allSettled(
          OFFICIAL_THAI_VIDEO_CHANNELS.map((ch) => fetchChannelVideos(ch)),
        );
        const buckets: CachedVideoFeedPayload['items'][] = [];
        for (const res of settled) {
          if (res.status === 'fulfilled' && res.value.length > 0) {
            buckets.push(res.value);
          }
        }
        const balanced = balanceChannelVideos(buckets, 24);
        if (balanced.length > 0) {
          memoryCache = { updatedAt: Date.now(), items: balanced };
          void AsyncStorage.setItem(VIDEO_FEED_CACHE_KEY, JSON.stringify(memoryCache)).catch(() => {});
        }
        return balanced;
      })().finally(() => {
        inFlightPromise = null;
      });
    }

    const items = await inFlightPromise;
    if (items.length > 0) {
      return hydrateEntriesWithGroups(items, groups, language);
    }
    return this.getCachedLiveVideos(groups, language);
  },
};
