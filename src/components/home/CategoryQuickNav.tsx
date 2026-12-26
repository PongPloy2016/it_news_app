import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FeedGroup } from '../../config/categories';
import { getCategoryVisual } from '../../config/categoryVisuals';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { typography } from '../../theme';
import { NewsArticle } from '../../types';

interface Props {
  groups: FeedGroup[];
  totalArticlesCount: number;
  categorySections?: Record<string, NewsArticle[]>;
  followedCategories?: string[];
  onSelectCategory: (groupKey: string) => void;
  onOpenCustomizer?: () => void;
}

const QuickNavPhotoTile = memo(function QuickNavPhotoTile({
  imageUrl,
  label,
  iconName,
  color,
  count,
  isPinned,
  scale,
  borderColor,
  onPress,
}: {
  imageUrl?: string;
  label: string;
  iconName: keyof typeof MaterialCommunityIcons.glyphMap;
  color: string;
  count: number;
  isPinned: boolean;
  scale: number;
  borderColor: string;
  onPress: () => void;
}) {
  const [hasError, setHasError] = useState(false);

  const optimizedUrl =
    imageUrl && !hasError
      ? imageUrl.includes('images.unsplash.com')
        ? imageUrl.replace(/w=\d+/, 'w=280')
        : imageUrl
      : undefined;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.photoTile,
        {
          backgroundColor: withAlpha(color, 0.25),
          borderColor: isPinned ? color : borderColor,
          borderWidth: isPinned ? 1.5 : 1,
          opacity: pressed ? 0.85 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      {optimizedUrl ? (
        <Image
          source={{ uri: optimizedUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setHasError(true)}
        />
      ) : (
        <LinearGradient
          colors={[color, withAlpha(color, 0.65)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}

      <LinearGradient
        colors={['rgba(8, 12, 22, 0.28)', 'rgba(8, 12, 22, 0.14)', 'rgba(8, 12, 22, 0.84)']}
        locations={[0, 0.38, 1]}
        style={styles.tileOverlay}
      >
        <View style={styles.tileTopRow}>
          <View
            style={[
              styles.tileIconBadge,
              {
                backgroundColor: isPinned ? '#F59E0B' : withAlpha(color, 0.9),
              },
            ]}
          >
            <MaterialCommunityIcons
              name={isPinned ? 'star' : iconName}
              size={11 * scale}
              color="#FFFFFF"
            />
          </View>

          {count > 0 && (
            <View style={styles.tileCountPill}>
              <Text style={[styles.tileCountText, { fontSize: 9.5 * scale }]}>
                {count}
              </Text>
            </View>
          )}
        </View>

        <Text
          numberOfLines={1}
          style={[
            styles.tileLabel,
            { fontSize: 11.5 * scale, fontFamily: typography.fontFamily },
          ]}
        >
          {label}
        </Text>
      </LinearGradient>
    </Pressable>
  );
});

export function CategoryQuickNav({
  groups,
  totalArticlesCount,
  categorySections,
  followedCategories = [],
  onSelectCategory,
  onOpenCustomizer,
}: Props) {
  const { colors, scale, resolvedLanguage } = useNews();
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

      {/* 2. Horizontal Visual Photo Cover Tiles */}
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
            <QuickNavPhotoTile
              key={`nav-${group.key}`}
              imageUrl={visual.image}
              label={visual.shortLabel}
              iconName={visual.icon}
              color={group.color}
              count={count}
              isPinned={isPinned}
              scale={scale}
              borderColor={colors.border}
              onPress={() => onSelectCategory(group.key)}
            />
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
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
    gap: 9,
    paddingHorizontal: 16,
  },
  photoTile: {
    width: 114,
    height: 76,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 2,
  },
  tileOverlay: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 8,
  },
  tileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileIconBadge: {
    width: 21,
    height: 21,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileCountPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  tileCountText: {
    color: '#F8FAFC',
    fontWeight: '800',
  },
  tileLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.1,
    textShadowColor: 'rgba(0, 0, 0, 0.5)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
});
