import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { memo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { AppColors, typography } from '../../../theme';
import { withAlpha } from '../../latest/constants';
import { BookmarksViewModel, SourceFilterItem } from '../types';

interface PublisherChipProps {
  source: SourceFilterItem;
  isSelected: boolean;
  dataSaverEnabled?: boolean;
  colors: AppColors;
  scale: number;
  isDark: boolean;
  onPress: () => void;
}

const PublisherChip = memo(function PublisherChip({
  source,
  isSelected,
  dataSaverEnabled,
  colors,
  scale,
  isDark,
  onPress,
}: PublisherChipProps) {
  const [logoError, setLogoError] = useState(false);
  const isAll = source.key === 'all';
  const showLogo = !isAll && Boolean(source.logoUrl) && !dataSaverEnabled && !logoError;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: isSelected ? colors.primary : colors.surface,
          borderColor: isSelected ? colors.primary : colors.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
    >
      {isAll ? (
        <MaterialCommunityIcons
          name="bookmark-multiple-outline"
          size={14}
          color={isSelected ? colors.onPrimary : colors.primary}
        />
      ) : showLogo ? (
        <Image
          source={{ uri: source.logoUrl }}
          style={styles.chipLogo}
          resizeMode="contain"
          fadeDuration={0}
          onError={() => setLogoError(true)}
        />
      ) : null}

      <Text
        numberOfLines={1}
        style={[
          styles.chipLabel,
          {
            color: isSelected ? colors.onPrimary : colors.text,
            fontWeight: isSelected ? '700' : '600',
            fontSize: 12 * scale,
            fontFamily: typography.fontFamily,
          },
        ]}
      >
        {source.label}
      </Text>

      <View
        style={[
          styles.chipCountBadge,
          {
            backgroundColor: isSelected
              ? withAlpha(colors.onPrimary, 0.2)
              : isDark
                ? 'rgba(255, 255, 255, 0.08)'
                : colors.surfaceVariant,
          },
        ]}
      >
        <Text
          style={[
            styles.chipCountText,
            {
              color: isSelected ? colors.onPrimary : colors.muted,
              fontSize: 10.5 * scale,
            },
          ]}
        >
          {source.count}
        </Text>
      </View>
    </Pressable>
  );
});

