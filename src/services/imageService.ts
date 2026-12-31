import AsyncStorage from '@react-native-async-storage/async-storage';
import he from 'he';
import { Image } from 'react-native';
import { NewsArticle } from '../types';
import {
  extractArticleImagesFromHtml,
  extractArticleMetadataVideoUrl,
  extractOgImage,
  sanitizeImageUrl,
  sanitizeVideoUrl,
} from '../utils/content';

interface CachedImageMeta {
  imageUrl?: string;
  resolvedUrl?: string;
  videoUrl?: string;
  images?: string[];
  updatedAt: number;
}

const IMAGE_CACHE_STORAGE_KEY = '@it_news_image_meta_cache_v2';
const MAX_IMAGE_CACHE_ENTRIES = 350;
const IMAGE_CACHE_TTL_MS = 1000 * 60 * 60 * 48; // 48 hours

const googleNewsResolvedCache = new Map<string, string>();
const imageMetaMemoryCache = new Map<string, CachedImageMeta>();
const prefetchedImageUrls = new Set<string>();
let isImageCacheLoaded = false;
let imageCacheLoadPromise: Promise<void> | null = null;
let saveCacheTimer: ReturnType<typeof setTimeout> | null = null;

async function ensureImageCacheLoaded(): Promise<void> {
  if (isImageCacheLoaded) return;
  if (imageCacheLoadPromise) return imageCacheLoadPromise;

  imageCacheLoadPromise = (async () => {
    try {
      const raw = await AsyncStorage.getItem(IMAGE_CACHE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, CachedImageMeta>;
        const now = Date.now();
        let didPurgeInvalidVideo = false;
        for (const [k, v] of Object.entries(parsed)) {
          if (v && typeof v === 'object' && now - (v.updatedAt || 0) < IMAGE_CACHE_TTL_MS) {
            const cleanVideo = v.videoUrl ? sanitizeVideoUrl(v.videoUrl) : undefined;
            if (v.videoUrl && !cleanVideo) {
              didPurgeInvalidVideo = true;
            }
            const sanitizedEntry: CachedImageMeta = {
              ...v,
              videoUrl: cleanVideo,
            };
            imageMetaMemoryCache.set(k, sanitizedEntry);
            if (v.resolvedUrl && k.includes('news.google.com')) {
              googleNewsResolvedCache.set(k, v.resolvedUrl);
            }
          }
        }
        if (didPurgeInvalidVideo) {
          scheduleSaveImageCache();
        }
      }
    } catch {
      // Ignore corrupt cache
    } finally {
      isImageCacheLoaded = true;
      imageCacheLoadPromise = null;
    }
  })();

  return imageCacheLoadPromise;
}

function scheduleSaveImageCache(): void {
  if (saveCacheTimer) return;
  saveCacheTimer = setTimeout(() => {
    saveCacheTimer = null;
    try {
      // Trim oldest entries if exceeding cap
      if (imageMetaMemoryCache.size > MAX_IMAGE_CACHE_ENTRIES) {
        const entries = Array.from(imageMetaMemoryCache.entries()).sort(
          (a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0),
        );
        imageMetaMemoryCache.clear();
        for (const [k, v] of entries.slice(0, MAX_IMAGE_CACHE_ENTRIES)) {
          imageMetaMemoryCache.set(k, v);
        }
      }
      const obj: Record<string, CachedImageMeta> = {};
      imageMetaMemoryCache.forEach((v, k) => {
        obj[k] = v;
      });
      AsyncStorage.setItem(IMAGE_CACHE_STORAGE_KEY, JSON.stringify(obj)).catch(async () => {
        // Recover from SQLITE_FULL / disk full by pruning legacy caches & trimming entries
        try {
          const allKeys = await AsyncStorage.getAllKeys();
          const staleKeys = allKeys.filter(
            (k) =>
              k === '@it_news_image_meta_cache_v1' ||
              (k.startsWith('@it_news_full_content_') && !k.startsWith('@it_news_full_content_v3_')),
          );
          if (staleKeys.length > 0) {
            await AsyncStorage.multiRemove(staleKeys);
          }
          const trimmed = Array.from(imageMetaMemoryCache.entries())
            .sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
            .slice(0, 120);
          imageMetaMemoryCache.clear();
          const compactObj: Record<string, CachedImageMeta> = {};
          for (const [k, v] of trimmed) {
            imageMetaMemoryCache.set(k, v);
            compactObj[k] = v;
          }
          await AsyncStorage.setItem(IMAGE_CACHE_STORAGE_KEY, JSON.stringify(compactObj));
        } catch {
          // Non-critical cache write failure
        }
      });
    } catch {
      // Non-critical cache write failure
    }
  }, 800);
}

