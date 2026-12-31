import { NewsArticle } from '../../types';
import {
  estimateReadingTime,
  extractImages,
  extractVideoUrl,
  getYouTubeThumbnailUrl,
  parseDate,
  sanitizeImageUrl,
  sanitizeVideoUrl,
  stripHtml,
} from '../../utils/content';
import { asArray, extractNodeText } from './parser';

export function normalizeRawEntry(
  entry: Record<string, unknown>,
  isAtom: boolean,
): NewsArticle | undefined {
  const links = asArray<Record<string, unknown> | string>(
    entry.link as Record<string, unknown> | string | undefined,
  );

  const link = isAtom
    ? links
        .map((item) => (typeof item === 'string' ? item : String(item['@_href'] ?? '')))
        .find((url) => /^https?:\/\//.test(url))
    : extractNodeText(entry.link);

  if (!link) return undefined;

  const title = stripHtml(extractNodeText(entry.title)) || link;
  const mediaGroup = entry['media:group'] as Record<string, unknown> | undefined;
  const mediaDescription = extractNodeText(mediaGroup?.['media:description']);
  const summary = extractNodeText(entry.summary ?? entry.description) || mediaDescription;
  const content = extractNodeText(entry.content ?? entry['content:encoded']);
  const fullText = summary || content;
  const publishedAt = extractNodeText(entry.published ?? entry.updated ?? entry.pubDate);
  const authorNode = entry.author as Record<string, unknown> | undefined;
  const author = stripHtml(extractNodeText(authorNode?.name ?? entry['dc:creator'] ?? entry.author));

  // Multi-image extraction (Media RSS, enclosures, and content HTML)
  const atomLinks = asArray<Record<string, unknown>>(entry.link as Record<string, unknown> | undefined);
  const atomImageNodes: Record<string, unknown>[] = [];
  for (const l of atomLinks) {
    if (typeof l === 'object' && l !== null) {
      const rel = String(l['@_rel'] ?? '');
      const type = String(l['@_type'] ?? '');
      const href = String(l['@_href'] ?? '');
      if ((rel === 'enclosure' || type.startsWith('image/')) && href) {
        atomImageNodes.push({ '@_url': href, '@_type': type });
      }
    }
  }

  const mediaNodes = [
    ...asArray<Record<string, unknown>>(entry['media:content'] as Record<string, unknown> | undefined),
    ...asArray<Record<string, unknown>>(entry['media:thumbnail'] as Record<string, unknown> | undefined),
    ...asArray<Record<string, unknown>>(entry.enclosure as Record<string, unknown> | undefined),
    ...(mediaGroup
      ? [
          ...asArray<Record<string, unknown>>(mediaGroup['media:content'] as Record<string, unknown> | undefined),
          ...asArray<Record<string, unknown>>(mediaGroup['media:thumbnail'] as Record<string, unknown> | undefined),
        ]
      : []),
    ...atomImageNodes,
  ];

  const mediaImages: string[] = [];
  for (const node of mediaNodes) {
    const type = String(node?.['@_type'] ?? '');
    const medium = String(node?.['@_medium'] ?? '');
    const url = String(node?.['@_url'] ?? node?.url ?? '');
    if (
      (type.startsWith('image/') ||
        medium === 'image' ||
        (!type && !medium && /\.(jpg|jpeg|png|webp|avif)/i.test(url)) ||
        (url && !type && !medium && /^https?:\/\//i.test(url) && !/\.(mp4|mp3|m4a|pdf|xml)/i.test(url))) &&
      url
    ) {
      const sanitized = sanitizeImageUrl(url);
      if (sanitized && !mediaImages.includes(sanitized)) {
        mediaImages.push(sanitized);
      }
    }
  }

  // Video extraction: yt:videoId, media:content/media:group, enclosures, link, or embedded content HTML
  let videoUrl: string | undefined;

  const ytVideoId = extractNodeText(entry['yt:videoId']).trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(ytVideoId)) {
    videoUrl = `https://www.youtube.com/embed/${ytVideoId}`;
  }

  if (!videoUrl) {
    const videoNodes = [
      ...asArray<Record<string, unknown>>(entry.enclosure as Record<string, unknown> | undefined),
      ...asArray<Record<string, unknown>>(entry['media:content'] as Record<string, unknown> | undefined),
      ...(mediaGroup
        ? asArray<Record<string, unknown>>(mediaGroup['media:content'] as Record<string, unknown> | undefined)
        : []),
    ];
    for (const node of videoNodes) {
      const type = String(node?.['@_type'] ?? '').toLowerCase();
      const medium = String(node?.['@_medium'] ?? '').toLowerCase();
      const url = String(node?.['@_url'] ?? node?.url ?? '').trim();
      if (!url) continue;
      if (
        type.startsWith('video/') ||
        medium === 'video' ||
        /\.(mp4|webm|m3u8|m4v)(\?|$)/i.test(url) ||
        /youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com|dailymotion\.com/i.test(url)
      ) {
        const clean = sanitizeVideoUrl(url);
        if (clean) {
          videoUrl = clean;
          break;
        }
      }
    }
  }

  if (!videoUrl) {
    videoUrl = sanitizeVideoUrl(extractVideoUrl(link, content, summary, fullText));
  }

  const contentImages = extractImages(content, summary);
  const ytFallbackThumb = getYouTubeThumbnailUrl(videoUrl || link);
  const combinedImages = Array.from(
    new Set([
      ...mediaImages,
      ...contentImages,
      ...(ytFallbackThumb ? [ytFallbackThumb] : []),
    ]),
  ).slice(0, 6);
  const imageUrl = combinedImages[0] || undefined;
  const images = combinedImages.length > 1 ? combinedImages : undefined;

  return {
    id: extractNodeText(entry.id ?? entry.guid) || link,
    title,
    link,
    description: stripHtml(fullText),
    content: content || fullText || undefined,
    imageUrl,
    images,
    videoUrl: videoUrl || undefined,
    author: author || undefined,
    publishedAt: publishedAt || undefined,
    publishedMillis: parseDate(publishedAt),
    readingTime: estimateReadingTime(fullText),
  };
}
