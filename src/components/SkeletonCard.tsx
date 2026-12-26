import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, LayoutChangeEvent, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useNews } from '../store/NewsContext';
import { CardLayoutOption } from '../types';

const SHIMMER_SCREEN_WIDTH = Dimensions.get('window').width;

// Callstack-style single shared native-driver shimmer loop (ref-counted so only 1 loop runs globally)
const sharedShimmerAnim = new Animated.Value(0);
let activeShimmerCount = 0;
let sharedShimmerLoop: Animated.CompositeAnimation | null = null;

function acquireSharedShimmer(): () => void {
  activeShimmerCount++;
  if (activeShimmerCount === 1) {
    sharedShimmerAnim.setValue(0);
    sharedShimmerLoop = Animated.loop(
      Animated.timing(sharedShimmerAnim, {
        toValue: 1,
        duration: 1300,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: true,
      }),
    );
    sharedShimmerLoop.start();
  }
  return () => {
    activeShimmerCount = Math.max(0, activeShimmerCount - 1);
    if (activeShimmerCount === 0 && sharedShimmerLoop) {
      sharedShimmerLoop.stop();
      sharedShimmerLoop = null;
    }
  };
}

export const ShimmerOverlay = memo(function ShimmerOverlay({
  width: initialWidth = SHIMMER_SCREEN_WIDTH,
  isDark,
}: {
  width?: number;
  isDark: boolean;
}) {
  const [measuredWidth, setMeasuredWidth] = useState(initialWidth);

  useEffect(() => {
    return acquireSharedShimmer();
  }, []);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && Math.abs(w - measuredWidth) > 4) {
      setMeasuredWidth(w);
    }
  };

  const gradientWidth = Math.max(120, Math.round(measuredWidth * 0.72));
  const translateX = sharedShimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-gradientWidth, measuredWidth],
  });

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      <Animated.View
        style={{
          width: gradientWidth,
          height: '100%',
          transform: [{ translateX }],
        }}
      >
        <LinearGradient
          colors={
            isDark
              ? ['rgba(255,255,255,0)', 'rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']
              : ['rgba(255,255,255,0)', 'rgba(255,255,255,0.72)', 'rgba(255,255,255,0)']
          }
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ width: '100%', height: '100%' }}
        />
      </Animated.View>
    </View>
  );
});

interface Props {
  layout?: CardLayoutOption;
}

