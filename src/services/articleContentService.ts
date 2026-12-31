import AsyncStorage from '@react-native-async-storage/async-storage';
import he from 'he';
import { resolveGoogleNewsUrl } from './imageService';
import {
  extractArticleMetadataVideoUrl,
  extractVideoUrl,
  sanitizeImageUrl,
  sanitizeVideoUrl,
} from '../utils/content';

export interface ArticleContentBlock {
  type: 'paragraph' | 'heading' | 'quote' | 'list' | 'image';
  text?: string;
  level?: number;
  url?: string;
  alt?: string;
  caption?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
}

export interface ArticleComment {
  id: string;
  author: string;
  date?: string;
  text: string;
}

export interface FullArticleResult {
  paragraphs: string[];
  blocks: ArticleContentBlock[];
  fullText: string;
  images?: string[];
  videoUrl?: string;
  comments?: ArticleComment[];
  resolvedUrl?: string;
  paragraphCount: number;
  source: 'cache' | 'network';
}

const CACHE_PREFIX = '@it_news_full_content_v3_';
const memoryCache = new Map<string, FullArticleResult>();

const TRAILING_SECTION_STOP_REGEX =
  /^(?:Hiring!?\s*บริษัทที่น่าสนใจ|บริษัทที่น่าสนใจ|ตำแหน่งงานที่เปิดรับ|ข่าวที่เกี่ยวข้อง|เรื่องที่เกี่ยวข้อง|อ่านข่าวที่เกี่ยวข้อง|Related\s*(?:Articles|Posts|Stories|News)|Recommended\s*(?:for you|Articles)?|ความคิดเห็น|Comments?)\b/i;

const NON_ARTICLE_IMAGE_REGEX =
  /avatar|gravatar|logo|icon|tracking|badge|emoji|pixel|banner|doubleclick|feedsportal|feedburner|statcounter|1x1|homedelivery|home-delivery|subscription|newspaper|delivery|promot|e-paper|epaper|premium-01|enews-01|homedelivery-01|forum2022|sponsor|company[_-]?cover|\/jobs\/|hiring/i;

const NON_ARTICLE_ALT_REGEX =
  /home delivery|premium|digital newspaper|สมัครรับหนังสือพิมพ์|โฆษณา|sponsor|company cover|hiring|company logo/i;

function hashUrl(url: string): string {
  let hash = 0;
  for (let i = 0; i < url.length; i++) {
    hash = (hash * 31 + url.charCodeAt(i)) & 0xffffffff;
  }
  return Math.abs(hash).toString(36);
}

const JUNK_REGEX =
  /^(แชร์|แชร์บทความ|แชร์หน้านี้|กดติดตาม|ติดตามเรา|ข่าวที่เกี่ยวข้อง|อ่านเพิ่มเติม|อ่านต่อ|ดูเพิ่มเติม|topics:|tags:|แท็ก:|เครดิตภาพ:|ที่มาภาพ:|ที่มา:|ภาพจาก:|advertisement|โฆษณา|สงวนลิขสิทธิ์|privacy policy|terms of service|newsletter|subscribe)/i;

/**
 * Parses markdown output (from Jina Reader fallback) into structured blocks
 */
export function parseMarkdownToBlocks(
  markdown: string,
  pageUrl?: string,
): { blocks: ArticleContentBlock[]; paragraphs: string[]; fullText: string; images?: string[]; videoUrl?: string } | null {
  if (!markdown) return null;
  const blocks: ArticleContentBlock[] = [];
  const images: string[] = [];
  const paragraphs: string[] = [];
  const videoUrl = extractVideoUrl(markdown);

  const lines = markdown.split(/\n+/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (JUNK_REGEX.test(line)) continue;

    // Check markdown image: ![alt](url)
    const imgMatch = line.match(/^!\[([^\]]*)\]\((https?:\/\/[^\s\)]+)\)/i);
    if (imgMatch) {
      const alt = imgMatch[1];
      const url = sanitizeImageUrl(imgMatch[2]);
      if (
        url &&
        !NON_ARTICLE_IMAGE_REGEX.test(url) &&
        !(alt && NON_ARTICLE_ALT_REGEX.test(alt)) &&
        !images.includes(url)
      ) {
        images.push(url);
        blocks.push({ type: 'image', url, alt });
      }
      continue;
    }

    // Check markdown heading: # Heading
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      if (TRAILING_SECTION_STOP_REGEX.test(text)) {
        break;
      }
      if (text.length >= 3 && !JUNK_REGEX.test(text)) {
        blocks.push({ type: 'heading', text, level });
        paragraphs.push(`📌 ${text}`);
      }
      continue;
    }

    if (TRAILING_SECTION_STOP_REGEX.test(line)) {
      break;
    }

    // Check blockquote: > Quote
    const quoteMatch = line.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      const text = quoteMatch[1].trim();
      if (text.length >= 5) {
        blocks.push({ type: 'quote', text });
        paragraphs.push(`“${text}”`);
      }
      continue;
    }

    // Check list: - Item or * Item or 1. Item
    const listMatch = line.match(/^[-*•]\s+(.+)$/) || line.match(/^\d+\.\s+(.+)$/);
    if (listMatch) {
      const text = listMatch[1].trim();
      if (text.length >= 3) {
        blocks.push({ type: 'list', text });
        paragraphs.push(`• ${text}`);
      }
      continue;
    }

    // Normal paragraph
    if (line.length >= 15 && !line.startsWith('http')) {
      blocks.push({ type: 'paragraph', text: line });
      paragraphs.push(line);
    }
  }

  if (blocks.length === 0 && !videoUrl) return null;

  return {
    blocks,
    paragraphs,
    fullText: paragraphs.join('\n\n'),
    images: images.slice(0, 10),
    videoUrl,
  };
}

