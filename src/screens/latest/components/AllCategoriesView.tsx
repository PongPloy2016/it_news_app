import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AdBanner } from '../../../components/AdBanner';
import { AdCard } from '../../../components/AdCard';
import { CustomRefreshHeader } from '../../../components/CustomRefreshIndicator';
import { TopProgressBar, HomeLoadingProgressCard } from '../../../components/LoadingProgressBar';
import { HomeEditorialSkeleton } from '../../../components/SkeletonCard';
import { FlashDispatchTicker } from '../../../components/home/FlashDispatchTicker';
import { HeroShowcase } from '../../../components/home/HeroShowcase';
import { HomeEditorialHeader } from '../../../components/home/HomeEditorialHeader';
import { VideoNewsShowcase } from '../../../components/home/VideoNewsShowcase';
import { CategoryQuickNav } from '../../../components/home/CategoryQuickNav';
import { CategorySectionBlock } from '../../../components/home/CategorySectionBlock';
import { NewsArticle } from '../../../types';
import { sanitizeVideoUrl } from '../../../utils/content';
import { withAlpha } from '../constants';
import { LatestViewModel } from '../types';
import { CategoryTabBar } from './CategoryTabBar';

interface AllCategoriesViewProps {
  vm: LatestViewModel;
}

export function AllCategoriesView({ vm }: AllCategoriesViewProps) {
  const {
    colors,
    scale,
    isSectionsLoading,
    categorySections,
    loadProgress,
    loadingStageText,
    isRefreshing,
    homeScrollRef,
    tickerArticles,
    heroArticles,
    highlightArticles,
    videoArticles,
    feedGroups,
    orderedHomeGroups,
    homePrefs,
    followedCategories,
    lastUpdated,
    totalAllArticlesCount,
    handleRefreshAll,
    handlePressArticle,
    handleOpenVideoPlayer,
    handleViewAllCategory,
    handleSelectCategoryQuickNav,
    setCategoryLayout,
    cycleHomeSectionLayout,
    setIsHomeCustomizerOpen,
    toggleFollowCategory,
    toggleHideCategory,
    resolvedLanguage,
    remoteSettings,
  } = vm;

  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showReadyPill, setShowReadyPill] = useState(false);
  const wasBusyRef = useRef(false);
  const isEn = resolvedLanguage === 'en';
  const hiddenCount = homePrefs.hiddenCategories.length;

  const visibleSections = useMemo(
    () => orderedHomeGroups.filter((g) => (categorySections[g.key]?.length || 0) > 0),
    [orderedHomeGroups, categorySections],
  );

  // Notify user briefly when loading/refreshing finishes and list is ready to click
  useEffect(() => {
    const isBusy = isRefreshing || isSectionsLoading;
    if (isBusy) {
      wasBusyRef.current = true;
      setShowReadyPill(false);
      return;
    }
    if (wasBusyRef.current && visibleSections.length > 0) {
      wasBusyRef.current = false;
      setShowReadyPill(true);
      const timer = setTimeout(() => setShowReadyPill(false), 2600);
      return () => clearTimeout(timer);
    }
  }, [isRefreshing, isSectionsLoading, visibleSections.length]);

  const handleOpenCustomizer = useCallback(
    () => setIsHomeCustomizerOpen(true),
    [setIsHomeCustomizerOpen],
  );

  const handlePlayVideo = useCallback(
    (
      article: NewsArticle,
      categoryKey?: string,
      categoryLabel?: string,
      categoryColor?: string,
    ) => {
      const cleanVideo = sanitizeVideoUrl(article.videoUrl || article.link);
      if (!cleanVideo) return;
      const existingIdx = videoArticles.findIndex(
        (v) => v.article.id === article.id || v.article.videoUrl === cleanVideo,
      );
      if (existingIdx >= 0) {
        handleOpenVideoPlayer(videoArticles, existingIdx);
        return;
      }
      const tappedEntry = {
        article: { ...article, videoUrl: cleanVideo },
        categoryKey: categoryKey || 'thai-news',
        categoryLabel: categoryLabel || 'วิดีโอข่าว',
        categoryColor: categoryColor || colors.primary,
      };
      handleOpenVideoPlayer([tappedEntry, ...videoArticles], 0);
    },
    [videoArticles, handleOpenVideoPlayer, colors.primary],
  );

  const handleScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    setShowScrollTop((prev) => {
      const next = y > 520;
      return prev === next ? prev : next;
    });
  }, []);

  const listHeader = useMemo(
    () => (
      <>
        {/* Smart Editorial Briefing Header */}
        <HomeEditorialHeader
          totalArticlesCount={totalAllArticlesCount}
          visibleCategoriesCount={orderedHomeGroups.length}
          followedCount={followedCategories.length}
          lastUpdated={lastUpdated}
          sectionLayout={homePrefs.sectionLayout}
          onCycleLayout={cycleHomeSectionLayout}
          onOpenCustomizer={
            remoteSettings.home_customizer_enabled !== false
              ? handleOpenCustomizer
              : undefined
          }
        />

        {/* Compact Top Banner Ad (scrolls naturally with feed) */}
        <AdBanner style={styles.topScrollAdBanner} />

        {isRefreshing && (
          <HomeLoadingProgressCard
            progress={loadProgress}
            statusText={loadingStageText}
            color={colors.primary}
          />
        )}

        <CustomRefreshHeader
          visible={isRefreshing}
          label="กำลังอัปเดตข่าวทุกหมวดหมู่..."
          color={colors.primary}
        />

        {showReadyPill && !isRefreshing && (
          <View
            style={[
              styles.readyBanner,
              {
                backgroundColor: withAlpha('#10B981', 0.12),
                borderColor: withAlpha('#10B981', 0.35),
              },
            ]}
          >
            <MaterialCommunityIcons name="check-circle" size={16 * scale} color="#10B981" />
            <Text style={[styles.readyBannerText, { color: colors.text, fontSize: 12 * scale }]}>
              {isEn ? 'Latest news ready • Tap any story to read' : 'ข่าวล่าสุดพร้อมแล้ว • แตะข่าวเพื่อเปิดอ่านได้เลย'}
            </Text>
          </View>
        )}

        {/* 1. Flash Dispatch Ticker (ข่าวด่วนหมุนเวียน) */}
        {remoteSettings.home_ticker_enabled !== false && homePrefs.showTicker && (
          <FlashDispatchTicker
            articles={tickerArticles}
            onPressArticle={handlePressArticle}
          />
        )}

        {/* 2. Hero Showcase Slider + Trending Highlights */}
        {remoteSettings.home_hero_enabled !== false && homePrefs.showHero && (
          <HeroShowcase
            heroArticles={heroArticles}
            highlightArticles={highlightArticles}
            onPressArticle={handlePressArticle}
            onPlayVideo={handlePlayVideo}
          />
        )}

        {/* 3. Video News Showcase (คลิปวิดีโอข่าวจริง - เปิดหน้าเต็มปัดดูทีละหน้าได้) */}
        {homePrefs.showVideos && videoArticles.length > 0 && (
          <VideoNewsShowcase
            videos={videoArticles}
            onPlayVideo={(_, idx) => handleOpenVideoPlayer(videoArticles, idx)}
            onViewAllVideos={() => handleOpenVideoPlayer(videoArticles, 0)}
            onPressArticle={handlePressArticle}
          />
        )}

        {/* 4. Quick Category Jump Bar (แถบทางลัดหมวดหมู่) */}
        {remoteSettings.home_quick_nav_enabled !== false && homePrefs.showQuickNav && (
          <CategoryQuickNav
            groups={orderedHomeGroups}
            totalArticlesCount={totalAllArticlesCount}
            categorySections={categorySections}
            followedCategories={followedCategories}
            onSelectCategory={handleSelectCategoryQuickNav}
            onOpenCustomizer={
              remoteSettings.home_customizer_enabled !== false
                ? handleOpenCustomizer
                : undefined
            }
          />
        )}
      </>
    ),
    [
      totalAllArticlesCount,
      orderedHomeGroups,
      followedCategories,
      lastUpdated,
      homePrefs.sectionLayout,
      homePrefs.showTicker,
      homePrefs.showHero,
      homePrefs.showVideos,
      homePrefs.showQuickNav,
      cycleHomeSectionLayout,
      remoteSettings.home_customizer_enabled,
      remoteSettings.home_ticker_enabled,
      remoteSettings.home_hero_enabled,
      remoteSettings.home_quick_nav_enabled,
      handleOpenCustomizer,
      handlePlayVideo,
      handleOpenVideoPlayer,
      isRefreshing,
      showReadyPill,
      loadProgress,
      loadingStageText,
      colors.primary,
      colors.text,
      scale,
      isEn,
      tickerArticles,
      handlePressArticle,
      heroArticles,
      highlightArticles,
      videoArticles,
      categorySections,
      handleSelectCategoryQuickNav,
    ],
  );

  const listFooter = useMemo(() => {
    if (remoteSettings.home_customizer_enabled === false) return null;
    return (
      <Pressable
        onPress={handleOpenCustomizer}
        style={({ pressed }) => [
          styles.customizeFooterCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.customizeFooterIcon,
            { backgroundColor: withAlpha(colors.primary, 0.14) },
          ]}
        >
          <MaterialCommunityIcons
            name="tune-variant"
            size={18 * scale}
            color={colors.primary}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.customizeFooterTitle,
              { color: colors.text, fontSize: 13 * scale },
            ]}
          >
            {isEn ? 'Personalize Your Home Feed' : 'ปรับแต่งหน้าแรกในสไตล์คุณ'}
          </Text>
          <Text
            style={[
              styles.customizeFooterSub,
              { color: colors.muted, fontSize: 11 * scale },
            ]}
          >
            {hiddenCount > 0
              ? isEn
                ? `${hiddenCount} hidden ${hiddenCount === 1 ? 'topic' : 'topics'} • Tap to manage or restore`
                : `ซ่อนอยู่ ${hiddenCount} หมวดหมู่ (จาก ${feedGroups.length} หมวด) • แตะเพื่อจัดการ`
              : isEn
              ? 'Change card style, pin favorite topics, or hide sections'
              : 'สลับรูปแบบการ์ด ปักหมุดหมวดโปรด หรือซ่อนหมวดที่ไม่ต้องการ'}
          </Text>
        </View>
        <MaterialCommunityIcons
          name="chevron-right"
          size={18 * scale}
          color={colors.primary}
        />
      </Pressable>
    );
  }, [
    remoteSettings.home_customizer_enabled,
    handleOpenCustomizer,
    colors.surface,
    colors.border,
    colors.primary,
    colors.text,
    colors.muted,
    scale,
    isEn,
    hiddenCount,
    feedGroups.length,
  ]);

  const renderSectionItem = useCallback(
    ({ item: group, index }: { item: (typeof visibleSections)[number]; index: number }) => {
      const groupArticles = categorySections[group.key] || [];
      const shouldShowAd = index === 0 || index === 2 || index === 5;

      return (
        <View
          onLayout={(e) => {
            setCategoryLayout(group.key, e.nativeEvent.layout.y);
          }}
        >
          <CategorySectionBlock
            group={group}
            articles={groupArticles}
            layoutMode={homePrefs.sectionLayout}
            isFollowed={followedCategories.includes(group.key)}
            onToggleFollow={toggleFollowCategory}
            onHideCategory={toggleHideCategory}
            onPressArticle={handlePressArticle}
            onPlayVideo={handlePlayVideo}
            onViewAll={handleViewAllCategory}
          />
          {shouldShowAd && <AdCard style={styles.inFeedSectionAd} />}
        </View>
      );
    },
    [
      categorySections,
      setCategoryLayout,
      homePrefs.sectionLayout,
      followedCategories,
      toggleFollowCategory,
      toggleHideCategory,
      handlePressArticle,
      handlePlayVideo,
      handleViewAllCategory,
    ],
  );

  // Shimmer Loading Gate: wait until ALL category sections finish loading or refreshing before allowing clicks
  if (isSectionsLoading || isRefreshing) {
    return (
      <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
        <TopProgressBar progress={loadProgress} visible={true} color={colors.primary} />
        <CategoryTabBar vm={vm} sticky />
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.list, { paddingBottom: 24 }]}
        >
          <HomeLoadingProgressCard
            progress={loadProgress}
            statusText={loadingStageText}
            color={colors.primary}
          />
          <HomeEditorialSkeleton />
        </ScrollView>
        <AdBanner
          style={[
            styles.bottomAdBanner,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screenContainer, { backgroundColor: 'transparent' }]}>
      <TopProgressBar progress={loadProgress} visible={isRefreshing} color={colors.primary} />

      {/* Sticky Top Category Tab Bar */}
      <CategoryTabBar vm={vm} sticky />

      <FlatList
        ref={homeScrollRef}
        data={visibleSections}
        keyExtractor={(group) => `cat-section-${group.key}`}
        renderItem={renderSectionItem}
        ListHeaderComponent={listHeader}
        ListFooterComponent={listFooter}
        onScroll={handleScroll}
        scrollEventThrottle={64}
        showsVerticalScrollIndicator={false}
        overScrollMode="never"
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        updateCellsBatchingPeriod={50}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        onScrollToIndexFailed={(info) => {
          homeScrollRef.current?.scrollToOffset({
            offset: info.averageItemLength * info.index + 520,
            animated: true,
          });
          setTimeout(() => {
            try {
              homeScrollRef.current?.scrollToIndex({
                index: info.index,
                animated: true,
                viewOffset: 8,
              });
            } catch {}
          }, 120);
        }}
        contentContainerStyle={[styles.list, { paddingBottom: 32 }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefreshAll(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      />

      {/* Floating Scroll-To-Top Pill */}
      {showScrollTop && (
        <Pressable
          onPress={() => homeScrollRef.current?.scrollToOffset({ offset: 0, animated: true })}
          style={({ pressed }) => [
            styles.scrollTopFab,
            {
              backgroundColor: colors.primary,
              opacity: pressed ? 0.85 : 0.96,
              transform: [{ scale: pressed ? 0.95 : 1 }],
            },
          ]}
          accessibilityLabel="เลื่อนกลับด้านบนสุด"
        >
          <MaterialCommunityIcons
            name="arrow-up"
            size={16 * scale}
            color={colors.onPrimary}
          />
          <Text
            style={[
              styles.scrollTopText,
              { color: colors.onPrimary, fontSize: 11.5 * scale },
            ]}
          >
            {isEn ? 'Top' : 'บนสุด'}
          </Text>
        </Pressable>
      )}

      <AdBanner
        style={[
          styles.bottomAdBanner,
          { backgroundColor: colors.surface, borderTopColor: colors.border },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 96,
  },
  customizeFooterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 13,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 8,
  },
  customizeFooterIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customizeFooterTitle: {
    fontWeight: '800',
  },
  customizeFooterSub: {
    fontWeight: '500',
    marginTop: 2,
  },
  scrollTopFab: {
    position: 'absolute',
    right: 16,
    bottom: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 5,
  },
  scrollTopText: {
    fontWeight: '800',
  },
  topScrollAdBanner: {
    marginBottom: 10,
    paddingVertical: 2,
  },
  bottomAdBanner: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 5,
  },
  inFeedSectionAd: {
    marginVertical: 10,
  },
  readyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
  },
  readyBannerText: {
    fontWeight: '700',
  },
});
