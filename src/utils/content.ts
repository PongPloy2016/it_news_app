import he from 'he';
import { NewsArticle } from '../types';

export function stripHtml(value?: string | null): string {
  if (!value) return '';
  return he.decode(value.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function sanitizeImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  let cleaned = url.trim();

  // Filter out broken empty directory endpoints (e.g. Kapook /image_fb/)
  if (/(?:\/image_fb\/?|\/images\/?|\/img\/?)$/i.test(cleaned)) {
    return undefined;
  }

  // Filter out Google News placeholder/logo images
  if (
    cleaned.includes('googleusercontent.com/J6_coFbogxh') ||
    cleaned.includes('googleusercontent.com/proxy') ||
    /googleusercontent\.com.*(?:news|logo)/i.test(cleaned)
  ) {
    return undefined;
  }

  // Filter out promotional/subscription banners (e.g. Thairath Home Delivery)
  if (/homedelivery|home-delivery|subscription|enews-01|premium-01|homedelivery-01/i.test(cleaned)) {
    return undefined;
  }

  // Fix MGR Online broken CDN domain in RSS feed (mpics-cdn returns 404, while mpics.mgronline.com returns 200 OK)
  cleaned = cleaned.replace(/\/\/mpics-cdn\.mgronline\.com\//i, '//mpics.mgronline.com/');
  // Ensure protocol
  if (cleaned.startsWith('//')) {
    cleaned = 'https:' + cleaned;
  }
  // Upgrade insecure http to https for known domains that support SSL
  if (
    /^http:\/\/(?:www\.)?(?:blognone|brandinside|droidsans|beartai|techsauce|techtalkthai|it24hrs|techhub|sanook|mgronline|manager|thestandard|thaipbs|thairath|matichon|khaosod|dailynews|nationtv|themomentum|thaiware|kapook)/i.test(
      cleaned,
    ) ||
    /^http:\/\/([^/]*kapook\.com)/i.test(cleaned)
  ) {
    cleaned = cleaned.replace(/^http:\/\//i, 'https://');
  }
  return cleaned;
}

export function cleanLeadText(raw?: string | null, title?: string): string {
  if (!raw) return '';
  let text = stripHtml(raw);
  if (title) {
    const cleanTitle = stripHtml(title).trim();
    if (cleanTitle && text.startsWith(cleanTitle)) {
      text = text.slice(cleanTitle.length).trim();
    }
  }
  text = text.replace(/^(?:Body|เนื้อหา)\s*[:：]?\s+/u, '');
  text = text.replace(/\[\.\.\.\]/g, ' ');
  text = text.replace(/The post .*?(?:appeared first on|first appeared on).*$/gi, '');
  text = text.replace(/appeared first on .*$/gi, '');
  text = text.replace(/first appeared on .*$/gi, '');
  text = text.replace(/บทความนี้เผยแพร่ครั้งแรกที่.*$/gi, '');
  text = text.replace(/อ่านเพิ่มเติมได้ที่.*$/gi, '');
  text = text.replace(/อ่านต่อที่.*$/gi, '');
  text = text.replace(/source:.*$/gi, '');
  text = text.replace(/https?:\/\/\S+/gi, '');
  return text.replace(/\s+/g, ' ').trim();
}

export function extractImage(...sources: Array<string | undefined>): string | undefined {
  const images = extractImages(...sources);
  return images[0] || undefined;
}

export function extractImages(...sources: Array<string | undefined>): string[] {
  const images: string[] = [];
  const seen = new Set<string>();

  for (const source of sources) {
    if (!source) continue;
    // Match <img> tags and extract highest resolution from srcset, data-*, or src
    const imgTagMatches = source.matchAll(/<img\b[^>]*>/gi);
    for (const match of imgTagMatches) {
      const tag = match[0];
      let rawCandidate: string | undefined;

      // 1. Check srcset first for highest resolution candidate
      const srcsetMatch = tag.match(/\bsrcset\s*=\s*["']([^"']+)["']/i);
      if (srcsetMatch?.[1]) {
        const parts = srcsetMatch[1].split(',');
        let maxW = 0;
        for (const part of parts) {
          const tokens = part.trim().split(/\s+/);
          if (tokens.length > 0 && (/^https?:\/\//i.test(tokens[0]) || tokens[0].startsWith('//'))) {
            let w = 0;
            if (tokens.length > 1 && tokens[1].endsWith('w')) {
              w = parseInt(tokens[1].slice(0, -1), 10) || 0;
            }
            if (w >= maxW) {
              maxW = w;
              rawCandidate = tokens[0];
            }
          }
        }
      }

      // 2. Fallback to data attributes or src
      if (!rawCandidate) {
        const srcMatch = tag.match(
          /\b(?:data-original|data-orig-file|data-large-file|data-src|data-lazy-src|src)\s*=\s*["']([^"']+)["']/i,
        );
        rawCandidate = srcMatch?.[1];
      }

      if (rawCandidate) {
        const raw = he.decode(rawCandidate).trim();
        // Ignore relative paths without protocol
        if (!/^https?:\/\//i.test(raw) && !raw.startsWith('//')) {
          continue;
        }
        const sanitized = sanitizeImageUrl(raw);
        if (sanitized && !seen.has(sanitized)) {
          // Exclude tracker pixels, spacer GIFs, avatars, badges, and layout banners
          if (
            !/feedsportal|feedburner|statcounter|doubleclick|googletagmanager|avatar|gravatar|badge|banner|\/jobs\/|homedelivery|home-delivery|subscription|enews-01|premium-01|homedelivery-01/i.test(
              sanitized,
            ) &&
            !/\.(?:ico|svg)(?:\?.*)?$/i.test(sanitized)
          ) {
            seen.add(sanitized);
            images.push(sanitized);
          }
        }
      }
    }
  }

  return images.slice(0, 6);
}

export function extractOgImage(html: string, pageUrl?: string): string | undefined {
  const images = extractOgImages(html, pageUrl);
  return images[0] || undefined;
}

export function extractOgImages(html: string, pageUrl?: string): string[] {
  const images: string[] = [];
  const seen = new Set<string>();

  const addUrl = (raw?: string) => {
    if (!raw) return;
    let url = he.decode(String(raw)).trim();
    if (!url || url.startsWith('data:')) return;
    if (url.startsWith('//')) url = 'https:' + url;
    if (pageUrl && (url.startsWith('/') || !/^https?:\/\//i.test(url))) {
      try {
        url = new URL(url, pageUrl).href;
      } catch {
        return;
      }
    }
    const sanitized = sanitizeImageUrl(url);
    if (sanitized && !seen.has(sanitized)) {
      if (
        !/feedsportal|feedburner|statcounter|doubleclick|googletagmanager|avatar|gravatar|badge|banner|\/jobs\//i.test(
          sanitized,
        ) &&
        !/\.(?:ico|svg)(?:\?.*)?$/i.test(sanitized)
      ) {
        seen.add(sanitized);
        images.push(sanitized);
      }
    }
  };

  // 1. Meta tags (og:image, twitter:image, thumbnail)
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    const name = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i)?.[1]?.toLowerCase();
    if (
      ![
        'og:image',
        'og:image:url',
        'og:image:secure_url',
        'twitter:image',
        'twitter:image:src',
        'thumbnail',
      ].includes(name ?? '')
    ) {
      continue;
    }
    const content = tag.match(/content\s*=\s*["']([^"']+)["']/i)?.[1];
    if (content) addUrl(content);
  }

  // 2. Link rel="image_src"
  for (const match of html.matchAll(
    /<link\b[^>]*rel\s*=\s*["']image_src["'][^>]*href\s*=\s*["']([^"']+)["']/gi,
  )) {
    if (match[1]) addUrl(match[1]);
  }

  // 3. Schema.org JSON-LD
  for (const match of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const data = JSON.parse(match[1]);
      const items = Array.isArray(data) ? data : data['@graph'] || [data];
      for (const item of items) {
        if (!item) continue;
        const img = item.image || item.thumbnailUrl;
        if (typeof img === 'string') addUrl(img);
        else if (Array.isArray(img) && typeof img[0] === 'string') addUrl(img[0]);
        else if (img && typeof img.url === 'string') addUrl(img.url);
      }
    } catch {
      // Ignore JSON parse errors
    }
  }

  return images;
}

export function extractArticleImagesFromHtml(html: string, pageUrl: string): string[] {
  const images: string[] = [];
  const seen = new Set<string>();

  const addUrl = (raw?: string) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('data:')) return;
    try {
      const resolved = new URL(trimmed, pageUrl).href;
      if (
        !seen.has(resolved) &&
        !/badge|banner|gtag|doubleclick|feedburner|feedsportal|statcounter|avatar|gravatar|defaultcover|\/jobs\/|emoji|logo|icon|tracking|homedelivery|home-delivery|subscription|enews-01|premium-01|homedelivery-01/i.test(
          resolved,
        ) &&
        !/\.(?:ico|svg)(?:\?.*)?$/i.test(resolved)
      ) {
        seen.add(resolved);
        images.push(resolved);
      }
    } catch {
      // Ignore invalid URL
    }
  };

  // 1. og:image tags (featured image)
  const ogMatches = html.matchAll(
    /<meta\b[^>]*property\s*=\s*["']og:image(?::url|:secure_url)?["'][^>]*content\s*=\s*["']([^"']+)["']/gi,
  );
  for (const m of ogMatches) {
    addUrl(he.decode(m[1]));
  }
  const ogNameMatches = html.matchAll(
    /<meta\b[^>]*name\s*=\s*["'](?:twitter:image|thumbnail)["'][^>]*content\s*=\s*["']([^"']+)["']/gi,
  );
  for (const m of ogNameMatches) {
    addUrl(he.decode(m[1]));
  }

  // 2. Isolate article body: <article>, <main>, or common article content containers
  let bodyHtml = '';
  const kapookMatch = html.match(
    /<section\b[^>]*(?:id|class)=["'][^"']*\barticle__body\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i,
  );
  if (kapookMatch) {
    bodyHtml = kapookMatch[1];
  } else {
    const articleMatch = html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
    if (articleMatch) {
      bodyHtml = articleMatch[1];
    } else {
      const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
      if (mainMatch) {
        bodyHtml = mainMatch[1];
      } else {
        const contentMatch = html.match(
          /<div\b[^>]*class=["'][^"']*(?:entry-content|post-content|article-body|story-body|detail-content|article-content|field-item)[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
        );
        if (contentMatch) {
          bodyHtml = contentMatch[1];
        }
      }
    }
  }

  // 3. Extract images inside the isolated article body
  if (bodyHtml) {
    const allImgMatches = bodyHtml.matchAll(/<img\b[^>]*>/gi);
    for (const m of allImgMatches) {
      const tag = m[0];
      let candUrl: string | undefined;

      const srcsetMatch = tag.match(/\bsrcset\s*=\s*["']([^"']+)["']/i);
      if (srcsetMatch?.[1]) {
        const parts = srcsetMatch[1].split(',');
        let maxW = 0;
        for (const part of parts) {
          const tokens = part.trim().split(/\s+/);
          if (tokens.length > 0 && (/^https?:\/\//i.test(tokens[0]) || tokens[0].startsWith('//') || tokens[0].startsWith('/'))) {
            let w = 0;
            if (tokens.length > 1 && tokens[1].endsWith('w')) {
              w = parseInt(tokens[1].slice(0, -1), 10) || 0;
            }
            if (w >= maxW) {
              maxW = w;
              candUrl = tokens[0];
            }
          }
        }
      }

      if (!candUrl) {
        for (const attr of ['data-original', 'data-orig-file', 'data-large-file', 'data-src', 'data-lazy-src', 'src']) {
          const attrM = tag.match(new RegExp(`\\b${attr}\\s*=\\s*["']([^"']+)["']`, 'i'));
          if (attrM?.[1] && !attrM[1].startsWith('data:')) {
            candUrl = attrM[1].trim();
            break;
          }
        }
      }

      if (candUrl) {
        addUrl(he.decode(candUrl));
      }
    }
  }

  return images.slice(0, 10);
}

export function extractYouTubeId(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const cleaned = he.decode(rawUrl).replace(/\\\//g, '/').trim();
  const match =
    cleaned.match(
      /(?:https?:)?\/\/(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:embed|v|shorts)\/([a-zA-Z0-9_-]{11})/i,
    ) ||
    cleaned.match(
      /(?:https?:)?\/\/(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/watch\?(?:[^"'\s<>]*&)?v=([a-zA-Z0-9_-]{11})/i,
    ) ||
    cleaned.match(/(?:https?:)?\/\/youtu\.be\/([a-zA-Z0-9_-]{11})/i);
  return match?.[1];
}

export function getYouTubeThumbnailUrl(rawUrl?: string): string | undefined {
  const ytId = extractYouTubeId(rawUrl);
  return ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : undefined;
}

const NON_VIDEO_ASSET_EXT_REGEX =
  /\.(?:jpe?g|png|webp|gif|svg|avif|bmp|ico|tiff?|heic|css|js|mjs|json|xml|pdf|woff2?|ttf|eot|txt)$/i;

const DIRECT_VIDEO_EXT_REGEX = /\.(?:mp4|webm|m3u8|m4v|mov)$/i;

function extractDailymotionId(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const cleaned = he.decode(rawUrl).replace(/\\\//g, '/').trim();
  const match =
    cleaned.match(/(?:dailymotion\.com\/(?:embed\/)?video\/|dai\.ly\/)([a-zA-Z0-9]+)/i) ||
    cleaned.match(/geo\.dailymotion\.com\/player\.html\?(?:[^"'\s<>]*&)?video=([a-zA-Z0-9]+)/i);
  return match?.[1];
}

export function isPlayableVideoUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  let url = he.decode(rawUrl).replace(/\\\//g, '/').trim();
  if (!url) return false;
  if (url.startsWith('//')) {
    url = 'https:' + url;
  }
  if (!/^https?:\/\/\S+/i.test(url)) return false;

  let pathname = '';
  try {
    const parsed = new URL(url);
    pathname = parsed.pathname || '';
  } catch {
    pathname = url.split('?')[0] || '';
  }

  // Strictly reject image and static non-video files (e.g. WordPress JSON-LD ImageObject contentUrl .jpg)
  if (NON_VIDEO_ASSET_EXT_REGEX.test(pathname)) {
    return false;
  }

  if (extractYouTubeId(url)) return true;
  if (/vimeo\.com\/(?:video\/)?\d+/i.test(url)) return true;
  if (extractDailymotionId(url)) return true;
  if (/facebook\.com\/plugins\/video\.php/i.test(url)) return true;
  if (DIRECT_VIDEO_EXT_REGEX.test(pathname)) return true;

  return false;
}

export function normalizeVideoEmbedUrl(rawUrl: string): string {
  let url = he.decode(rawUrl).replace(/\\\//g, '/').trim();
  if (url.startsWith('//')) {
    url = 'https:' + url;
  }

  // YouTube watch, shorts, embed, or short URL -> standard YouTube embed (best Android WebView playback compatibility)
  const ytId = extractYouTubeId(url);
  if (ytId) {
    return `https://www.youtube.com/embed/${ytId}`;
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch?.[1]) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
  }

  // Dailymotion
  const dmId = extractDailymotionId(url);
  if (dmId) {
    return `https://geo.dailymotion.com/player.html?video=${dmId}`;
  }

  return url;
}

export function sanitizeVideoUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || !isPlayableVideoUrl(rawUrl)) return undefined;
  return normalizeVideoEmbedUrl(rawUrl);
}

export function getWatchableVideoUrl(rawUrl?: string): string | undefined {
  if (!rawUrl || !isPlayableVideoUrl(rawUrl)) return undefined;
  let url = he.decode(rawUrl).replace(/\\\//g, '/').trim();
  if (url.startsWith('//')) {
    url = 'https:' + url;
  }
  const ytId = extractYouTubeId(url);
  if (ytId) {
    return `https://www.youtube.com/watch?v=${ytId}`;
  }
  const vimeoMatch = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch?.[1]) {
    return `https://vimeo.com/${vimeoMatch[1]}`;
  }
  const dmId = extractDailymotionId(url);
  if (dmId) {
    return `https://www.dailymotion.com/video/${dmId}`;
  }
  return url;
}

const KNOWN_PUBLISHER_NAMES: Array<[RegExp, string]> = [
  [/blognone\.com/i, 'Blognone'],
  [/droidsans\.com/i, 'DroidSans'],
  [/brandinside\.asia/i, 'Brand Inside'],
  [/marketingoops\.com/i, 'MarketingOops!'],
  [/beartai\.com/i, 'beartai'],
  [/thairath\.co\.th/i, 'ไทยรัฐออนไลน์'],
  [/matichon\.co\.th/i, 'มติชนออนไลน์'],
  [/khaosod\.co\.th/i, 'ข่าวสด'],
  [/bangkokbiznews\.com/i, 'กรุงเทพธุรกิจ'],
  [/prachachat\.net/i, 'ประชาชาติธุรกิจ'],
  [/thaipost\.net/i, 'ไทยโพสต์'],
  [/mgronline\.com/i, 'ผู้จัดการออนไลน์'],
  [/sanook\.com/i, 'Sanook'],
  [/kapook\.com/i, 'Kapook'],
  [/thaipbs\.or\.th/i, 'Thai PBS'],
  [/thestandard\.co/i, 'THE STANDARD'],
  [/workpointtoday\.com/i, 'WorkpointTODAY'],
  [/springnews\.co\.th/i, 'Spring News'],
  [/pptvhd36\.com/i, 'PPTV HD 36'],
  [/tnnthailand\.com/i, 'TNN Thailand'],
  [/nationtv\.tv/i, 'Nation TV'],
  [/nationthailand\.com/i, 'The Nation'],
  [/themomentum\.co/i, 'The Momentum'],
  [/bangkokpost\.com/i, 'Bangkok Post'],
  [/techcrunch\.com/i, 'TechCrunch'],
  [/theverge\.com/i, 'The Verge'],
  [/arstechnica\.com/i, 'Ars Technica'],
  [/wired\.com/i, 'WIRED'],
  [/9to5mac\.com/i, '9to5Mac'],
  [/9to5google\.com/i, '9to5Google'],
  [/macrumors\.com/i, 'MacRumors'],
  [/engadget\.com/i, 'Engadget'],
];

export function cleanAuthorName(rawAuthor?: string): string {
  if (!rawAuthor) return '';
  const name = rawAuthor.split('·')[0]?.trim() || '';
  if (name.includes('@')) {
    const lower = name.toLowerCase();
    if (lower.includes('thaipbs')) return 'Thai PBS';
    if (lower.includes('blognone')) return 'Blognone';
    if (lower.includes('droidsans')) return 'DroidSans';
    if (lower.includes('brandinside')) return 'Brand Inside';
    if (lower.includes('marketingoops')) return 'MarketingOops';
    const domainPart = name.split('@')[1];
    if (domainPart) {
      const base = domainPart.split('.')[0];
      return base.charAt(0).toUpperCase() + base.slice(1);
    }
  }
  return name;
}

export function getSourceDisplayInfo(
  url?: string,
  rawAuthor?: string,
  feedLabel?: string,
): {
  sourceName: string;
  domain?: string;
  logoUrl?: string;
  authorName?: string;
} {
  let domain: string | undefined;
  if (url && /^https?:\/\//i.test(url)) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '');
      if (host && !host.includes('news.google.com')) {
        domain = host;
      }
    } catch {
      // Ignore URL parse error
    }
  }

  const authorName = cleanAuthorName(rawAuthor);
  let sourceName = '';
  const isVideoHost = Boolean(
    domain && /(?:^|\.)(?:youtube(?:-nocookie)?\.com|youtu\.be|vimeo\.com|dailymotion\.com)$/i.test(domain),
  );

  if (isVideoHost && authorName) {
    // Prefer actual YouTube/Vimeo channel name over generic "Youtube"
    sourceName = authorName;
  } else if (domain) {
    for (const [pattern, label] of KNOWN_PUBLISHER_NAMES) {
      if (pattern.test(domain)) {
        sourceName = label;
        break;
      }
    }
    if (!sourceName) {
      const base = domain.split('.')[0] || domain;
      sourceName = base.charAt(0).toUpperCase() + base.slice(1);
    }
  }

  if (!sourceName) {
    sourceName = feedLabel || authorName || 'Thailand News';
  }

  const logoUrl = domain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`
    : undefined;

  return {
    sourceName,
    domain,
    logoUrl,
    authorName: authorName && authorName.toLowerCase() !== sourceName.toLowerCase() ? authorName : undefined,
  };
}

function findVideoUrlInJsonLdNode(node: unknown, depth = 0): string | undefined {
  if (!node || depth > 8) return undefined;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findVideoUrlInJsonLdNode(item, depth + 1);
      if (found) return found;
    }
    return undefined;
  }
  if (typeof node !== 'object') return undefined;

  const obj = node as Record<string, unknown>;
  const rawType = obj['@type'];
  const types = Array.isArray(rawType) ? rawType.map(String) : rawType ? [String(rawType)] : [];
  const isVideoObject = types.some((t) => /videoobject/i.test(t));

  if (isVideoObject) {
    for (const key of ['embedUrl', 'contentUrl', 'url']) {
      const val = obj[key];
      if (typeof val === 'string') {
        const clean = sanitizeVideoUrl(val);
        if (clean) return clean;
      }
    }
  }

  // Recurse into nested JSON-LD fields (e.g. @graph, video, associatedMedia)
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'video' && typeof v === 'string') {
      const clean = sanitizeVideoUrl(v);
      if (clean) return clean;
    }
    if (v && typeof v === 'object') {
      const found = findVideoUrlInJsonLdNode(v, depth + 1);
      if (found) return found;
    }
  }
  return undefined;
}

function extractJsonLdVideoObjectUrl(normalizedSource: string): string | undefined {
  // 1. Parse <script type="application/ld+json"> blocks safely so ImageObject contentUrl is NEVER matched
  const scriptRegex = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let scriptExec: RegExpExecArray | null;
  while ((scriptExec = scriptRegex.exec(normalizedSource)) !== null) {
    const rawJson = scriptExec[1]?.trim();
    if (!rawJson || !/video/i.test(rawJson)) continue;
    try {
      const parsed = JSON.parse(rawJson);
      const found = findVideoUrlInJsonLdNode(parsed);
      if (found) return found;
    } catch {
      // Malformed JSON-LD; fall through to scoped regex check below
      const scopedMatch = rawJson.match(
        /"@type"\s*:\s*"VideoObject"[\s\S]{0,800}?"(?:embedUrl|contentUrl)"\s*:\s*"([^"]+)"/i,
      );
      if (scopedMatch?.[1]) {
        const clean = sanitizeVideoUrl(scopedMatch[1]);
        if (clean) return clean;
      }
    }
  }

  // 2. Fallback for raw JSON-LD snippets without <script> tags: strictly require VideoObject type
  const inlineVideoObjMatch = normalizedSource.match(
    /"@type"\s*:\s*"VideoObject"[\s\S]{0,800}?"(?:embedUrl|contentUrl)"\s*:\s*["']([^"']+)["']/i,
  );
  if (inlineVideoObjMatch?.[1]) {
    const clean = sanitizeVideoUrl(inlineVideoObjMatch[1]);
    if (clean) return clean;
  }

  return undefined;
}

export function extractArticleMetadataVideoUrl(source?: string): string | undefined {
  if (!source) return undefined;
  const normalizedSource = source.replace(/\\\//g, '/');

  // 1. Check JSON-LD VideoObject only (never ImageObject)
  const jsonLdVideo = extractJsonLdVideoObjectUrl(normalizedSource);
  if (jsonLdVideo) return jsonLdVideo;

  // 2. Check meta tags: og:video and twitter:player (strictly validated as playable video)
  const metaVideoMatch =
    normalizedSource.match(
      /<meta\b[^>]*property\s*=\s*["']og:video(?::url|:secure_url)?["'][^>]*content\s*=\s*["']([^"']+)["']/i,
    ) ||
    normalizedSource.match(
      /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*property\s*=\s*["']og:video(?::url|:secure_url)?["']/i,
    ) ||
    normalizedSource.match(
      /<meta\b[^>]*(?:name|property)\s*=\s*["']twitter:player(?::stream)?["'][^>]*content\s*=\s*["']([^"']+)["']/i,
    ) ||
    normalizedSource.match(
      /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*(?:name|property)\s*=\s*["']twitter:player(?::stream)?["']/i,
    );
  if (metaVideoMatch?.[1]) {
    const clean = sanitizeVideoUrl(metaVideoMatch[1]);
    if (clean) return clean;
  }

  // 3. Check embedded video iframes inside article HTML (including lazy-loaded WordPress iframes)
  const iframeRegex =
    /<iframe\b[^>]*\b(?:data-lazy-src|data-litespeed-src|data-embed-src|data-src|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let iframeExec: RegExpExecArray | null;
  while ((iframeExec = iframeRegex.exec(normalizedSource)) !== null) {
    const clean = sanitizeVideoUrl(iframeExec[1]);
    if (clean) return clean;
  }

  // 4. Check HTML5 <video> / <source> tags
  const videoTagMatch = normalizedSource.match(
    /<(?:video|source)\b[^>]*\b(?:data-src|src)\s*=\s*["']([^"']+)["']/i,
  );
  if (videoTagMatch?.[1]) {
    const clean = sanitizeVideoUrl(videoTagMatch[1]);
    if (clean) return clean;
  }

  return undefined;
}

export function extractVideoUrl(...sources: Array<string | undefined>): string | undefined {
  for (const rawSource of sources) {
    if (!rawSource) continue;
    const source = rawSource.replace(/\\\//g, '/');

    // 1. Check JSON-LD VideoObject only (never ImageObject)
    const jsonLdVideo = extractJsonLdVideoObjectUrl(source);
    if (jsonLdVideo) return jsonLdVideo;

    // 2. Check meta tags: og:video and twitter:player
    const metaVideoMatch =
      source.match(
        /<meta\b[^>]*property\s*=\s*["']og:video(?::url|:secure_url)?["'][^>]*content\s*=\s*["']([^"']+)["']/i,
      ) ||
      source.match(
        /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*property\s*=\s*["']og:video(?::url|:secure_url)?["']/i,
      ) ||
      source.match(
        /<meta\b[^>]*(?:name|property)\s*=\s*["']twitter:player(?::stream)?["'][^>]*content\s*=\s*["']([^"']+)["']/i,
      ) ||
      source.match(
        /<meta\b[^>]*content\s*=\s*["']([^"']+)["'][^>]*(?:name|property)\s*=\s*["']twitter:player(?::stream)?["']/i,
      );
    if (metaVideoMatch?.[1]) {
      const clean = sanitizeVideoUrl(metaVideoMatch[1]);
      if (clean) return clean;
    }

    // 3. Check iframe embed src (including WordPress lazy-load data-src / data-lazy-src / data-litespeed-src)
    const iframeRegex =
      /<iframe\b[^>]*\b(?:data-lazy-src|data-litespeed-src|data-embed-src|data-src|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
    let iframeExec: RegExpExecArray | null;
    while ((iframeExec = iframeRegex.exec(source)) !== null) {
      const clean = sanitizeVideoUrl(iframeExec[1]);
      if (clean) return clean;
    }

    // 4. Check HTML5 video or source tags
    const videoTagMatch = source.match(
      /<(?:video|source)\b[^>]*\b(?:data-src|src)\s*=\s*["']([^"']+)["']/i,
    );
    if (videoTagMatch?.[1]) {
      const clean = sanitizeVideoUrl(videoTagMatch[1]);
      if (clean) return clean;
    }

    // 5. Check data attributes for video players (data-video-src, data-video-url, data-mp4, data-stream)
    const dataVideoMatch = source.match(
      /\b(?:data-video-src|data-video-url|data-video|data-mp4|data-stream|data-hls)\s*=\s*["'](https?:\/\/[^"']+)["']/i,
    );
    if (dataVideoMatch?.[1]) {
      const clean = sanitizeVideoUrl(dataVideoMatch[1]);
      if (clean) return clean;
    }

    // 6. Check direct .mp4 or .m3u8 streams configured in script/player
    const directStreamMatch = source.match(
      /(?:file|source|src|videoUrl|streamUrl)\s*[:=]\s*["'](https?:\/\/[^"']+\.(?:mp4|webm|m3u8)(?:\?[^"']*)?)["']/i,
    );
    if (directStreamMatch?.[1]) {
      const clean = sanitizeVideoUrl(directStreamMatch[1]);
      if (clean) return clean;
    }

    // 7. Check explicit YouTube link inside content or URL
    const ytId = extractYouTubeId(source);
    if (ytId) {
      return `https://www.youtube.com/embed/${ytId}`;
    }
  }
  return undefined;
}

export function estimateReadingTime(text: string): number {
  const plain = stripHtml(text);
  if (!plain) return 1;
  const spacedWords = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(Math.max(spacedWords, Math.floor(plain.length / 6)) / 200));
}

export function parseDate(raw?: string): number | undefined {
  if (!raw) return undefined;
  const parsed = Date.parse(raw);
  return Number.isNaN(parsed) ? undefined : parsed;
}

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

/**
 * Format timestamp into Thai Buddhist date (e.g. "20 ต.ค. 2569" or "20 ต.ค. 69")
 */
export function formatThaiDate(
  millis?: number,
  options?: { shortYear?: boolean; noYear?: boolean },
): string {
  if (!millis) return '';
  const d = new Date(millis);
  if (isNaN(d.getTime())) return '';
  const day = d.getDate();
  const month = THAI_MONTHS_SHORT[d.getMonth()] || '';
  if (options?.noYear) {
    return `${day} ${month}`;
  }
  const beYear = d.getFullYear() + 543;
  if (options?.shortYear) {
    return `${day} ${month} ${String(beYear).slice(-2)}`;
  }
  return `${day} ${month} ${beYear}`;
}

export function formatDateWithRelative(
  millis?: number,
  options?: { shortYear?: boolean },
): string {
  if (!millis) return '';
  const diffHours = (Date.now() - millis) / 3_600_000;
  if (diffHours < 24) {
    return formatRelative(millis);
  }
  return formatThaiDate(millis, options);
}

export function formatRelative(millis?: number): string {
  if (!millis) return '';
  const minutes = Math.max(0, Math.floor((Date.now() - millis) / 60_000));
  if (minutes < 1) return 'เมื่อสักครู่';
  if (minutes < 60) return `${minutes} นาทีที่แล้ว`;
  if (minutes < 1_440) return `${Math.floor(minutes / 60)} ชั่วโมงที่แล้ว`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1_440)} วันที่แล้ว`;
  return formatThaiDate(millis);
}

/**
 * Helper to extract meta tag content regardless of attribute order.
 */
function extractMetaTag(html: string, attrName: string, attrValue: string): string | undefined {
  const regex = new RegExp(
    `<meta\\b[^>]*?(?:${attrName}=["']${attrValue}["'][^>]*?content=["']([^"']*)["']|content=["']([^"']*)["'][^>]*?${attrName}=["']${attrValue}["'])`,
    'i',
  );
  const match = html.match(regex);
  return match ? (match[1] || match[2]) : undefined;
}

/**
 * Detects Thai Mojibake (e.g. UTF-8 Thai text wrongly decoded as TIS-620/Windows-874).
 * Common symptoms: strings with high density of 'เธ', 'เน', 'เร', or consecutive 'เ[ธเนร]'.
 */
export function isThaiMojibake(text?: string | null): boolean {
  if (!text || typeof text !== 'string') return false;
  // 1. Consecutive clusters like 'เรเร', 'เนเน', 'เธเธ', 'เรเน', 'เนเร', 'เธเน' which never occur in valid Thai
  if (/(?:เ[ธเนร]){2,}/.test(text)) {
    return true;
  }
  // 2. High density of leading-vowel mojibake tokens (เธ, เน, เร)
  const mojibakeMatches = text.match(/(เธ|เน|เร)/g) || [];
  if (mojibakeMatches.length >= 4) {
    const density = (mojibakeMatches.length * 2) / text.length;
    if (density > 0.25) return true;
  }
  return false;
}

/**
 * Repairs articles with corrupted/mojibake Thai titles by fetching their real
 * metadata (og:title, title, og:description) directly from the article's web page.
 */
export async function repairMojibakeArticles(
  articles: NewsArticle[],
  timeoutMs: number = 4000,
): Promise<NewsArticle[]> {
  const mojibakeArticles = articles.filter(
    (a) => isThaiMojibake(a.title) || isThaiMojibake(a.description),
  );
  if (mojibakeArticles.length === 0) return articles;

  const repairedMap = new Map<string, { title?: string; description?: string; imageUrl?: string }>();

  await Promise.allSettled(
    mojibakeArticles.map(async (article) => {
      if (!article.link || !/^https?:\/\//i.test(article.link)) return;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(article.link, {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'th-TH,th;q=0.9,en-US;q=0.8,en;q=0.7',
          },
        });
        clearTimeout(timer);
        if (!res.ok) return;
        const html = await res.text();

        // Extract real og:title or <title>
        const rawOgTitle =
          extractMetaTag(html, 'property', 'og:title') ||
          extractMetaTag(html, 'name', 'twitter:title') ||
          html.match(/<title>(.*?)<\/title>/i)?.[1];

        // Extract real og:description or meta description
        const rawOgDesc =
          extractMetaTag(html, 'property', 'og:description') ||
          extractMetaTag(html, 'name', 'description');

        // Extract og:image if article has none
        const rawOgImage = extractMetaTag(html, 'property', 'og:image');

        let cleanTitle: string | undefined;
        if (rawOgTitle) {
          cleanTitle = stripHtml(rawOgTitle)
            .replace(/\s*[-|]\s*Kapook.*$/i, '')
            .replace(/\s*[-|]\s*กระปุก.*$/i, '')
            .trim();
        }

        let cleanDesc: string | undefined;
        if (rawOgDesc) {
          cleanDesc = stripHtml(rawOgDesc).trim();
        }

        if (cleanTitle && !isThaiMojibake(cleanTitle)) {
          repairedMap.set(article.id, {
            title: cleanTitle,
            description: cleanDesc && !isThaiMojibake(cleanDesc) ? cleanDesc : undefined,
            imageUrl:
              (!article.imageUrl || !sanitizeImageUrl(article.imageUrl)) && rawOgImage
                ? sanitizeImageUrl(rawOgImage)
                : undefined,
          });
        }
      } catch {
        // Silently ignore network fetch failure for individual article
      }
    }),
  );

  if (repairedMap.size === 0) return articles;

  return articles.map((article) => {
    const repaired = repairedMap.get(article.id);
    if (repaired) {
      return {
        ...article,
        title: repaired.title || article.title,
        description: repaired.description || article.description,
        imageUrl: repaired.imageUrl || article.imageUrl,
      };
    }
    return article;
  });
}

