import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  FlatList,
  Image,
  Modal,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getCategoryVisual } from '../../config/categoryVisuals';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { typography } from '../../theme';
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import {
  formatRelative,
  getSourceDisplayInfo,
  sanitizeImageUrl,
} from '../../utils/content';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = SCREEN_WIDTH - 32;
const STORY_CARD_WIDTH = Math.min(224, Math.max(182, Math.round(SCREEN_WIDTH * 0.54)));
const STORY_CARD_GAP = 12;
const HIGHLIGHT_GRID_GAP = 10;
const HIGHLIGHT_CARD_WIDTH = (SCREEN_WIDTH - 32 - HIGHLIGHT_GRID_GAP) / 2;

const SourceBadgeAvatar = memo(function SourceBadgeAvatar({
  link,
  author,
  fallbackLabel,
  size = 16,
  scale = 1,
}: {
  link?: string;
  author?: string;
  fallbackLabel?: string;
  size?: number;
  scale?: number;
}) {
  const [logoError, setLogoError] = useState(false);
  const info = getSourceDisplayInfo(link, author, fallbackLabel);
  const actualSize = Math.round(size * scale);

  if (info.logoUrl && !logoError) {
    return (
      <Image
        source={{ uri: info.logoUrl }}
        style={{
          width: actualSize,
          height: actualSize,
          borderRadius: Math.max(4, Math.round(actualSize * 0.28)),
          backgroundColor: '#FFFFFF',
          marginRight: 5,
        }}
        resizeMode="contain"
        fadeDuration={0}
        onError={() => setLogoError(true)}
      />
    );
  }

  const label = info.sourceName || fallbackLabel || 'N';
  const initial = label.charAt(0).toUpperCase();
  const colorsList = ['#DC2626', '#2563EB', '#059669', '#D97706', '#7C3AED', '#DB2777', '#0891B2'];
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash << 5) - hash + label.charCodeAt(i);
  }
  const color = colorsList[Math.abs(hash) % colorsList.length];

  return (
    <View
      style={{
        width: actualSize,
        height: actualSize,
        borderRadius: actualSize / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 5,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: actualSize * 0.56, fontWeight: '800' }}>
        {initial}
      </Text>
    </View>
  );
});

interface Props {
  heroArticles: NewsArticle[];
  highlightArticles: NewsArticle[];
  onPressArticle: (
    article: NewsArticle,
    customArticles?: NewsArticle[],
    categoryKey?: string,
    categoryLabel?: string,
  ) => void;
  onPlayVideo?: (
    article: NewsArticle,
    categoryKey?: string,
    categoryLabel?: string,
    categoryColor?: string,
  ) => void;
}

function AnimatedIndicatorDot({
  isActive,
  onPress,
  activeColor,
  inactiveColor,
}: {
  isActive: boolean;
  onPress: () => void;
  activeColor: string;
  inactiveColor: string;
}) {
  const scaleXAnim = useRef(new Animated.Value(isActive ? 1 : 0.35)).current;

  useEffect(() => {
    Animated.spring(scaleXAnim, {
      toValue: isActive ? 1 : 0.35,
      friction: 8,
      tension: 110,
      useNativeDriver: true,
    }).start();
  }, [isActive, scaleXAnim]);

  return (
    <Pressable onPress={onPress} hitSlop={8}>
      <Animated.View
        style={[
          styles.dashIndicator,
          {
            width: 22,
            backgroundColor: isActive ? activeColor : inactiveColor,
            transform: [{ scaleX: scaleXAnim }],
          },
        ]}
      />
    </Pressable>
  );
}

interface CategoryInfo {
  key: string;
  label: string;
  color: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}