export function SkeletonCard({ layout = 'magazine' }: Props) {
  const { colors, isDark } = useNews();
  const pulseAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  const skeletonColor = isDark ? '#263048' : '#E2E8F0';

  if (layout === 'compact') {
    return (
      <View
        style={[
          styles.compactCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            overflow: 'hidden',
          },
        ]}
      >
        <ShimmerOverlay isDark={isDark} />
        <View style={styles.compactLeft}>
          <Animated.View
            style={[
              styles.compactBadgeSkeleton,
              { backgroundColor: skeletonColor, opacity: pulseAnim },
            ]}
          />
          <Animated.View
            style={[
              styles.lineLong,
              { backgroundColor: skeletonColor, opacity: pulseAnim, width: '95%' },
            ]}
          />
          <Animated.View
            style={[
              styles.lineMedium,
              { backgroundColor: skeletonColor, opacity: pulseAnim, width: '70%', marginTop: 6 },
            ]}
          />

          <View style={styles.compactMetaRow}>
            <Animated.View
              style={[
                styles.lineShort,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '40%' },
              ]}
            />
            <Animated.View
              style={[
                styles.iconSkeleton,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
          </View>
        </View>

        <Animated.View
          style={[
            styles.compactImageSkeleton,
            { backgroundColor: skeletonColor, opacity: pulseAnim },
          ]}
        />
      </View>
    );
  }

  // Magazine View Skeleton (รูปที่ 2)
  return (
    <View
      style={[
        styles.magazineCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          overflow: 'hidden',
        },
      ]}
    >
      <ShimmerOverlay isDark={isDark} />
      <Animated.View
        style={[
          styles.magazineImageSkeleton,
          { backgroundColor: skeletonColor, opacity: pulseAnim },
        ]}
      />
      <View style={styles.magazineBody}>
        <Animated.View
          style={[
            styles.lineLong,
            { backgroundColor: skeletonColor, opacity: pulseAnim, width: '92%' },
          ]}
        />
        <Animated.View
          style={[
            styles.lineMedium,
            { backgroundColor: skeletonColor, opacity: pulseAnim, width: '65%', marginTop: 8 },
          ]}
        />
        <Animated.View
          style={[
            styles.lineMedium,
            { backgroundColor: skeletonColor, opacity: pulseAnim, width: '85%', marginTop: 12 },
          ]}
        />

        <View style={styles.magazineMetaRow}>
          <Animated.View
            style={[
              styles.lineShort,
              { backgroundColor: skeletonColor, opacity: pulseAnim, width: '35%' },
            ]}
          />
          <Animated.View
            style={[
              styles.iconSkeleton,
              { backgroundColor: skeletonColor, opacity: pulseAnim },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

export function SkeletonGridCard() {
  const { colors, isDark } = useNews();
  const pulseAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  const skeletonColor = isDark ? '#263048' : '#E2E8F0';

  return (
    <View
      style={[
        styles.gridCardSkeleton,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          overflow: 'hidden',
        },
      ]}
    >
      <ShimmerOverlay width={CARD_WIDTH} isDark={isDark} />
      <Animated.View
        style={[
          styles.gridImageSkeleton,
          { backgroundColor: skeletonColor, opacity: pulseAnim },
        ]}
      />
      <View style={styles.gridBodySkeleton}>
        <Animated.View
          style={[
            styles.lineLong,
            { backgroundColor: skeletonColor, opacity: pulseAnim, width: '90%', height: 13 },
          ]}
        />
        <Animated.View
          style={[
            styles.lineMedium,
            { backgroundColor: skeletonColor, opacity: pulseAnim, width: '65%', height: 13, marginTop: 6 },
          ]}
        />
        <View style={styles.gridMetaRowSkeleton}>
          <Animated.View
            style={[
              styles.lineShort,
              { backgroundColor: skeletonColor, opacity: pulseAnim, width: '50%', height: 10 },
            ]}
          />
          <Animated.View
            style={[
              styles.iconSkeletonSmall,
              { backgroundColor: skeletonColor, opacity: pulseAnim },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

export function SkeletonGridFeed({ count = 4 }: { count?: number }) {
  const safeCount = count % 2 === 0 ? count : count + 1;
  const pairs: number[][] = [];
  for (let i = 0; i < safeCount; i += 2) {
    pairs.push([i, i + 1]);
  }

  return (
    <View style={styles.gridFeedContainer}>
      {pairs.map((_, rowIndex) => (
        <View key={rowIndex} style={styles.gridRowWrap}>
          <SkeletonGridCard />
          <SkeletonGridCard />
        </View>
      ))}
    </View>
  );
}

export function SkeletonFeed({ layout = 'magazine', count = 4 }: { layout?: CardLayoutOption; count?: number }) {
  if (layout === 'compact') {
    return <CustomListSkeleton count={count} />;
  }
  if (layout === 'grid') {
    return <SkeletonGridFeed count={count} />;
  }
  return (
    <View style={styles.feedContainer}>
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} layout={layout} />
      ))}
    </View>
  );
}

/**
 * Custom Refresh / Bookmark Loading Skeleton matching the custom_refresh_indicator design:
 * Left: Rounded square thumbnail
 * Right: 3 horizontal placeholder lines
 */
export function BookmarkListSkeleton({
  count = 5,
  style,
}: {
  count?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { isDark } = useNews();
  const pulseAnim = useRef(new Animated.Value(0.3)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.85,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.3,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  const skeletonColor = isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0';

  return (
    <View style={[styles.customSkeletonFeed, style]}>
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.customSkeletonRow,
            {
              borderBottomColor: isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(0, 0, 0, 0.06)',
            },
          ]}
        >
          {/* Rounded square thumbnail on left */}
          <Animated.View
            style={[
              styles.customThumbSkeleton,
              { backgroundColor: skeletonColor, opacity: pulseAnim },
            ]}
          />

          {/* 3 horizontal placeholder lines on right */}
          <View style={styles.customLinesWrap}>
            <Animated.View
              style={[
                styles.customLine,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '96%' },
              ]}
            />
            <Animated.View
              style={[
                styles.customLine,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '82%' },
              ]}
            />
            <Animated.View
              style={[
                styles.customLineSmall,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '54%' },
              ]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}

export const CustomListSkeleton = BookmarkListSkeleton;

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 10;
const CARD_WIDTH = (SCREEN_WIDTH - 32 - GRID_GAP) / 2;
const STORY_CARD_WIDTH = Math.min(224, Math.max(182, Math.round(SCREEN_WIDTH * 0.56)));

/**
 * Image-First Editorial Homepage Skeleton that precisely mirrors:
 * 1. Flash Dispatch Ticker (ข่าวด่วนหมุนเวียน)
 * 2. Hero Showcase Slider (286px) + Trending Portrait Stories (248px)
 * 3. Photo-Forward Highlights Mosaic ("ประเด็นร้อนน่าสนใจ" 2x2 photo grid)
 * 4. Visual Topic Quick-Nav Tiles (114x76)
 * 5. Category Section Block (Hybrid: 222px full-bleed lead + 2-col 128px photo cards)
 */
export function HomeEditorialSkeleton() {
  const { colors, isDark, scale } = useNews();
  const pulseAnim = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.8,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.35,
          duration: 750,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulseAnim]);

  const skeletonColor = isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0';
  const skeletonSubtle = isDark ? 'rgba(255, 255, 255, 0.06)' : '#F1F5F9';

  return (
    <View style={styles.editorialContainer}>
      {/* 1. Flash Dispatch Ticker Skeleton */}
      <View
        style={[
          styles.flashTickerSkeleton,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <View style={styles.flashTopRowSkeleton}>
          <View style={styles.flashTopLeftSkeleton}>
            <View style={styles.flashPillBadge}>
              <MaterialCommunityIcons name="lightning-bolt" size={11 * scale} color="#FFFFFF" style={{ marginRight: 2 }} />
              <Text style={[styles.flashPillText, { fontSize: 9.5 * scale }]}>ด่วน</Text>
            </View>
            <Animated.View
              style={[
                styles.flashSourceTag,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
          </View>
          <View style={styles.flashControls}>
            <MaterialCommunityIcons name="chevron-left" size={15 * scale} color={colors.muted} />
            <MaterialCommunityIcons name="chevron-right" size={15 * scale} color={colors.muted} />
          </View>
        </View>

        <View style={styles.flashBodyRowSkeleton}>
          <Animated.View
            style={[
              styles.flashThumbSkeleton,
              { backgroundColor: skeletonColor, opacity: pulseAnim },
            ]}
          />
          <View style={styles.flashContentSkeleton}>
            <Animated.View
              style={[
                styles.flashHeadline,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '94%' },
              ]}
            />
            <Animated.View
              style={[
                styles.flashHeadlineShort,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: '68%' },
              ]}
            />
          </View>
        </View>
      </View>

      {/* 2. Tall Image-First Hero Showcase Slider Skeleton (286px) */}
      <View style={styles.heroWrapper}>
        <View
          style={[
            styles.heroCardSkeleton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              overflow: 'hidden',
            },
          ]}
        >
          <ShimmerOverlay isDark={isDark} />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: skeletonSubtle, opacity: pulseAnim },
            ]}
          />

          {/* Top-left source badge & top-right bookmark placeholders */}
          <View style={styles.heroTopRowSkeleton}>
            <Animated.View
              style={[
                styles.heroSourcePillSkeleton,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
            <View style={[styles.heroCircleBtnSkeleton, { backgroundColor: skeletonColor }]} />
          </View>

          {/* Floating content overlay at bottom */}
          <View style={styles.heroContentWrap}>
            <Animated.View
              style={[
                styles.heroKickerPill,
                { backgroundColor: '#EF4444', opacity: 0.78 },
              ]}
            >
              <View style={{ width: 92, height: 8, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.75)' }} />
            </Animated.View>

            <Animated.View
              style={[
                styles.heroTitleLine1,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
            <Animated.View
              style={[
                styles.heroTitleLine2,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />

            <View style={styles.heroMetaRow}>
              <MaterialCommunityIcons name="clock-outline" size={13 * scale} color={colors.muted} />
              <Animated.View
                style={[
                  styles.heroMetaLine,
                  { backgroundColor: skeletonColor, opacity: pulseAnim, width: 58, marginLeft: 5, marginRight: 8 },
                ]}
              />
              <Text style={{ color: colors.muted, marginHorizontal: 2 }}>•</Text>
              <Animated.View
                style={[
                  styles.heroMetaLine,
                  { backgroundColor: skeletonColor, opacity: pulseAnim, width: 52, marginLeft: 6 },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Dash Indicators Row */}
        <View style={styles.heroDashesRow}>
          <View style={[styles.heroDash, styles.heroDashActive, { backgroundColor: colors.primary }]} />
          <View style={[styles.heroDash, styles.heroDashInactive, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#CBD5E1' }]} />
          <View style={[styles.heroDash, styles.heroDashInactive, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#CBD5E1' }]} />
          <View style={[styles.heroDash, styles.heroDashInactive, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#CBD5E1' }]} />
          <View style={[styles.heroDash, styles.heroDashInactive, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : '#CBD5E1' }]} />
        </View>
      </View>

      {/* 3. Trending Portrait Photo Story Shelf Skeleton (248px tall vertical cards) */}
      <View style={styles.trendingShelfWrap}>
        <View style={styles.highlightsHeader}>
          <MaterialCommunityIcons name="fire" size={16 * scale} color="#F97316" style={{ marginRight: 6 }} />
          <Text style={[styles.highlightsHeading, { color: colors.text, fontSize: 14 * scale }]}>
            กำลังมาแรง
          </Text>
        </View>

        <View style={styles.trendingStoriesRow}>
          {[0, 1].map((idx) => (
            <View
              key={`trend-story-skel-${idx}`}
              style={[
                styles.trendingStoryCardSkeleton,
                {
                  width: STORY_CARD_WIDTH,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <ShimmerOverlay width={STORY_CARD_WIDTH} isDark={isDark} />
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: skeletonSubtle, opacity: pulseAnim },
                ]}
              />
              <View style={styles.trendingStoryTopRow}>
                <Animated.View
                  style={[
                    styles.trendingRankPillSkeleton,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
                <View style={[styles.trendingMiniCircleSkeleton, { backgroundColor: skeletonColor }]} />
              </View>
              <View style={styles.trendingStoryBottom}>
                <Animated.View
                  style={[
                    styles.trendingTitleLine1,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.trendingTitleLine2,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.trendingMetaLine,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </View>

      {/* 4. Photo-Forward Highlights Mosaic ("ประเด็นร้อนน่าสนใจ" 2x2 Photo Grid) */}
      <View style={styles.highlightsWrap}>
        <View style={styles.highlightsHeader}>
          <MaterialCommunityIcons name="trending-up" size={16 * scale} color={colors.primary} style={{ marginRight: 6 }} />
          <Text style={[styles.highlightsHeading, { color: colors.text, fontSize: 14 * scale }]}>
            ประเด็นร้อนน่าสนใจ
          </Text>
        </View>

        <View style={styles.catGrid}>
          {[0, 1].map((rowIdx) => (
            <View key={`hl-grid-row-${rowIdx}`} style={styles.catGridRow}>
              {[0, 1].map((colIdx) => (
                <View
                  key={`hl-grid-card-${rowIdx}-${colIdx}`}
                  style={[
                    styles.catCard,
                    {
                      width: CARD_WIDTH,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={[styles.highlightPhotoMediaSkeleton, { backgroundColor: skeletonSubtle }]}>
                    <ShimmerOverlay width={CARD_WIDTH} isDark={isDark} />
                    <Animated.View
                      style={[
                        StyleSheet.absoluteFill,
                        { backgroundColor: skeletonColor, opacity: pulseAnim },
                      ]}
                    />
                  </View>
                  <View style={styles.catCardBody}>
                    <Animated.View
                      style={[
                        styles.catCardLine1,
                        { backgroundColor: skeletonColor, opacity: pulseAnim },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.catCardLine2,
                        { backgroundColor: skeletonColor, opacity: pulseAnim },
                      ]}
                    />
                    <Animated.View
                      style={[
                        styles.catCardTime,
                        { backgroundColor: skeletonColor, opacity: pulseAnim },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>
      </View>

      {/* 5. Visual Topic Quick-Nav Photo Tiles Strip (114x76) */}
      <View style={styles.quickNavTilesRow}>
        {[0, 1, 2, 3].map((idx) => (
          <View
            key={`qnav-tile-skel-${idx}`}
            style={[
              styles.quickNavTileSkeleton,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <ShimmerOverlay width={114} isDark={isDark} />
            <Animated.View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: skeletonSubtle, opacity: pulseAnim },
              ]}
            />
            <Animated.View
              style={[
                styles.quickNavLabelSkeleton,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
          </View>
        ))}
      </View>

      {/* 6. Category Section Block Skeleton (Hybrid: 222px Full-Bleed Lead + 2-Col 128px Photo Cards) */}
      <View style={styles.catSectionWrap}>
        <View style={styles.catHeaderBar}>
          <View style={styles.catHeaderLeft}>
            <View style={[styles.catIconSquareSkeleton, { backgroundColor: 'rgba(47, 111, 237, 0.16)' }]}>
              <MaterialCommunityIcons name="laptop" size={15 * scale} color="#2F6FED" />
            </View>
            <Text numberOfLines={1} style={[styles.catTitleText, { color: colors.text, fontSize: 14.5 * scale }]}>
              เทคโนโลยีและธุรกิจดิจิทัล
            </Text>
          </View>
          <View style={[styles.catViewAllPillSkeleton, { backgroundColor: 'rgba(47, 111, 237, 0.10)' }]}>
            <Text style={[styles.catViewAllText, { color: '#2F6FED', fontSize: 11 * scale }]}>
              ดูทั้งหมด
            </Text>
            <MaterialCommunityIcons name="chevron-right" size={14 * scale} color="#2F6FED" />
          </View>
        </View>

        {/* Full-Bleed Lead Cover Skeleton (222px) */}
        <View
          style={[
            styles.catLeadCardSkeleton,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <ShimmerOverlay isDark={isDark} />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: skeletonSubtle, opacity: pulseAnim },
            ]}
          />
          <View style={styles.heroTopRowSkeleton}>
            <Animated.View
              style={[
                styles.catLeadSourcePillSkeleton,
                { backgroundColor: '#2F6FED', opacity: 0.72 },
              ]}
            />
            <View style={[styles.heroCircleBtnSkeleton, { backgroundColor: skeletonColor }]} />
          </View>
          <View style={styles.heroContentWrap}>
            <Animated.View
              style={[
                styles.heroTitleLine1,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
            <Animated.View
              style={[
                styles.heroTitleLine2,
                { backgroundColor: skeletonColor, opacity: pulseAnim },
              ]}
            />
            <Animated.View
              style={[
                styles.heroMetaLine,
                { backgroundColor: skeletonColor, opacity: pulseAnim, width: 110 },
              ]}
            />
          </View>
        </View>

        {/* Symmetrical 2-Column Visual Photo Cards Row (128px photo) */}
        <View style={styles.catGridRow}>
          {[0, 1].map((colIdx) => (
            <View
              key={`cat-hybrid-card-${colIdx}`}
              style={[
                styles.catCard,
                {
                  width: CARD_WIDTH,
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={[styles.catHybridCardImgWrap, { backgroundColor: skeletonSubtle }]}>
                <ShimmerOverlay width={CARD_WIDTH} isDark={isDark} />
                <Animated.View
                  style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
              </View>
              <View style={styles.catCardBody}>
                <Animated.View
                  style={[
                    styles.catCardLine1,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.catCardLine2,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
                <Animated.View
                  style={[
                    styles.catCardTime,
                    { backgroundColor: skeletonColor, opacity: pulseAnim },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  customSkeletonFeed: {
    paddingHorizontal: 16,
    paddingTop: 4,
    width: '100%',
  },
  customSkeletonRow: {
    alignItems: 'center',
    borderBottomWidth: 1,
    flexDirection: 'row',
    paddingVertical: 14,
  },
  customThumbSkeleton: {
    borderRadius: 12,
    height: 68,
    width: 68,
  },
  customLinesWrap: {
    flex: 1,
    gap: 9,
    justifyContent: 'center',
    marginLeft: 14,
  },
  customLine: {
    borderRadius: 5,
    height: 14,
  },
  customLineSmall: {
    borderRadius: 4,
    height: 12,
  },
  feedContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  lineLong: {
    borderRadius: 6,
    height: 16,
  },
  lineMedium: {
    borderRadius: 6,
    height: 14,
  },
  lineShort: {
    borderRadius: 6,
    height: 12,
  },
  iconSkeleton: {
    borderRadius: 999,
    height: 24,
    width: 24,
  },

  // Magazine Skeleton
  magazineCard: {
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
    overflow: 'hidden',
  },
  magazineImageSkeleton: {
    height: 180,
    width: '100%',
  },
  magazineBody: {
    padding: 16,
  },
  magazineMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },

  // Compact Skeleton
  compactCard: {
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    marginBottom: 10,
    padding: 12,
  },
  compactLeft: {
    flex: 1,
    justifyContent: 'space-between',
    paddingRight: 10,
  },
  compactBadgeSkeleton: {
    borderRadius: 4,
    height: 14,
    marginBottom: 8,
    width: 45,
  },
  compactMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  compactImageSkeleton: {
    borderRadius: 12,
    height: 76,
    width: 106,
  },

  // Grid Skeleton Styles
  gridFeedContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  gridRowWrap: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  gridCardSkeleton: {
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    overflow: 'hidden',
  },
  gridImageSkeleton: {
    height: 105,
    width: '100%',
  },
  gridBodySkeleton: {
    padding: 10,
  },
  gridMetaRowSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  iconSkeletonSmall: {
    borderRadius: 999,
    height: 18,
    width: 18,
  },

  // HomeEditorialSkeleton Styles
  editorialContainer: {
    width: '100%',
  },
  flashTickerSkeleton: {
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
    marginBottom: 14,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  flashTopRowSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  flashTopLeftSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
  },
  flashPillBadge: {
    alignItems: 'center',
    backgroundColor: '#EF4444',
    borderRadius: 7,
    flexDirection: 'row',
    paddingHorizontal: 7.5,
    paddingVertical: 3,
  },
  flashPillText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  flashSourceTag: {
    borderRadius: 6,
    height: 16,
    width: 72,
  },
  flashControls: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  flashBodyRowSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  flashThumbSkeleton: {
    borderRadius: 9,
    height: 38,
    width: 38,
  },
  flashContentSkeleton: {
    flex: 1,
    gap: 6,
  },
  flashHeadline: {
    borderRadius: 4,
    height: 12,
  },
  flashHeadlineShort: {
    borderRadius: 4,
    height: 12,
  },

  heroWrapper: {
    marginBottom: 18,
    width: '100%',
  },
  heroCardSkeleton: {
    borderRadius: 22,
    borderWidth: 1,
    height: 286,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: 15,
    width: '100%',
  },
  heroTopRowSkeleton: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  heroSourcePillSkeleton: {
    borderRadius: 999,
    height: 24,
    width: 96,
  },
  heroCircleBtnSkeleton: {
    borderRadius: 16,
    height: 32,
    opacity: 0.45,
    width: 32,
  },
  heroContentWrap: {
    width: '100%',
  },
  heroKickerPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    marginBottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  heroTitleLine1: {
    borderRadius: 4,
    height: 16,
    marginBottom: 6,
    width: '92%',
  },
  heroTitleLine2: {
    borderRadius: 4,
    height: 16,
    marginBottom: 10,
    width: '68%',
  },
  heroMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  heroMetaLine: {
    borderRadius: 3,
    height: 11,
  },
  heroDashesRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
  },
  heroDash: {
    borderRadius: 2,
    height: 4,
  },
  heroDashActive: {
    backgroundColor: '#0EA5E9',
    marginRight: 4,
    width: 22,
  },
  heroDashInactive: {
    marginHorizontal: 3,
    width: 8,
  },

  // Trending Portrait Story Shelf Skeleton
  trendingShelfWrap: {
    marginBottom: 20,
  },
  trendingStoriesRow: {
    flexDirection: 'row',
    gap: 11,
    overflow: 'hidden',
  },
  trendingStoryCardSkeleton: {
    borderRadius: 20,
    borderWidth: 1,
    height: 248,
    justifyContent: 'space-between',
    overflow: 'hidden',
    padding: 12,
  },
  trendingStoryTopRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  trendingRankPillSkeleton: {
    borderRadius: 999,
    height: 20,
    width: 74,
  },
  trendingMiniCircleSkeleton: {
    borderRadius: 14,
    height: 28,
    opacity: 0.45,
    width: 28,
  },
  trendingStoryBottom: {
    gap: 6,
  },
  trendingTitleLine1: {
    borderRadius: 4,
    height: 13,
    width: '94%',
  },
  trendingTitleLine2: {
    borderRadius: 4,
    height: 13,
    width: '72%',
  },
  trendingMetaLine: {
    borderRadius: 3,
    height: 10,
    marginTop: 2,
    width: 84,
  },

  // Highlights 2x2 Photo Grid Skeleton
  highlightsWrap: {
    marginBottom: 18,
  },
  highlightsHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    marginBottom: 10,
  },
  highlightsHeading: {
    fontWeight: '800',
  },
  highlightPhotoMediaSkeleton: {
    height: 138,
    overflow: 'hidden',
    width: '100%',
  },

  // Visual Topic Quick-Nav Photo Tiles Skeleton
  quickNavTilesRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 20,
    overflow: 'hidden',
  },
  quickNavTileSkeleton: {
    borderRadius: 14,
    borderWidth: 1,
    height: 76,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    padding: 9,
    width: 114,
  },
  quickNavLabelSkeleton: {
    borderRadius: 4,
    height: 11,
    width: 66,
  },

  // Category Section Block Skeleton (Hybrid: Lead 222px + 2-Col 128px)
  catSectionWrap: {
    marginBottom: 20,
  },
  catHeaderBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  catHeaderLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  catIconSquareSkeleton: {
    alignItems: 'center',
    borderRadius: 9,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  catTitleText: {
    fontWeight: '800',
  },
  catViewAllPillSkeleton: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    paddingLeft: 9,
    paddingRight: 5,
    paddingVertical: 4.5,
  },
  catViewAllText: {
    fontWeight: '800',
    marginRight: 2,
  },
  catLeadCardSkeleton: {
    borderRadius: 18,
    borderWidth: 1,
    height: 222,
    justifyContent: 'space-between',
    marginBottom: 10,
    overflow: 'hidden',
    padding: 13,
    width: '100%',
  },
  catLeadSourcePillSkeleton: {
    borderRadius: 999,
    height: 22,
    width: 82,
  },
  catGrid: {
    gap: 10,
  },
  catGridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  catCard: {
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
  },
  catHybridCardImgWrap: {
    height: 128,
    overflow: 'hidden',
    width: '100%',
  },
  catCardBody: {
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  catCardLine1: {
    borderRadius: 3,
    height: 12,
    marginBottom: 5,
    width: '95%',
  },
  catCardLine2: {
    borderRadius: 3,
    height: 12,
    marginBottom: 8,
    width: '65%',
  },
  catCardTime: {
    borderRadius: 3,
    height: 10,
    width: 52,
  },
});
