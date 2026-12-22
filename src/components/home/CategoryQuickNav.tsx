import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FeedGroup } from '../../config/categories';
import { getCategoryVisual } from '../../config/categoryVisuals';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { NewsArticle } from '../../types';

interface Props {
  groups: FeedGroup[];
  totalArticlesCount: number;
  categorySections?: Record<string, NewsArticle[]>;
  followedCategories?: string[];
  onSelectCategory: (groupKey: string) => void;
  onOpenCustomizer?: () => void;
}

function QuickNavThumbnail({
  imageUrl,
  iconName,
  fallbackColor,
  scale,
}: {
  imageUrl?: string;
  iconName?: keyof typeof MaterialCommunityIcons.glyphMap;
  fallbackColor?: string;
  scale: number;
}) {
  const [hasError, setHasError] = useState(false);
  const size = 22 * scale;
  const radius = size / 2;

  if (imageUrl && !hasError) {
    const optimized = imageUrl.includes('images.unsplash.com')
      ? imageUrl.replace(/w=\d+/, 'w=120')
      : imageUrl;

    return (
      <View style={[styles.thumbWrap, { width: size, height: size, borderRadius: radius }]}>
        <Image
          source={{ uri: optimized }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
          onError={() => setHasError(true)}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.thumbWrap,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: fallbackColor || '#3B82F6',
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <MaterialCommunityIcons
        name={iconName || 'newspaper'}
        size={11 * scale}
        color="#FFFFFF"
      />
    </View>
  );
}

export function CategoryQuickNav({
  groups,
  totalArticlesCount,
  categorySections,
  followedCategories = [],
  onSelectCategory,
  onOpenCustomizer,
}: Props) {
  const { colors, scale, isDark, resolvedLanguage } = useNews();
  const isEn = resolvedLanguage === 'en';
  const followedSet = new Set(followedCategories);

  return (
    <View style={styles.container}>
      {/* 1. Header Bar */}
      <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
        <View style={styles.headerTitleWrap}>
          <View style={[styles.badgePill, { backgroundColor: colors.primary }]}>
            <MaterialCommunityIcons
              name="compass-outline"
              size={12 * scale}
              color={colors.onPrimary}
              style={{ marginRight: 3 }}
            />
            <Text
              style={[
                styles.badgeText,
                { color: colors.onPrimary, fontSize: 10.5 * scale },
              ]}
            >
              {isEn ? 'Topics' : 'ข้ามไปหมวดหมู่'}
            </Text>
          </View>
          <Text
            numberOfLines={1}
            style={[styles.countStat, { color: colors.muted, fontSize: 11 * scale }]}
          >
            {isEn
              ? `${groups.length} topics • ${totalArticlesCount} stories`
              : `${groups.length} หมวด • ${totalArticlesCount} ข่าว`}
          </Text>
        </View>

        {onOpenCustomizer && (
          <Pressable
            hitSlop={8}
            onPress={onOpenCustomizer}
            style={({ pressed }) => [
              styles.manageBtn,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <MaterialCommunityIcons
              name="tune-variant"
              size={13 * scale}
              color={colors.primary}
            />
            <Text
              style={[
                styles.manageBtnText,
                { color: colors.primary, fontSize: 11 * scale },
              ]}
            >
              {isEn ? 'Manage' : 'จัดการหมวด'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* 2. Horizontal Scrollable Jump Pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        style={styles.scrollView}
      >
        {groups.map((group) => {
          const visual = getCategoryVisual(
            group.key,
            group.label,
            group.color,
            resolvedLanguage,
          );
          const isPinned = followedSet.has(group.key);
          const count = categorySections?.[group.key]?.length ?? 0;

          return (
            <Pressable
              key={`nav-${group.key}`}
              onPress={() => onSelectCategory(group.key)}
              style={({ pressed }) => [
                styles.pillBtn,
                {
                  backgroundColor: isPinned
                    ? withAlpha(group.color, isDark ? 0.16 : 0.08)
                    : colors.surface,
                  borderColor: isPinned
                    ? withAlpha(group.color, 0.45)
                    : colors.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <QuickNavThumbnail
                imageUrl={visual.image}
                iconName={visual.icon}
                fallbackColor={group.color}
                scale={scale}
              />
              <Text
                style={[
                  styles.pillText,
                  {
                    color: colors.text,
                    fontSize: 12 * scale,
                    fontWeight: isPinned ? '800' : '600',
                  },
                ]}
              >
                {visual.shortLabel}
              </Text>
              {isPinned && (
                <MaterialCommunityIcons
                  name="star"
                  size={11 * scale}
                  color="#F59E0B"
                  style={{ marginLeft: 3 }}
                />
              )}
              {count > 0 && (
                <View
                  style={[
                    styles.countMiniPill,
                    { backgroundColor: withAlpha(group.color, 0.14) },
                  ]}
                >
                  <Text
                    style={[
                      styles.countMiniText,
                      { color: group.color, fontSize: 9.5 * scale },
                    ]}
                  >
                    {count}
                  </Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 18,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 10,
    gap: 8,
  },
  headerTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontWeight: '800',
  },
  countStat: {
    fontWeight: '600',
    flexShrink: 1,
  },
  manageBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  manageBtnText: {
    fontWeight: '700',
  },
  scrollView: {
    marginHorizontal: -16,
  },
  scrollContent: {
    gap: 8,
    paddingHorizontal: 16,
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 7,
    paddingRight: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  thumbWrap: {
    marginRight: 6,
    overflow: 'hidden',
  },
  pillText: {
    fontWeight: '600',
  },
  countMiniPill: {
    marginLeft: 5,
    paddingHorizontal: 5.5,
    paddingVertical: 1,
    borderRadius: 999,
  },
  countMiniText: {
    fontWeight: '800',
  },
});