const HeroCarousel = memo(function HeroCarousel({
  slideArticles,
  allArticlesWithImages,
  categoryInfoMap,
  imageUrlMap,
  bookmarks,
  isArticleRead,
  toggleBookmark,
  onOpenMenu,
  onPressArticle,
  onPlayVideo,
  onImageError,
  colors,
  scale,
  isEn,
}: {
  slideArticles: NewsArticle[];
  allArticlesWithImages: NewsArticle[];
  categoryInfoMap: Map<string, CategoryInfo>;
  imageUrlMap: Map<string, string>;
  bookmarks: Record<string, NewsArticle>;
  isArticleRead: (articleId: string) => boolean;
  toggleBookmark: (article: NewsArticle) => void;
  onOpenMenu: (article: NewsArticle) => void;
  onPressArticle: Props['onPressArticle'];
  onPlayVideo?: Props['onPlayVideo'];
  onImageError: (articleId: string) => void;
  colors: any;
  scale: number;
  isEn: boolean;
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const sliderRef = useRef<FlatList<NewsArticle>>(null);
  const isInteractingRef = useRef(false);
  const interactionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleResumeAutoSlide = useCallback(() => {
    if (interactionTimerRef.current) {
      clearTimeout(interactionTimerRef.current);
    }
    interactionTimerRef.current = setTimeout(() => {
      isInteractingRef.current = false;
    }, 3500);
  }, []);

  useEffect(() => {
    return () => {
      if (interactionTimerRef.current) {
        clearTimeout(interactionTimerRef.current);
      }
    };
  }, []);

  // Auto-Slide Timer: Automatically slides every 5 seconds
  useEffect(() => {
    if (slideArticles.length <= 1) return;

    const timer = setInterval(() => {
      if (isInteractingRef.current) return;
      setActiveSlide((prev) => {
        const next = (prev + 1) % slideArticles.length;
        try {
          sliderRef.current?.scrollToIndex({ index: next, animated: true });
        } catch {}
        return next;
      });
    }, 5000);

    return () => clearInterval(timer);
  }, [slideArticles.length]);

  const handleScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const slideIndex = Math.round(event.nativeEvent.contentOffset.x / CARD_WIDTH);
      if (slideIndex >= 0 && slideIndex < slideArticles.length) {
        setActiveSlide((prev) => (prev !== slideIndex ? slideIndex : prev));
      }
      scheduleResumeAutoSlide();
    },
    [slideArticles.length, scheduleResumeAutoSlide],
  );

  const renderSlide = useCallback(
    ({ item, index }: { item: NewsArticle; index: number }) => {
      const imgUri = imageUrlMap.get(item.id) || '';
      const catInfo = categoryInfoMap.get(item.id)!;
      const sourceInfo = getSourceDisplayInfo(item.link, item.author, catInfo.label);
      const isBookmarked = Boolean(bookmarks[item.id]);
      const isRead = isArticleRead(item.id);
      const hasVideo = Boolean(item.videoUrl);

      return (
        <Pressable
          onPress={() =>
            onPressArticle(
              { ...item, imageUrl: item.imageUrl || imgUri },
              allArticlesWithImages,
              catInfo.key,
              catInfo.label,
            )
          }
          style={({ pressed }) => [
            styles.heroMagazineCard,
            {
              width: CARD_WIDTH,
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.border,
              opacity: pressed ? 0.94 : isRead ? 0.86 : 1,
            },
          ]}
        >
          <Image
            source={{ uri: imgUri }}
            style={styles.heroCoverImage}
            resizeMode="cover"
            fadeDuration={0}
            onError={() => onImageError(item.id)}
          />

          {/* Photo-preserving scrim: keeps upper subject crystal clear */}
          <LinearGradient
            colors={[
              'rgba(8, 12, 22, 0.24)',
              'rgba(8, 12, 22, 0)',
              'rgba(8, 12, 22, 0.48)',
              'rgba(8, 12, 22, 0.94)',
            ]}
            locations={[0, 0.24, 0.56, 1]}
            style={styles.heroOverlayGradient}
          >
            {/* Top Overlay Badges & Quick Actions */}
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadgesRow}>
                <View
                  style={[
                    styles.heroCatBadge,
                    { backgroundColor: withAlpha(catInfo.color, 0.92) },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={catInfo.icon}
                    size={11 * scale}
                    color="#FFFFFF"
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.heroCatBadgeText, { fontSize: 10.5 * scale }]}
                  >
                    {catInfo.label}
                  </Text>
                </View>

                {hasVideo ? (
                  <Pressable
                    hitSlop={6}
                    disabled={!onPlayVideo}
                    onPress={(e) => {
                      e.stopPropagation();
                      onPlayVideo?.(item, catInfo.key, catInfo.label, catInfo.color);
                    }}
                    style={styles.videoBadgePill}
                  >
                    <MaterialCommunityIcons name="play" size={11 * scale} color="#FFFFFF" />
                    <Text style={[styles.videoBadgeText, { fontSize: 10 * scale }]}>
                      {isEn ? 'Watch' : 'เล่นวิดีโอ'}
                    </Text>
                  </Pressable>
                ) : index === 0 ? (
                  <View style={styles.featuredTag}>
                    <MaterialCommunityIcons
                      name="star-four-points"
                      size={10 * scale}
                      color="#FDE047"
                    />
                    <Text style={[styles.featuredTagText, { fontSize: 10 * scale }]}>
                      {isEn ? 'TOP STORY' : 'เรื่องเด่น'}
                    </Text>
                  </View>
                ) : null}

                {isRead && (
                  <View style={styles.readOverlayPill}>
                    <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
                    <Text style={[styles.readOverlayText, { fontSize: 9.5 * scale }]}>
                      {isEn ? 'Read' : 'อ่านแล้ว'}
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.heroQuickActions}>
                {slideArticles.length > 1 && (
                  <View style={styles.slideCounterPill}>
                    <Text style={[styles.slideCounterText, { fontSize: 10 * scale }]}>
                      {index + 1}/{slideArticles.length}
                    </Text>
                  </View>
                )}

                <Pressable
                  hitSlop={8}
                  onPress={(e) => {
                    e.stopPropagation();
                    toggleBookmark(item);
                  }}
                  style={styles.heroGlassIconBtn}
                  accessibilityLabel={isBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
                >
                  <MaterialCommunityIcons
                    name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={16 * scale}
                    color={isBookmarked ? '#FDE047' : '#FFFFFF'}
                  />
                </Pressable>

                <Pressable
                  hitSlop={8}
                  onPress={(e) => {
                    e.stopPropagation();
                    onOpenMenu(item);
                  }}
                  style={styles.heroGlassIconBtn}
                  accessibilityLabel="ตัวเลือกเพิ่มเติม"
                >
                  <MaterialCommunityIcons
                    name="dots-horizontal"
                    size={16 * scale}
                    color="#FFFFFF"
                  />
                </Pressable>
              </View>
            </View>

            {/* Bottom Overlay Headline & Source */}
            <View style={styles.heroBottomWrap}>
              <Text
                numberOfLines={3}
                style={[
                  styles.heroHeadline,
                  {
                    fontSize: 18.5 * scale,
                    lineHeight: 26 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {item.title}
              </Text>

              <View style={styles.heroSourceRow}>
                <SourceBadgeAvatar
                  link={item.link}
                  author={item.author}
                  fallbackLabel={catInfo.label}
                  size={17}
                  scale={scale}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.heroSourceText, { fontSize: 12 * scale }]}
                >
                  {sourceInfo.sourceName}
                </Text>
                <Text style={styles.heroMetaDot}>•</Text>
                <Text style={[styles.heroTimeText, { fontSize: 11.5 * scale }]}>
                  {item.publishedMillis ? formatRelative(item.publishedMillis) : 'ล่าสุด'}
                </Text>
                <View style={styles.heroReadNowPill}>
                  <Text style={[styles.heroReadNowText, { fontSize: 10 * scale }]}>
                    {isEn ? 'Read →' : 'อ่านข่าว →'}
                  </Text>
                </View>
              </View>
            </View>
          </LinearGradient>
        </Pressable>
      );
    },
    [
      imageUrlMap,
      categoryInfoMap,
      bookmarks,
      isArticleRead,
      allArticlesWithImages,
      colors.surfaceVariant,
      colors.border,
      scale,
      isEn,
      slideArticles.length,
      onPressArticle,
      onPlayVideo,
      onImageError,
      toggleBookmark,
      onOpenMenu,
    ],
  );

  return (
    <View style={styles.sliderContainer}>
      <FlatList
        ref={sliderRef}
        data={slideArticles}
        horizontal
        pagingEnabled
        nestedScrollEnabled
        directionalLockEnabled
        bounces={false}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD_WIDTH}
        snapToAlignment="start"
        decelerationRate="fast"
        disableIntervalMomentum={true}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollBeginDrag={() => {
          isInteractingRef.current = true;
          if (interactionTimerRef.current) {
            clearTimeout(interactionTimerRef.current);
          }
        }}
        onScrollEndDrag={scheduleResumeAutoSlide}
        onMomentumScrollEnd={handleScrollEnd}
        keyExtractor={(item) => `slide-hero-${item.id}`}
        getItemLayout={(_, index) => ({
          length: CARD_WIDTH,
          offset: CARD_WIDTH * index,
          index,
        })}
        renderItem={renderSlide}
      />

      {/* Interactive Progress Indicators */}
      {slideArticles.length > 1 && (
        <View style={styles.indicatorsRow}>
          {slideArticles.map((_, idx) => (
            <AnimatedIndicatorDot
              key={`dot-indicator-${idx}`}
              isActive={idx === activeSlide}
              onPress={() => {
                isInteractingRef.current = true;
                sliderRef.current?.scrollToIndex({ index: idx, animated: true });
                setActiveSlide(idx);
                scheduleResumeAutoSlide();
              }}
              activeColor={colors.primary}
              inactiveColor={withAlpha(colors.text, 0.18)}
            />
          ))}
        </View>
      )}
    </View>
  );
});

