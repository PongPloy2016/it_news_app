import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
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

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const activeAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.3)).current;
  const cardScale = useRef(new Animated.Value(1)).current;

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

  useEffect(() => {
    if (activeAnimRef.current) {
      activeAnimRef.current.stop();
      activeAnimRef.current = null;
    }
    if (validArticles.length === 0) return;

    fadeAnim.setValue(0.35);
    const sequence = Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.delay(3800),
    ]);

    activeAnimRef.current = sequence;
    sequence.start(({ finished }) => {
      if (finished) {
        goToNext();
      }
    });

    return () => {
      if (activeAnimRef.current) {
        activeAnimRef.current.stop();
      }
    };
  }, [currentIndex, validArticles.length, fadeAnim, goToNext]);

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
            backgroundColor: isDark
              ? withAlpha('#EF4444', 0.08)
              : withAlpha('#EF4444', 0.04),
            borderColor: withAlpha('#EF4444', isDark ? 0.34 : 0.22),
          },
        ]}
      >
        {/* Top Micro Header: LIVE/ด่วน + Source + Counter/Prev/Next */}
        <View style={styles.topHeaderRow}>
          <View style={styles.topLeftGroup}>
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

            <View
              style={[
                styles.categoryPill,
                { backgroundColor: withAlpha(colors.primary, 0.12) },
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
          </View>

          <View style={styles.controlsWrap}>
            <Text
              style={[
                styles.counterText,
                { color: colors.muted, fontSize: 10 * scale },
              ]}
            >
              {safeIndex + 1}/{validArticles.length}
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => {
                activeAnimRef.current?.stop();
                goToPrev();
              }}
              style={({ pressed }) => [
                styles.ctrlBtn,
                { backgroundColor: withAlpha(colors.text, pressed ? 0.14 : 0.06) },
              ]}
              accessibilityLabel="ข่าวด่วนก่อนหน้า"
            >
              <MaterialCommunityIcons
                name="chevron-left"
                size={15 * scale}
                color={colors.text}
              />
            </Pressable>
            <Pressable
              hitSlop={8}
              onPress={() => {
                activeAnimRef.current?.stop();
                goToNext();
              }}
              style={({ pressed }) => [
                styles.ctrlBtn,
                { backgroundColor: withAlpha(colors.text, pressed ? 0.14 : 0.06) },
              ]}
              accessibilityLabel="ข่าวด่วนถัดไป"
            >
              <MaterialCommunityIcons
                name="chevron-right"
                size={15 * scale}
                color={colors.text}
              />
            </Pressable>
          </View>
        </View>

        {/* Body Row: Thumbnail + Full Readable 2-Line Headline */}
        <Pressable
          onPress={() => onPressArticle(currentArticle)}
          onPressIn={handleCardPressIn}
          onPressOut={handleCardPressOut}
          style={styles.bodyRow}
        >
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
                size={15 * scale}
                color={colors.primary}
              />
            )}
          </View>

          <Animated.View style={[styles.headlineWrap, { opacity: fadeAnim }]}>
            <Text
              key={`flash-title-${currentArticle.id}-${safeIndex}`}
              numberOfLines={2}
              style={[
                styles.headlineText,
                {
                  color: colors.text,
                  fontSize: 13 * scale,
                  lineHeight: 18 * scale,
                },
              ]}
            >
              {currentArticle.title}
            </Text>
          </Animated.View>
        </Pressable>
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 11,
    marginBottom: 14,
    gap: 8,
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  topLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 7,
  },
  badgeWrap: {
    position: 'relative',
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
    paddingVertical: 3,
    borderRadius: 7,
  },
  pillBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  categoryPill: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    maxWidth: 145,
  },
  categoryPillText: {
    fontWeight: '800',
  },
  controlsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  counterText: {
    fontWeight: '700',
    marginRight: 2,
  },
  ctrlBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  thumbWrap: {
    width: 38,
    height: 38,
    borderRadius: 9,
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
  headlineWrap: {
    flex: 1,
  },
  headlineText: {
    fontWeight: '700',
    includeFontPadding: false,
  },
});
