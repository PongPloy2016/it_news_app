import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AdBanner } from '../../components/AdBanner';
import { AdCard } from '../../components/AdCard';
import { NewsCard } from '../../components/NewsCard';
import { BookmarkListSkeleton } from '../../components/SkeletonCard';
import { ThemeAmbientBackground } from '../../components/ThemeAmbientBackground';
import { typography } from '../../theme';
import { withAlpha } from '../latest/constants';
import { BookmarksEmptyView } from './components/BookmarksEmptyView';
import { BookmarksSearchBar } from './components/BookmarksSearchBar';
import { CloudSyncBanner } from './components/CloudSyncBanner';
import { useBookmarksViewModel } from './useBookmarksViewModel';

export function BookmarksScreen() {
  const vm = useBookmarksViewModel();
  const {
    allArticles,
    filteredArticles,
    isManualSyncing,
    isSyncingBookmarks,
    syncFeedback,
    syncFeedbackTone,
    handleSyncDown,
    handleArticlePress,
    toggleBookmark,
    resetFilters,
    colors,
    scale,
    isDark,
    insets,
    settings,
    resolvedLanguage,
  } = vm;

  const isEn = resolvedLanguage === 'en';
  const isGrid = settings.cardLayout === 'grid';

  const feedbackStyle =
    syncFeedbackTone === 'success'
      ? {
          bg: isDark ? 'rgba(16, 185, 129, 0.16)' : 'rgba(16, 185, 129, 0.10)',
          border: isDark ? 'rgba(16, 185, 129, 0.32)' : 'rgba(16, 185, 129, 0.24)',
          iconColor: isDark ? '#34D399' : '#059669',
          icon: 'check-circle-outline' as const,
        }
      : syncFeedbackTone === 'error'
        ? {
            bg: isDark ? 'rgba(239, 68, 68, 0.16)' : 'rgba(239, 68, 68, 0.10)',
            border: isDark ? 'rgba(239, 68, 68, 0.32)' : 'rgba(239, 68, 68, 0.24)',
            iconColor: isDark ? '#FCA5A5' : '#DC2626',
            icon: 'alert-circle-outline' as const,
          }
        : {
            bg: withAlpha(colors.primary, isDark ? 0.18 : 0.1),
            border: withAlpha(colors.primary, isDark ? 0.34 : 0.22),
            iconColor: colors.primary,
            icon: 'information-outline' as const,
          };

  const listHeader = (
    <View style={styles.headerContainer}>
      <CloudSyncBanner vm={vm} />
      {syncFeedback && (
        <View
          style={[
            styles.feedbackBanner,
            {
              backgroundColor: feedbackStyle.bg,
              borderColor: feedbackStyle.border,
            },
          ]}
        >
          <MaterialCommunityIcons
            name={feedbackStyle.icon}
            size={16}
            color={feedbackStyle.iconColor}
          />
          <Text
            style={[
              styles.feedbackText,
              {
                color: colors.text,
                fontSize: 12 * scale,
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {syncFeedback}
          </Text>
        </View>
      )}
      <BookmarksSearchBar vm={vm} />

      {/* In Grid mode, place full-width in-feed AdCard right below search/filter bar */}
      {isGrid && filteredArticles.length > 0 && <AdCard style={styles.inFeedAdCard} />}
    </View>
  );

  // 1. Loading Skeleton State when manually syncing or fetching initial bookmarks
  if (isManualSyncing || (isSyncingBookmarks && !allArticles.length)) {
    return (
      <View style={[styles.screenContainer, { backgroundColor: colors.background }]}>
        <ThemeAmbientBackground />
        <View style={styles.skeletonContainer}>
          <View style={styles.skeletonHeaderWrap}>{listHeader}</View>
          <BookmarkListSkeleton count={5} />
        </View>
        <AdBanner
          style={[
            styles.bottomAdBanner,
            { backgroundColor: colors.surface, borderTopColor: colors.border },
          ]}
        />
      </View>
    );
  }

  // 2. Empty State (no saved articles and not currently syncing)
  if (!allArticles.length && !isSyncingBookmarks) {
    return (
      <View style={[styles.screenContainer, { backgroundColor: colors.background }]}>
        <ThemeAmbientBackground />
        <BookmarksEmptyView vm={vm} header={listHeader} />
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
      <ThemeAmbientBackground />
      <FlatList
        key={isGrid ? 'bookmarks-grid-2cols' : 'bookmarks-list-1col'}
        numColumns={isGrid ? 2 : 1}
        columnWrapperStyle={isGrid ? styles.gridColumnWrap : undefined}
        data={filteredArticles}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={listHeader}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(insets.bottom + 20, 28) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isSyncingBookmarks}
            onRefresh={() => void handleSyncDown(false)}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          isSyncingBookmarks ? (
            <BookmarkListSkeleton count={5} />
          ) : (
            <View
              style={[
                styles.searchEmptyCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.searchEmptyIconWrap,
                  { backgroundColor: withAlpha(colors.primary, isDark ? 0.18 : 0.1) },
                ]}
              >
                <MaterialCommunityIcons
                  name="magnify-close"
                  size={28}
                  color={colors.primary}
                />
              </View>
              <Text
                style={[
                  styles.searchEmptyTitle,
                  {
                    color: colors.text,
                    fontSize: 15 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {isEn ? 'No matching saved news' : 'ไม่พบข่าวที่ตรงกับเงื่อนไข'}
              </Text>
              <Text
                style={[
                  styles.searchEmptySub,
                  {
                    color: colors.muted,
                    fontSize: 12.5 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {isEn
                  ? 'Try another keyword, publisher filter, or show read articles'
                  : 'ลองเปลี่ยนคำค้นหา สำนักข่าว หรือล้างตัวกรองเพื่อดูข่าวทั้งหมด'}
              </Text>
              <Pressable
                onPress={resetFilters}
                style={({ pressed }) => [
                  styles.resetFilterBtn,
                  {
                    backgroundColor: colors.primary,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="filter-off-outline"
                  size={15}
                  color={colors.onPrimary}
                />
                <Text
                  style={[
                    styles.resetFilterBtnText,
                    { color: colors.onPrimary, fontSize: 12.5 * scale },
                  ]}
                >
                  {isEn ? 'Reset all filters' : 'ล้างตัวกรองทั้งหมด'}
                </Text>
              </Pressable>
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <View style={isGrid ? styles.gridItemWrapper : undefined}>
            <NewsCard
              article={item}
              isBookmarked
              onToggleBookmark={() => toggleBookmark(item)}
              onPress={() => handleArticlePress(item)}
            />
            {!isGrid && (index + 1) % 8 === 0 && <AdCard style={styles.inFeedAdCard} />}
          </View>
        )}
      />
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
  bottomAdBanner: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 2,
  },
  inFeedAdCard: {
    marginVertical: 10,
  },
  headerContainer: {
    paddingTop: 4,
  },
  skeletonContainer: {
    flex: 1,
  },
  skeletonHeaderWrap: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  list: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  gridColumnWrap: {
    gap: 10,
    justifyContent: 'space-between',
  },
  gridItemWrapper: {
    flex: 1,
  },
  feedbackBanner: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 8.5,
  },
  feedbackText: {
    flex: 1,
    fontWeight: '600',
  },
  searchEmptyCard: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  searchEmptyIconWrap: {
    alignItems: 'center',
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    marginBottom: 4,
    width: 56,
  },
  searchEmptyTitle: {
    fontWeight: '800',
    textAlign: 'center',
  },
  searchEmptySub: {
    lineHeight: 20,
    textAlign: 'center',
  },
  resetFilterBtn: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  resetFilterBtnText: {
    fontWeight: '700',
  },
});
