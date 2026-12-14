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
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import { formatRelative, sanitizeImageUrl } from '../../utils/content';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = SCREEN_WIDTH - 32;
const HORIZONTAL_CARD_WIDTH = Math.min(198, Math.max(162, Math.round(SCREEN_WIDTH * 0.45)));

function cleanAuthorDisplayName(rawAuthor?: string): string {
  if (!rawAuthor) return '';
  const name = rawAuthor.split('·')[0]?.trim() || '';
  if (name.includes('@')) {
    const lower = name.toLowerCase();
    if (lower.includes('dailynews')) return 'Dailynews';
    if (lower.includes('thairath')) return 'ไทยรัฐ';
    if (lower.includes('matichon')) return 'มติชน';
    if (lower.includes('thaipbs')) return 'Thai PBS';
    if (lower.includes('blognone')) return 'Blognone';
    if (lower.includes('droidsans')) return 'DroidSans';
    if (lower.includes('brandinside')) return 'Brand Inside';
    if (lower.includes('marketingoops')) return 'MarketingOops';
    const domainPart = name.split('@')[1];
    if (domainPart) {
      const mainName = domainPart.split('.')[0];
      return mainName.charAt(0).toUpperCase() + mainName.slice(1);
    }
  }
  return name;
}

function SourceAvatar({
  author,
  size = 20,
  scale = 1,
}: {
  author?: string;
  size?: number;
  scale?: number;
}) {
  const cleanName = cleanAuthorDisplayName(author) || 'News';
  const initial = cleanName.charAt(0).toUpperCase();

  const colorsList = ['#DC2626', '#2563EB', '#059669', '#D97706', '#7C3AED', '#DB2777', '#0891B2'];
  let hash = 0;
  for (let i = 0; i < cleanName.length; i++) {
    hash = (hash << 5) - hash + cleanName.charCodeAt(i);
  }
  const color = colorsList[Math.abs(hash) % colorsList.length];
  const actualSize = size * scale;

  return (
    <View
      style={{
        width: actualSize,
        height: actualSize,
        borderRadius: actualSize / 2,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 6,
      }}
    >
      <Text style={{ color: '#FFFFFF', fontSize: actualSize * 0.56, fontWeight: '800' }}>
        {initial}
      </Text>
    </View>
  );
}

interface Props {
  heroArticles: NewsArticle[];
  highlightArticles: NewsArticle[];
  onPressArticle: (
    article: NewsArticle,
    customArticles?: NewsArticle[],
    categoryKey?: string,
    categoryLabel?: string,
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
  toggleBookmark,
  onOpenMenu,
  onPressArticle,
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
  toggleBookmark: (article: NewsArticle) => void;
  onOpenMenu: (article: NewsArticle) => void;
  onPressArticle: Props['onPressArticle'];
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
      const authorLabel = cleanAuthorDisplayName(item.author);
      const catInfo = categoryInfoMap.get(item.id)!;
      const isBookmarked = Boolean(bookmarks[item.id]);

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
              opacity: pressed ? 0.94 : 1,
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

          <LinearGradient
            colors={[
              'rgba(8, 12, 22, 0.16)',
              'rgba(8, 12, 22, 0.42)',
              'rgba(8, 12, 22, 0.96)',
            ]}
            locations={[0, 0.45, 1]}
            style={styles.heroOverlayGradient}
          >
            {/* Top Overlay Badges & Quick Actions */}
            <View style={styles.heroTopRow}>
              <View style={styles.heroBadgesRow}>
                <View
                  style={[
                    styles.heroCatBadge,
                    { backgroundColor: catInfo.color },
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

                {index === 0 && (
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
                  onPress={() => toggleBookmark(item)}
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
                  onPress={() => onOpenMenu(item)}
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
              <View style={styles.heroSourceRow}>
                <SourceAvatar author={item.author} size={18} scale={scale} />
                <Text
                  numberOfLines={1}
                  style={[styles.heroSourceText, { fontSize: 12 * scale }]}
                >
                  {authorLabel || catInfo.label}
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

              <Text
                numberOfLines={3}
                style={[
                  styles.heroHeadline,
                  { fontSize: 18 * scale, lineHeight: 26 * scale },
                ]}
              >
                {item.title}
              </Text>
            </View>
          </LinearGradient>
        </Pressable>
      );
    },
    [
      imageUrlMap,
      categoryInfoMap,
      bookmarks,
      allArticlesWithImages,
      colors.surfaceVariant,
      colors.border,
      scale,
      isEn,
      slideArticles.length,
      onPressArticle,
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
}: Props) {
  const { colors, scale, resolvedLanguage, feedGroups, toggleBookmark, bookmarks } = useNews();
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

  // 2. Horizontal Ranked Trending Shelf (เลื่อนซ้ายขวาได้)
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

  // 3. Remaining Numbered Highlights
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
      const authorLabel = cleanAuthorDisplayName(article.author);
      const catInfo = categoryInfoMap.get(article.id) || getArticleCategoryInfo(article);
      const isBookmarked = Boolean(bookmarks[article.id]);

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
            styles.horizontalSlideCard,
            {
              width: HORIZONTAL_CARD_WIDTH,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.92 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.horizontalSlideImageWrap,
              { backgroundColor: colors.surfaceVariant },
            ]}
          >
            <Image
              source={{ uri: imgUri }}
              style={styles.horizontalSlideImage}
              resizeMode="cover"
              fadeDuration={0}
              onError={() => handleImageError(article.id)}
            />
            <LinearGradient
              colors={['rgba(0,0,0,0.35)', 'transparent', 'rgba(0,0,0,0.45)']}
              style={StyleSheet.absoluteFill}
            />

            {/* Top-Left Rank Number */}
            <View
              style={[
                styles.rankBadge,
                { backgroundColor: idx < 3 ? '#EF4444' : 'rgba(15, 23, 42, 0.8)' },
              ]}
            >
              <Text style={[styles.rankBadgeText, { fontSize: 10.5 * scale }]}>
                #{idx + 1}
              </Text>
            </View>

            {/* Top-Right Bookmark Quick Toggle */}
            <Pressable
              hitSlop={6}
              onPress={() => toggleBookmark(article)}
              style={styles.cardCornerBookmark}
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
                styles.horizCatTag,
                { backgroundColor: withAlpha(catInfo.color, 0.92) },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.horizCatTagText, { fontSize: 9 * scale }]}
              >
                {catInfo.label}
              </Text>
            </View>
          </View>