export function BookmarksSearchBar({ vm }: { vm: BookmarksViewModel }) {
  const {
    allArticles,
    filteredArticles,
    searchQuery,
    setSearchQuery,
    availableSources,
    selectedSource,
    setSelectedSource,
    sortOrder,
    toggleSortOrder,
    readFilter,
    setReadFilter,
    unreadCount,
    hasActiveFilters,
    resetFilters,
    handleLayoutToggle,
    settings,
    colors,
    scale,
    isDark,
    resolvedLanguage,
  } = vm;

  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const isEn = resolvedLanguage === 'en';

  if (allArticles.length === 0) {
    return null;
  }

  const showUnreadToggle =
    (unreadCount > 0 && unreadCount < allArticles.length) || readFilter === 'unread';

  const layoutIcon: keyof typeof MaterialCommunityIcons.glyphMap =
    settings.cardLayout === 'compact'
      ? 'view-agenda-outline'
      : settings.cardLayout === 'magazine'
        ? 'view-grid-outline'
        : 'view-headline';

  return (
    <View style={styles.container}>
      {/* Elevated Search Input */}
      <View
        style={[
          styles.searchBar,
          {
            backgroundColor: colors.surface,
            borderColor:
              isSearchFocused || searchQuery.length > 0
                ? withAlpha(colors.primary, 0.55)
                : colors.border,
            shadowColor: colors.text,
          },
        ]}
      >
        <MaterialCommunityIcons
          name="magnify"
          size={19}
          color={
            isSearchFocused || searchQuery.length > 0 ? colors.primary : colors.muted
          }
        />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          onFocus={() => setIsSearchFocused(true)}
          onBlur={() => setIsSearchFocused(false)}
          placeholder={
            isEn
              ? 'Search saved news, publisher, author...'
              : 'ค้นหาข่าวที่บันทึก, สำนักข่าว หรือผู้เขียน...'
          }
          placeholderTextColor={colors.muted}
          style={[
            styles.searchInput,
            {
              color: colors.text,
              fontSize: 13.5 * scale,
              fontFamily: typography.fontFamily,
            },
          ]}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <Pressable
            onPress={() => setSearchQuery('')}
            hitSlop={8}
            accessibilityLabel={isEn ? 'Clear search' : 'ล้างคำค้นหา'}
          >
            <MaterialCommunityIcons name="close-circle" size={17} color={colors.muted} />
          </Pressable>
        )}
      </View>

      {/* Edge-to-Edge Publisher Filter Chips */}
      {availableSources.length > 2 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipsScrollView}
          contentContainerStyle={styles.chipsScroll}
        >
          {availableSources.map((source) => (
            <PublisherChip
              key={source.key}
              source={source}
              isSelected={selectedSource === source.key}
              dataSaverEnabled={settings.dataSaverEnabled}
              colors={colors}
              scale={scale}
              isDark={isDark}
              onPress={() => setSelectedSource(source.key)}
            />
          ))}
        </ScrollView>
      )}

      {/* Results Count + Quick Controls Toolbar */}
      <View style={styles.toolbarRow}>
        <View style={styles.countWrap}>
          <Text
            numberOfLines={1}
            style={[
              styles.countText,
              {
                color: colors.muted,
                fontSize: 12 * scale,
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {hasActiveFilters
              ? isEn
                ? `${filteredArticles.length} of ${allArticles.length} saved`
                : `แสดง ${filteredArticles.length} จาก ${allArticles.length} ข่าว`
              : isEn
                ? `${allArticles.length} saved articles`
                : `บันทึกไว้ ${allArticles.length} ข่าว`}
          </Text>

          {hasActiveFilters && (
            <Pressable
              onPress={resetFilters}
              hitSlop={6}
              style={[
                styles.resetInlineBtn,
                { backgroundColor: withAlpha(colors.primary, isDark ? 0.2 : 0.1) },
              ]}
            >
              <Text
                style={[
                  styles.resetInlineText,
                  { color: colors.primary, fontSize: 10.5 * scale },
                ]}
              >
                {isEn ? 'Reset' : 'รีเซ็ต'}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.controlsWrap}>
          {showUnreadToggle && (
            <Pressable
              onPress={() =>
                setReadFilter(readFilter === 'unread' ? 'all' : 'unread')
              }
              hitSlop={4}
              style={({ pressed }) => [
                styles.controlPill,
                {
                  backgroundColor:
                    readFilter === 'unread'
                      ? withAlpha(colors.primary, isDark ? 0.24 : 0.12)
                      : colors.surface,
                  borderColor:
                    readFilter === 'unread' ? colors.primary : colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: readFilter === 'unread' }}
            >
              <View
                style={[
                  styles.unreadDot,
                  {
                    backgroundColor:
                      readFilter === 'unread' ? colors.primary : colors.accent,
                  },
                ]}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.controlPillText,
                  {
                    color: readFilter === 'unread' ? colors.primary : colors.text,
                    fontSize: 11 * scale,
                  },
                ]}
              >
                {isEn ? `Unread (${unreadCount})` : `ยังไม่อ่าน (${unreadCount})`}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={toggleSortOrder}
            hitSlop={4}
            style={({ pressed }) => [
              styles.controlPill,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Toggle sort order' : 'สลับการเรียงลำดับข่าว'}
          >
            <MaterialCommunityIcons
              name={sortOrder === 'newest' ? 'sort-descending' : 'sort-ascending'}
              size={14}
              color={colors.primary}
            />
            <Text
              numberOfLines={1}
              style={[
                styles.controlPillText,
                { color: colors.text, fontSize: 11 * scale },
              ]}
            >
              {sortOrder === 'newest'
                ? isEn
                  ? 'Newest'
                  : 'ล่าสุด'
                : isEn
                  ? 'Oldest'
                  : 'เก่าสุด'}
            </Text>
          </Pressable>

          <Pressable
            onPress={handleLayoutToggle}
            hitSlop={6}
            style={({ pressed }) => [
              styles.layoutIconBtn,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={isEn ? 'Switch card layout' : 'เปลี่ยนรูปแบบการ์ดข่าว'}
          >
            <MaterialCommunityIcons name={layoutIcon} size={16} color={colors.primary} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 4,
  },
  searchBar: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    elevation: 1.5,
    flexDirection: 'row',
    gap: 8,
    height: 44,
    paddingHorizontal: 13,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 0,
  },
  chipsScrollView: {
    marginHorizontal: -16,
    marginTop: 10,
  },
  chipsScroll: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: 2,
    paddingHorizontal: 16,
  },
  chip: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  chipLogo: {
    backgroundColor: '#FFFFFF',
    borderRadius: 4,
    height: 15,
    width: 15,
  },
  chipLabel: {
    maxWidth: 140,
  },
  chipCountBadge: {
    borderRadius: 999,
    minWidth: 20,
    paddingHorizontal: 5.5,
    paddingVertical: 1,
  },
  chipCountText: {
    fontWeight: '700',
    textAlign: 'center',
  },
  toolbarRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 10,
    marginTop: 12,
  },
  countWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minWidth: 0,
  },
  countText: {
    flexShrink: 1,
    fontWeight: '600',
  },
  resetInlineBtn: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
  },
  resetInlineText: {
    fontWeight: '700',
  },
  controlsWrap: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  controlPill: {
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    height: 28,
    paddingHorizontal: 9,
  },
  controlPillText: {
    fontWeight: '700',
  },
  unreadDot: {
    borderRadius: 3,
    height: 6,
    width: 6,
  },
  layoutIconBtn: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
});
