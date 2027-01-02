import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, memo } from 'react';
import {
  ActivityIndicator,
  Animated,
  DeviceEventEmitter,
  FlatList,
  Image,
  InteractionManager,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { EdgeInsets } from 'react-native-safe-area-context';
import { AdBanner } from './AdBanner';
import { AdCard } from './AdCard';
import { AiReaderCard } from './AiReaderCard';
import { AudioLangCode, AudioNewsPlayerBar, VoiceGender } from './AudioNewsPlayerBar';
import { ArticleInlineImage } from './ArticleInlineImage';
import { ArticleVideoPlayer } from './ArticleVideoPlayer';
import { NewsCard } from './NewsCard';
import {
  articleContentService,
  ArticleContentBlock,
  extractArticleContentFromHtml,
  FullArticleResult,
} from '../services/articleContentService';
import { imageService } from '../services/imageService';
import { showInterstitialAndNavigate } from '../services/interstitialService';
import { useNews } from '../store/NewsContext';
import { typography } from '../theme';
import { NewsArticle } from '../types';
import { cleanNewsContent, generateAiSummary } from '../utils/aiSummary';
import { getDiverseArticleImage } from '../utils/articleVisuals';
import {
  cleanLeadText,
  estimateReadingTime,
  formatDateWithRelative,
  formatRelative,
  formatThaiDate,
  sanitizeImageUrl,
  sanitizeVideoUrl,
  stripHtml,
} from '../utils/content';
import { shareArticle } from '../utils/share';
import { SpeechRate, speakArticleText, stopSpeaking } from '../utils/speech';

type ReactionType = 'helpful' | 'hot' | 'insightful' | 'tech';

const REACTIONS_LIST: Array<{
  key: ReactionType;
  emoji: string;
  label: string;
}> = [
  { key: 'helpful', emoji: '👍', label: 'มีประโยชน์' },
  { key: 'hot', emoji: '🔥', label: 'ร้อนแรง' },
  { key: 'insightful', emoji: '💡', label: 'ได้ความรู้' },
  { key: 'tech', emoji: '⚡', label: 'ล้ำสมัย' },
];

function withAlpha(hex: string, alpha: number): string {
  if (!hex || !hex.startsWith('#')) return hex;
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  if (isNaN(num)) return hex;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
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

function getSourceDisplayInfo(url?: string, rawAuthor?: string, feedLabel?: string): {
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

  let sourceName = '';
  if (domain) {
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

  const authorName = cleanAuthorName(rawAuthor);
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

function cleanAuthorName(rawAuthor?: string): string {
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

/**
 * Parses and renders text with clickable inline links (URLs & Markdown links)
 */
function renderLinkedText(
  text: string,
  baseStyle: any,
  linkColor: string,
  onOpenUrl: (url: string) => void,
  keyPrefix = 'text',
) {
  if (!text) return null;

  const LINK_REGEX = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|((?:https?:\/\/|www\.)[^\s<>"'{}|\\^`]+)/gi;

  if (!LINK_REGEX.test(text)) {
    return (
      <Text selectable style={baseStyle}>
        {text}
      </Text>
    );
  }

  LINK_REGEX.lastIndex = 0;

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = LINK_REGEX.exec(text)) !== null) {
    const matchIndex = match.index;

    if (matchIndex > lastIndex) {
      elements.push(text.slice(lastIndex, matchIndex));
    }

    if (match[1] && match[2]) {
      const linkLabel = match[1];
      const linkUrl = match[2];
      elements.push(
        <Text
          key={`${keyPrefix}-md-${matchIndex}`}
          style={{
            color: linkColor,
            textDecorationLine: 'underline',
            fontWeight: '600',
          }}
          onPress={() => onOpenUrl(linkUrl)}
          suppressHighlighting={false}
        >
          {linkLabel}
        </Text>,
      );
    } else if (match[3]) {
      let rawUrl = match[3];
      let trailingPunct = '';

      while (/[.,;:!?\)\]]$/.test(rawUrl)) {
        trailingPunct = rawUrl.slice(-1) + trailingPunct;
        rawUrl = rawUrl.slice(0, -1);
      }

      const targetUrl = rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`;

      elements.push(
        <Text
          key={`${keyPrefix}-url-${matchIndex}`}
          style={{
            color: linkColor,
            textDecorationLine: 'underline',
            fontWeight: '600',
          }}
          onPress={() => onOpenUrl(targetUrl)}
          suppressHighlighting={false}
        >
          {rawUrl}
        </Text>,
      );

      if (trailingPunct) {
        elements.push(trailingPunct);
      }
    }

    lastIndex = LINK_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    elements.push(text.slice(lastIndex));
  }

  return (
    <Text selectable style={baseStyle}>
      {elements}
    </Text>
  );
}

function getBaseReactionCounts(id: string): Record<ReactionType, number> {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) & 0xffffffff;
  }
  const abs = Math.abs(hash);
  return {
    helpful: (abs % 28) + 6,
    hot: ((abs >> 3) % 22) + 4,
    insightful: ((abs >> 6) % 18) + 3,
    tech: ((abs >> 9) % 25) + 5,
  };
}

export interface ArticleDetailItemProps {
  article: NewsArticle;
  isActive: boolean;
  navigation: any;
  insets: EdgeInsets;
  screenWidth: number;
  screenHeight: number;
  heroHeight: number;
  articleCategory: { key: string; label: string };
  fontScaleMultiplier: number;
  setFontScaleMultiplier: (val: number | ((prev: number) => number)) => void;
  onOpenViewer: (images: string[], initialIdx: number) => void;
  onNextArticlePress?: () => void;
  onSelectRelatedArticle?: (targetArticle: NewsArticle) => void;
  showToast: (msg: string) => void;
}

export const ArticleDetailItem = memo(function ArticleDetailItem({
  article,
  isActive,
  navigation,
  insets,
  screenWidth,
  heroHeight,
  articleCategory,
  fontScaleMultiplier,
  setFontScaleMultiplier,
  onOpenViewer,
  onNextArticlePress,
  onSelectRelatedArticle,
  showToast,
}: ArticleDetailItemProps) {
  const {
    articles,
    bookmarks,
    colors,
    scale,
    toggleBookmark,
    isDark,
    settings,
    remoteSettings,
    selectedFeed,
    markAsRead,
  } = useNews();

  const isAiEnabled = settings.aiReaderEnabled && remoteSettings.is_ai_enabled;
  const hasBottomAd = remoteSettings.ads_enabled && remoteSettings.banner_ads_enabled;
  const [readerMode, setReaderMode] = useState<'ai' | 'full'>(isAiEnabled ? 'ai' : 'full');
  const [isVoicePlaying, setIsVoicePlaying] = useState(false);
  const [speechRate, setSpeechRate] = useState<SpeechRate>(0.9);
  const [voiceLang, setVoiceLang] = useState<AudioLangCode>('th-TH');
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('M');

  // Stop speaking when no longer active
  useEffect(() => {
    if (!isActive) {
      stopSpeaking();
      setIsVoicePlaying(false);
    }
  }, [isActive]);

  // Stop speaking on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Mark article as read after navigation transition finishes so Home/Feed doesn't re-render mid-push
  useEffect(() => {
    if (!isActive || !article?.id) return;
    const task = InteractionManager.runAfterInteractions(() => {
      markAsRead(article.id);
    });
    return () => task.cancel();
  }, [isActive, article?.id, markAsRead]);

  // Content fetching & instant rich parsing
  const [fullArticleData, setFullArticleData] = useState<FullArticleResult | null>(null);
  const [isLoadingFullContent, setIsLoadingFullContent] = useState(false);
  const [isHeavyReady, setIsHeavyReady] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [sourceLogoFailed, setSourceLogoFailed] = useState(false);

  // Defer heavy below-the-fold widgets (ads, related cards, AI summary) until transition completes
  useEffect(() => {
    if (!isActive) return;
    if (isHeavyReady) return;
    const task = InteractionManager.runAfterInteractions(() => {
      setIsHeavyReady(true);
    });
    return () => task.cancel();
  }, [isActive, isHeavyReady]);

  // Immediate parsing of article content if available from RSS
  const initialBlocksResult = useMemo(() => {
    const raw = article?.content || article?.description;
    if (raw && (raw.includes('<p') || raw.includes('<img') || raw.includes('<h') || raw.length > 200)) {
      const parsed = extractArticleContentFromHtml(raw, article?.link);
      if (parsed && parsed.blocks.length > 0) {
        return parsed;
      }
    }
    return null;
  }, [article?.content, article?.description, article?.link]);

  const handleFetchFullContent = useCallback(
    async (force = false) => {
      if (!article?.link) return;
      setIsLoadingFullContent(true);
      try {
        const result = await articleContentService.getFullArticle(article.link, article.id, force);
        if (result && (result.blocks.length > 0 || result.videoUrl)) {
          const cleanVideoUrl = sanitizeVideoUrl(result.videoUrl);
          setFullArticleData({ ...result, videoUrl: cleanVideoUrl });
          if (cleanVideoUrl && !sanitizeVideoUrl(article.videoUrl)) {
            imageService.recordArticleVideoUrl(article.link, cleanVideoUrl, article.id);
            DeviceEventEmitter.emit('ARTICLE_VIDEO_DISCOVERED', {
              id: article.id,
              link: article.link,
              videoUrl: cleanVideoUrl,
            });
          }
        }
      } finally {
        setIsLoadingFullContent(false);
      }
    },
    [article?.link, article?.id, article?.videoUrl],
  );

  const handleOpenUrl = useCallback(
    (url?: string) => {
      if (!url) return;
      let target = url.trim();
      if (!target.startsWith('http://') && !target.startsWith('https://')) {
        target = 'https://' + target;
      }
      try {
        if (settings.linkOpenMode === 'external') {
          void Linking.openURL(target);
        } else {
          navigation.navigate('WebView', { url: target, title: article?.title || 'แหล่งข่าวต้นฉบับ' });
        }
      } catch {
        void Linking.openURL(target);
      }
    },
    [settings.linkOpenMode, navigation, article?.title],
  );

  useEffect(() => {
    let isMounted = true;
    if (!isActive || !article?.link) return;

    setFullArticleData(null);

    // If initial content already has multiple paragraphs AND at least one image, skip blocking network fetch
    const hasInitialImages = (initialBlocksResult?.images?.length ?? 0) > 0;
    const hasManyParagraphs = (initialBlocksResult?.paragraphs?.length ?? 0) >= 3;

    if (hasInitialImages && hasManyParagraphs) {
      return;
    }

    setIsLoadingFullContent(true);
    void articleContentService.getFullArticle(article.link, article.id).then((result) => {
      if (!isMounted) return;
      setIsLoadingFullContent(false);
      if (result && (result.blocks.length > 0 || result.videoUrl)) {
        const cleanVideoUrl = sanitizeVideoUrl(result.videoUrl);
        setFullArticleData({ ...result, videoUrl: cleanVideoUrl });
        if (cleanVideoUrl && !sanitizeVideoUrl(article.videoUrl)) {
          imageService.recordArticleVideoUrl(article.link, cleanVideoUrl, article.id);
          DeviceEventEmitter.emit('ARTICLE_VIDEO_DISCOVERED', {
            id: article.id,
            link: article.link,
            videoUrl: cleanVideoUrl,
          });
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [isActive, article?.link, article?.id, article?.videoUrl, initialBlocksResult]);

  const activeContent =
    fullArticleData?.fullText || initialBlocksResult?.fullText || article?.content || article?.description || '';

  const effectiveVideoUrl =
    sanitizeVideoUrl(article?.videoUrl) || sanitizeVideoUrl(fullArticleData?.videoUrl);

  const activeBlocks = useMemo(() => {
    let blocks: ArticleContentBlock[] = [];
    if (fullArticleData?.blocks && fullArticleData.blocks.length > 0) {
      blocks = fullArticleData.blocks;
    } else if (initialBlocksResult?.blocks && initialBlocksResult.blocks.length > 0) {
      blocks = initialBlocksResult.blocks;
    } else {
      const text = cleanNewsContent(activeContent);
      const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
      if (lines.length > 0) {
        blocks = lines.map((line): ArticleContentBlock => ({ type: 'paragraph', text: line }));
      }
    }

    if (article?.title) {
      const cleanTitle = article.title.trim().toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
      blocks = blocks.filter((b) => {
        if ((b.type === 'heading' || b.type === 'paragraph') && b.text) {
          const cleanText = b.text.trim().toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
          if (
            cleanText === cleanTitle ||
            (cleanText.length > 20 && cleanTitle === cleanText) ||
            (cleanText.length > 25 && cleanTitle.startsWith(cleanText)) ||
            (cleanTitle.length > 25 && cleanText.startsWith(cleanTitle))
          ) {
            return false;
          }
        }
        return true;
      });
    }

    return blocks;
  }, [fullArticleData?.blocks, initialBlocksResult?.blocks, activeContent, article?.title]);

  const calculatedReadingTime = useMemo(() => {
    return estimateReadingTime(activeContent);
  }, [activeContent]);

  const aiSummary = useMemo(() => {
    if (!article || !isActive || !isHeavyReady) return null;
    return generateAiSummary(article.title, activeContent);
  }, [article, activeContent, isActive, isHeavyReady]);

  const cleanLead = useMemo(() => cleanLeadText(article?.description), [article?.description]);

  const isDescDuplicate = useMemo(() => {
    if (!cleanLead || !article?.title) return true;
    const cleanT = article.title.trim().toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
    const cleanD = cleanLead.trim().toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
    return cleanD.length === 0 || cleanD === cleanT || cleanT.startsWith(cleanD) || cleanD.startsWith(cleanT.slice(0, 25));
  }, [article?.title, cleanLead]);

  const otherArticles = useMemo(() => {
    if (!article) return [];
    const limit = remoteSettings.related_news_limit ?? 10;
    return articles.filter((item) => item.id !== article.id).slice(0, limit);
  }, [articles, article, remoteSettings.related_news_limit]);

  const nextArticle = otherArticles.length > 0 ? otherArticles[0] : null;
  const remainingRelated = useMemo(() => {
    return otherArticles.length > 1 ? otherArticles.slice(1) : [];
  }, [otherArticles]);

  // Main Scroll, Sticky Header & Reading Progress
  const mainScrollRef = useRef<ScrollView>(null);
  const [readingProgress, setReadingProgress] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [isScrolledPastHero, setIsScrolledPastHero] = useState(false);
  const scrollProgressRef = useRef(0);

  // Animated controllers
  const stickyHeaderAnim = useRef(new Animated.Value(0)).current;
  const scrollTopAnim = useRef(new Animated.Value(0)).current;

  // News Reactions State
  const [userReaction, setUserReaction] = useState<ReactionType | null>(null);
  const [reactionCounts, setReactionCounts] = useState<Record<ReactionType, number>>({
    helpful: 0,
    hot: 0,
    insightful: 0,
    tech: 0,
  });

  // Sticky header transition
  useEffect(() => {
    Animated.timing(stickyHeaderAnim, {
      toValue: isScrolledPastHero ? 1 : 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [isScrolledPastHero, stickyHeaderAnim]);

  // Scroll to top FAB transition
  useEffect(() => {
    Animated.spring(scrollTopAnim, {
      toValue: showScrollTop ? 1 : 0,
      useNativeDriver: true,
      friction: 6,
      tension: 40,
    }).start();
  }, [showScrollTop, scrollTopAnim]);

  // Load reactions for this article
  useEffect(() => {
    if (!article) return;
    const base = getBaseReactionCounts(article.id);
    setReactionCounts(base);

    const storageKey = `@it_news_reaction_${article.id}`;
    AsyncStorage.getItem(storageKey)
      .then((saved) => {
        if (
          saved &&
          (saved === 'helpful' || saved === 'hot' || saved === 'insightful' || saved === 'tech')
        ) {
          const rx = saved as ReactionType;
          setUserReaction(rx);
          setReactionCounts((prev) => ({
            ...prev,
            [rx]: prev[rx] + 1,
          }));
        }
      })
      .catch(() => {});
  }, [article?.id]);

  const adjustFontScale = (delta: number) => {
    setFontScaleMultiplier((prev) => {
      const next = Math.round(Math.min(1.35, Math.max(0.85, prev + delta)) * 100) / 100;
      AsyncStorage.setItem('@it_news_detail_font_scale', String(next)).catch(() => {});
      return next;
    });
  };

  const resetFontScale = () => {
    setFontScaleMultiplier(1.0);
    AsyncStorage.setItem('@it_news_detail_font_scale', '1.0').catch(() => {});
  };

  const handleToggleReaction = (type: ReactionType) => {
    if (!article) return;
    const storageKey = `@it_news_reaction_${article.id}`;

    if (userReaction === type) {
      setUserReaction(null);
      setReactionCounts((prev) => ({
        ...prev,
        [type]: Math.max(0, prev[type] - 1),
      }));
      AsyncStorage.removeItem(storageKey).catch(() => {});
    } else {
      const prevType = userReaction;
      setUserReaction(type);
      setReactionCounts((prev) => {
        const updated = { ...prev };
        if (prevType) {
          updated[prevType] = Math.max(0, updated[prevType] - 1);
        }
        updated[type] = updated[type] + 1;
        return updated;
      });
      AsyncStorage.setItem(storageKey, type).catch(() => {});
    }
  };

  const handleScrollToTop = () => {
    mainScrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const onMainScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
      const currentY = contentOffset.y;

      const pastHero = currentY > heroHeight - insets.top - 20;
      setIsScrolledPastHero((prev) => (prev !== pastHero ? pastHero : prev));

      const pastFab = currentY > 400;
      setShowScrollTop((prev) => (prev !== pastFab ? pastFab : prev));

      const maxScroll = contentSize.height - layoutMeasurement.height;
      if (maxScroll > 0) {
        const rawProgress = Math.min(1, Math.max(0, currentY / maxScroll));
        if (
          Math.abs(rawProgress - scrollProgressRef.current) >= 0.012 ||
          rawProgress === 1 ||
          rawProgress === 0
        ) {
          scrollProgressRef.current = rawProgress;
          setReadingProgress(rawProgress);
        }
      }
    },
    [heroHeight, insets.top],
  );

  const [imageErrorCount, setImageErrorCount] = useState(0);

  useEffect(() => {
    setImageErrorCount(0);
  }, [article?.id]);

  const [detailImages, setDetailImages] = useState<string[] | undefined>(
    article?.images && article.images.length > 0 ? article.images : undefined,
  );

  useEffect(() => {
    if (!article) return;
    if (article.images && article.images.length > 1) {
      setDetailImages(article.images);
      return;
    }

    let isMounted = true;
    void imageService.fetchArticleImagesFromLink(article.link).then((fetchedImages) => {
      if (isMounted && fetchedImages.length > 0) {
        setDetailImages(fetchedImages);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [article?.id, article?.link]);

  const rawImageUrl = sanitizeImageUrl(article?.imageUrl);

  const scrapedImage = useMemo(() => {
    const list = [
      ...(detailImages || []),
      ...(fullArticleData?.images || []),
    ];
    return list.find((img) => {
      const sanitized = sanitizeImageUrl(img);
      return sanitized && sanitized !== rawImageUrl;
    });
  }, [detailImages, fullArticleData?.images, rawImageUrl]);

  const displayImageUrl = useMemo(() => {
    if (imageErrorCount >= 4) return undefined;

    // 1. Direct article image (if not errored yet) - ALWAYS PREFER THE EXACT IMAGE PASSED FROM SLIDE/CARD
    if (rawImageUrl && imageErrorCount === 0) {
      return rawImageUrl;
    }

    // 2. If direct image failed (imageErrorCount >= 1) or was missing, check scraped image from web
    if (scrapedImage && (imageErrorCount === 0 || imageErrorCount === 1)) {
      const sanitized = sanitizeImageUrl(scrapedImage);
      if (sanitized && sanitized !== rawImageUrl) return sanitized;
    }

    // 3. Curated high quality thematic fallback image
    return getDiverseArticleImage(article, articleCategory?.key, imageErrorCount);
  }, [imageErrorCount, rawImageUrl, scrapedImage, article, articleCategory?.key]);

  const bookmarked = Boolean(bookmarks[article.id]);

  const handleToggleVoice = (
    newRate?: SpeechRate,
    overrideLang?: AudioLangCode,
    overrideGender?: VoiceGender,
  ) => {
    const rateToUse = newRate ?? speechRate;
    const langToUse = overrideLang ?? voiceLang;
    const genderToUse = overrideGender ?? voiceGender;
    const pitchToUse = genderToUse === 'M' ? 0.88 : 1.12;

    if (isVoicePlaying && !newRate && !overrideLang && !overrideGender) {
      stopSpeaking();
      setIsVoicePlaying(false);
    } else {
      setIsVoicePlaying(true);
      const textToRead =
        readerMode === 'full'
          ? `${article.title}. ${cleanNewsContent(activeContent)}`
          : aiSummary?.speechScript || `${article.title}. ${cleanNewsContent(activeContent)}`;

      speakArticleText(textToRead, {
        rate: rateToUse,
        language: langToUse,
        pitch: pitchToUse,
        onDone: () => setIsVoicePlaying(false),
        onStopped: () => setIsVoicePlaying(false),
        onError: () => setIsVoicePlaying(false),
      });
    }
  };

  const handleChangeRate = (rate: SpeechRate) => {
    setSpeechRate(rate);
    if (isVoicePlaying) {
      handleToggleVoice(rate);
    }
  };

  const galleryImages = useMemo(() => {
    const fromBlocks = activeBlocks
      .filter((b): b is ArticleContentBlock & { type: 'image'; url: string } => b.type === 'image' && Boolean(b.url))
      .map((b) => b.url);

    const candidates = [
      ...(displayImageUrl ? [displayImageUrl] : []),
      ...fromBlocks,
      ...(detailImages || []),
      ...(fullArticleData?.images || []),
      ...(article?.images || []),
    ];

    const seen = new Set<string>();
    const result: string[] = [];
    for (const url of candidates) {
      const sanitized = sanitizeImageUrl(url);
      if (sanitized && !seen.has(sanitized)) {
        seen.add(sanitized);
        result.push(sanitized);
      }
    }
    return result;
  }, [activeBlocks, displayImageUrl, detailImages, fullArticleData?.images, article?.images]);

  const heroScrollRef = useRef<ScrollView>(null);
  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const activeHeroIdxRef = useRef(0);
  activeHeroIdxRef.current = activeHeroIdx;
  const isUserInteractingHeroRef = useRef(false);

  // Auto-slide hero images every 3.5s if multiple images available
  useEffect(() => {
    if (!isActive || galleryImages.length <= 1) return;

    const timer = setInterval(() => {
      if (isUserInteractingHeroRef.current) return;

      const nextIdx = (activeHeroIdxRef.current + 1) % galleryImages.length;
      heroScrollRef.current?.scrollTo({
        x: nextIdx * screenWidth,
        animated: true,
      });
      setActiveHeroIdx(nextIdx);
    }, 3500);

    return () => clearInterval(timer);
  }, [isActive, galleryImages.length, screenWidth]);

  const handleHeroScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const xOffset = e.nativeEvent.contentOffset.x;
      const idx = Math.round(xOffset / screenWidth);
      if (idx >= 0 && idx < galleryImages.length && idx !== activeHeroIdxRef.current) {
        setActiveHeroIdx(idx);
      }
    },
    [screenWidth, galleryImages.length],
  );

  const heroDisplayDots = useMemo(() => {
    if (galleryImages.length <= 8) {
      return galleryImages.map((_, i) => ({ index: i, active: i === activeHeroIdx }));
    }
    const maxDots = 7;
    let start = Math.max(0, activeHeroIdx - Math.floor(maxDots / 2));
    let end = start + maxDots;
    if (end > galleryImages.length) {
      end = galleryImages.length;
      start = Math.max(0, end - maxDots);
    }
    return galleryImages.slice(start, end).map((_, i) => {
      const realIndex = start + i;
      return { index: realIndex, active: realIndex === activeHeroIdx };
    });
  }, [galleryImages, activeHeroIdx]);

  const sourceInfo = useMemo(
    () =>
      getSourceDisplayInfo(
        fullArticleData?.resolvedUrl || article?.link,
        article?.author,
        selectedFeed?.label,
      ),
    [fullArticleData?.resolvedUrl, article?.link, article?.author, selectedFeed?.label],
  );

  useEffect(() => {
    setSourceLogoFailed(false);
  }, [sourceInfo.logoUrl]);

  const articleComments = fullArticleData?.comments ?? [];
  const visibleComments = showAllComments ? articleComments : articleComments.slice(0, 3);

  return (
    <View style={styles.itemRoot}>
      {/* 1. Collapsible Sticky Header Bar (Only visible when scrolled past hero) */}
      <Animated.View
        style={[
          styles.stickyHeader,
          {
            paddingTop: insets.top + 8,
            paddingBottom: 6,
            backgroundColor: isDark ? 'rgba(15, 23, 42, 0.96)' : 'rgba(255, 255, 255, 0.96)',
            borderBottomColor: colors.border,
            opacity: stickyHeaderAnim,
            transform: [
              {
                translateY: stickyHeaderAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-16, 0],
                }),
              },
            ],
          },
        ]}
        pointerEvents={isScrolledPastHero ? 'auto' : 'none'}
      >
        <View style={styles.stickyHeaderContent}>
          <Pressable
            hitSlop={12}
            onPress={() => navigation.goBack()}
            style={[styles.stickyIconBtn, { backgroundColor: colors.surfaceVariant }]}
            accessibilityLabel="ย้อนกลับ"
          >
            <MaterialCommunityIcons name="chevron-left" size={26} color={colors.text} />
          </Pressable>

          <View style={styles.stickyTitleWrap}>
            <Text numberOfLines={1} style={[styles.stickyTitle, { color: colors.text, fontSize: 13.5 * scale }]}>
              {article.title}
            </Text>
            <Text numberOfLines={1} style={[styles.stickySubtitle, { color: colors.primary, fontSize: 11 * scale }]}>
              {articleCategory.label || article.author || 'IT News'}
            </Text>
          </View>

          <View style={styles.stickyActions}>
            <Pressable
              hitSlop={8}
              onPress={() => toggleBookmark(article)}
              style={[styles.stickyIconBtn, { backgroundColor: colors.surfaceVariant }]}
              accessibilityLabel="บุ๊กมาร์กข่าว"
            >
              <MaterialCommunityIcons
                name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                size={20}
                color={bookmarked ? '#3B82F6' : colors.text}
              />
            </Pressable>

            <Pressable
              hitSlop={8}
              onPress={() => {
                void shareArticle(article, selectedFeed?.label);
                showToast('เปิดการแชร์ข่าว');
              }}
              style={[styles.stickyIconBtn, { backgroundColor: colors.surfaceVariant }]}
              accessibilityLabel="แชร์ข่าว"
            >
              <MaterialCommunityIcons name="share-variant-outline" size={19} color={colors.text} />
            </Pressable>
          </View>
        </View>

        {/* Reading Progress Line directly underneath Sticky Header */}
        <View
          pointerEvents="none"
          style={[
            styles.readingProgressBar,
            {
              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
            },
          ]}
        >
          <View
            style={[
              styles.readingProgressFill,
              {
                width: `${Math.round(readingProgress * 100)}%`,
                backgroundColor: colors.primary,
              },
            ]}
          />
        </View>
      </Animated.View>

      <ScrollView
        ref={mainScrollRef}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 130 + insets.bottom }}
        bounces={false}
        scrollEventThrottle={16}
        onScroll={onMainScroll}
      >
        {/* 1. Immersive Hero Image Container (Matches reference design) */}
        <View style={[styles.heroContainer, { height: heroHeight, width: screenWidth }]}>
          {galleryImages.length > 0 ? (
            <ScrollView
              ref={heroScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              bounces={false}
              nestedScrollEnabled
              scrollEventThrottle={16}
              onScroll={handleHeroScroll}
              onScrollBeginDrag={() => {
                isUserInteractingHeroRef.current = true;
              }}
              onScrollEndDrag={() => {
                setTimeout(() => {
                  isUserInteractingHeroRef.current = false;
                }, 1500);
              }}
              onMomentumScrollEnd={(e) => {
                handleHeroScroll(e);
                isUserInteractingHeroRef.current = false;
              }}
            >
              {galleryImages.map((item, index) => (
                <Pressable
                  key={`hero-slide-${index}-${item}`}
                  style={[styles.heroSlideItem, { width: screenWidth, height: heroHeight }]}
                  onPress={() => {
                    onOpenViewer(galleryImages, index);
                  }}
                  accessibilityLabel={`รูปภาพประกอบข่าวที่ ${index + 1}`}
                >
                  <Image
                    source={{ uri: item }}
                    style={styles.heroImage}
                    resizeMode="cover"
                    onError={() => setImageErrorCount((prev) => prev + 1)}
                  />
                </Pressable>
              ))}
            </ScrollView>
          ) : (
            <Pressable
              style={[styles.heroSlideItem, { width: screenWidth, height: heroHeight }]}
              onPress={() => {
                if (displayImageUrl) {
                  onOpenViewer([displayImageUrl], 0);
                }
              }}
            >
              {displayImageUrl ? (
                <Image
                  source={{ uri: displayImageUrl }}
                  style={styles.heroImage}
                  resizeMode="cover"
                  onError={() => setImageErrorCount((prev) => prev + 1)}
                />
              ) : (
                <View
                  style={[
                    styles.heroFallback,
                    { backgroundColor: isDark ? '#0F172A' : '#1E293B' },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="newspaper-variant-outline"
                    size={54}
                    color={colors.primary}
                  />
                  <Text
                    style={{
                      color: '#94A3B8',
                      fontSize: 12 * scale,
                      marginTop: 8,
                      fontFamily: typography.fontFamily,
                    }}
                  >
                    {articleCategory.label || article.author || 'IT News'}
                  </Text>
                </View>
              )}
            </Pressable>
          )}

          {galleryImages.length > 1 && (
            <View style={[styles.galleryCountBadge, { top: insets.top + 62 }]}>
              <MaterialCommunityIcons name="image-multiple" size={12} color="#FFFFFF" />
              <Text style={styles.galleryCountText}>{activeHeroIdx + 1} / {galleryImages.length}</Text>
            </View>
          )}

          {/* Top subtle gradient for floating buttons */}
          <LinearGradient
            colors={['rgba(0, 0, 0, 0.55)', 'rgba(0, 0, 0, 0.15)', 'transparent']}
            locations={[0, 0.55, 1]}
            style={[styles.topGradient, { height: insets.top + 70 }]}
            pointerEvents="none"
          />

          {/* Bottom smooth dark gradient for headline readability */}
          <LinearGradient
            colors={[
              'transparent',
              'rgba(0, 0, 0, 0.22)',
              'rgba(0, 0, 0, 0.68)',
              'rgba(0, 0, 0, 0.92)',
            ]}
            locations={[0, 0.32, 0.65, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          {/* Floating Top Navigation: Back Button (Left), Bookmark & More (Right) */}
          <View style={[styles.floatingNav, { top: insets.top + 10 }]} pointerEvents="box-none">
            <Pressable
              hitSlop={12}
              onPress={() => navigation.goBack()}
              style={styles.floatingGlassBtn}
              accessibilityLabel="ย้อนกลับ"
            >
              <MaterialCommunityIcons name="chevron-left" size={28} color="#FFFFFF" style={styles.iconShadow} />
            </Pressable>

            <View style={styles.floatingNavRight}>
              <Pressable
                hitSlop={8}
                onPress={() => toggleBookmark(article)}
                style={styles.floatingGlassBtn}
                accessibilityLabel="บุ๊กมาร์กข่าว"
              >
                <MaterialCommunityIcons
                  name={bookmarked ? 'bookmark' : 'bookmark-outline'}
                  size={21}
                  color={bookmarked ? '#60A5FA' : '#FFFFFF'}
                />
              </Pressable>

              <Pressable
                hitSlop={8}
                onPress={() => {
                  void shareArticle(article, selectedFeed?.label);
                  showToast('เปิดการแชร์ข่าว');
                }}
                style={styles.floatingGlassBtn}
                accessibilityLabel="แชร์ข่าว"
              >
                <MaterialCommunityIcons name="dots-vertical" size={21} color="#FFFFFF" />
              </Pressable>
            </View>
          </View>

          {/* Headline & Subtitle Overlaid near Bottom of Hero (Above the curved sheet) */}
          <View style={styles.heroOverlayContent} pointerEvents="box-none">
            {galleryImages.length > 1 && (
              <View style={styles.heroDotsContainer}>
                {heroDisplayDots.map((dot) => (
                  <View
                    key={`hero-dot-${dot.index}`}
                    style={[
                      styles.heroDot,
                      dot.active ? styles.heroDotActive : styles.heroDotInactive,
                    ]}
                  />
                ))}
              </View>
            )}

            {(() => {
              const titleLen = (article.title || '').length;
              const baseHeroSize = titleLen > 95 ? 17 : titleLen > 55 ? 18.5 : 21;
              const heroFontSize = Math.min(baseHeroSize * scale, baseHeroSize + 2);
              const heroLineHeight = Math.round(heroFontSize * 1.32);
              return (
                <Text
                  selectable
                  numberOfLines={4}
                  ellipsizeMode="tail"
                  style={[
                    styles.heroTitle,
                    {
                      fontSize: heroFontSize,
                      lineHeight: heroLineHeight,
                    },
                  ]}
                >
                  {article.title}
                </Text>
              );
            })()}

            <Text style={[styles.heroSubtitle, { fontSize: 12 * scale }]}>
              {articleCategory.label || selectedFeed?.label || 'ข่าวเด่น'} • {formatRelative(article.publishedMillis) || formatThaiDate(article.publishedMillis)}
            </Text>
          </View>
        </View>

        {/* 2. Overlapping Content Sheet with Rounded Top Corners (Theme-Aware Ambient Backdrop) */}
        <View
          style={[
            styles.contentSheet,
            {
              backgroundColor: colors.background,
            },
          ]}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={[colors.surface, colors.background, colors.surface]}
              locations={[0, 0.35, 1]}
              style={StyleSheet.absoluteFill}
            />
            <LinearGradient
              colors={[
                withAlpha(colors.primary, isDark ? 0.16 : 0.1),
                withAlpha(colors.primary, isDark ? 0.04 : 0.02),
                'transparent',
              ]}
              start={{ x: 0.9, y: 0 }}
              end={{ x: 0.2, y: 0.7 }}
              style={styles.detailOrbTopRight}
            />
            <LinearGradient
              colors={[
                withAlpha(colors.accent, isDark ? 0.12 : 0.07),
                'transparent',
              ]}
              start={{ x: 0.1, y: 0.4 }}
              end={{ x: 0.8, y: 0.9 }}
              style={styles.detailOrbMidLeft}
            />
          </View>
          {/* Publisher / Source Row with Logo & Verified Badge */}
          <View style={styles.publisherRow}>
            <View style={styles.publisherLeft}>
              <View
                style={[
                  styles.publisherAvatar,
                  {
                    backgroundColor:
                      sourceInfo.logoUrl && !sourceLogoFailed
                        ? isDark
                          ? 'rgba(255,255,255,0.92)'
                          : '#FFFFFF'
                        : colors.primary,
                    borderColor: colors.border,
                  },
                ]}
              >
                {sourceInfo.logoUrl && !sourceLogoFailed ? (
                  <Image
                    source={{ uri: sourceInfo.logoUrl }}
                    style={styles.publisherLogoImg}
                    resizeMode="contain"
                    onError={() => setSourceLogoFailed(true)}
                  />
                ) : (
                  <MaterialCommunityIcons name="newspaper-variant" size={17} color="#FFFFFF" />
                )}
              </View>

              <View style={styles.publisherTextCol}>
                <View style={styles.publisherTitleLine}>
                  <Text
                    numberOfLines={1}
                    style={[styles.publisherName, { color: colors.text, fontSize: 15 * scale }]}
                  >
                    {sourceInfo.sourceName}
                  </Text>
                  <MaterialCommunityIcons
                    name="check-decagram"
                    size={16}
                    color="#22C55E"
                    style={{ marginLeft: 4 }}
                  />
                </View>

                {(sourceInfo.authorName || sourceInfo.domain) && (
                  <Text
                    numberOfLines={1}
                    style={[styles.publisherSubMeta, { color: colors.muted, fontSize: 11.5 * scale }]}
                  >
                    {sourceInfo.authorName ? `โดย ${sourceInfo.authorName}` : ''}
                    {sourceInfo.authorName && sourceInfo.domain ? ' • ' : ''}
                    {sourceInfo.domain || ''}
                  </Text>
                )}
              </View>
            </View>

            <Text style={[styles.publisherTime, { color: colors.muted, fontSize: 12 * scale }]}>
              {formatRelative(article.publishedMillis) || 'เมื่อสักครู่'}
            </Text>
          </View>

          {/* Compact Top Banner Ad (scrolls naturally away while reading) */}
          {isActive && isHeavyReady && <AdBanner style={styles.topArticleAdBanner} />}

          {/* Quick Font Sizer Toolbar */}
          <View
            style={[
              styles.readerToolbar,
              {
                backgroundColor: colors.surfaceVariant,
                borderColor: colors.border,
              },
            ]}
          >
            <View style={styles.fontSizerGroup}>
              <Text style={[styles.fontSizerLabel, { color: colors.muted, fontSize: 11.5 * scale }]}>
                ขนาดตัวอักษร:
              </Text>
              <Pressable
                onPress={() => adjustFontScale(-0.05)}
                disabled={fontScaleMultiplier <= 0.85}
                style={[
                  styles.fontStepBtn,
                  { backgroundColor: colors.surface },
                  fontScaleMultiplier <= 0.85 && styles.fontStepBtnDisabled,
                ]}
                hitSlop={6}
              >
                <Text style={[styles.fontStepText, { color: colors.text, fontSize: 13 * scale }]}>ก-</Text>
              </Pressable>

              <Pressable
                onPress={resetFontScale}
                style={[styles.fontBadge, { backgroundColor: colors.surface }]}
                hitSlop={6}
              >
                <Text style={[styles.fontBadgeText, { color: colors.primary, fontSize: 11.5 * scale }]}>
                  {Math.round(fontScaleMultiplier * 100)}%
                </Text>
              </Pressable>

              <Pressable
                onPress={() => adjustFontScale(0.05)}
                disabled={fontScaleMultiplier >= 1.35}
                style={[
                  styles.fontStepBtn,
                  { backgroundColor: colors.surface },
                  fontScaleMultiplier >= 1.35 && styles.fontStepBtnDisabled,
                ]}
                hitSlop={6}
              >
                <Text style={[styles.fontStepText, { color: colors.text, fontSize: 13 * scale }]}>ก+</Text>
              </Pressable>
            </View>

            <Pressable
              hitSlop={8}
              onPress={() => {
                void shareArticle(article, selectedFeed?.label);
                showToast('เปิดการแชร์ข่าว');
              }}
              style={[styles.toolbarShareBtn, { backgroundColor: colors.surface }]}
            >
              <MaterialCommunityIcons name="share-variant-outline" size={15} color={colors.primary} />
              <Text style={[styles.toolbarShareText, { color: colors.primary, fontSize: 11.5 * scale }]}>
                แชร์
              </Text>
            </Pressable>
          </View>

          {/* Audio News Player Bar (Language Flags, Voice Gender M/F, Play, Waveform, Share) */}
          <AudioNewsPlayerBar
            isPlaying={isVoicePlaying}
            textLength={(article.title?.length || 0) + (cleanNewsContent(activeContent)?.length || 0)}
            speechRate={speechRate}
            selectedLang={voiceLang}
            voiceGender={voiceGender}
            onSelectLang={(lang) => {
              setVoiceLang(lang);
              if (isVoicePlaying) {
                handleToggleVoice(speechRate, lang, voiceGender);
              }
            }}
            onToggleGender={() => {
              const nextGender: VoiceGender = voiceGender === 'M' ? 'F' : 'M';
              setVoiceGender(nextGender);
              if (isVoicePlaying) {
                handleToggleVoice(speechRate, voiceLang, nextGender);
              }
            }}
            onTogglePlay={() => handleToggleVoice()}
            onShare={() => {
              void shareArticle(article, selectedFeed?.label);
              showToast('เปิดการแชร์ข่าว');
            }}
          />

          {/* Embedded Video Player */}
          {effectiveVideoUrl ? (
            <View style={styles.videoWrap}>
              <ArticleVideoPlayer videoUrl={effectiveVideoUrl} />
            </View>
          ) : null}

          {/* AI Controls Row (If AI enabled) */}
          {isAiEnabled && (
            <View style={styles.aiControlsRow}>
              {/* Voice Player Button */}
              <Pressable
                hitSlop={8}
                onPress={() => handleToggleVoice()}
                style={[
                  styles.voicePlayBtn,
                  { backgroundColor: isVoicePlaying ? '#EF4444' : '#6366F1' },
                ]}
              >
                <MaterialCommunityIcons
                  name={isVoicePlaying ? 'pause-circle' : 'volume-high'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={[styles.voicePlayBtnText, { fontSize: 12.5 * scale }]}>
                  {isVoicePlaying ? 'หยุดฟัง' : 'ฟังเสียง AI'}
                </Text>
              </Pressable>

              {/* Mode Switcher Tabs */}
              <View style={[styles.modeTabsTrack, { backgroundColor: colors.surfaceVariant }]}>
                <Pressable
                  onPress={() => setReaderMode('ai')}
                  style={[
                    styles.modeTabPill,
                    readerMode === 'ai' && [
                      styles.modeTabPillActive,
                      { backgroundColor: isDark ? '#4F46E5' : '#6366F1' },
                    ],
                  ]}
                >
                  <MaterialCommunityIcons
                    name="creation"
                    size={14}
                    color={readerMode === 'ai' ? '#FFFFFF' : colors.muted}
                  />
                  <Text
                    style={[
                      styles.modeTabPillText,
                      {
                        color: readerMode === 'ai' ? '#FFFFFF' : colors.muted,
                        fontWeight: readerMode === 'ai' ? '700' : '500',
                        fontSize: 12 * scale,
                      },
                    ]}
                  >
                    สรุป AI
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => setReaderMode('full')}
                  style={[
                    styles.modeTabPill,
                    readerMode === 'full' && [
                      styles.modeTabPillActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <MaterialCommunityIcons
                    name="newspaper-variant-outline"
                    size={14}
                    color={readerMode === 'full' ? colors.primary : colors.muted}
                  />
                  <Text
                    style={[
                      styles.modeTabPillText,
                      {
                        color: readerMode === 'full' ? colors.text : colors.muted,
                        fontWeight: readerMode === 'full' ? '700' : '500',
                        fontSize: 12 * scale,
                      },
                    ]}
                  >
                    ฉบับเต็ม
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Article Main Content (AI Summary or Full Body) */}
          {isAiEnabled && readerMode === 'ai' && aiSummary ? (
            <>
              <AiReaderCard
                summary={aiSummary}
                articleTitle={article.title}
                isPlaying={isVoicePlaying}
                onTogglePlay={() => handleToggleVoice()}
                rate={speechRate}
                onRateChange={handleChangeRate}
              />
              {isActive && isHeavyReady && (
                <AdCard title="ผู้สนับสนุน" maxHeight={480} style={styles.detailAdBanner} />
              )}
            </>
          ) : (
            <>
              {/* Description Lead */}
              {cleanLead && !isDescDuplicate ? (
                <View
                  style={[
                    styles.leadContainer,
                    {
                      backgroundColor: colors.surfaceVariant,
                      borderLeftColor: colors.primary,
                    },
                  ]}
                >
                  <Text
                    selectable
                    style={[
                      styles.leadText,
                      {
                        color: colors.text,
                        fontSize: Math.round(15.5 * scale * fontScaleMultiplier),
                        lineHeight: Math.round(15.5 * scale * fontScaleMultiplier * 1.55),
                      },
                    ]}
                  >
                    {cleanLead}
                  </Text>
                </View>
              ) : null}

              {/* Full Content Blocks (Paragraphs, Headings, Quotes, Lists, and Inline Images) */}
              {activeBlocks.length > 0 ? (
                <>
                  <View style={styles.fullArticleBadgeRow}>
                    <View
                      style={[
                        styles.fullArticleBadge,
                        {
                          backgroundColor: isDark ? 'rgba(59, 130, 246, 0.12)' : '#EFF6FF',
                          borderColor: isDark ? 'rgba(59, 130, 246, 0.25)' : '#DBEAFE',
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name="newspaper-variant-outline" size={14} color={colors.primary} />
                      <Text style={[styles.fullArticleBadgeText, { color: colors.primary }]}>
                        เนื้อหาข่าวฉบับเต็ม ({activeBlocks.filter((b) => b.type !== 'image').length} ย่อหน้า
                        {activeBlocks.filter((b) => b.type === 'image').length > 0
                          ? ` • ${activeBlocks.filter((b) => b.type === 'image').length} รูปภาพ`
                          : ''}
                        )
                      </Text>
                    </View>
                    <Pressable
                      hitSlop={8}
                      onPress={() => void handleFetchFullContent(true)}
                      style={[
                        styles.refetchBtn,
                        {
                          backgroundColor: colors.surfaceVariant,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name="refresh" size={13} color={colors.muted} />
                      <Text style={[styles.refetchBtnText, { color: colors.muted }]}>ดึงใหม่</Text>
                    </Pressable>
                  </View>

                  {activeBlocks.map((block, index) => {
                    const renderedBlock = (() => {
                    if (block.type === 'heading') {
                      return (
                        <Text
                          selectable
                          key={`block-heading-${index}`}
                          style={[
                            styles.headingText,
                            {
                              color: colors.primary,
                              fontSize: 17.5 * scale * fontScaleMultiplier,
                              fontFamily: typography.fontFamily,
                              marginTop: index === 0 ? 8 : 20,
                              marginBottom: 8,
                            },
                          ]}
                        >
                          {block.text?.replace(/^📌\s*/, '')}
                        </Text>
                      );
                    }

                    if (block.type === 'image' && block.url) {
                      return (
                        <ArticleInlineImage
                          key={`block-img-${index}`}
                          url={block.url}
                          alt={block.alt}
                          caption={block.caption}
                          width={block.width}
                          height={block.height}
                          aspectRatio={block.aspectRatio}
                          index={index}
                          onPress={() => {
                            const idx = galleryImages.indexOf(block.url!);
                            onOpenViewer(galleryImages, idx >= 0 ? idx : 0);
                          }}
                          colors={colors}
                          isDark={isDark}
                          scale={scale}
                          dataSaverEnabled={settings.dataSaverEnabled}
                        />
                      );
                    }

                    if (block.type === 'quote') {
                      return (
                        <View
                          key={`block-quote-${index}`}
                          style={[
                            styles.quoteBox,
                            {
                              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : '#F1F5F9',
                              borderLeftColor: colors.primary,
                            },
                          ]}
                        >
                          {renderLinkedText(
                            block.text || '',
                            [
                              styles.quoteText,
                              {
                                color: colors.text,
                                fontSize: 15.5 * scale * fontScaleMultiplier,
                                lineHeight: Math.round(
                                  15.5 * scale * fontScaleMultiplier * typography.body.lineHeightMultiplier,
                                ),
                                fontFamily: typography.fontFamily,
                              },
                            ],
                            colors.primary,
                            handleOpenUrl,
                            `quote-${index}`,
                          )}
                        </View>
                      );
                    }

                    if (block.type === 'list') {
                      return (
                        <View key={`block-list-${index}`} style={styles.bulletRow}>
                          <View style={[styles.bulletDot, { backgroundColor: colors.primary }]} />
                          {renderLinkedText(
                            block.text?.replace(/^•\s*/, '') || '',
                            [
                              styles.bulletText,
                              {
                                color: colors.text,
                                fontSize: 15.5 * scale * fontScaleMultiplier,
                                lineHeight: Math.round(15.5 * scale * fontScaleMultiplier * 1.6),
                              },
                            ],
                            colors.primary,
                            handleOpenUrl,
                            `list-${index}`,
                          )}
                        </View>
                      );
                    }

                    // Check if paragraph is a standalone Source Citation line (e.g. "แหล่งข่าว : https://...")
                    const sourceMatch = block.text?.match(
                      /^(?:📡\s*|🔗\s*)?(แหล่งข่าว|ที่มา|source|credit|ref)\s*[:：]\s*(https?:\/\/[^\s]+|www\.[^\s]+)$/i,
                    );
                    if (sourceMatch) {
                      const sourceLabel = sourceMatch[1];
                      let sourceUrl = sourceMatch[2].trim();
                      let trailingPunct = '';
                      while (/[.,;:!?\)\]]$/.test(sourceUrl)) {
                        trailingPunct = sourceUrl.slice(-1) + trailingPunct;
                        sourceUrl = sourceUrl.slice(0, -1);
                      }
                      const targetUrl = sourceUrl.startsWith('http') ? sourceUrl : `https://${sourceUrl}`;

                      return (
                        <View
                          key={`block-source-${index}`}
                          style={[
                            styles.sourceCitationCard,
                            {
                              backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F1F5F9',
                              borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0',
                            },
                          ]}
                        >
                          <View style={styles.sourceCitationHeader}>
                            <MaterialCommunityIcons name="newspaper-variant-outline" size={16} color={colors.primary} />
                            <Text style={[styles.sourceCitationLabel, { color: colors.muted, fontSize: 12.5 * scale }]}>
                              {sourceLabel}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => handleOpenUrl(targetUrl)}
                            style={({ pressed }) => [
                              styles.sourceCitationBtn,
                              {
                                backgroundColor: pressed
                                  ? (isDark ? 'rgba(255, 255, 255, 0.1)' : '#E2E8F0')
                                  : (isDark ? 'rgba(255, 255, 255, 0.03)' : '#FFFFFF'),
                                borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
                              },
                            ]}
                            hitSlop={8}
                          >
                            <View style={styles.sourceCitationUrlWrap}>
                              <MaterialCommunityIcons name="link-variant" size={15} color={colors.primary} />
                              <Text
                                style={[
                                  styles.sourceCitationUrl,
                                  {
                                    color: colors.primary,
                                    fontSize: 13.5 * scale * fontScaleMultiplier,
                                    lineHeight: Math.round(13.5 * scale * fontScaleMultiplier * 1.4),
                                  },
                                ]}
                                numberOfLines={2}
                              >
                                {sourceUrl}
                              </Text>
                            </View>
                            <View style={[styles.sourceCitationAction, { backgroundColor: withAlpha(colors.primary, 0.12) }]}>
                              <Text style={[styles.sourceCitationActionText, { color: colors.primary, fontSize: 11.5 * scale }]}>
                                เปิดอ่าน
                              </Text>
                              <MaterialCommunityIcons name="open-in-new" size={13} color={colors.primary} />
                            </View>
                          </Pressable>
                        </View>
                      );
                    }

                    return (
                      <View key={`block-para-${index}`} style={styles.paragraphSpacing}>
                        {renderLinkedText(
                          block.text || '',
                          [
                            styles.bodyParagraph,
                            {
                              color: colors.text,
                              fontSize: 15.5 * scale * fontScaleMultiplier,
                              lineHeight: Math.round(15.5 * scale * fontScaleMultiplier * 1.6),
                            },
                          ],
                          colors.primary,
                          handleOpenUrl,
                          `para-${index}`,
                        )}
                      </View>
                    );
                    })();

                    if (isActive && isHeavyReady && index === 1 && activeBlocks.length >= 4) {
                      return (
                        <Fragment key={`block-with-ad-${index}`}>
                          {renderedBlock}
                          <AdCard title="ผู้สนับสนุน" maxHeight={480} style={styles.detailAdBanner} />
                        </Fragment>
                      );
                    }

                    return renderedBlock;
                  })}
                </>
              ) : (
                <View style={styles.emptyStateContentWrapper}>
                  {isLoadingFullContent ? (
                    <View style={styles.loadingFullWrap}>
                      <ActivityIndicator size="small" color={colors.primary} />
                      <Text style={[styles.loadingFullText, { color: colors.muted, fontSize: 12.5 * scale }]}>
                        กำลังดึงเนื้อหาข่าวและวิดีโอจากต้นฉบับ...
                      </Text>
                    </View>
                  ) : (
                    <>
                      {/* If there's fallback text that isn't just duplicate title, show it */}
                      {cleanNewsContent(activeContent) && !isDescDuplicate ? (
                        <View style={styles.paragraphSpacing}>
                          {renderLinkedText(
                            cleanNewsContent(activeContent),
                            [
                              styles.bodyParagraph,
                              {
                                color: colors.text,
                                fontSize: 15.5 * scale * fontScaleMultiplier,
                                lineHeight: Math.round(15.5 * scale * fontScaleMultiplier * 1.6),
                              },
                            ],
                            colors.primary,
                            handleOpenUrl,
                            'fallback-content',
                          )}
                        </View>
                      ) : null}

                      <View
                        style={[
                          styles.emptyContentCard,
                          {
                            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.04)' : colors.surfaceVariant,
                            borderColor: colors.border,
                          },
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={effectiveVideoUrl ? 'play-circle-outline' : 'newspaper-variant-outline'}
                          size={26 * scale}
                          color={colors.primary}
                        />
                        <Text
                          style={[
                            styles.emptyContentTitle,
                            { color: colors.text, fontSize: 13.5 * scale },
                          ]}
                        >
                          {effectiveVideoUrl
                            ? 'รับชมรายงานข่าววิดีโอได้จากเครื่องเล่นด้านบน'
                            : 'สามารถเปิดอ่านเนื้อหาข่าวฉบับเต็มจากเว็บต้นฉบับได้ที่ปุ่มด้านล่าง'}
                        </Text>
                        <Pressable
                          hitSlop={8}
                          onPress={() => void handleFetchFullContent(true)}
                          style={[
                            styles.retryFetchBtn,
                            {
                              backgroundColor: colors.surface,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <MaterialCommunityIcons name="refresh" size={13 * scale} color={colors.primary} />
                          <Text style={[styles.retryFetchBtnText, { color: colors.primary, fontSize: 12 * scale }]}>
                            ลองดึงเนื้อหาอีกครั้ง
                          </Text>
                        </Pressable>
                      </View>
                    </>
                  )}
                </View>
              )}

              {/* Loading Full Content Indicator */}
              {isLoadingFullContent && activeBlocks.length > 0 && (
                <View style={styles.loadingFullWrap}>
                  <ActivityIndicator size="small" color={colors.primary} />
                  <Text style={[styles.loadingFullText, { color: colors.muted, fontSize: 12 * scale }]}>
                    กำลังอัปเดตเนื้อหาเพิ่มเติมจากต้นฉบับ...
                  </Text>
                </View>
              )}
            </>
          )}

          {/* Source Comments Section (if present on original site, e.g. Blognone) */}
          {articleComments.length > 0 && (
            <View
              style={[
                styles.commentsSection,
                {
                  backgroundColor: isDark ? 'rgba(255, 255, 255, 0.03)' : '#F8FAFC',
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.commentsHeader}>
                <View style={styles.commentsHeaderLeft}>
                  <MaterialCommunityIcons
                    name="comment-text-multiple-outline"
                    size={16 * scale}
                    color={colors.primary}
                  />
                  <Text style={[styles.commentsHeaderTitle, { color: colors.text, fontSize: 13.5 * scale }]}>
                    ความคิดเห็นจากต้นฉบับ ({articleComments.length})
                  </Text>
                </View>
              </View>

              {visibleComments.map((cmt, idx) => (
                <View
                  key={cmt.id}
                  style={[
                    styles.commentCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: withAlpha(colors.border, 0.7),
                      marginTop: idx === 0 ? 10 : 8,
                    },
                  ]}
                >
                  <View style={styles.commentMetaRow}>
                    <View style={[styles.commentAvatar, { backgroundColor: withAlpha(colors.primary, 0.16) }]}>
                      <Text style={[styles.commentAvatarText, { color: colors.primary, fontSize: 11 * scale }]}>
                        {(cmt.author || '?').charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.commentAuthor, { color: colors.text, fontSize: 12 * scale }]}
                    >
                      {cmt.author}
                    </Text>
                    {cmt.date ? (
                      <Text
                        numberOfLines={1}
                        style={[styles.commentDate, { color: colors.muted, fontSize: 10.5 * scale }]}
                      >
                        {cmt.date}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    selectable
                    style={[
                      styles.commentBody,
                      {
                        color: colors.text,
                        fontSize: Math.round(13.5 * scale * fontScaleMultiplier),
                        lineHeight: Math.round(13.5 * scale * fontScaleMultiplier * 1.5),
                      },
                    ]}
                  >
                    {cmt.text}
                  </Text>
                </View>
              ))}

              {articleComments.length > 3 && (
                <Pressable
                  onPress={() => setShowAllComments((prev) => !prev)}
                  style={[styles.commentsToggleBtn, { borderColor: withAlpha(colors.primary, 0.3) }]}
                >
                  <Text style={[styles.commentsToggleText, { color: colors.primary, fontSize: 12 * scale }]}>
                    {showAllComments
                      ? 'ย่อความคิดเห็น'
                      : `ดูทั้งหมด ${articleComments.length} ความคิดเห็น`}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  const baseUrl = fullArticleData?.resolvedUrl || article.link;
                  const commentUrl = baseUrl.includes('#') ? baseUrl : `${baseUrl}#comments`;
                  if (settings.linkOpenMode === 'external') {
                    void Linking.openURL(commentUrl);
                  } else {
                    navigation.navigate('WebView', {
                      url: commentUrl,
                      title: `${article.title} • ความคิดเห็น`,
                    });
                  }
                }}
                style={({ pressed }) => [
                  styles.commentSourceActionBtn,
                  {
                    backgroundColor: withAlpha(colors.primary, pressed ? 0.18 : 0.1),
                    borderColor: withAlpha(colors.primary, 0.25),
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="comment-edit-outline"
                  size={15 * scale}
                  color={colors.primary}
                />
                <Text
                  style={[
                    styles.commentSourceActionText,
                    { color: colors.primary, fontSize: 12 * scale },
                  ]}
                >
                  ไปแสดงความคิดเห็นบนเว็บต้นฉบับ
                </Text>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={14 * scale}
                  color={colors.primary}
                />
              </Pressable>
            </View>
          )}

          {/* Reader Reactions */}
          <View style={[styles.reactionSection, { borderColor: colors.border }]}>
            <Text style={[styles.reactionTitle, { color: colors.text, fontSize: 13.5 * scale }]}>
              คุณคิดอย่างไรกับข่าวนี้?
            </Text>
            <View style={styles.reactionRow}>
              {REACTIONS_LIST.map((rx) => {
                const isSelected = userReaction === rx.key;
                const count = reactionCounts[rx.key] || 0;
                return (
                  <Pressable
                    key={rx.key}
                    hitSlop={4}
                    onPress={() => handleToggleReaction(rx.key)}
                    style={[
                      styles.reactionChip,
                      {
                        backgroundColor: isSelected ? colors.primary : colors.surfaceVariant,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={styles.reactionEmoji}>{rx.emoji}</Text>
                    <Text
                      style={[
                        styles.reactionCountText,
                        {
                          color: isSelected ? '#FFFFFF' : colors.text,
                          fontSize: 12 * scale,
                        },
                      ]}
                    >
                      {count}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Tall Ad Card inside content (deferred until transition finishes) */}
          {isActive && isHeavyReady && (
            <AdCard title="ผู้สนับสนุน" maxHeight={600} style={styles.detailAdBanner} />
          )}

          {/* Open Original Source Link Button */}
          <Pressable
            onPress={() => {
              const targetUrl = fullArticleData?.resolvedUrl || article.link;
              if (settings.linkOpenMode === 'external') {
                void Linking.openURL(targetUrl);
              } else {
                navigation.navigate('WebView', { url: targetUrl, title: article.title });
              }
            }}
            style={[styles.openButton, { backgroundColor: colors.primary }]}
          >
            <Text style={[styles.openText, { color: colors.onPrimary, fontSize: 15 * scale }]}>
              {settings.linkOpenMode === 'external'
                ? 'เปิดอ่านข่าวต้นฉบับ (เบราว์เซอร์ภายนอก)'
                : 'เปิดอ่านข่าวต้นฉบับฉบับเต็ม'}
            </Text>
            <MaterialCommunityIcons name="open-in-new" size={18} color={colors.onPrimary} />
          </Pressable>

          {/* Next Article Card */}
          {nextArticle && (
            <View style={styles.nextArticleSection}>
              <View style={styles.nextArticleHeaderRow}>
                <View style={[styles.nextArticleBadge, { backgroundColor: colors.primary }]}>
                  <MaterialCommunityIcons name="skip-next" size={14} color="#FFFFFF" />
                  <Text style={[styles.nextArticleBadgeText, { fontSize: 11 * scale }]}>
                    อ่านข่าวถัดไป
                  </Text>
                </View>
                <Text style={[styles.nextArticleTime, { color: colors.muted, fontSize: 11.5 * scale }]}>
                  {formatDateWithRelative(nextArticle.publishedMillis, { shortYear: true })}
                </Text>
              </View>

              <Pressable
                onPress={() => {
                  if (onNextArticlePress) {
                    onNextArticlePress();
                  } else {
                    void showInterstitialAndNavigate(() => {
                      markAsRead(nextArticle.id);
                      navigation.push('Article', { articleId: nextArticle.id, article: nextArticle });
                    });
                  }
                }}
                style={[
                  styles.nextArticleCard,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.border,
                  },
                ]}
                accessibilityLabel={`อ่านข่าวถัดไป: ${nextArticle.title}`}
              >
                {sanitizeImageUrl(nextArticle.imageUrl) || !settings.dataSaverEnabled ? (
                  <Image
                    source={{
                      uri:
                        sanitizeImageUrl(nextArticle.imageUrl) ||
                        getDiverseArticleImage(nextArticle, articleCategory?.key),
                    }}
                    style={styles.nextArticleThumb}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={[styles.nextArticleThumbFallback, { backgroundColor: colors.surface }]}>
                    <MaterialCommunityIcons name="newspaper-variant-outline" size={26} color={colors.muted} />
                  </View>
                )}

                <View style={styles.nextArticleInfo}>
                  <Text
                    numberOfLines={2}
                    style={[
                      styles.nextArticleTitle,
                      {
                        color: colors.text,
                        fontSize: 13.5 * scale,
                        lineHeight: Math.round(13.5 * scale * 1.35),
                      },
                    ]}
                  >
                    {nextArticle.title}
                  </Text>

                  <View style={styles.nextArticleFooterRow}>
                    <Text
                      numberOfLines={1}
                      style={[styles.nextArticleSource, { color: colors.muted, fontSize: 11 * scale }]}
                    >
                      {nextArticle.author || selectedFeed?.label || 'IT News'}
                    </Text>
                    <View style={styles.nextArticleActionBtn}>
                      <Text style={[styles.nextArticleActionText, { color: colors.primary, fontSize: 11.5 * scale }]}>
                        อ่านต่อ
                      </Text>
                      <MaterialCommunityIcons name="arrow-right" size={14} color={colors.primary} />
                    </View>
                  </View>
                </View>
              </Pressable>
            </View>
          )}

          {/* Related News Section (deferred until transition finishes) */}
          {isActive && isHeavyReady && remainingRelated.length > 0 && (
            <View style={[styles.relatedSection, { borderTopColor: colors.border }]}>
              <View style={styles.relatedHeaderRow}>
                <View style={[styles.relatedHeaderIconWrap, { backgroundColor: withAlpha(colors.primary, 0.14) }]}>
                  <MaterialCommunityIcons
                    name="newspaper-variant-multiple-outline"
                    size={18 * scale}
                    color={colors.primary}
                  />
                </View>
                <Text style={[styles.relatedSectionTitle, { color: colors.text, fontSize: 17 * scale, flex: 1 }]}>
                  ข่าวอื่นๆ ที่น่าสนใจ
                </Text>
                <View style={[styles.relatedCountPill, { backgroundColor: withAlpha(colors.primary, 0.12) }]}>
                  <Text style={[styles.relatedCountPillText, { color: colors.primary, fontSize: 11 * scale }]}>
                    {remainingRelated.length} ข่าว
                  </Text>
                </View>
              </View>

              <View style={styles.relatedList}>
                {remainingRelated.map((item) => (
                  <NewsCard
                    key={item.id}
                    article={item}
                    layout="magazine"
                    isBookmarked={Boolean(bookmarks[item.id])}
                    onToggleBookmark={() => toggleBookmark(item)}
                    onPress={() => {
                      if (onSelectRelatedArticle) {
                        onSelectRelatedArticle(item);
                      } else {
                        void showInterstitialAndNavigate(() => {
                          markAsRead(item.id);
                          navigation.push('Article', { articleId: item.id });
                        });
                      }
                    }}
                  />
                ))}
              </View>

              <AdCard title="ผู้สนับสนุนเนื้อหา" style={styles.relatedAdCard} />
            </View>
          )}
        </View>
      </ScrollView>

      {/* Scroll-to-Top Floating Action Button */}
      <Animated.View
        style={[
          styles.scrollTopFabWrap,
          {
            bottom: hasBottomAd ? 68 : insets.bottom + 72,
            opacity: scrollTopAnim,
            transform: [
              {
                scale: scrollTopAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.6, 1],
                }),
              },
            ],
          },
        ]}
        pointerEvents={showScrollTop ? 'auto' : 'none'}
      >
        <Pressable
          hitSlop={8}
          onPress={handleScrollToTop}
          style={[
            styles.scrollTopFab,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
          accessibilityLabel="เลื่อนกลับด้านบนสุด"
        >
          <MaterialCommunityIcons name="arrow-up" size={22} color={colors.primary} />
        </Pressable>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  itemRoot: {
    flex: 1,
  },
  stickyHeader: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    elevation: 8,
    left: 0,
    paddingBottom: 10,
    paddingHorizontal: 16,
    position: 'absolute',
    right: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    top: 0,
    zIndex: 100,
  },
  stickyHeaderContent: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  stickyIconBtn: {
    alignItems: 'center',
    borderRadius: 20,
    height: 38,
    justifyContent: 'center',
    width: 38,
  },
  stickyTitleWrap: {
    flex: 1,
  },
  stickyTitle: {
    fontWeight: '700',
  },
  stickySubtitle: {
    fontWeight: '600',
    marginTop: 2,
  },
  stickyActions: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  readingProgressBar: {
    bottom: 0,
    height: 2.5,
    left: 0,
    position: 'absolute',
    right: 0,
    width: '100%',
  },
  readingProgressFill: {
    height: '100%',
  },
  heroContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  heroSlideItem: {
    overflow: 'hidden',
    position: 'relative',
  },
  heroImage: {
    height: '100%',
    width: '100%',
  },
  heroFallback: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    width: '100%',
  },
  floatingNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 16,
    position: 'absolute',
    right: 16,
    zIndex: 20,
  },
  floatingNavRight: {
    flexDirection: 'row',
    gap: 10,
  },
  floatingGlassBtn: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.38)',
    borderRadius: 20,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  iconShadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.4)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  topGradient: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 10,
  },
  galleryCountBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    borderRadius: 12,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    position: 'absolute',
    right: 16,
    zIndex: 15,
  },
  galleryCountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heroOverlayContent: {
    bottom: 38,
    left: 20,
    position: 'absolute',
    right: 20,
    zIndex: 15,
  },
  heroDotsContainer: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 8,
  },
  heroDot: {
    borderRadius: 2,
    height: 4,
    marginRight: 5,
  },
  heroDotActive: {
    backgroundColor: '#FFFFFF',
    width: 16,
  },
  heroDotInactive: {
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
    width: 6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: typography.fontFamily,
    fontWeight: '800',
    letterSpacing: -0.3,
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.65)',
    textShadowOffset: { width: 0, height: 1.5 },
    textShadowRadius: 5,
  },
  heroSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontFamily: typography.fontFamily,
    fontWeight: '600',
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  contentSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    elevation: 8,
    marginTop: -24,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  detailOrbTopRight: {
    borderRadius: 150,
    height: 300,
    position: 'absolute',
    right: -80,
    top: -40,
    width: 300,
  },
  detailOrbMidLeft: {
    borderRadius: 140,
    height: 280,
    left: -90,
    position: 'absolute',
    top: 260,
    width: 280,
  },
  publisherRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  publisherLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    marginRight: 10,
  },
  publisherAvatar: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    height: 34,
    justifyContent: 'center',
    marginRight: 10,
    overflow: 'hidden',
    width: 34,
  },
  publisherLogoImg: {
    height: 24,
    width: 24,
  },
  publisherTextCol: {
    flex: 1,
    justifyContent: 'center',
  },
  publisherTitleLine: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  publisherName: {
    flexShrink: 1,
    fontFamily: typography.fontFamily,
    fontWeight: '800',
  },
  publisherSubMeta: {
    fontFamily: typography.fontFamily,
    fontWeight: '500',
    marginTop: 1,
  },
  publisherTime: {
    fontFamily: typography.fontFamily,
    fontWeight: '500',
  },
  readerToolbar: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  fontSizerGroup: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  fontSizerLabel: {
    fontWeight: '600',
  },
  fontStepBtn: {
    alignItems: 'center',
    borderRadius: 8,
    height: 28,
    justifyContent: 'center',
    minWidth: 28,
    paddingHorizontal: 6,
  },
  fontStepBtnDisabled: {
    opacity: 0.45,
  },
  fontStepText: {
    fontWeight: '700',
  },
  fontBadge: {
    alignItems: 'center',
    borderRadius: 8,
    height: 28,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  fontBadgeText: {
    fontWeight: '800',
  },
  toolbarShareBtn: {
    alignItems: 'center',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  toolbarShareText: {
    fontWeight: '700',
  },
  videoWrap: {
    marginBottom: 14,
  },
  aiControlsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  voicePlayBtn: {
    alignItems: 'center',
    borderRadius: 20,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  voicePlayBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modeTabsTrack: {
    borderRadius: 20,
    flex: 1,
    flexDirection: 'row',
    gap: 3,
    padding: 3,
  },
  modeTabPill: {
    alignItems: 'center',
    borderRadius: 17,
    flex: 1,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    paddingVertical: 7,
  },
  modeTabPillActive: {
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  modeTabPillText: {},
  fullArticleBadgeRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  fullArticleBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  fullArticleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  refetchBtn: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  refetchBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  headingText: {
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 10,
    marginTop: 20,
  },
  quoteBox: {
    borderLeftWidth: 3.5,
    borderRadius: 8,
    marginVertical: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  paragraphSpacing: {
    marginBottom: 16,
  },
  listParagraph: {
    paddingLeft: 8,
  },
  leadContainer: {
    borderRadius: 10,
    borderLeftWidth: 4,
    marginBottom: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  leadText: {
    fontWeight: '600',
  },
  scrapedBodyWrap: {
    marginBottom: 16,
  },
  bodyParagraph: {
    marginBottom: 14,
  },
  quoteCard: {
    borderRadius: 10,
    borderLeftWidth: 4,
    marginVertical: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  quoteText: {
    fontStyle: 'italic',
    fontWeight: '500',
  },
  bulletRow: {
    flexDirection: 'row',
    marginBottom: 8,
    paddingLeft: 4,
  },
  bulletDot: {
    borderRadius: 3,
    height: 6,
    marginRight: 10,
    marginTop: 8,
    width: 6,
  },
  bulletText: {
    flex: 1,
  },
  loadingFullWrap: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginVertical: 16,
  },
  loadingFullText: {
    fontWeight: '500',
  },
  commentsSection: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    padding: 12,
  },
  commentsHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  commentsHeaderLeft: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  commentsHeaderTitle: {
    fontWeight: '800',
  },
  commentCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  commentMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    marginBottom: 6,
  },
  commentAvatar: {
    alignItems: 'center',
    borderRadius: 11,
    height: 22,
    justifyContent: 'center',
    width: 22,
  },
  commentAvatarText: {
    fontWeight: '800',
  },
  commentAuthor: {
    flex: 1,
    fontWeight: '700',
  },
  commentDate: {
    fontWeight: '500',
  },
  commentBody: {
    fontWeight: '400',
  },
  commentsToggleBtn: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    marginTop: 10,
    paddingVertical: 7,
  },
  commentsToggleText: {
    fontWeight: '700',
  },
  commentSourceActionBtn: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  commentSourceActionText: {
    fontWeight: '700',
  },
  reactionSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginVertical: 16,
    paddingTop: 16,
  },
  reactionTitle: {
    fontWeight: '700',
    marginBottom: 10,
  },
  reactionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  reactionChip: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  reactionEmoji: {
    fontSize: 16,
  },
  reactionCountText: {
    fontWeight: '700',
  },
  topArticleAdBanner: {
    marginBottom: 14,
    paddingVertical: 2,
  },
  detailAdBanner: {
    marginVertical: 16,
  },
  openButton: {
    alignItems: 'center',
    borderRadius: 14,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 24,
    paddingVertical: 14,
  },
  openText: {
    fontWeight: '700',
  },
  nextArticleSection: {
    marginBottom: 20,
  },
  nextArticleHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  nextArticleBadge: {
    alignItems: 'center',
    borderRadius: 6,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  nextArticleBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  nextArticleTime: {
    fontWeight: '500',
  },
  nextArticleCard: {
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    overflow: 'hidden',
    padding: 10,
  },
  nextArticleThumb: {
    borderRadius: 10,
    height: 72,
    width: 72,
  },
  nextArticleThumbFallback: {
    alignItems: 'center',
    borderRadius: 10,
    height: 72,
    justifyContent: 'center',
    width: 72,
  },
  nextArticleInfo: {
    flex: 1,
    justifyContent: 'space-between',
    marginLeft: 10,
  },
  nextArticleTitle: {
    fontWeight: '700',
  },
  nextArticleFooterRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  nextArticleSource: {
    fontWeight: '500',
    maxWidth: 160,
  },
  nextArticleActionBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  nextArticleActionText: {
    fontWeight: '700',
  },
  relatedSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
  },
  relatedHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  relatedHeaderIconWrap: {
    alignItems: 'center',
    borderRadius: 10,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },
  relatedSectionTitle: {
    fontWeight: '800',
  },
  relatedCountPill: {
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  relatedCountPillText: {
    fontWeight: '700',
  },
  relatedList: {
    gap: 10,
  },
  relatedAdCard: {
    marginTop: 14,
  },
  scrollTopFabWrap: {
    bottom: 24,
    position: 'absolute',
    right: 18,
    zIndex: 85,
  },
  scrollTopFab: {
    alignItems: 'center',
    borderRadius: 23,
    borderWidth: 1,
    elevation: 5,
    height: 46,
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
    width: 46,
  },
  sourceCitationCard: {
    borderRadius: 14,
    borderWidth: 1,
    marginVertical: 14,
    padding: 12,
  },
  sourceCitationHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  sourceCitationLabel: {
    fontWeight: '700',
  },
  sourceCitationBtn: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sourceCitationUrlWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    marginRight: 8,
  },
  sourceCitationUrl: {
    flex: 1,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  sourceCitationAction: {
    alignItems: 'center',
    borderRadius: 8,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  sourceCitationActionText: {
    fontWeight: '700',
  },
  emptyStateContentWrapper: {
    marginVertical: 12,
  },
  emptyContentCard: {
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 18,
    textAlign: 'center',
  },
  emptyContentTitle: {
    fontWeight: '600',
    lineHeight: 22,
    textAlign: 'center',
  },
  retryFetchBtn: {
    alignItems: 'center',
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  retryFetchBtnText: {
    fontWeight: '700',
  },
});
