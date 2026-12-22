import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useState } from 'react';
import {
  Dimensions,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DrawerActions, useNavigation } from '@react-navigation/native';
import { FeedGroup } from '../../config/categories';
import { getCategoryVisual } from '../../config/categoryVisuals';
import { withAlpha } from '../../screens/latest/constants';
import { HomeSectionLayout } from '../../screens/latest/types';
import { useNews } from '../../store/NewsContext';
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import { cleanLeadText, formatRelative, sanitizeImageUrl } from '../../utils/content';

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 10;
const CARD_WIDTH = (SCREEN_WIDTH - 32 - GRID_GAP) / 2;

interface Props {
  group: FeedGroup;
  articles: NewsArticle[];
  layoutMode?: HomeSectionLayout;
  isFollowed?: boolean;
  onToggleFollow?: (groupKey: string) => void;
  onHideCategory?: (groupKey: string) => void;
  onPressArticle: (
    article: NewsArticle,
    categoryArticles?: NewsArticle[],
    groupKey?: string,
    groupLabel?: string,
  ) => void;
  onViewAll: (groupKey: string) => void;
}

export const CategorySectionBlock = memo(function CategorySectionBlock({
  group,
  articles,
  layoutMode = 'hybrid',
  isFollowed = false,
  onToggleFollow,
  onHideCategory,
  onPressArticle,
  onViewAll,
}: Props) {
  const navigation = useNavigation<any>();
  const { colors, scale, bookmarks, toggleBookmark, isDark, resolvedLanguage } = useNews();
  const visual = getCategoryVisual(group.key, group.label, group.color, resolvedLanguage);
  const [imageErrors, setImageErrors] = useState<Record<string, number>>({});
  const [displayLimit, setDisplayLimit] = useState(4);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isEn = resolvedLanguage === 'en';
  const displayArticles = articles.slice(0, displayLimit);
  const remainingCount = Math.max(0, articles.length - displayLimit);
  const nextBatchSize = Math.min(4, remainingCount);

  if (displayArticles.length === 0) return null;

  const getImageUrl = (article: NewsArticle) => {
    const errorCount = imageErrors[article.id] || 0;
    if (errorCount === 0) {
      const direct = sanitizeImageUrl(article.imageUrl);
      if (direct) return direct;
    }
    return getDiverseArticleImage(article, group.key, errorCount);
  };

  const handleImageError = (articleId: string) => {
    setImageErrors((prev) => ({
      ...prev,
      [articleId]: (prev[articleId] || 0) + 1,
    }));
  };

  const getSourceLabel = (article: NewsArticle) =>
    article.author?.split('·')[0]?.trim() || visual.shortLabel;

  const renderThumbnail = (article: NewsArticle, imgUri: string, style: any, iconSize: number) => {
    if ((imageErrors[article.id] || 0) >= 3) {
      return (
        <View
          style={[
            style,
            styles.cardFallbackWrap,
            { backgroundColor: colors.surfaceVariant },
          ]}
        >
          <MaterialCommunityIcons
            name={visual.icon}
            size={iconSize * scale}
            color={group.color}
          />
        </View>
      );
    }
    return (
      <Image
        source={{ uri: imgUri }}
        style={style}
        resizeMode="cover"
        fadeDuration={0}
        onError={() => handleImageError(article.id)}
      />
    );
  };

  const renderHybridLayout = () => {
    const leadArticle = displayArticles[0];
    const subArticles = displayArticles.slice(1);
    const leadImgUri = getImageUrl(leadArticle);
    const leadBookmarked = Boolean(bookmarks[leadArticle.id]);
    const leadSource = getSourceLabel(leadArticle);
    const leadSnippet = cleanLeadText(leadArticle.description);

    return (
      <View style={styles.hybridStack}>
        {/* 1. Lead Editorial Feature Card */}
        <Pressable
          onPress={() =>
            onPressArticle(
              { ...leadArticle, imageUrl: leadArticle.imageUrl || leadImgUri },
              articles,
              group.key,
              group.label,
            )
          }
          style={({ pressed }) => [
            styles.leadFeatureCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          <View style={[styles.leadMediaWrap, { backgroundColor: colors.surfaceVariant }]}>
            {renderThumbnail(leadArticle, leadImgUri, styles.cardImage, 32)}
            <LinearGradient
              colors={['transparent', 'rgba(10, 14, 24, 0.65)']}
              style={styles.leadMediaGradient}
            />

            <View style={[styles.leadSourceBadge, { backgroundColor: group.color }]}>
              <Text numberOfLines={1} style={[styles.leadSourceBadgeText, { fontSize: 9.5 * scale }]}>
                {leadSource}
              </Text>
            </View>

            <Pressable
              hitSlop={8}
              onPress={() => toggleBookmark(leadArticle)}
              style={styles.leadBookmarkBtn}
              accessibilityLabel={leadBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
            >
              <MaterialCommunityIcons
                name={leadBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={16 * scale}
                color={leadBookmarked ? '#FDE047' : '#FFFFFF'}
              />
            </Pressable>
          </View>

          <View style={styles.leadCardBody}>
            <Text
              numberOfLines={2}
              style={[
                styles.leadCardTitle,
                {
                  color: colors.text,
                  fontSize: 15.5 * scale,
                  lineHeight: 22.5 * scale,
                },
              ]}
            >
              {leadArticle.title}
            </Text>

            {leadSnippet && leadSnippet !== leadArticle.title ? (
              <Text
                numberOfLines={2}
                style={[
                  styles.leadCardSnippet,
                  {
                    color: colors.muted,
                    fontSize: 12 * scale,
                    lineHeight: 17.5 * scale,
                  },
                ]}
              >
                {leadSnippet}
              </Text>
            ) : null}

            <View style={styles.leadCardFooter}>
              <Text style={[styles.leadCardTime, { color: colors.muted, fontSize: 11 * scale }]}>
                {leadArticle.publishedMillis
                  ? formatRelative(leadArticle.publishedMillis)
                  : 'ล่าสุด'}
                {leadArticle.readingTime
                  ? isEn
                    ? ` • ${leadArticle.readingTime} min read`
                    : ` • อ่าน ${leadArticle.readingTime} นาที`
                  : ''}
              </Text>
              <View style={styles.readMoreHint}>
                <Text
                  style={[
                    styles.readMoreHintText,
                    { color: group.color, fontSize: 11 * scale },
                  ]}
                >
                  {isEn ? 'Read' : 'อ่านต่อ'}
                </Text>
                <MaterialCommunityIcons
                  name="arrow-right"
                  size={12 * scale}
                  color={group.color}
                />
              </View>
            </View>
          </View>
        </Pressable>

        {/* 2. Sub-Articles Portal List */}
        {subArticles.length > 0 && (
          <View
            style={[
              styles.portalListBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            {subArticles.map((article, idx) => {
              const imgUri = getImageUrl(article);
              const isBookmarked = Boolean(bookmarks[article.id]);
              const sourceLabel = getSourceLabel(article);

              return (
                <Pressable
                  key={`hybrid-sub-${group.key}-${article.id}-${idx}`}
                  onPress={() =>
                    onPressArticle(
                      { ...article, imageUrl: article.imageUrl || imgUri },
                      articles,
                      group.key,
                      group.label,
                    )
                  }
                  style={({ pressed }) => [
                    styles.portalRow,
                    idx < subArticles.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    },
                    pressed && { backgroundColor: withAlpha(group.color, 0.06) },
                  ]}
                >
                  <View style={styles.portalRowLeft}>
                    <View style={styles.portalMetaTop}>
                      <View
                        style={[
                          styles.portalDot,
                          { backgroundColor: group.color },
                        ]}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.portalSourceText,
                          { color: colors.muted, fontSize: 10.5 * scale },
                        ]}
                      >
                        {sourceLabel}
                      </Text>
                      <Text style={[styles.portalDotSep, { color: colors.muted }]}>•</Text>
                      <Text
                        style={[
                          styles.portalTimeText,
                          { color: colors.muted, fontSize: 10.5 * scale },
                        ]}
                      >
                        {article.publishedMillis
                          ? formatRelative(article.publishedMillis)
                          : 'ล่าสุด'}
                      </Text>
                    </View>

                    <Text
                      numberOfLines={2}
                      style={[
                        styles.portalTitle,
                        {
                          color: colors.text,
                          fontSize: 13.5 * scale,
                          lineHeight: 19.5 * scale,
                        },
                      ]}
                    >
                      {article.title}
                    </Text>
                  </View>

                  <View style={styles.portalRowRight}>
                    <View
                      style={[
                        styles.portalThumbWrap,
                        { backgroundColor: colors.surfaceVariant },
                      ]}
                    >
                      {renderThumbnail(article, imgUri, styles.cardImage, 20)}
                    </View>
                    <Pressable
                      hitSlop={6}
                      onPress={() => toggleBookmark(article)}
                      style={styles.portalBookmarkBtn}
                    >
                      <MaterialCommunityIcons
                        name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                        size={15 * scale}
                        color={isBookmarked ? group.color : colors.muted}
                      />
                    </Pressable>
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const renderGridLayout = () => (
    <View style={styles.grid}>
      {displayArticles.map((article, idx) => {
        const imgUri = getImageUrl(article);
        const isBookmarked = Boolean(bookmarks[article.id]);
        const sourceLabel = getSourceLabel(article);

        return (
          <Pressable
            key={`cat-grid-${group.key}-${article.id}-${idx}`}
            onPress={() =>
              onPressArticle(
                { ...article, imageUrl: article.imageUrl || imgUri },
                articles,
                group.key,
                group.label,
              )
            }
            style={({ pressed }) => [
              styles.gridCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.88 : 1,
              },
            ]}
          >
            <View style={[styles.gridMediaWrap, { backgroundColor: colors.surfaceVariant }]}>
              {renderThumbnail(article, imgUri, styles.cardImage, 26)}
              <LinearGradient
                colors={['transparent', 'rgba(15, 23, 42, 0.6)']}
                style={styles.gridMediaScrim}
              />
              <View style={[styles.floatingSource, { backgroundColor: 'rgba(15, 23, 42, 0.76)' }]}>
                <Text
                  numberOfLines={1}
                  style={[styles.floatingSourceText, { fontSize: 9 * scale }]}
                >
                  {sourceLabel}
                </Text>
              </View>
            </View>

            <View style={styles.gridCardBody}>
              <Text
                numberOfLines={2}
                style={[
                  styles.gridCardTitle,
                  {
                    color: colors.text,
                    fontSize: 12.5 * scale,
                    lineHeight: 18 * scale,
                  },
                ]}
              >
                {article.title}
              </Text>

              <View style={styles.gridCardFooter}>
                <Text
                  numberOfLines={1}
                  style={[styles.gridCardTime, { color: colors.muted, fontSize: 10 * scale }]}
                >
                  {article.publishedMillis
                    ? formatRelative(article.publishedMillis)
                    : 'ล่าสุด'}
                </Text>
                <Pressable
                  hitSlop={6}
                  onPress={() => toggleBookmark(article)}
                  style={styles.bookmarkIconBtn}
                >
                  <MaterialCommunityIcons
                    name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={15 * scale}
                    color={isBookmarked ? group.color : colors.muted}
                  />
                </Pressable>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );

  const renderCompactLayout = () => (
    <View
      style={[
        styles.portalListBox,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
        },
      ]}
    >
      {displayArticles.map((article, idx) => {
        const imgUri = getImageUrl(article);
        const isBookmarked = Boolean(bookmarks[article.id]);
        const sourceLabel = getSourceLabel(article);

        return (
          <Pressable
            key={`cat-compact-${group.key}-${article.id}-${idx}`}
            onPress={() =>
              onPressArticle(
                { ...article, imageUrl: article.imageUrl || imgUri },
                articles,
                group.key,
                group.label,
              )
            }
            style={({ pressed }) => [
              styles.compactRow,
              idx < displayArticles.length - 1 && {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.border,
              },
              pressed && { backgroundColor: withAlpha(group.color, 0.06) },
            ]}
          >
            <Text
              style={[
                styles.compactIndex,
                { color: group.color, fontSize: 13.5 * scale },
              ]}
            >
              {idx + 1}
            </Text>

            <View style={styles.portalRowLeft}>
              <Text
                numberOfLines={2}
                style={[
                  styles.portalTitle,
                  {
                    color: colors.text,
                    fontSize: 13.5 * scale,
                    lineHeight: 19 * scale,
                    marginBottom: 4,
                  },
                ]}
              >
                {article.title}
              </Text>
              <View style={styles.portalMetaTop}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.portalSourceText,
                    { color: colors.muted, fontSize: 10.5 * scale },
                  ]}
                >
                  {sourceLabel}
                </Text>
                <Text style={[styles.portalDotSep, { color: colors.muted }]}>•</Text>
                <Text
                  style={[
                    styles.portalTimeText,
                    { color: colors.muted, fontSize: 10.5 * scale },
                  ]}
                >
                  {article.publishedMillis
                    ? formatRelative(article.publishedMillis)
                    : 'ล่าสุด'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.compactThumbWrap,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              {renderThumbnail(article, imgUri, styles.cardImage, 18)}
            </View>

            <Pressable
              hitSlop={6}
              onPress={() => toggleBookmark(article)}
              style={styles.bookmarkIconBtn}
            >
              <MaterialCommunityIcons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={16 * scale}
                color={isBookmarked ? group.color : colors.muted}
              />
            </Pressable>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <View style={styles.container}>
      {/* ================= 1. SECTION HEADER BAR ================= */}
      <View style={styles.headerBar}>
        <Pressable
          onPress={() => onViewAll(group.key)}
          style={styles.headerLeft}
        >
          <View
            style={[
              styles.categoryIconSquare,
              { backgroundColor: withAlpha(group.color, isDark ? 0.22 : 0.14) },
            ]}
          >
            <MaterialCommunityIcons
              name={visual.icon}
              size={16 * scale}
              color={group.color}
            />
          </View>

          <View style={styles.headerTitleCol}>
            <View style={styles.titleWithPinRow}>
              <Text
                numberOfLines={1}
                style={[styles.categoryTitle, { color: colors.text, fontSize: 15.5 * scale }]}
              >
                {visual.label || group.label}
              </Text>
              {isFollowed && (
                <View
                  style={[
                    styles.pinnedTag,
                    { backgroundColor: withAlpha('#F59E0B', 0.16) },
                  ]}
                >
                  <MaterialCommunityIcons name="star" size={10 * scale} color="#F59E0B" />
                </View>
              )}
            </View>
          </View>

          <View style={[styles.countBadge, { backgroundColor: colors.surfaceVariant }]}>
            <Text style={[styles.countText, { color: colors.muted, fontSize: 10 * scale }]}>
              {articles.length}
            </Text>
          </View>
        </Pressable>

        <View style={styles.headerRightRow}>
          {onToggleFollow && (
            <Pressable
              hitSlop={6}
              onPress={() => onToggleFollow(group.key)}
              style={({ pressed }) => [
                styles.headerIconBtn,
                {
                  backgroundColor: isFollowed
                    ? withAlpha('#F59E0B', 0.15)
                    : colors.surfaceVariant,
                  opacity: pressed ? 0.65 : 1,
                },
              ]}
              accessibilityLabel={isFollowed ? 'เลิกปักหมุดหมวดนี้' : 'ปักหมุดหมวดนี้'}
            >
              <MaterialCommunityIcons
                name={isFollowed ? 'star' : 'star-outline'}
                size={15 * scale}
                color={isFollowed ? '#F59E0B' : colors.muted}
              />
            </Pressable>
          )}

          <Pressable
            hitSlop={8}
            onPress={() => onViewAll(group.key)}
            style={({ pressed }) => [
              styles.viewAllBtn,
              { backgroundColor: withAlpha(group.color, 0.1) },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Text style={[styles.viewAllText, { color: group.color, fontSize: 11 * scale }]}>
              {isEn ? 'All' : 'ดูทั้งหมด'}
            </Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={14 * scale}
              color={group.color}
            />
          </Pressable>

          <Pressable
            hitSlop={8}
            onPress={() => setIsMenuOpen(true)}
            style={({ pressed }) => [
              styles.headerIconBtn,
              {
                backgroundColor: colors.surfaceVariant,
                opacity: pressed ? 0.6 : 1,
              },
            ]}
            accessibilityLabel={`เมนูลัดหมวด ${group.label}`}
          >
            <MaterialCommunityIcons
              name="dots-vertical"
              size={15 * scale}
              color={colors.muted}
            />
          </Pressable>
        </View>
      </View>

      {/* ================= 2. SECTION BODY BY LAYOUT MODE ================= */}
      {layoutMode === 'grid'
        ? renderGridLayout()
        : layoutMode === 'compact'
        ? renderCompactLayout()
        : renderHybridLayout()}

      {/* ================= 3. LOAD MORE / COLLAPSE BUTTON ================= */}
      {remainingCount > 0 ? (
        <Pressable
          onPress={() => setDisplayLimit((prev) => prev + 4)}
          style={({ pressed }) => [
            styles.loadMoreBtn,
            {
              backgroundColor: withAlpha(group.color, isDark ? 0.12 : 0.06),
              borderColor: withAlpha(group.color, 0.32),
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="plus-circle-outline"
            size={15 * scale}
            color={group.color}
          />
          <Text style={[styles.loadMoreText, { color: group.color, fontSize: 12 * scale }]}>
            {isEn
              ? `Show ${nextBatchSize} more`
              : `ดูเพิ่มอีก ${nextBatchSize} ข่าว`}{' '}
            <Text style={{ color: colors.muted, fontWeight: '500' }}>
              ({isEn ? `${remainingCount} left` : `เหลืออีก ${remainingCount}`})
            </Text>
          </Text>
        </Pressable>
      ) : displayLimit > 4 ? (
        <Pressable
          onPress={() => setDisplayLimit(4)}
          style={({ pressed }) => [
            styles.loadMoreBtn,
            {
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.border,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="chevron-up"
            size={16 * scale}
            color={colors.muted}
          />
          <Text style={[styles.loadMoreText, { color: colors.muted, fontSize: 11.5 * scale }]}>
            {isEn ? 'Collapse section' : 'ย่อกลับ (แสดง 4 ข่าวแรก)'}
          </Text>
        </Pressable>
      ) : null}

      {/* ================= 4. CATEGORY QUICK OPTIONS MODAL ================= */}
      <Modal
        visible={isMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsMenuOpen(false)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setIsMenuOpen(false)}>
          <Pressable
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <View style={[styles.modalBadge, { backgroundColor: group.color }]}>
                <MaterialCommunityIcons name={visual.icon} size={16 * scale} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text, fontSize: 15 * scale }]}>
                  {group.label}
                </Text>
                <Text style={[styles.modalSubtitle, { color: colors.muted, fontSize: 11 * scale }]}>
                  {isEn
                    ? `${articles.length} stories in this category`
                    : `มีทั้งหมด ${articles.length} ข่าวในหมวดนี้`}
                </Text>
              </View>
              <Pressable
                hitSlop={8}
                onPress={() => setIsMenuOpen(false)}
                style={styles.modalCloseBtn}
              >
                <MaterialCommunityIcons name="close" size={18 * scale} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.modalActionsList}>
              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  onViewAll(group.key);
                }}
                style={({ pressed }) => [
                  styles.modalActionItem,
                  pressed && { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <MaterialCommunityIcons
                  name="newspaper-variant-outline"
                  size={19 * scale}
                  color={group.color}
                />
                <Text
                  style={[
                    styles.modalActionText,
                    { color: colors.text, fontSize: 13.5 * scale },
                  ]}
                >
                  {isEn ? 'Read all in this topic' : 'อ่านข่าวทั้งหมดในหมวดนี้'}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={16 * scale}
                  color={colors.muted}
                />
              </Pressable>

              {onToggleFollow && (
                <Pressable
                  onPress={() => {
                    onToggleFollow(group.key);
                    setIsMenuOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.modalActionItem,
                    pressed && { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={isFollowed ? 'star-off-outline' : 'star'}
                    size={19 * scale}
                    color="#F59E0B"
                  />
                  <Text
                    style={[
                      styles.modalActionText,
                      { color: colors.text, fontSize: 13.5 * scale },
                    ]}
                  >
                    {isFollowed
                      ? isEn
                        ? 'Unpin from top of Home'
                        : 'เลิกปักหมุดจากด้านบนหน้าแรก'
                      : isEn
                      ? 'Pin topic to top of Home'
                      : 'ปักหมุดหมวดนี้ไว้บนสุดหน้าแรก'}
                  </Text>
                </Pressable>
              )}

              {onHideCategory && (
                <Pressable
                  onPress={() => {
                    onHideCategory(group.key);
                    setIsMenuOpen(false);
                  }}
                  style={({ pressed }) => [
                    styles.modalActionItem,
                    pressed && { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="eye-off-outline"
                    size={19 * scale}
                    color={colors.muted}
                  />
                  <Text
                    style={[
                      styles.modalActionText,
                      { color: colors.text, fontSize: 13.5 * scale },
                    ]}
                  >
                    {isEn ? 'Hide topic from Home' : 'ซ่อนหมวดนี้จากหน้าแรก'}
                  </Text>
                </Pressable>
              )}

              <Pressable
                onPress={() => {
                  setIsMenuOpen(false);
                  try {
                    navigation.dispatch(DrawerActions.openDrawer());
                  } catch {
                    navigation.getParent()?.dispatch(DrawerActions.openDrawer());
                  }
                }}
                style={({ pressed }) => [
                  styles.modalActionItem,
                  pressed && { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <MaterialCommunityIcons
                  name="menu"
                  size={19 * scale}
                  color={colors.primary}
                />
                <Text
                  style={[
                    styles.modalActionText,
                    { color: colors.text, fontSize: 13.5 * scale },
                  ]}
                >
                  {isEn ? 'Browse sources in Drawer' : 'เลือกสำนักข่าวในเมนูข้าง (Drawer)'}
                </Text>
                <MaterialCommunityIcons
                  name="chevron-right"
                  size={16 * scale}
                  color={colors.muted}
                />
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: 22,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  categoryIconSquare: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitleCol: {
    flexShrink: 1,
  },
  titleWithPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  categoryTitle: {
    fontWeight: '800',
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  pinnedTag: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadge: {
    paddingHorizontal: 6.5,
    paddingVertical: 2,
    borderRadius: 6,
  },
  countText: {
    fontWeight: '700',
  },
  headerRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  headerIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 9,
    paddingRight: 5,
    paddingVertical: 4.5,
    borderRadius: 999,
  },
  viewAllText: {
    fontWeight: '800',
  },

  // Hybrid Layout
  hybridStack: {
    gap: 10,
  },
  leadFeatureCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  leadMediaWrap: {
    width: '100%',
    height: 168,
    position: 'relative',
  },
  leadMediaGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
  },
  leadSourceBadge: {
    position: 'absolute',
    bottom: 10,
    left: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    maxWidth: 160,
  },
  leadSourceBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  leadBookmarkBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leadCardBody: {
    paddingHorizontal: 13,
    paddingTop: 11,
    paddingBottom: 12,
  },
  leadCardTitle: {
    fontWeight: '800',
    letterSpacing: -0.2,
    marginBottom: 5,
  },
  leadCardSnippet: {
    fontWeight: '400',
    marginBottom: 8,
  },
  leadCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leadCardTime: {
    fontWeight: '500',
  },
  readMoreHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  readMoreHintText: {
    fontWeight: '800',
  },

  // Portal Sub-Articles & Compact Rows
  portalListBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  portalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 10,
  },
  portalRowLeft: {
    flex: 1,
  },
  portalMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  portalDot: {
    width: 5.5,
    height: 5.5,
    borderRadius: 3,
    marginRight: 5,
  },
  portalSourceText: {
    fontWeight: '700',
    maxWidth: 120,
  },
  portalDotSep: {
    marginHorizontal: 4,
  },
  portalTimeText: {
    fontWeight: '500',
  },
  portalTitle: {
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  portalRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  portalThumbWrap: {
    width: 68,
    height: 68,
    borderRadius: 10,
    overflow: 'hidden',
  },
  portalBookmarkBtn: {
    padding: 3,
  },

  // Compact Mode Specific
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 9,
  },
  compactIndex: {
    width: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  compactThumbWrap: {
    width: 58,
    height: 58,
    borderRadius: 9,
    overflow: 'hidden',
  },

  // Grid Mode
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  gridCard: {
    width: CARD_WIDTH,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 2,
    elevation: 1,
  },
  gridMediaWrap: {
    width: '100%',
    height: 110,
    position: 'relative',
  },
  gridMediaScrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 42,
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  floatingSource: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    maxWidth: 110,
  },
  floatingSourceText: {
    color: '#F1F5F9',
    fontWeight: '700',
  },
  gridCardBody: {
    padding: 9,
    justifyContent: 'space-between',
    minHeight: 74,
  },
  gridCardTitle: {
    fontWeight: '700',
    marginBottom: 6,
  },
  gridCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridCardTime: {
    fontWeight: '500',
    flex: 1,
    marginRight: 6,
  },
  bookmarkIconBtn: {
    padding: 2,
  },

  // Load More
  loadMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9.5,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 10,
    gap: 6,
  },
  loadMoreText: {
    fontWeight: '700',
  },
  cardFallbackWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  modalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontWeight: '800',
  },
  modalSubtitle: {
    fontWeight: '500',
    marginTop: 2,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalActionsList: {
    gap: 2,
  },
  modalActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 11,
    gap: 12,
  },
  modalActionText: {
    flex: 1,
    fontWeight: '600',
  },
});