function upsertImageMetaCache(key: string, patch: Partial<CachedImageMeta>): void {
  if (!key) return;
  const existing = imageMetaMemoryCache.get(key);
  imageMetaMemoryCache.set(key, {
    ...existing,
    ...patch,
    updatedAt: Date.now(),
  });
  scheduleSaveImageCache();
}

export async function resolveGoogleNewsUrl(googleUrl: string): Promise<string | null> {
  if (!googleUrl.includes('news.google.com/rss/articles/') && !googleUrl.includes('news.google.com/articles/')) {
    return googleUrl;
  }

  if (googleNewsResolvedCache.has(googleUrl)) {
    return googleNewsResolvedCache.get(googleUrl)!;
  }

  const articleIdMatch = googleUrl.match(/(?:articles|read)\/([a-zA-Z0-9_-]+)/);
  const articleId = articleIdMatch ? articleIdMatch[1] : null;

  try {
    const res = await fetch(googleUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'th,en;q=0.9',
      },
    });

    // Check if fetch followed redirect directly to publisher
    if (res.url && !res.url.includes('news.google.com') && /^https?:\/\//i.test(res.url)) {
      googleNewsResolvedCache.set(googleUrl, res.url);
      return res.url;
    }

    const html = await res.text();

    // 1. Direct anchor link to publisher in HTML
    const directAnchorMatch = html.match(
      /<a\b[^>]*\bhref=["'](https?:\/\/(?!news\.google\.com|www\.google\.com|support\.google\.com|policies\.google\.com|accounts\.google\.com)[^"']+)["']/i,
    );
    if (directAnchorMatch?.[1]) {
      const decodedUrl = he.decode(directAnchorMatch[1]);
      googleNewsResolvedCache.set(googleUrl, decodedUrl);
      return decodedUrl;
    }

    // 2. Modern Google News parameters: data-n-a-sg (signature) and data-n-a-ts (timestamp)
    const sgMatch = html.match(/\bdata-n-a-sg=["']([^"']+)["']/i);
    const tsMatch = html.match(/\bdata-n-a-ts=["']([^"']+)["']/i);

    if (sgMatch?.[1] && tsMatch?.[1] && articleId) {
      const signature = sgMatch[1];
      const timestamp = tsMatch[1];

      const gartUrlReq = [
        'garturlreq',
        [
          ['X', 'X', ['X', 'X'], null, null, 1, 1, 'US:en', null, 1, null, null, null, null, null, 0, 1],
          'X',
          'X',
          1,
          [1, 1, 1],
          1,
          1,
          null,
          0,
          0,
          null,
          0,
        ],
        articleId,
        Number(timestamp) || timestamp,
        signature,
      ];

      const payload = {
        'f.req': JSON.stringify([[['Fbv4je', JSON.stringify(gartUrlReq), null, 'generic']]]),
      };

      const postRes = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
        method: 'POST',
        body: new URLSearchParams(payload),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });

      if (postRes.ok) {
        const text = await postRes.text();
        const clean = text.replace(")]}'", '').trim();

        // Method A: JSON array parse
        try {
          const parsed = JSON.parse(clean);
          const arrayString = parsed[0][2];
          const innerParsed = JSON.parse(arrayString);
          const articleUrl = innerParsed[1];
          if (typeof articleUrl === 'string' && articleUrl.startsWith('http')) {
            googleNewsResolvedCache.set(googleUrl, articleUrl);
            return articleUrl;
          }
        } catch (_) {}

        // Method B: Regex search for resolved URL in response
        const urlMatch = clean.match(
          /"(https?:\/\/(?!news\.google\.com|www\.google\.com|lh3\.googleusercontent\.com)[^"\\]+)"/,
        );
        if (urlMatch?.[1]) {
          const resolved = urlMatch[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
          googleNewsResolvedCache.set(googleUrl, resolved);
          return resolved;
        }
      }
    }

    // 3. Legacy data-p attribute (pre-2024 format)
    const pMatch = html.match(/data-p="([^"]+)"/);
    if (pMatch?.[1]) {
      const decoded = he.decode(pMatch[1]);
      const obj = JSON.parse(decoded.replace('%.@.', '["garturlreq",'));
      const payload = {
        'f.req': JSON.stringify([
          [['Fbv4je', JSON.stringify([...obj.slice(0, -6), ...obj.slice(-2)]), 'null', 'generic']],
        ]),
      };
      const postRes = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
        method: 'POST',
        body: new URLSearchParams(payload),
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      });
      const text = await postRes.text();
      const clean = text.replace(")]}'", '').trim();
      const parsed = JSON.parse(clean);
      const arrayString = parsed[0][2];
      const articleUrl = JSON.parse(arrayString)[1];
      if (typeof articleUrl === 'string' && articleUrl.startsWith('http')) {
        googleNewsResolvedCache.set(googleUrl, articleUrl);
        return articleUrl;
      }
    }

    // 4. Base64 fallback for older links
    if (articleId) {
      try {
        const decodedBase64 = atob(articleId.replace(/-/g, '+').replace(/_/g, '/'));
        const urlInBase64 = decodedBase64.match(/https?:\/\/[^\x00-\x1f\x7f-\x9f"'\s]+/);
        if (urlInBase64 && !urlInBase64[0].includes('google.com')) {
          googleNewsResolvedCache.set(googleUrl, urlInBase64[0]);
          return urlInBase64[0];
        }
      } catch (_) {}
    }
  } catch (err) {
    if (__DEV__) {
      console.warn('[resolveGoogleNewsUrl] Failed to resolve:', googleUrl, err);
    }
  }
  return null;
}

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36';

