import he from 'he';
import { NewsArticle } from '../types';
import {
  extractArticleImagesFromHtml,
  extractOgImage,
  extractVideoUrl,
  sanitizeImageUrl,
} from '../utils/content';

const googleNewsResolvedCache = new Map<string, string>();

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
  async fetchArticleImagesFromLink(link: string): Promise<string[]> {
    if (!link || !/^https?:\/\//i.test(link)) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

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
      return extractArticleImagesFromHtml(html, targetUrl);
    } catch {
      return [];
    } finally {
      clearTimeout(timeoutId);
    }
  },

  async enrichArticlesWithOgImage(
    articles: NewsArticle[],
    onUpdate: (updatedArticles: NewsArticle[]) => void,
    limit: number = 40,
  ): Promise<void> {
    const pending = articles.filter((item) => !sanitizeImageUrl(item.imageUrl)).slice(0, limit);
    if (pending.length === 0) return;

    let current = [...articles];

    await Promise.allSettled(
      pending.map(async (article) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000);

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

          const imageUrl = extractOgImage(html, targetUrl);
          const videoUrl = !article.videoUrl ? extractVideoUrl(html) : undefined;
          if (!imageUrl && !videoUrl && targetUrl === article.link) return;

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
          onUpdate(current);
        } catch {
          // Best effort image enrichment
        } finally {
          clearTimeout(timeoutId);
        }
      }),
    );
  },
};