export const HeroShowcase = memo(function HeroShowcase({
  heroArticles,
  highlightArticles,
  onPressArticle,
  onPlayVideo,
}: Props) {
  const {
    colors,
    scale,
    resolvedLanguage,
    feedGroups,
    toggleBookmark,
    bookmarks,
    isArticleRead,
  } = useNews();
  const [imageErrors, setImageErrors] = useState<Record<string, number>>({});
  const [menuArticle, setMenuArticle] = useState<NewsArticle | null>(null);
  const isEn = resolvedLanguage === 'en';

  const handleShare = async (article: NewsArticle) => {
    try {
      await Share.share({
        title: article.title,
        message: `${article.title}\n${article.link}`,
        url: article.link,
      });
    } catch {}
    setMenuArticle(null);
  };

  const getArticleCategoryInfo = (article: NewsArticle) => {
    if (article.author) {
      const authorLower = article.author.toLowerCase();
      const matched = feedGroups.find((g) =>
        g.sources.some(
          (s) =>
            authorLower.includes(s.label.toLowerCase()) ||
            s.label.toLowerCase().includes(authorLower) ||
            (s.key && authorLower.includes(s.key.toLowerCase())),
        ),
      );
      if (matched) {
        const visual = getCategoryVisual(matched.key, matched.label, matched.color, resolvedLanguage);
        return {
          key: matched.key,
          label: visual.shortLabel,
          color: matched.color || visual.color,
          icon: visual.icon,
        };
      }
    }

    if (article.link) {
      try {
        const articleHost = new URL(article.link).hostname.toLowerCase().replace(/^www\./, '');
        const matched = feedGroups.find((g) =>
          g.sources.some((s) => {
            if (!s.homepage && !s.url) return false;
            try {
              const srcHost = new URL(s.homepage || s.url).hostname.toLowerCase().replace(/^www\./, '');
              return articleHost.includes(srcHost) || srcHost.includes(articleHost);
            } catch {
              return false;
            }
          }),
        );
        if (matched) {
          const visual = getCategoryVisual(matched.key, matched.label, matched.color, resolvedLanguage);
          return {
            key: matched.key,
            label: visual.shortLabel,
            color: matched.color || visual.color,
            icon: visual.icon,
          };
        }
      } catch {}
    }

    const textToScan = `${article.title} ${article.description || ''}`.toLowerCase();
    const groupKeys = new Set(feedGroups.map((g) => g.key));

    let detectedKey: string | null = null;
    if (groupKeys.has('politics') && /การเมือง|รัฐบาล|ครม|นายก|สภา|พรรค/i.test(textToScan)) {
      detectedKey = 'politics';
    } else if (groupKeys.has('economy-business') && /เศรษฐกิจ|ตลาดหุ้น|การเงิน|หุ้น|เงินเฟ้อ|พาณิชย์/i.test(textToScan)) {
      detectedKey = 'economy-business';
    } else if (groupKeys.has('mobile') && /มือถือ|phone|oneui|samsung|apple|iphone|ipad|android|xiaomi|oppo|vivo/i.test(textToScan)) {
      detectedKey = 'mobile';
    } else if (groupKeys.has('tech-business') && /เทคโนโลยี|ไอที|สตาร์ทอัป|tech|digital/i.test(textToScan)) {
      detectedKey = 'tech-business';
    }

    const fallbackGroup = feedGroups[0] || {
      key: 'hot',
      label: 'ข่าวทั่วไป',
      color: '#ed6031',
    };
    const finalGroup = (detectedKey && feedGroups.find((g) => g.key === detectedKey)) || fallbackGroup;
    const visual = getCategoryVisual(finalGroup.key, finalGroup.label, finalGroup.color, resolvedLanguage);

    return {
      key: finalGroup.key,
      label: visual.shortLabel,
      color: finalGroup.color || visual.color,
      icon: visual.icon,
    };
  };

  const handleImageError = useCallback((articleId: string) => {
    setImageErrors((prev) => ({
      ...prev,
      [articleId]: (prev[articleId] || 0) + 1,
    }));
  }, []);

  // Precompute categoryInfo & imageUrl once for all hero/highlight articles
  const { categoryInfoMap, imageUrlMap, allArticlesWithImages } = useMemo(() => {
    const catMap = new Map<string, CategoryInfo>();
    const imgMap = new Map<string, string>();
    const combined = [...heroArticles, ...highlightArticles];
    const enriched = combined.map((a) => {
      const catInfo = getArticleCategoryInfo(a);
      catMap.set(a.id, catInfo);
      const errorCount = imageErrors[a.id] || 0;
      const direct = errorCount === 0 ? sanitizeImageUrl(a.imageUrl) : null;
      const imgUri = direct || getDiverseArticleImage(a, catInfo.key, errorCount);
      imgMap.set(a.id, imgUri);
      return {
        ...a,
        imageUrl: a.imageUrl || imgUri,
      };
    });
    return { categoryInfoMap: catMap, imageUrlMap: imgMap, allArticlesWithImages: enriched };
  }, [heroArticles, highlightArticles, imageErrors, feedGroups, resolvedLanguage]);

  const getImageUrl = (article: NewsArticle) => imageUrlMap.get(article.id) || '';

  // 1. Auto-sliding articles list (Up to 5 hero articles)
  const slideArticles = useMemo(() => {
    if (heroArticles.length > 1) return heroArticles.slice(0, 5);
    if (heroArticles.length === 1 && highlightArticles.length > 0) {
      return [heroArticles[0], ...highlightArticles.slice(0, 4)];
    }
    return heroArticles;
  }, [heroArticles, highlightArticles]);

  // 2. Full-Bleed Visual Story Trending Shelf
  const slideIds = useMemo(() => new Set(slideArticles.map((s) => s.id)), [slideArticles]);
  const horizontalArticles = useMemo(() => {
    const remaining = highlightArticles.filter((a) => !slideIds.has(a.id));
    if (remaining.length >= 2) return remaining.slice(0, 8);
    if (remaining.length > 0) {
      const remainingIdSet = new Set(remaining.map((r) => r.id));
      const fillers = highlightArticles.filter((h) => !remainingIdSet.has(h.id));
      return [...remaining, ...fillers].slice(0, 8);
    }
    return highlightArticles.slice(0, 8);
  }, [highlightArticles, slideIds]);

  // 3. Remaining Highlights rendered as a Visual Photo Grid
  const usedIds = useMemo(
    () => new Set([...slideArticles.map((s) => s.id), ...horizontalArticles.map((g) => g.id)]),
    [slideArticles, horizontalArticles],
  );
  const remainingHighlights = useMemo(() => {
    return highlightArticles.filter((a) => !usedIds.has(a.id)).slice(0, 4);
  }, [highlightArticles, usedIds]);

  const renderTrendingItem = useCallback(
    ({ item: article, index: idx }: { item: NewsArticle; index: number }) => {
      const imgUri = imageUrlMap.get(article.id) || '';
      const catInfo = categoryInfoMap.get(article.id) || getArticleCategoryInfo(article);
      const sourceInfo = getSourceDisplayInfo(article.link, article.author, catInfo.label);
      const isBookmarked = Boolean(bookmarks[article.id]);
      const isRead = isArticleRead(article.id);
      const hasVideo = Boolean(article.videoUrl);

      return (
        <Pressable
          onPress={() =>
            onPressArticle(
              { ...article, imageUrl: article.imageUrl || imgUri },
              allArticlesWithImages,
              'trending',
              'กำลังมาแรง',
            )
          }
          style={({ pressed }) => [
            styles.storyCard,
            {
              width: STORY_CARD_WIDTH,
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.border,
              opacity: pressed ? 0.93 : isRead ? 0.78 : 1,
            },
          ]}
        >
          <Image
            source={{ uri: imgUri }}
            style={styles.storyCoverImage}
            resizeMode="cover"
            fadeDuration={0}
            onError={() => handleImageError(article.id)}
          />

          <LinearGradient
            colors={[
              'rgba(8, 12, 22, 0.26)',
              'rgba(8, 12, 22, 0)',
              'rgba(8, 12, 22, 0.52)',
              'rgba(8, 12, 22, 0.95)',
            ]}
            locations={[0, 0.28, 0.58, 1]}
            style={styles.storyOverlayGradient}
          >
            {/* Top Row: Combined Rank + Category Pill & Bookmark */}
            <View style={styles.storyTopRow}>
              <View style={styles.storyRankCatPill}>
                <View
                  style={[
                    styles.storyRankChip,
                    { backgroundColor: idx < 3 ? '#EF4444' : withAlpha(catInfo.color, 0.95) },
                  ]}
                >
                  <Text style={[styles.storyRankText, { fontSize: 10 * scale }]}>
                    #{idx + 1}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  style={[styles.storyCatText, { fontSize: 10 * scale }]}
                >
                  {catInfo.label}
                </Text>
              </View>

              <Pressable
                hitSlop={6}
                onPress={(e) => {
                  e.stopPropagation();
                  toggleBookmark(article);
                }}
                style={styles.storyBookmarkBtn}
                accessibilityLabel={isBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
              >
                <MaterialCommunityIcons
                  name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                  size={15 * scale}
                  color={isBookmarked ? '#FDE047' : '#FFFFFF'}
                />
              </Pressable>
            </View>

            {/* Bottom Content Overlay */}
            <View style={styles.storyBottomWrap}>
              {(hasVideo || isRead) && (
                <View style={styles.storyBadgesRow}>
                  {hasVideo && (
                    <Pressable
                      hitSlop={6}
                      disabled={!onPlayVideo}
                      onPress={(e) => {
                        e.stopPropagation();
                        onPlayVideo?.(article, catInfo.key, catInfo.label, catInfo.color);
                      }}
                      style={styles.videoBadgePill}
                    >
                      <MaterialCommunityIcons name="play" size={10.5 * scale} color="#FFFFFF" />
                      <Text style={[styles.videoBadgeText, { fontSize: 9.5 * scale }]}>
                        {isEn ? 'Watch' : 'เล่นวิดีโอ'}
                      </Text>
                    </Pressable>
                  )}
                  {isRead && (
                    <View style={styles.readOverlayPill}>
                      <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
                      <Text style={[styles.readOverlayText, { fontSize: 9.5 * scale }]}>
                        {isEn ? 'Read' : 'อ่านแล้ว'}
                      </Text>
                    </View>
                  )}
                </View>
              )}

              <Text
                numberOfLines={2}
                style={[
                  styles.storyTitle,
                  {
                    fontSize: 14 * scale,
                    lineHeight: 20 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {article.title}
              </Text>

              <View style={styles.storyMetaRow}>
                <SourceBadgeAvatar
                  link={article.link}
                  author={article.author}
                  fallbackLabel={catInfo.label}
                  size={14}
                  scale={scale}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.storySourceText, { fontSize: 10.5 * scale }]}
                >
                  {sourceInfo.sourceName}
                </Text>
                <Text style={styles.storyMetaDot}>•</Text>
                <Text
                  numberOfLines={1}
                  style={[styles.storyTimeText, { fontSize: 10 * scale }]}
                >
                  {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
                </Text>
              </View>
            </View>
          </LinearGradient>
        </Pressable>
      );
    },
    [
      imageUrlMap,
      categoryInfoMap,
      bookmarks,
      isArticleRead,
      allArticlesWithImages,
      colors.border,
      colors.surfaceVariant,
      scale,
      isEn,
      onPressArticle,
      onPlayVideo,
      handleImageError,
      toggleBookmark,
    ],
  );

  if (heroArticles.length === 0 && highlightArticles.length === 0) return null;

  const hasOddHighlights = remainingHighlights.length % 2 === 1;
  const leadHighlight = hasOddHighlights ? remainingHighlights[0] : null;
  const gridHighlights = hasOddHighlights ? remainingHighlights.slice(1) : remainingHighlights;

  return (
    <View style={styles.container}>
      {/* ================= 1. MAGAZINE FULL-BLEED HERO CAROUSEL ================= */}
      {slideArticles.length > 0 && (
        <HeroCarousel
          slideArticles={slideArticles}
          allArticlesWithImages={allArticlesWithImages}
          categoryInfoMap={categoryInfoMap}
          imageUrlMap={imageUrlMap}
          bookmarks={bookmarks}
          isArticleRead={isArticleRead}
          toggleBookmark={toggleBookmark}
          onOpenMenu={setMenuArticle}
          onPressArticle={onPressArticle}
          onPlayVideo={onPlayVideo}
          onImageError={handleImageError}
          colors={colors}
          scale={scale}
          isEn={isEn}
        />
      )}

      {/* ================= 2. FULL-BLEED VISUAL STORY TRENDING SHELF ================= */}
      {horizontalArticles.length > 0 && (
        <View style={styles.horizontalSlideContainer}>
          <View style={styles.shelfHeaderRow}>
            <View style={styles.shelfTitleWrap}>
              <View style={[styles.shelfIconBox, { backgroundColor: withAlpha('#F97316', 0.14) }]}>
                <MaterialCommunityIcons name="fire" size={15 * scale} color="#F97316" />
              </View>
              <Text
                style={[
                  styles.shelfTitleText,
                  { color: colors.text, fontSize: 15 * scale, fontFamily: typography.fontFamily },
                ]}
              >
                {isEn ? 'Trending Stories' : 'กำลังมาแรง'}
              </Text>
            </View>
            <Text style={[styles.shelfSwipeHint, { color: colors.muted, fontSize: 11 * scale }]}>
              {isEn ? 'Swipe →' : 'เลื่อนดู →'}
            </Text>
          </View>

          <FlatList
            data={horizontalArticles}
            horizontal
            nestedScrollEnabled
            directionalLockEnabled
            bounces={false}
            overScrollMode="never"
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={STORY_CARD_WIDTH + STORY_CARD_GAP}
            snapToAlignment="start"
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            windowSize={3}
            removeClippedSubviews={Platform.OS === 'android'}
            style={styles.horizontalSlideScroll}
            contentContainerStyle={styles.horizontalSlideContent}
            keyExtractor={(article, idx) => `horiz-slide-${article.id}-${idx}`}
            getItemLayout={(_, index) => ({
              length: STORY_CARD_WIDTH + STORY_CARD_GAP,
              offset: (STORY_CARD_WIDTH + STORY_CARD_GAP) * index,
              index,
            })}
            renderItem={renderTrendingItem}
          />
        </View>
      )}

      {/* ================= 3. PHOTO-FORWARD HIGHLIGHTS MOSAIC (ประเด็นร้อนน่าสนใจ) ================= */}
      {remainingHighlights.length > 0 && (
        <View style={styles.highlightsContainer}>
          <View style={styles.shelfHeaderRow}>
            <View style={styles.shelfTitleWrap}>
              <View
                style={[
                  styles.shelfIconBox,
                  { backgroundColor: withAlpha(colors.primary, 0.14) },
                ]}
              >
                <MaterialCommunityIcons
                  name="trending-up"
                  size={15 * scale}
                  color={colors.primary}
                />
              </View>
              <Text
                style={[
                  styles.shelfTitleText,
                  { color: colors.text, fontSize: 15 * scale, fontFamily: typography.fontFamily },
                ]}
              >
                {isEn ? 'Must-Read Visuals' : 'ประเด็นร้อนน่าสนใจ'}
              </Text>
            </View>
          </View>

          {/* Optional full-width feature banner if odd number of highlights */}
          {leadHighlight && (() => {
            const imgUri = getImageUrl(leadHighlight);
            const catInfo = categoryInfoMap.get(leadHighlight.id) || getArticleCategoryInfo(leadHighlight);
            const sourceInfo = getSourceDisplayInfo(leadHighlight.link, leadHighlight.author, catInfo.label);
            const isBookmarked = Boolean(bookmarks[leadHighlight.id]);
            const isRead = isArticleRead(leadHighlight.id);
            const hasVideo = Boolean(leadHighlight.videoUrl);

            return (
              <Pressable
                onPress={() =>
                  onPressArticle(
                    { ...leadHighlight, imageUrl: leadHighlight.imageUrl || imgUri },
                    allArticlesWithImages,
                    'trending',
                    'ประเด็นร้อนน่าสนใจ',
                  )
                }
                style={({ pressed }) => [
                  styles.leadHighlightCard,
                  {
                    backgroundColor: colors.surfaceVariant,
                    borderColor: colors.border,
                    opacity: pressed ? 0.93 : isRead ? 0.78 : 1,
                  },
                ]}
              >
                <Image
                  source={{ uri: imgUri }}
                  style={styles.storyCoverImage}
                  resizeMode="cover"
                  fadeDuration={0}
                  onError={() => handleImageError(leadHighlight.id)}
                />
                <LinearGradient
                  colors={['rgba(8,12,22,0.2)', 'rgba(8,12,22,0)', 'rgba(8,12,22,0.88)']}
                  locations={[0, 0.35, 1]}
                  style={styles.leadHighlightOverlay}
                >
                  <View style={styles.storyTopRow}>
                    <View style={styles.storyRankCatPill}>
                      <View style={[styles.storyRankChip, { backgroundColor: catInfo.color }]}>
                        <Text style={[styles.storyRankText, { fontSize: 10 * scale }]}>01</Text>
                      </View>
                      <Text numberOfLines={1} style={[styles.storyCatText, { fontSize: 10 * scale }]}>
                        {catInfo.label}
                      </Text>
                    </View>
                    <Pressable
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation();
                        toggleBookmark(leadHighlight);
                      }}
                      style={styles.storyBookmarkBtn}
                    >
                      <MaterialCommunityIcons
                        name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={15 * scale}
                        color={isBookmarked ? '#FDE047' : '#FFFFFF'}
                      />
                    </Pressable>
                  </View>

                  <View>
                    {(hasVideo || isRead) && (
                      <View style={[styles.storyBadgesRow, { marginBottom: 5 }]}>
                        {hasVideo && (
                          <Pressable
                            hitSlop={6}
                            disabled={!onPlayVideo}
                            onPress={(e) => {
                              e.stopPropagation();
                              onPlayVideo?.(leadHighlight, catInfo.key, catInfo.label, catInfo.color);
                            }}
                            style={styles.videoBadgePill}
                          >
                            <MaterialCommunityIcons name="play" size={10.5 * scale} color="#FFFFFF" />
                            <Text style={[styles.videoBadgeText, { fontSize: 9.5 * scale }]}>
                              {isEn ? 'Watch' : 'เล่นวิดีโอ'}
                            </Text>
                          </Pressable>
                        )}
                        {isRead && (
                          <View style={styles.readOverlayPill}>
                            <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
                            <Text style={[styles.readOverlayText, { fontSize: 9.5 * scale }]}>
                              {isEn ? 'Read' : 'อ่านแล้ว'}
                            </Text>
                          </View>
                        )}
                      </View>
                    )}

                    <Text
                      numberOfLines={2}
                      style={[
                        styles.leadHighlightTitle,
                        {
                          fontSize: 15.5 * scale,
                          lineHeight: 22 * scale,
                          fontFamily: typography.fontFamily,
                        },
                      ]}
                    >
                      {leadHighlight.title}
                    </Text>
                    <View style={styles.storyMetaRow}>
                      <SourceBadgeAvatar
                        link={leadHighlight.link}
                        author={leadHighlight.author}
                        fallbackLabel={catInfo.label}
                        size={14}
                        scale={scale}
                      />
                      <Text numberOfLines={1} style={[styles.storySourceText, { fontSize: 11 * scale }]}>
                        {sourceInfo.sourceName}
                      </Text>
                      <Text style={styles.storyMetaDot}>•</Text>
                      <Text style={[styles.storyTimeText, { fontSize: 10.5 * scale }]}>
                        {leadHighlight.publishedMillis ? formatRelative(leadHighlight.publishedMillis) : 'ล่าสุด'}
                      </Text>
                    </View>
                  </View>
                </LinearGradient>
              </Pressable>
            );
          })()}

          {/* 2-Column Visual Photo Cards Grid */}
          {gridHighlights.length > 0 && (
            <View style={styles.highlightsPhotoGrid}>
              {gridHighlights.map((article, idx) => {
                const rankNumber = idx + (leadHighlight ? 2 : 1);
                const imgUri = getImageUrl(article);
                const catInfo = categoryInfoMap.get(article.id) || getArticleCategoryInfo(article);
                const sourceInfo = getSourceDisplayInfo(article.link, article.author, catInfo.label);
                const isBookmarked = Boolean(bookmarks[article.id]);
                const isRead = isArticleRead(article.id);
                const hasVideo = Boolean(article.videoUrl);

                return (
                  <Pressable
                    key={`hl-${article.id}-${idx}`}
                    onPress={() =>
                      onPressArticle(
                        { ...article, imageUrl: article.imageUrl || imgUri },
                        allArticlesWithImages,
                        'trending',
                        'ประเด็นร้อนน่าสนใจ',
                      )
                    }
                    style={({ pressed }) => [
                      styles.highlightPhotoCard,
                      {
                        width: HIGHLIGHT_CARD_WIDTH,
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                        opacity: pressed ? 0.91 : isRead ? 0.76 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.highlightPhotoMedia,
                        { backgroundColor: colors.surfaceVariant },
                      ]}
                    >
                      <Image
                        source={{ uri: imgUri }}
                        style={styles.highlightThumb}
                        resizeMode="cover"
                        fadeDuration={0}
                        onError={() => handleImageError(article.id)}
                      />
                      <LinearGradient
                        colors={['rgba(8,12,22,0.28)', 'transparent', 'rgba(8,12,22,0.62)']}
                        locations={[0, 0.42, 1]}
                        style={StyleSheet.absoluteFill}
                      />

                      {/* Top-Left Rank Pill */}
                      <View style={styles.highlightRankPill}>
                        <Text style={[styles.highlightRankText, { fontSize: 10 * scale }]}>
                          {String(rankNumber).padStart(2, '0')}
                        </Text>
                      </View>

                      {/* Top-Right Quick Bookmark */}
                      <Pressable
                        hitSlop={6}
                        onPress={(e) => {
                          e.stopPropagation();
                          toggleBookmark(article);
                        }}
                        style={styles.highlightCornerBookmark}
                        accessibilityLabel={isBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
                      >
                        <MaterialCommunityIcons
                          name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                          size={14 * scale}
                          color={isBookmarked ? '#FDE047' : '#FFFFFF'}
                        />
                      </Pressable>

                      {/* Bottom-Left Category Tag */}
                      <View
                        style={[
                          styles.highlightCatPill,
                          { backgroundColor: withAlpha(catInfo.color, 0.92) },
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[styles.highlightCatText, { fontSize: 9.5 * scale }]}
                        >
                          {catInfo.label}
                        </Text>
                      </View>

                      {/* Bottom-Right Video or Read Pill */}
                      {hasVideo ? (
                        <Pressable
                          hitSlop={6}
                          disabled={!onPlayVideo}
                          onPress={(e) => {
                            e.stopPropagation();
                            onPlayVideo?.(article, catInfo.key, catInfo.label, catInfo.color);
                          }}
                          style={styles.highlightVideoBadge}
                        >
                          <MaterialCommunityIcons name="play" size={10 * scale} color="#FFFFFF" />
                          <Text style={[styles.videoBadgeText, { fontSize: 9 * scale }]}>
                            {isEn ? 'Video' : 'วิดีโอ'}
                          </Text>
                        </Pressable>
                      ) : isRead ? (
                        <View style={styles.highlightReadBadge}>
                          <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.highlightCardBody}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.highlightTitle,
                          {
                            color: isRead ? colors.muted : colors.text,
                            fontSize: 12.8 * scale,
                            lineHeight: 18.5 * scale,
                            fontWeight: isRead ? '600' : '700',
                            fontFamily: typography.fontFamily,
                          },
                        ]}
                      >
                        {article.title}
                      </Text>

                      <View style={styles.highlightMetaRow}>
                        <SourceBadgeAvatar
                          link={article.link}
                          author={article.author}
                          fallbackLabel={catInfo.label}
                          size={13}
                          scale={scale}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.highlightAuthor,
                            { color: colors.muted, fontSize: 10 * scale },
                          ]}
                        >
                          {sourceInfo.sourceName}
                        </Text>
                        <Text style={[styles.highlightDot, { color: colors.muted }]}>•</Text>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.highlightTime,
                            { color: colors.muted, fontSize: 10 * scale },
                          ]}
                        >
                          {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* ================= 4. OPTIONS MODAL (ACTION SHEET) ================= */}
      <Modal
        visible={Boolean(menuArticle)}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuArticle(null)}
      >
        <Pressable style={styles.modalOverlay} onPress={() => setMenuArticle(null)}>
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {menuArticle && (
              <>
                <Text
                  numberOfLines={2}
                  style={[styles.modalTitle, { color: colors.text, fontSize: 14 * scale }]}
                >
                  {menuArticle.title}
                </Text>

                <View style={styles.modalActions}>
                  <Pressable
                    style={styles.modalActionItem}
                    onPress={() => {
                      toggleBookmark(menuArticle);
                      setMenuArticle(null);
                    }}
                  >
                    <MaterialCommunityIcons
                      name={bookmarks[menuArticle.id] ? 'bookmark-check' : 'bookmark-outline'}
                      size={20 * scale}
                      color={bookmarks[menuArticle.id] ? colors.primary : colors.text}
                      style={{ marginRight: 12 }}
                    />
                    <Text style={[styles.modalActionText, { color: colors.text, fontSize: 14 * scale }]}>
                      {bookmarks[menuArticle.id] ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
                    </Text>
                  </Pressable>

                  <Pressable
                    style={styles.modalActionItem}
                    onPress={() => void handleShare(menuArticle)}
                  >
                    <MaterialCommunityIcons
                      name="share-variant-outline"
                      size={20 * scale}
                      color={colors.text}
                      style={{ marginRight: 12 }}
                    />
                    <Text style={[styles.modalActionText, { color: colors.text, fontSize: 14 * scale }]}>
                      แชร์ข่าว
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[styles.modalCloseBtn, { borderTopColor: colors.border }]}
                    onPress={() => setMenuArticle(null)}
                  >
                    <Text style={[styles.modalCloseText, { color: colors.muted, fontSize: 13.5 * scale }]}>
                      ปิด
                    </Text>
                  </Pressable>
                </View>
              </>
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  sliderContainer: {
    marginBottom: 6,
  },
  // Full-Bleed Magazine Hero Card (Taller Photo-First)
  heroMagazineCard: {
    height: 286,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  heroCoverImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    top: 0,
    left: 0,
  },
  heroOverlayGradient: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 15,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  heroCatBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9.5,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  heroCatBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  featuredTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    paddingHorizontal: 8.5,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  featuredTagText: {
    color: '#FDE047',
    fontWeight: '800',
  },
  heroQuickActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  slideCounterPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  slideCounterText: {
    color: '#F8FAFC',
    fontWeight: '800',
  },
  heroGlassIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  heroBottomWrap: {
    paddingTop: 12,
    gap: 8,
  },
  heroSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroSourceText: {
    color: '#F1F5F9',
    fontWeight: '700',
    maxWidth: 150,
  },
  heroMetaDot: {
    color: 'rgba(241, 245, 249, 0.65)',
    marginHorizontal: 5,
  },
  heroTimeText: {
    color: 'rgba(241, 245, 249, 0.84)',
    fontWeight: '600',
  },
  heroReadNowPill: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  heroReadNowText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  heroHeadline: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },

  // Indicators Row
  indicatorsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    marginBottom: 14,
  },
  dashIndicator: {
    height: 5.5,
    borderRadius: 3,
  },

  // Shared Shelf Header
  shelfHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  shelfTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  shelfIconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfTitleText: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  shelfSwipeHint: {
    fontWeight: '600',
  },

  // Full-Bleed Portrait Photo Story Trending Shelf
  horizontalSlideContainer: {
    marginBottom: 18,
  },
  horizontalSlideScroll: {
    marginHorizontal: -16,
  },
  horizontalSlideContent: {
    paddingHorizontal: 16,
    gap: STORY_CARD_GAP,
  },
  storyCard: {
    height: 248,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 4,
  },
  storyCoverImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  storyOverlayGradient: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 11,
  },
  storyTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  storyRankCatPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.68)',
    borderRadius: 999,
    paddingRight: 8,
    paddingLeft: 3,
    paddingVertical: 3,
    gap: 5,
    maxWidth: '78%',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  storyRankChip: {
    borderRadius: 999,
    paddingHorizontal: 6.5,
    paddingVertical: 1.5,
  },
  storyRankText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  storyCatText: {
    color: '#F8FAFC',
    fontWeight: '700',
    flexShrink: 1,
  },
  storyBookmarkBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyBottomWrap: {
    gap: 6,
  },
  storyTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.2,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  storyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storySourceText: {
    color: 'rgba(241, 245, 249, 0.92)',
    fontWeight: '700',
    flexShrink: 1,
  },
  storyMetaDot: {
    color: 'rgba(241, 245, 249, 0.6)',
    marginHorizontal: 4,
  },
  storyTimeText: {
    color: 'rgba(226, 232, 240, 0.8)',
    fontWeight: '500',
  },

  // Photo-Forward Highlights Mosaic
  highlightsContainer: {
    marginTop: 2,
    marginBottom: 8,
  },
  leadHighlightCard: {
    height: 196,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
    position: 'relative',
  },
  leadHighlightOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 12,
  },
  leadHighlightTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.25,
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  highlightsPhotoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: HIGHLIGHT_GRID_GAP,
  },
  highlightPhotoCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 5,
    elevation: 2,
  },
  highlightPhotoMedia: {
    width: '100%',
    height: 138,
    position: 'relative',
    overflow: 'hidden',
  },
  highlightThumb: {
    width: '100%',
    height: '100%',
  },
  highlightRankPill: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 7,
  },
  highlightRankText: {
    color: '#FFFFFF',
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  highlightCornerBookmark: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightCatPill: {
    position: 'absolute',
    bottom: 7,
    left: 8,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    maxWidth: 118,
  },
  highlightCatText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  highlightCardBody: {
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 10,
    justifyContent: 'space-between',
    minHeight: 74,
  },
  highlightTitle: {
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 7,
  },
  highlightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  highlightAuthor: {
    fontWeight: '600',
    flexShrink: 1,
  },
  highlightDot: {
    marginHorizontal: 3.5,
  },
  highlightTime: {
    fontWeight: '500',
    flexShrink: 0,
  },

  storyBadgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  videoBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    paddingHorizontal: 7.5,
    paddingVertical: 3,
    borderRadius: 999,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  readOverlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  readOverlayText: {
    color: '#E2E8F0',
    fontWeight: '700',
  },
  highlightVideoBadge: {
    position: 'absolute',
    bottom: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    paddingHorizontal: 6.5,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  highlightReadBadge: {
    position: 'absolute',
    bottom: 7,
    right: 7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    borderTopWidth: 1,
  },
  modalTitle: {
    fontWeight: '700',
    marginBottom: 16,
    lineHeight: 20,
  },
  modalActions: {
    gap: 6,
  },
  modalActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
  },
  modalActionText: {
    fontWeight: '600',
  },
  modalCloseBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modalCloseText: {
    fontWeight: '700',
  },
});
