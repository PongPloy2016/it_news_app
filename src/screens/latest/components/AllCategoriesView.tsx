import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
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
import { CategoryQuickNav } from '../../../components/home/CategoryQuickNav';
import { CategorySectionBlock } from '../../../components/home/CategorySectionBlock';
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
    feedGroups,
    orderedHomeGroups,
    homePrefs,
    followedCategories,
    lastUpdated,
    totalAllArticlesCount,
    handleRefreshAll,
    handlePressArticle,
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
  const isEn = resolvedLanguage === 'en';
  const hiddenCount = homePrefs.hiddenCategories.length;

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (y > 520 && !showScrollTop) {
      setShowScrollTop(true);
    } else if (y <= 520 && showScrollTop) {
      setShowScrollTop(false);
    }
  };

  // Initial Skeleton Loading State
  if (isSectionsLoading && Object.keys(categorySections).length === 0) {
    return (
      <View style={[styles.screenContainer, { backgroundColor: colors.background }]}>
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
    <View style={[styles.screenContainer, { backgroundColor: colors.background }]}>
      <TopProgressBar progress={loadProgress} visible={isRefreshing} color={colors.primary} />

      {/* Sticky Top Category Tab Bar */}
      <CategoryTabBar vm={vm} sticky />

      <ScrollView
        ref={homeScrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.list, { paddingBottom: 32 }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefreshAll(true)}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
      >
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
              ? () => setIsHomeCustomizerOpen(true)
              : undefined
          }
        />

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
          />
        )}

        {/* 3. Quick Category Jump Bar (แถบทางลัดหมวดหมู่) */}
        {remoteSettings.home_quick_nav_enabled !== false && homePrefs.showQuickNav && (
          <CategoryQuickNav
            groups={orderedHomeGroups}
            totalArticlesCount={totalAllArticlesCount}
            categorySections={categorySections}
            followedCategories={followedCategories}
            onSelectCategory={handleSelectCategoryQuickNav}
            onOpenCustomizer={
              remoteSettings.home_customizer_enabled !== false
                ? () => setIsHomeCustomizerOpen(true)
                : undefined
            }
          />
        )}

        {/* 4. Category Section Blocks (จัดเรียงหมวดปักหมุดขึ้นก่อน พร้อมแทรกโฆษณาในฟีด) */}
        {(() => {
          let visibleSectionIndex = 0;
          return orderedHomeGroups.map((group) => {
            const groupArticles = categorySections[group.key] || [];
            if (groupArticles.length === 0) return null;

            const currentIdx = visibleSectionIndex++;
            // Limit in-feed ads in ScrollView to prevent memory exhaustion (OOM)
            // Displays at most 2 well-spaced in-feed ads (after 2nd and 6th category sections)
            const shouldShowAd = currentIdx === 1 || currentIdx === 5;

            return (
              <React.Fragment key={`cat-section-wrap-${group.key}`}>
                <View
                  key={`cat-section-${group.key}`}
                  onLayout={(e) => {
                    const y = e.nativeEvent.layout.y;
                    setCategoryLayout(group.key, y);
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
                    onViewAll={handleViewAllCategory}
                  />
                </View>

                {shouldShowAd && (
                  <AdCard style={styles.inFeedSectionAd} />
                )}
              </React.Fragment>
            );
          });
        })()}

        {/* 5. Footer Customize / Hidden Topics Card */}
        {remoteSettings.home_customizer_enabled !== false && (
          <Pressable
            onPress={() => setIsHomeCustomizerOpen(true)}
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
        )}
      </ScrollView>

      {/* Floating Scroll-To-Top Pill */}
      {showScrollTop && (
        <Pressable
          onPress={() => homeScrollRef.current?.scrollTo({ y: 0, animated: true })}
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
  bottomAdBanner: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 2,
  },
  inFeedSectionAd: {
    marginVertical: 10,
  },
});