          <View style={styles.horizontalSlideContentWrap}>
            <Text
              numberOfLines={2}
              style={[
                styles.horizontalSlideTitle,
                {
                  color: colors.text,
                  fontSize: 13 * scale,
                  lineHeight: 19 * scale,
                },
              ]}
            >
              {article.title}
            </Text>

            <View style={styles.horizontalSlideMetaRow}>
              <View style={styles.horizSourceWrap}>
                <SourceAvatar author={article.author} size={14} scale={scale} />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.horizontalSlidePublisherText,
                    { color: colors.muted, fontSize: 10.5 * scale },
                  ]}
                >
                  {authorLabel || 'News'}
                </Text>
              </View>
              <Text
                style={[
                  styles.horizontalSlideTime,
                  { color: colors.muted, fontSize: 10 * scale },
                ]}
              >
                {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
              </Text>
            </View>
          </View>
        </Pressable>
      );
    },
    [
      imageUrlMap,
      categoryInfoMap,
      bookmarks,
      allArticlesWithImages,
      colors.surface,
      colors.border,
      colors.surfaceVariant,
      colors.text,
      colors.muted,
      scale,
      onPressArticle,
      handleImageError,
      toggleBookmark,
    ],
  );

  if (heroArticles.length === 0 && highlightArticles.length === 0) return null;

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
          toggleBookmark={toggleBookmark}
          onOpenMenu={setMenuArticle}
          onPressArticle={onPressArticle}
          onImageError={handleImageError}
          colors={colors}
          scale={scale}
          isEn={isEn}
        />
      )}

      {/* ================= 2. RANKED TRENDING HORIZONTAL SHELF ================= */}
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
                  { color: colors.text, fontSize: 15 * scale },
                ]}
              >
                {isEn ? 'Trending Now' : 'กำลังมาแรง'}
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
            snapToInterval={HORIZONTAL_CARD_WIDTH + 12}
            snapToAlignment="start"
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            windowSize={3}
            removeClippedSubviews={Platform.OS === 'android'}
            style={styles.horizontalSlideScroll}
            contentContainerStyle={styles.horizontalSlideContent}
            keyExtractor={(article, idx) => `horiz-slide-${article.id}-${idx}`}
            getItemLayout={(_, index) => ({
              length: HORIZONTAL_CARD_WIDTH + 12,
              offset: (HORIZONTAL_CARD_WIDTH + 12) * index,
              index,
            })}
            renderItem={renderTrendingItem}
          />
        </View>
      )}

      {/* ================= 3. NUMBERED TOP BRIEFS (ประเด็นร้อนน่าสนใจ) ================= */}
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
                  { color: colors.text, fontSize: 15 * scale },
                ]}
              >
                {isEn ? 'Must-Read Briefs' : 'ประเด็นร้อนน่าสนใจ'}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.briefsCardBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {remainingHighlights.map((article, idx) => {
              const imgUri = getImageUrl(article);
              const authorLabel = cleanAuthorDisplayName(article.author);
              const catInfo = getArticleCategoryInfo(article);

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
                    styles.briefRow,
                    idx < remainingHighlights.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                    pressed && { backgroundColor: withAlpha(colors.primary, 0.06) },
                  ]}
                >
                  {/* Rank Number */}
                  <Text
                    style={[
                      styles.briefNumber,
                      { color: colors.primary, fontSize: 16 * scale },
                    ]}
                  >
                    {String(idx + 1).padStart(2, '0')}
                  </Text>

                  <View style={styles.highlightBody}>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.highlightTitle,
                        {
                          color: colors.text,
                          fontSize: 13.5 * scale,
                          lineHeight: 19.5 * scale,
                        },
                      ]}
                    >
                      {article.title}
                    </Text>

                    <View style={styles.highlightMetaRow}>
                      <View
                        style={[
                          styles.briefCatDot,
                          { backgroundColor: catInfo.color },
                        ]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.highlightAuthor,
                          { color: colors.muted, fontSize: 10.5 * scale },
                        ]}
                      >
                        {authorLabel || catInfo.label}
                      </Text>
                      <Text style={[styles.highlightDot, { color: colors.muted }]}>•</Text>
                      <Text
                        style={[
                          styles.highlightTime,
                          { color: colors.muted, fontSize: 10.5 * scale },
                        ]}
                      >
                        {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.highlightThumbWrap,
                      { backgroundColor: colors.surfaceVariant },
                    ]}
                  >
                    <Image
                      source={{ uri: imgUri }}
                      style={styles.highlightThumb}
                      resizeMode="cover"
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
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
  // Full-Bleed Magazine Hero Card
  heroMagazineCard: {
    height: 242,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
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
    padding: 14,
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
    paddingHorizontal: 9,
    paddingVertical: 4,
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
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  slideCounterText: {
    color: '#F8FAFC',
    fontWeight: '800',
  },
  heroGlassIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  heroBottomWrap: {
    paddingTop: 12,
  },
  heroSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  heroSourceText: {
    color: '#F1F5F9',
    fontWeight: '700',
    maxWidth: 160,
  },
  heroMetaDot: {
    color: 'rgba(241, 245, 249, 0.65)',
    marginHorizontal: 6,
  },
  heroTimeText: {
    color: 'rgba(241, 245, 249, 0.82)',
    fontWeight: '600',
  },
  heroReadNowPill: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 8,
    paddingVertical: 2.5,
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
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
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

  // Horizontal Trending Shelf
  horizontalSlideContainer: {
    marginBottom: 16,
  },
  horizontalSlideScroll: {
    marginHorizontal: -16,
  },
  horizontalSlideContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  horizontalSlideCard: {
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  horizontalSlideImageWrap: {
    width: '100%',
    height: 108,
    overflow: 'hidden',
    position: 'relative',
  },
  horizontalSlideImage: {
    width: '100%',
    height: '100%',
  },
  rankBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rankBadgeText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  cardCornerBookmark: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  horizCatTag: {
    position: 'absolute',
    bottom: 6,
    left: 7,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    maxWidth: 110,
  },
  horizCatTagText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  horizontalSlideContentWrap: {
    padding: 10,
    justifyContent: 'space-between',
    minHeight: 82,
  },
  horizontalSlideTitle: {
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  horizontalSlideMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  horizSourceWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  horizontalSlidePublisherText: {
    fontWeight: '600',
    flex: 1,
  },
  horizontalSlideTime: {
    fontWeight: '500',
  },

  // Numbered Top Briefs
  highlightsContainer: {
    marginTop: 2,
    marginBottom: 6,
  },
  briefsCardBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  briefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 10,
  },
  briefNumber: {
    fontWeight: '900',
    width: 24,
    letterSpacing: -0.5,
  },
  highlightBody: {
    flex: 1,
  },
  highlightTitle: {
    fontWeight: '700',
    letterSpacing: -0.2,
    marginBottom: 5,
  },
  highlightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  briefCatDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  highlightAuthor: {
    fontWeight: '600',
    maxWidth: 120,
  },
  highlightDot: {
    marginHorizontal: 4,
  },
  highlightTime: {
    fontWeight: '500',
  },
  highlightThumbWrap: {
    width: 66,
    height: 66,
    borderRadius: 10,
    overflow: 'hidden',
  },
  highlightThumb: {
    width: '100%',
    height: '100%',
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
