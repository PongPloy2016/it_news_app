import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import { sanitizeImageUrl } from '../../utils/content';

function cleanSource(raw?: string): string {
  if (!raw) return 'ข่าวด่วน';
  const name = raw.split('·')[0]?.trim() || '';
  if (name.includes('@')) {
    const lower = name.toLowerCase();
    if (lower.includes('thaipbs')) return 'Thai PBS';
    if (lower.includes('blognone')) return 'Blognone';
    if (lower.includes('droidsans')) return 'DroidSans';
    const domainPart = name.split('@')[1];
    if (domainPart) {
      const base = domainPart.split('.')[0];
      return base.charAt(0).toUpperCase() + base.slice(1);
    }
  }
  return name || 'ข่าวด่วน';
}

interface Props {
  articles: NewsArticle[];
  onPressArticle: (article: NewsArticle) => void;
}

export const FlashDispatchTicker = memo(function FlashDispatchTicker({ articles, onPressArticle }: Props) {
  const { colors, scale, isDark, resolvedLanguage } = useNews();
  const [currentIndex, setCurrentIndex] = useState(0);

  const scrollX = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.3)).current;
  const cardScale = useRef(new Animated.Value(1)).current;

  const containerWidthRef = useRef(0);
  const contentWidthRef = useRef(0);

  const validArticles = useMemo(() => articles.filter((a) => a && a.title), [articles]);

  // Live Breathing Pulse Animation on the FLASH badge
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0.75,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0.25,
            duration: 900,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim, glowAnim]);

  const handleCardPressIn = () => {
    Animated.spring(cardScale, {
      toValue: 0.985,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handleCardPressOut = () => {
    Animated.spring(cardScale, {
      toValue: 1,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const goToNext = useCallback(() => {
    if (validArticles.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % validArticles.length);
  }, [validArticles.length]);

  const goToPrev = useCallback(() => {
    if (validArticles.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + validArticles.length) % validArticles.length);
  }, [validArticles.length]);

  const startHeadlineCycle = useCallback(
    (contentWidth: number, cWidth: number) => {
      if (activeAnimRef.current) {
        activeAnimRef.current.stop();
        activeAnimRef.current = null;
      }

      if (validArticles.length === 0 || cWidth <= 0 || contentWidth <= 0) return;

      // Start immediately visible at x=0 with crisp fade-in
      scrollX.setValue(0);
      fadeAnim.setValue(0.35);

      const overflow = contentWidth - cWidth;
      const scrollDistance = overflow > 8 ? overflow + 24 : 0;
      const scrollDuration = scrollDistance > 0 ? Math.max(2200, (scrollDistance / 48) * 1000) : 0;

      const sequence = Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.delay(1200),
        ...(scrollDistance > 0
          ? [
              Animated.timing(scrollX, {
                toValue: -scrollDistance,
                duration: scrollDuration,
                easing: Easing.linear,
                useNativeDriver: true,
              }),
              Animated.delay(750),
            ]
          : [Animated.delay(2400)]),
      ]);

      activeAnimRef.current = sequence;
      sequence.start(({ finished }) => {
        if (finished) {
          goToNext();
        }
      });
    },
    [validArticles.length, scrollX, fadeAnim, goToNext],
  );

  useEffect(() => {
    if (activeAnimRef.current) {
      activeAnimRef.current.stop();
      activeAnimRef.current = null;
    }
    scrollX.setValue(0);

    const timer = setTimeout(() => {
      if (contentWidthRef.current > 0 && containerWidthRef.current > 0) {
        startHeadlineCycle(contentWidthRef.current, containerWidthRef.current);
      }
    }, 80);

    return () => {
      clearTimeout(timer);
      if (activeAnimRef.current) {
        activeAnimRef.current.stop();
      }
    };
  }, [currentIndex, startHeadlineCycle, scrollX]);

  if (validArticles.length === 0) return null;

  const safeIndex = currentIndex % validArticles.length;
  const currentArticle = validArticles[safeIndex];
  const sourceOrCategory = cleanSource(currentArticle.author);
  const thumbUri =
    sanitizeImageUrl(currentArticle.imageUrl) || getDiverseArticleImage(currentArticle);

  return (
    <Animated.View style={{ transform: [{ scale: cardScale }] }}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: colors.surface,
            borderColor: withAlpha('#EF4444', isDark ? 0.34 : 0.22),
          },
        ]}
      >
        {/* 1. Left Breaking Kicker Pill */}
        <View style={styles.badgeWrap}>
          <Animated.View
            style={[
              styles.pillGlow,
              {
                opacity: glowAnim,
                transform: [{ scale: pulseAnim }],
              },
            ]}
          />
          <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
            <LinearGradient
              colors={['#EF4444', '#DC2626']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.pillBadge}
            >
              <MaterialCommunityIcons
                name="lightning-bolt"
                size={11 * scale}
                color="#FFFFFF"
                style={{ marginRight: 2 }}
              />
              <Text style={[styles.pillBadgeText, { fontSize: 9.5 * scale }]}>
                {resolvedLanguage === 'en' ? 'LIVE' : 'ด่วน'}
              </Text>
            </LinearGradient>
          </Animated.View>
        </View>

        {/* 2. Middle Headline Area */}
        <Pressable
          onPress={() => onPressArticle(currentArticle)}
          onPressIn={handleCardPressIn}
          onPressOut={handleCardPressOut}
          style={styles.contentWrap}
        >
          <View style={styles.tickerRow}>
            {/* Thumbnail */}
            <View
              style={[
                styles.thumbWrap,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            >
              {thumbUri ? (
                <Image
                  source={{ uri: thumbUri }}
                  style={styles.thumbImage}
                  resizeMode="cover"
                  fadeDuration={0}
                />
              ) : (
                <MaterialCommunityIcons
                  name="newspaper-variant-outline"
                  size={13 * scale}
                  color={colors.primary}
                />
              )}
            </View>

            {/* Source Kicker */}
            <View
              style={[
                styles.categoryPill,
                { backgroundColor: withAlpha(colors.primary, 0.1) },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[
                  styles.categoryPillText,
                  { color: colors.primary, fontSize: 10 * scale },
                ]}
              >
                {sourceOrCategory}
              </Text>
            </View>

            {/* Smooth Smart-Scrolling Window */}
            <View
              style={styles.textWindow}
              onLayout={(e: LayoutChangeEvent) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0) {
                  containerWidthRef.current = w;
                  if (contentWidthRef.current > 0) {
                    startHeadlineCycle(contentWidthRef.current, w);
                  }
                }
              }}
            >
              <ScrollView
                horizontal
                scrollEnabled={false}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContentContainer}
                pointerEvents="none"
              >
                <Animated.View
                  style={[
                    styles.marqueeTrack,
                    {
                      opacity: fadeAnim,
                      transform: [{ translateX: scrollX }],
                    },
                  ]}
                  onLayout={(e: LayoutChangeEvent) => {
                    const w = e.nativeEvent.layout.width;
                    if (w > 0) {
                      contentWidthRef.current = w;
                      if (containerWidthRef.current > 0) {
                        startHeadlineCycle(w, containerWidthRef.current);
                      }
                    }
                  }}
                >
                  <Text
                    key={`flash-title-${currentArticle.id}-${safeIndex}`}
                    numberOfLines={1}
                    style={[
                      styles.headlineText,
                      { color: colors.text, fontSize: 12.5 * scale },
                    ]}
                  >
                    {currentArticle.title}
                  </Text>
                </Animated.View>
              </ScrollView>
            </View>
          </View>
        </Pressable>

        {/* 3. Counter + Prev/Next Controls */}
        <View style={styles.controlsWrap}>
          <Text
            style={[
              styles.counterText,
              { color: colors.muted, fontSize: 9.5 * scale },
            ]}
          >
            {safeIndex + 1}/{validArticles.length}
          </Text>
          <Pressable
            hitSlop={6}
            onPress={() => {
              activeAnimRef.current?.stop();
              goToPrev();
            }}
            style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.6 }]}
            accessibilityLabel="ข่าวด่วนก่อนหน้า"
          >
            <MaterialCommunityIcons
              name="chevron-left"
              size={16 * scale}
              color={colors.muted}
            />
          </Pressable>
          <Pressable
            hitSlop={6}
            onPress={() => {
              activeAnimRef.current?.stop();
              goToNext();
            }}
            style={({ pressed }) => [styles.ctrlBtn, pressed && { opacity: 0.6 }]}
            accessibilityLabel="ข่าวด่วนถัดไป"
          >
            <MaterialCommunityIcons
              name="chevron-right"
              size={16 * scale}
              color={colors.muted}
            />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 7,
    paddingHorizontal: 9,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  badgeWrap: {
    position: 'relative',
    marginRight: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillGlow: {
    position: 'absolute',
    top: -1.5,
    bottom: -1.5,
    left: -1.5,
    right: -1.5,
    borderRadius: 9,
    backgroundColor: '#EF4444',
  },
  pillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7.5,
    paddingVertical: 3.5,
    borderRadius: 7,
  },
  pillBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  contentWrap: {
    flex: 1,
    overflow: 'hidden',
    paddingRight: 4,
  },
  tickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  thumbWrap: {
    width: 24,
    height: 24,
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  categoryPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    maxWidth: 84,
  },
  categoryPillText: {
    fontWeight: '800',
  },
  textWindow: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  scrollContentContainer: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  marqueeTrack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headlineText: {
    fontWeight: '600',
    flexShrink: 0,
    includeFontPadding: false,
  },
  controlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
  },
  counterText: {
    fontWeight: '700',
    marginRight: 2,
  },
  ctrlBtn: {
    padding: 2,
  },
});