/**
 * Supercharged Readability extractor for Thai & International news HTML
 * Extracts structured blocks (headings, paragraphs, blockquotes, lists, and inline images)
 * in their exact sequential order matching the original web article ("ตามต้นฉบับ").
 */
const COMMENT_NOISE_REGEX =
  /^(?:Log in or register to post comments|Log in to reply|เข้าสู่ระบบหรือสมัครสมาชิก|Reply|ตอบกลับ|Permalink)$/i;

/**
 * Extracts reader comments from Drupal (e.g. Blognone) and WordPress HTML pages
 */
function extractCommentsFromHtml(rawHtml: string): ArticleComment[] {
  if (!rawHtml) return [];
  const cleaned = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '');

  // Scope to #comments / .comments / .comment-list if present
  let scope = '';
  const commentsSectionMatch =
    cleaned.match(/<(?:section|div)\b[^>]*(?:id|class)=["'][^"']*\bcomments?\b[^"']*["'][^>]*>([\s\S]{0,120000})/i) ||
    cleaned.match(/<ol\b[^>]*class=["'][^"']*\bcomment-list\b[^"']*["'][^>]*>([\s\S]*?)<\/ol>/i);

  if (commentsSectionMatch?.[1]) {
    scope = commentsSectionMatch[1];
  } else if (/\bclass=["'][^"']*\bcomment\b/i.test(cleaned)) {
    scope = cleaned;
  } else {
    return [];
  }

  // Match individual comment containers (Drupal <article class="comment"> / <div class="comment"> or WP <li class="comment">)
  const itemMatches = Array.from(
    scope.matchAll(
      /<(article|div|li)\b[^>]*class=["'][^"']*\b(?:comment(?!-list|-form|-respond|-wrapper|-count)|comment-body)\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi,
    ),
  );

  const comments: ArticleComment[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < itemMatches.length && comments.length < 30; i++) {
    const blockHtml = itemMatches[i][2];
    if (!blockHtml || blockHtml.length < 25) continue;

    // 1. Extract Author
    const authorMatch =
      blockHtml.match(/<[^>]*class=["'][^"']*\b(?:username|fn|comment-author(?:-name)?|author)\b[^"']*["'][^>]*>([\s\S]*?)<\/[a-z0-9]+>/i) ||
      blockHtml.match(/<a\b[^>]*rel=["'][^"']*author[^"']*["'][^>]*>([\s\S]*?)<\/a>/i) ||
      blockHtml.match(/<div\b[^>]*class=["'][^"']*\bsubmitted\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);

    let author = authorMatch
      ? he.decode(authorMatch[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
      : '';

    // 2. Extract Date
    const timeMatch =
      blockHtml.match(/<time\b[^>]*>([\s\S]*?)<\/time>/i) ||
      blockHtml.match(/\b((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*-\s*\d{1,2}:\d{2})\b/i);

    let date = timeMatch
      ? he.decode(timeMatch[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
      : undefined;

    if (author && date && author.includes(date)) {
      author = author.replace(date, '').trim();
    }
    if (!author) {
      // Try Drupal Blognone header strip: "username Mon, 14/12/2026 - 08:38"
      const headerLineMatch = blockHtml.match(
        /^\s*(?:<[^>]+>)*\s*([A-Za-z0-9_.\-\u0E00-\u0E7F ]{2,32})\s+((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s*\d{1,2}\/\d{1,2}\/\d{2,4}\s*-\s*\d{1,2}:\d{2})/i,
      );
      if (headerLineMatch) {
        author = headerLineMatch[1].trim();
        date = date || headerLineMatch[2].trim();
      }
    }
    if (!author) author = 'ผู้แสดงความคิดเห็น';
    if (author.length > 40) author = author.slice(0, 40).trim();

    // 3. Extract Comment Body paragraphs
    const bodyMatch =
      blockHtml.match(/<div\b[^>]*class=["'][^"']*\b(?:field--name-comment-body|comment-content|content)\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const bodySource = bodyMatch ? bodyMatch[1] : blockHtml;

    const pMatches = Array.from(bodySource.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi));
    let lines: string[] = [];
    if (pMatches.length > 0) {
      lines = pMatches
        .map((m) => he.decode(m[1].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ')).replace(/[ \t]+/g, ' ').trim())
        .filter((t) => t.length >= 2 && !COMMENT_NOISE_REGEX.test(t));
    } else {
      const stripped = he
        .decode(
          bodySource
            .replace(/<a\b[^>]*>(?:Log in|register)[\s\S]*?<\/a>/gi, '')
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]*>/g, ' '),
        )
        .replace(/[ \t]+/g, ' ')
        .trim();
      if (stripped && !COMMENT_NOISE_REGEX.test(stripped)) {
        lines = [stripped];
      }
    }

    const text = lines
      .join('\n')
      .replace(/Log in or register to post comments/gi, '')
      .trim();

    if (!text || text.length < 3) continue;
    // Skip if comment text is just a repeat of the author name
    if (text === author) continue;

    const dedupKey = `${author}::${text}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    comments.push({
      id: `comment-${i}-${hashUrl(dedupKey)}`,
      author,
      date,
      text,
    });
  }

  return comments;
}

export function extractArticleContentFromHtml(
  html: string,
  pageUrl?: string,
): { blocks: ArticleContentBlock[]; paragraphs: string[]; fullText: string; images?: string[]; videoUrl?: string; comments?: ArticleComment[] } | null {
  if (!html) return null;

  // 1. Extract JSON-LD metadata before stripping scripts (high reliability for Thairath, Sanook, etc.)
  const jsonLdImages: string[] = [];
  let jsonLdBody: string | undefined;
  let jsonLdVideoUrl: string | undefined = extractArticleMetadataVideoUrl(html);

  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1]);
      const items = Array.isArray(parsed) ? parsed : [parsed];
      for (const item of items) {
        if (item && (item['@type'] === 'NewsArticle' || item['@type'] === 'Article')) {
          const imgs = Array.isArray(item.image)
            ? item.image
            : (item.image?.url ? [item.image.url] : (item.image ? [item.image] : []));
          for (const u of imgs) {
            if (typeof u === 'string') {
              const san = sanitizeImageUrl(u);
              if (san && !jsonLdImages.includes(san)) {
                jsonLdImages.push(san);
              }
            }
          }
          if (item.articleBody && typeof item.articleBody === 'string' && item.articleBody.length > 80) {
            jsonLdBody = item.articleBody;
          }
        }
      }
    } catch {
      // Ignore JSON parse error
    }
  }

  // 2. Remove non-content structural elements first (keep iframe/video briefly to scope video extraction to article body)
  const cleanWithEmbeds = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, '')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, '')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, '')
    .replace(/<aside\b[^>]*>[\s\S]*?<\/aside>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 3. Locate candidate article container (prefer exact articleBody / body-field selectors BEFORE broad <article> / <main>)
  let rawContainer = '';

  const kapookMatch = cleanWithEmbeds.match(
    /<section\b[^>]*(?:id|class)=["'][^"']*\barticle__body\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i,
  );
  if (kapookMatch && kapookMatch[1].length > 300) {
    rawContainer = kapookMatch[1];
  } else {
    const CONTAINER_SELECTORS = [
      /__item_article-content/i,
      /\bitemprop=["']articleBody["']/i,
      /\bclass=["'][^"']*\b(?:field--name-body|field-name-body|node__content|single-content|article-body|article__body|entry-content|post-content|story-body|detail-content|news-content|read-content)\b[^"']*["']/i,
      /\bclass=["'][^"']*\b(?:site-main|single-main)\b[^"']*["']/i,
    ];

    let foundIdx = -1;
    for (const sel of CONTAINER_SELECTORS) {
      const m = cleanWithEmbeds.match(sel);
      if (m && m.index !== undefined) {
        foundIdx = m.index;
        break;
      }
    }

    if (foundIdx !== -1) {
      const tagEnd = cleanWithEmbeds.indexOf('>', foundIdx);
      if (tagEnd !== -1) {
        rawContainer = cleanWithEmbeds.slice(tagEnd + 1, tagEnd + 80000);
      }
    }

    if (!rawContainer) {
      // Check substantive <article> tags (ignore ticker-items, widgets, or short snippets)
      const articleMatches = Array.from(cleanWithEmbeds.matchAll(/<article\b[^>]*>([\s\S]*?)<\/article>/gi));
      const substantiveArticles = articleMatches.filter(
        (m) => !/ticker|widget|sidebar|jobs|hiring/i.test(m[0]) && m[1].length > 400,
      );
      if (substantiveArticles.length > 0) {
        rawContainer = substantiveArticles[0][1];
      } else {
        const mainMatch = cleanWithEmbeds.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
        if (mainMatch && mainMatch[1].length > 400) {
          rawContainer = mainMatch[1];
        } else {
          rawContainer = cleanWithEmbeds;
        }
      }
    }
  }

  // Truncate trailing non-article sections (e.g. Blognone "Hiring! บริษัทที่น่าสนใจ", Related posts, Comments)
  const trailingStopMatch = rawContainer.match(
    /<(?:h[1-6]|div|section)[^>]*>[\s\S]{0,120}?(?:Hiring!?\s*บริษัทที่น่าสนใจ|บริษัทที่น่าสนใจ|ตำแหน่งงานที่เปิดรับ|ข่าวที่เกี่ยวข้อง|เรื่องที่เกี่ยวข้อง|อ่านข่าวที่เกี่ยวข้อง|Related\s*(?:Articles|Posts|Stories|News)|ความคิดเห็น)/i,
  );
  if (trailingStopMatch && trailingStopMatch.index !== undefined && trailingStopMatch.index > 200) {
    rawContainer = rawContainer.slice(0, trailingStopMatch.index);
  }

  // Extract embedded video ONLY from scoped article container (never sidebar/footer promo widgets)
  const videoUrl = jsonLdVideoUrl || extractVideoUrl(rawContainer);

  // Now strip iframes for text/image block parsing
  const container = rawContainer.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');
  const clean = cleanWithEmbeds.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');

  const seenImages = new Set<string>();

  // Helper to parse <img> tag and extract highest resolution URL, dimensions, and captions
  const parseImgTag = (tag: string, caption?: string): ArticleContentBlock | null => {
    let bestUrl: string | undefined;

    // Check srcset first for highest resolution image
    const srcsetMatch = tag.match(/\bsrcset\s*=\s*["']([^"']+)["']/i);
    if (srcsetMatch?.[1]) {
      const parts = srcsetMatch[1].split(',');
      let maxW = 0;
      for (const part of parts) {
        const tokens = part.trim().split(/\s+/);
        if (tokens.length > 0) {
          let u = tokens[0];
          if (u.startsWith('//')) u = 'https:' + u;
          if (pageUrl && u.startsWith('/')) {
            try {
              u = new URL(u, pageUrl).href;
            } catch {
              // Ignore
            }
          }
          if (/^https?:\/\//i.test(u)) {
            let w = 0;
            if (tokens.length > 1 && tokens[1].endsWith('w')) {
              w = parseInt(tokens[1].slice(0, -1), 10) || 0;
            }
            if (w >= maxW) {
              maxW = w;
              bestUrl = u;
            }
          }
        }
      }
    }

    if (!bestUrl) {
      let rawCandidate: string | undefined;
      for (const attr of ['data-original', 'data-orig-file', 'data-large-file', 'data-src', 'data-lazy-src', 'src']) {
        const m = tag.match(new RegExp(`\\b${attr}\\s*=\\s*["']([^"']+)["']`, 'i'));
        if (m?.[1] && !m[1].startsWith('data:')) {
          rawCandidate = m[1].trim();
          break;
        }
      }
      if (rawCandidate) {
        let u = rawCandidate;
        if (u.startsWith('//')) u = 'https:' + u;
        if (pageUrl && u.startsWith('/')) {
          try {
            u = new URL(u, pageUrl).href;
          } catch {
            // Ignore
          }
        }
        bestUrl = u;
      }
    }

    if (!bestUrl || !/^https?:\/\//i.test(bestUrl)) return null;

    const sanitized = sanitizeImageUrl(bestUrl);
    if (!sanitized) return null;

    // Exclude trackers, avatars, icons, badges, banners, company covers, and subscription promotional images
    if (
      NON_ARTICLE_IMAGE_REGEX.test(sanitized) ||
      /\.(?:ico|svg)(?:\?.*)?$/i.test(sanitized)
    ) {
      return null;
    }

    const altMatch = tag.match(/\balt\s*=\s*["']([^"']*)["']/i);
    const alt = altMatch?.[1] ? he.decode(altMatch[1]).trim() : undefined;
    if (alt && NON_ARTICLE_ALT_REGEX.test(alt)) {
      return null;
    }

    if (seenImages.has(sanitized)) return null;
    seenImages.add(sanitized);

    const wMatch = tag.match(/\bwidth\s*=\s*["']?(\d+)["']?/i);
    const hMatch = tag.match(/\bheight\s*=\s*["']?(\d+)["']?/i);
    const width = wMatch ? parseInt(wMatch[1], 10) : undefined;
    const height = hMatch ? parseInt(hMatch[1], 10) : undefined;
    const aspectRatio = width && height && width > 0 && height > 0 ? width / height : undefined;

    return {
      type: 'image',
      url: sanitized,
      alt,
      caption,
      width,
      height,
      aspectRatio,
    };
  };

  const blocks: ArticleContentBlock[] = [];
  const inArticleImages: string[] = [];

  // Add JSON-LD high-res images first
  for (const u of jsonLdImages) {
    if (!inArticleImages.includes(u)) {
      inArticleImages.push(u);
    }
  }

  // Check highlight/lead image in page if any
  const highlightImgMatch = clean.match(
    /<div\b[^>]*class=["'][^"']*article-highlight-image[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  if (highlightImgMatch) {
    const imTag = highlightImgMatch[1].match(/<img\b[^>]*>/i);
    if (imTag) {
      const parsedImg = parseImgTag(imTag[0]);
      if (parsedImg?.url && !inArticleImages.includes(parsedImg.url)) {
        inArticleImages.unshift(parsedImg.url);
      }
    }
  }

  // Helper to extract interleaved paragraphs, images, and captions sequentially from container
  const extractSequentialBlocksFromContainer = (contHtml: string): ArticleContentBlock[] => {
    const resultBlocks: ArticleContentBlock[] = [];
    const imgRegex = /<img\b[^>]*\/?>/gi;
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = imgRegex.exec(contHtml)) !== null) {
      const textSegment = contHtml.slice(lastIdx, match.index);
      const imgTag = match[0];
      lastIdx = match.index + imgTag.length;

      const chunks = textSegment
        .replace(/<(?:br\s*\/?>|div|p|section|article|header|h[1-6]|strong)\b[^>]*>/gi, '\n')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .split(/\n+/)
        .map((s) => he.decode(s).replace(/\s+/g, ' ').trim())
        .filter((s) => s.length >= 20 && !JUNK_REGEX.test(s) && !s.startsWith('article__body'));

      for (const c of chunks) {
        resultBlocks.push({ type: 'paragraph', text: c });
      }

      const imgBlock = parseImgTag(imgTag);
      if (imgBlock?.url) {
        resultBlocks.push(imgBlock);
        if (!inArticleImages.includes(imgBlock.url)) {
          inArticleImages.push(imgBlock.url);
        }
      }
    }

    const trailingSegment = contHtml.slice(lastIdx);
    const trailingChunks = trailingSegment
      .replace(/<(?:br\s*\/?>|div|p|section|article|header|h[1-6]|strong)\b[^>]*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .split(/\n+/)
      .map((s) => he.decode(s).replace(/\s+/g, ' ').trim())
      .filter((s) => s.length >= 20 && !JUNK_REGEX.test(s));

    for (const c of trailingChunks) {
      resultBlocks.push({ type: 'paragraph', text: c });
    }

    // Attach caption to preceding image if next block is a credit/caption line
    for (let i = 0; i < resultBlocks.length - 1; i++) {
      if (resultBlocks[i].type === 'image' && resultBlocks[i + 1].type === 'paragraph') {
        const text = resultBlocks[i + 1].text || '';
        if (/^(?:ภาพจาก|เครดิตภาพ|ที่มา|photo|credit|source)/i.test(text) && text.length <= 80) {
          resultBlocks[i].caption = text;
          resultBlocks.splice(i + 1, 1);
        }
      }
    }

    return resultBlocks;
  };

  const isKapook = Boolean(kapookMatch || (pageUrl && pageUrl.includes('kapook.com')));

  if (isKapook && container) {
    const kapookBlocks = extractSequentialBlocksFromContainer(container);
    if (kapookBlocks.length > 0) {
      blocks.push(...kapookBlocks);
    }
  } else {
    // Match blocks in sequence: <figure>, <h1-6>, <blockquote>, <li>, <p>, or standalone <img>
    const pattern =
      /<figure\b[^>]*>([\s\S]*?)<\/figure>|<(h[1-6]|blockquote|li)\b[^>]*>([\s\S]*?)<\/\2>|<p\b[^>]*>([\s\S]*?)<\/p>|<img\b[^>]*\/?>/gi;

    for (const match of container.matchAll(pattern)) {
      const figInner = match[1];
      const tagName = match[2];
      const tagInner = match[3];
      const pInner = match[4];
      const fullTag = match[0];

      if (figInner !== undefined) {
        // <figure>
        const imgMatch = figInner.match(/<img\b[^>]*\/?>/i);
        const capMatch = figInner.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i);
        const caption = capMatch ? he.decode(capMatch[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim() : undefined;
        if (imgMatch) {
          const imgBlock = parseImgTag(imgMatch[0], caption);
          if (imgBlock?.url) {
            blocks.push(imgBlock);
            if (!inArticleImages.includes(imgBlock.url)) inArticleImages.push(imgBlock.url);
          }
        }
      } else if (tagName !== undefined) {
        // <h1-6>, <blockquote>, <li>
        const rawText = tagInner.replace(/<[^>]*>/g, ' ');
        const text = he.decode(rawText).replace(/\s+/g, ' ').trim();
        if (text.length >= 6 && !JUNK_REGEX.test(text)) {
          const lowerTag = tagName.toLowerCase();
          if (lowerTag.startsWith('h')) {
            const level = parseInt(lowerTag.slice(1), 10) || 2;
            blocks.push({ type: 'heading', text, level });
          } else if (lowerTag === 'blockquote') {
            blocks.push({ type: 'quote', text });
          } else if (lowerTag === 'li') {
            blocks.push({ type: 'list', text });
          }
        }
      } else if (pInner !== undefined) {
        // <p> might contain <img> tags
        const imgMatches = Array.from(pInner.matchAll(/<img\b[^>]*\/?>/gi));
        for (const im of imgMatches) {
          const imgBlock = parseImgTag(im[0]);
          if (imgBlock?.url) {
            blocks.push(imgBlock);
            if (!inArticleImages.includes(imgBlock.url)) inArticleImages.push(imgBlock.url);
          }
        }
        // Text inside <p>
        const rawText = pInner.replace(/<[^>]*>/g, ' ');
        const text = he.decode(rawText).replace(/\s+/g, ' ').trim();
        if (
          text.length >= 15 &&
          !JUNK_REGEX.test(text) &&
          !/^The post .*(?:first appeared|appeared first)/i.test(text) &&
          !/^ติดตามข่าวสาร/i.test(text)
        ) {
          blocks.push({ type: 'paragraph', text });
        }
      } else if (fullTag.toLowerCase().startsWith('<img')) {
        const imgBlock = parseImgTag(fullTag);
        if (imgBlock?.url) {
          blocks.push(imgBlock);
          if (!inArticleImages.includes(imgBlock.url)) inArticleImages.push(imgBlock.url);
        }
      }
    }

    // Fallback 1: If no structured blocks, extract substantive <div> blocks or plain text lines
    if (blocks.length === 0) {
      const divMatches = container.matchAll(/<div\b[^>]*>([\s\S]*?)<\/div>/gi);
      for (const m of divMatches) {
        if (m[1].includes('<div') || m[1].includes('<p')) continue;
        const text = he.decode(m[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
        if (text.length >= 35 && !JUNK_REGEX.test(text)) {
          blocks.push({ type: 'paragraph', text });
        }
      }
    }
  }

  // Fallback 2: If DOM extraction produced fewer than 2 paragraphs, extract sequential blocks from container
  const currentParagraphs = blocks.filter((b) => b.type === 'paragraph');
  if (currentParagraphs.length < 2) {
    const sequential = extractSequentialBlocksFromContainer(container);
    const sequentialParas = sequential.filter((b) => b.type === 'paragraph');
    if (sequentialParas.length >= 2) {
      blocks.length = 0;
      blocks.push(...sequential);
    } else if (jsonLdBody && blocks.length === 0) {
      const splitParas = jsonLdBody
        .split(/\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 20 && !JUNK_REGEX.test(p));
      for (const p of splitParas) {
        blocks.push({ type: 'paragraph', text: p });
      }
    } else if (blocks.length === 0) {
      const lines = clean
        .split(/\n+/)
        .map((l) => he.decode(l.replace(/<[^>]*>/g, '')).trim())
        .filter((l) => l.length >= 20 && !JUNK_REGEX.test(l));
      for (const l of lines) {
        blocks.push({ type: 'paragraph', text: l });
      }
    }
  }

  // Prepend lead excerpt if present (e.g. Ejan <div class="entry-excerpt">)
  const excerptMatch = clean.match(/<div\b[^>]*class=["'][^"']*\bentry-excerpt\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
  const excerptText = excerptMatch ? he.decode(excerptMatch[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
  if (excerptText && excerptText.length >= 20 && !JUNK_REGEX.test(excerptText)) {
    const alreadyHas = blocks.some((b) => b.text && b.text.includes(excerptText.slice(0, 30)));
    if (!alreadyHas) {
      blocks.unshift({ type: 'paragraph', text: excerptText });
    }
  }

  // Extract meta og:image and ensure it is included in images
  const ogImgMatch =
    html.match(/<meta\s+property=["']og:image["']\s+content=["'](.*?)["']/i) ||
    html.match(/<meta\s+content=["'](.*?)["']\s+property=["']og:image["']/i);
  const ogImgUrl = ogImgMatch ? sanitizeImageUrl(ogImgMatch[1] || ogImgMatch[2]) : undefined;
  if (ogImgUrl && !inArticleImages.includes(ogImgUrl)) {
    inArticleImages.unshift(ogImgUrl);
  }

  if (blocks.length === 0 && !videoUrl) return null;

  // Build paragraphs and fullText for TTS and AI summary
  const paragraphs: string[] = [];
  for (const b of blocks) {
    if (b.type === 'heading' && b.text) {
      paragraphs.push(`📌 ${b.text}`);
    } else if (b.type === 'quote' && b.text) {
      paragraphs.push(`“${b.text}”`);
    } else if (b.type === 'list' && b.text) {
      paragraphs.push(`• ${b.text}`);
    } else if (b.type === 'paragraph' && b.text) {
      paragraphs.push(b.text);
    }
  }

  const comments = extractCommentsFromHtml(html);

  return {
    blocks,
    paragraphs,
    fullText: paragraphs.join('\n\n'),
    images: inArticleImages.slice(0, 10),
    videoUrl,
    ...(comments.length > 0 ? { comments } : {}),
  };
}

export const articleContentService = {
  /**
   * Fetch full article content from web, returning cached version if available.
   */
  async getFullArticle(
    url: string,
    articleId?: string,
    forceRefresh: boolean = false,
  ): Promise<FullArticleResult | null> {
    if (!url || !/^https?:\/\//i.test(url)) return null;

    const cacheKey = `${CACHE_PREFIX}${articleId || hashUrl(url)}`;

    // 1. Check in-memory cache (unless forcing refresh)
    if (!forceRefresh && memoryCache.has(cacheKey)) {
      return memoryCache.get(cacheKey)!;
    }

    // 2. Check AsyncStorage (unless forcing refresh)
    if (!forceRefresh) {
      try {
        const cachedJson = await AsyncStorage.getItem(cacheKey);
        if (cachedJson) {
          const parsed = JSON.parse(cachedJson) as FullArticleResult;
          parsed.source = 'cache';
          parsed.videoUrl = sanitizeVideoUrl(parsed.videoUrl);
          // Ensure blocks exist in cached result and re-fetch if previously only had <= 1 paragraph
          // or if Kapook / Ejan was cached with zero images
          const isKapookOrEjan = url.includes('kapook.com') || url.includes('ejan.co');
          const hasZeroImages = !parsed.blocks || !parsed.blocks.some((b) => b.type === 'image');
          if (
            !parsed.blocks ||
            parsed.blocks.length === 0 ||
            (parsed.paragraphCount !== undefined && parsed.paragraphCount <= 1) ||
            (isKapookOrEjan && hasZeroImages)
          ) {
            // Bypass stale cache to fetch rich full article with images from network
          } else {
            memoryCache.set(cacheKey, parsed);
            return parsed;
          }
        }
      } catch {
        // Fallback to network
      }
    }

    // 3. Network fetch
    try {
      let targetUrl = url;
      if (targetUrl.startsWith('http://') && (targetUrl.includes('kapook.com') || targetUrl.includes('ejan.co'))) {
        targetUrl = targetUrl.replace(/^http:\/\//i, 'https://');
      }
      if (targetUrl.includes('news.google.com/rss/articles/')) {
        const resolved = await resolveGoogleNewsUrl(targetUrl);
        if (resolved) {
          targetUrl = resolved;
        }
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5500);

      let html = '';
      let initialVideoUrl: string | undefined;

      if (targetUrl.includes('ejan.co')) {
        const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
          signal: controller.signal,
          headers: { 'X-Return-Format': 'html' },
        });
        if (jinaRes.ok) {
          html = await jinaRes.text();
        }
      } else {
        try {
          const response = await fetch(targetUrl, {
            signal: controller.signal,
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
              Accept:
                'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
              'Accept-Language': 'th,en-US;q=0.9,en;q=0.8',
            },
          });
          if (response.ok) {
            html = await response.text();
          }
        } catch {
          // Direct fetch error, will fallback to Jina
        }
      }

      clearTimeout(timeoutId);

      // Extract from direct HTML if present
      let extracted = html ? extractArticleContentFromHtml(html, targetUrl) : null;
      if (extracted?.videoUrl) {
        initialVideoUrl = extracted.videoUrl;
      }

      // If direct HTML returned no paragraphs or was empty (e.g. 403, 503, anti-bot, or dynamic JS/SPA like Vietnam.vn)
      if (!extracted || extracted.paragraphs.length === 0) {
        try {
          const jinaController = new AbortController();
          const jinaTimeout = setTimeout(() => jinaController.abort(), 6500);
          const jinaRes = await fetch(`https://r.jina.ai/${targetUrl}`, {
            signal: jinaController.signal,
            headers: {
              'X-Return-Format': 'html',
              'X-With-Generated-Alt': 'true',
            },
          });
          clearTimeout(jinaTimeout);
          if (jinaRes.ok) {
            const jinaData = await jinaRes.text();
            if (jinaData) {
              const jinaExtracted =
                extractArticleContentFromHtml(jinaData, targetUrl) ||
                parseMarkdownToBlocks(jinaData, targetUrl);
              if (jinaExtracted && (jinaExtracted.paragraphs.length > 0 || jinaExtracted.videoUrl)) {
                if (!jinaExtracted.videoUrl && initialVideoUrl) {
                  jinaExtracted.videoUrl = initialVideoUrl;
                }
                extracted = jinaExtracted;
              }
            }
          }
        } catch {
          // Jina fallback failed
        }
      }

      if (!extracted || (extracted.paragraphs.length === 0 && !extracted.videoUrl)) return null;

      const result: FullArticleResult = {
        paragraphs: extracted.paragraphs,
        blocks: extracted.blocks,
        fullText: extracted.fullText,
        images: extracted.images,
        videoUrl: extracted.videoUrl || initialVideoUrl,
        ...(extracted.comments && extracted.comments.length > 0 ? { comments: extracted.comments } : {}),
        resolvedUrl: targetUrl,
        paragraphCount: extracted.paragraphs.length,
        source: 'network',
      };

      // Save to memory cache & AsyncStorage
      memoryCache.set(cacheKey, result);
      try {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(result));
      } catch {
        // Non-critical cache write failure
      }

      return result;
    } catch {
      return null;
    }
  },

  /**
   * Pre-fetch top articles in background so they open instantly!
   */
  async prefetchArticles(
    articles: Array<{ link: string; id?: string; content?: string; description?: string }>,
    limit: number = 8,
  ): Promise<void> {
    if (!articles || articles.length === 0) return;

    // Filter articles that need prefetching
    const targets = articles
      .filter((a) => {
        if (!a?.link || !/^https?:\/\//i.test(a.link)) return false;
        const cacheKey = `${CACHE_PREFIX}${a.id || hashUrl(a.link)}`;
        if (memoryCache.has(cacheKey)) return false;
        // Skip if already has long multi-paragraph content
        const text = a.content || a.description || '';
        return !(text.length > 500 && text.includes('\n'));
      })
      .slice(0, limit);

    // Fetch with gentle concurrency (2 at a time)
    for (let i = 0; i < targets.length; i += 2) {
      const batch = targets.slice(i, i + 2);
      await Promise.all(
        batch.map((art) => this.getFullArticle(art.link, art.id).catch(() => null)),
      );
    }
  },

  /**
   * Clear cached article contents
   */
  async clearCache(): Promise<void> {
    memoryCache.clear();
    try {
      const keys = await AsyncStorage.getAllKeys();
      const articleKeys = keys.filter((k) => k.startsWith(CACHE_PREFIX));
      if (articleKeys.length > 0) {
        await AsyncStorage.multiRemove(articleKeys);
      }
    } catch {
      // Ignore
    }
  },
};