const FETCH_HEADERS = {
  'User-Agent': BROWSER_USER_AGENT,
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
  'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7',
};

export const imageService = {
  /**
   * Persist a discovered article videoUrl (e.g. from ArticleDetail full-content extraction)
   * into the shared metadata cache so Home and category lists surface it immediately.
   */
  recordArticleVideoUrl(link?: string, videoUrl?: string, articleId?: string): void {
    const cleanVideoUrl = sanitizeVideoUrl(videoUrl);
    if (!cleanVideoUrl) return;
    if (link) {
      upsertImageMetaCache(link, { videoUrl: cleanVideoUrl });
    }
    if (articleId && articleId !== link) {
      upsertImageMetaCache(articleId, { videoUrl: cleanVideoUrl });
    }
  },

  /**
   * Apply any cached imageUrl / resolvedUrl / videoUrl to articles immediately (avoids re-fetching API/HTML)
   */
  async applyCachedMetadata(articles: NewsArticle[]): Promise<NewsArticle[]> {
    await ensureImageCacheLoaded();
    let changed = false;
    const result = articles.map((item) => {
      const cached = imageMetaMemoryCache.get(item.link) || imageMetaMemoryCache.get(item.id);
      const safeItemVideo = sanitizeVideoUrl(item.videoUrl);
      const safeCachedVideo = sanitizeVideoUrl(cached?.videoUrl);
      const nextImage = item.imageUrl || cached?.imageUrl;
      const nextVideo = safeItemVideo || safeCachedVideo;
      const nextLink =
        cached?.resolvedUrl && item.link.includes('news.google.com')
          ? cached.resolvedUrl
          : item.link;

      if (
        nextImage !== item.imageUrl ||
        nextVideo !== item.videoUrl ||
        nextLink !== item.link
      ) {
        changed = true;
        return {
          ...item,
          link: nextLink,
          ...(nextImage ? { imageUrl: nextImage } : {}),
          videoUrl: nextVideo,
        };
      }
      return item;
    });
    return changed ? result : articles;
  },

  /**
   * Warm native Image disk/memory cache for top article thumbnails in parallel
   */
  prefetchImages(urls: Array<string | undefined>, limit: number = 24): void {
    let count = 0;
    for (const raw of urls) {
      if (count >= limit) break;
      const clean = sanitizeImageUrl(raw);
      if (!clean || prefetchedImageUrls.has(clean)) continue;
      prefetchedImageUrls.add(clean);
      count++;
      Image.prefetch(clean).catch(() => {
        prefetchedImageUrls.delete(clean);
      });
    }
  },

  async fetchArticleImagesFromLink(link: string): Promise<string[]> {
    if (!link || !/^https?:\/\//i.test(link)) return [];
    await ensureImageCacheLoaded();

    const cached = imageMetaMemoryCache.get(link);
    if (cached?.images && cached.images.length > 0) {
      return cached.images;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 9000);

    try {
      let targetUrl = link;
      if (targetUrl.startsWith('http://') && (targetUrl.includes('kapook.com') || targetUrl.includes('ejan.co'))) {
        targetUrl = targetUrl.replace(/^http:\/\//i, 'https://');
      }
      if (targetUrl.includes('news.google.com/rss/articles/')) {
        const resolved = await resolveGoogleNewsUrl(targetUrl);
        if (resolved) {
          targetUrl = resolved;
        }
      }

      let html = '';
      if (targetUrl.includes('ejan.co')) {
        const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
          signal: controller.signal,
          headers: { 'X-Return-Format': 'html' },
        });
        if (jinaRes.ok) html = await jinaRes.text();
      } else {
        const response = await fetch(targetUrl, {
          signal: controller.signal,
          headers: FETCH_HEADERS,
        });
        if (response.ok) {
          html = await response.text();
        }
        if (
          !html ||
          response.status === 403 ||
          response.status === 503 ||
          html.includes('challenges.cloudflare.com') ||
          html.includes('<title>Just a moment...</title>')
        ) {
          const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
            signal: controller.signal,
            headers: { 'X-Return-Format': 'html' },
          });
          if (jinaRes.ok) html = await jinaRes.text();
        }
      }
      if (!html) return [];
      const extractedImages = extractArticleImagesFromHtml(html, targetUrl);
      if (extractedImages.length > 0) {
        upsertImageMetaCache(link, {
          images: extractedImages,
          imageUrl: extractedImages[0],
          ...(targetUrl !== link ? { resolvedUrl: targetUrl } : {}),
        });
      }
      return extractedImages;
    } catch {
      return [];
    } finally {
      clearTimeout(timeoutId);
    }
  },

  async enrichArticlesWithOgImage(
    articles: NewsArticle[],
    onUpdate: (updatedArticles: NewsArticle[]) => void,
    limit: number = 48,
  ): Promise<void> {
    await ensureImageCacheLoaded();

    // 1. Apply cached OG images immediately in one single batch update
    const hydrated = await this.applyCachedMetadata(articles);
    if (hydrated !== articles) {
      onUpdate(hydrated);
    }

    const rawPending = hydrated.filter((item) => !sanitizeImageUrl(item.imageUrl));
    if (rawPending.length === 0) return;

    // Round-robin pick across sources so every publisher (e.g. DailyNews, Matichon, Thairath) gets enriched
    const bySource = new Map<string, NewsArticle[]>();
    for (const item of rawPending) {
      let hostKey = '';
      try {
        if (item.link) hostKey = new URL(item.link).hostname.replace(/^www\./i, '');
      } catch {
        // Ignore URL parse error
      }
      const srcKey = (hostKey || item.author || 'default').toLowerCase();
      const bucket = bySource.get(srcKey);
      if (bucket) bucket.push(item);
      else bySource.set(srcKey, [item]);
    }
    const pending: NewsArticle[] = [];
    const buckets = Array.from(bySource.values());
    let roundIdx = 0;
    while (pending.length < limit) {
      let addedInRound = false;
      for (const bucket of buckets) {
        if (roundIdx < bucket.length && pending.length < limit) {
          pending.push(bucket[roundIdx]);
          addedInRound = true;
        }
      }
      if (!addedInRound) break;
      roundIdx++;
    }

    let current = [...hydrated];
    let hasNetworkUpdates = false;

    await Promise.allSettled(
      pending.map(async (article) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 9000);

        try {
          let targetUrl = article.link;
          if (targetUrl.includes('news.google.com/rss/articles/')) {
            const resolved = await resolveGoogleNewsUrl(targetUrl);
            if (resolved) {
              targetUrl = resolved;
            }
          }

          let html = '';
          if (targetUrl.includes('ejan.co')) {
            const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
              signal: controller.signal,
              headers: { 'X-Return-Format': 'html' },
            });
            if (jinaRes.ok) html = await jinaRes.text();
          } else {
            const response = await fetch(targetUrl, {
              signal: controller.signal,
              headers: FETCH_HEADERS,
            });
            if (response.ok) {
              html = await response.text();
            }
            if (
              !html ||
              response.status === 403 ||
              response.status === 503 ||
              html.includes('challenges.cloudflare.com') ||
              html.includes('<title>Just a moment...</title>')
            ) {
              const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
                signal: controller.signal,
                headers: { 'X-Return-Format': 'html' },
              });
              if (jinaRes.ok) html = await jinaRes.text();
            }
          }
          if (!html) return;

          const imageUrl =
            extractOgImage(html, targetUrl) ||
            extractArticleImagesFromHtml(html, targetUrl)[0];
          const videoUrl = !article.videoUrl ? extractArticleMetadataVideoUrl(html) : undefined;
          if (!imageUrl && !videoUrl && targetUrl === article.link) return;

          upsertImageMetaCache(article.link, {
            ...(imageUrl ? { imageUrl } : {}),
            ...(videoUrl ? { videoUrl } : {}),
            ...(targetUrl !== article.link ? { resolvedUrl: targetUrl } : {}),
          });
          if (imageUrl) {
            this.prefetchImages([imageUrl], 1);
          }

          hasNetworkUpdates = true;
          current = current.map((item) =>
            item.id === article.id
              ? {
                  ...item,
                  ...(targetUrl !== article.link ? { link: targetUrl } : {}),
                  ...(imageUrl ? { imageUrl } : {}),
                  ...(videoUrl && !item.videoUrl ? { videoUrl } : {}),
                }
              : item,
          );
        } catch {
          // Best effort image enrichment
        } finally {
          clearTimeout(timeoutId);
        }
      }),
    );

    if (hasNetworkUpdates) {
      onUpdate(current);
    }
  },
};
