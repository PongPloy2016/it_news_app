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
import { typography } from '../../theme';
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import {
  formatRelative,
  getSourceDisplayInfo,
  sanitizeImageUrl,
} from '../../utils/content';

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
  onPlayVideo?: (
    article: NewsArticle,
    categoryKey?: string,
    categoryLabel?: string,
    categoryColor?: string,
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
  onPlayVideo,
  onViewAll,
}: Props) {
  const navigation = useNavigation<any>();
  const { colors, scale, bookmarks, toggleBookmark, isArticleRead, isDark, resolvedLanguage } = useNews();
  const visual = getCategoryVisual(group.key, group.label, group.color, resolvedLanguage);
  const [imageErrors, setImageErrors] = useState<Record<string, number>>({});
  const [extraCount, setExtraCount] = useState(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const isEn = resolvedLanguage === 'en';
  const baseLimit = layoutMode === 'hybrid' ? 3 : 4;
  const displayLimit = baseLimit + extraCount;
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
    getSourceDisplayInfo(article.link, article.author, visual.shortLabel).sourceName;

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

  const renderPhotoGridCard = (
    article: NewsArticle,
    idx: number,
    keyPrefix: string,
    mediaHeight: number,
  ) => {
    const imgUri = getImageUrl(article);
    const isBookmarked = Boolean(bookmarks[article.id]);
    const isRead = isArticleRead(article.id);
    const hasVideo = Boolean(article.videoUrl);
    const sourceLabel = getSourceLabel(article);

    return (
      <Pressable
        key={`${keyPrefix}-${group.key}-${article.id}-${idx}`}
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
            opacity: pressed ? 0.89 : isRead ? 0.76 : 1,
          },
        ]}
      >
        <View
          style={[
            styles.gridMediaWrap,
            { height: mediaHeight, backgroundColor: colors.surfaceVariant },
          ]}
        >
          {renderThumbnail(article, imgUri, styles.cardImage, 26)}
          <LinearGradient
            colors={['rgba(8, 12, 22, 0.22)', 'transparent', 'rgba(8, 12, 22, 0.68)']}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          <Pressable
            hitSlop={6}
            onPress={(e) => {
              e.stopPropagation();
              toggleBookmark(article);
            }}
            style={styles.gridCornerBookmark}
            accessibilityLabel={isBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
          >
            <MaterialCommunityIcons
              name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={14 * scale}
              color={isBookmarked ? '#FDE047' : '#FFFFFF'}
            />
          </Pressable>

          <View style={[styles.floatingSource, { backgroundColor: 'rgba(15, 23, 42, 0.78)' }]}>
            <Text
              numberOfLines={1}
              style={[styles.floatingSourceText, { fontSize: 9.5 * scale }]}
            >
              {sourceLabel}
            </Text>
          </View>

          {hasVideo ? (
            <Pressable
              hitSlop={6}
              disabled={!onPlayVideo}
              onPress={(e) => {
                e.stopPropagation();
                onPlayVideo?.(article, group.key, visual.shortLabel || group.label, group.color);
              }}
              style={styles.cardVideoBadge}
            >
              <MaterialCommunityIcons name="play" size={10 * scale} color="#FFFFFF" />
              <Text style={[styles.videoBadgeText, { fontSize: 9 * scale }]}>
                {isEn ? 'Video' : 'วิดีโอ'}
              </Text>
            </Pressable>
          ) : isRead ? (
            <View style={styles.cardReadCircle}>
              <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
            </View>
          ) : null}
        </View>

        <View style={styles.gridCardBody}>
          <Text
            numberOfLines={2}
            style={[
              styles.gridCardTitle,
              {
                color: isRead ? colors.muted : colors.text,
                fontSize: 12.8 * scale,
                lineHeight: 18.5 * scale,
                fontWeight: isRead ? '600' : '700',
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {article.title}
          </Text>

          <View style={styles.gridCardFooter}>
            <Text
              numberOfLines={1}
              style={[styles.gridCardTime, { color: colors.muted, fontSize: 10.5 * scale }]}
            >
              {article.publishedMillis
                ? formatRelative(article.publishedMillis)
                : 'ล่าสุด'}
            </Text>
            {isRead && (
              <View style={styles.footerReadTag}>
                <MaterialCommunityIcons name="check" size={10 * scale} color={colors.muted} />
                <Text style={[styles.footerReadText, { color: colors.muted, fontSize: 9.5 * scale }]}>
                  {isEn ? 'Read' : 'อ่านแล้ว'}
                </Text>
              </View>
            )}
          </View>
        </View>
      </Pressable>
    );
  };

  const renderHybridLayout = () => {
    const leadArticle = displayArticles[0];
    const subArticles = displayArticles.slice(1);
    const leadImgUri = getImageUrl(leadArticle);
    const leadBookmarked = Boolean(bookmarks[leadArticle.id]);
    const leadRead = isArticleRead(leadArticle.id);
    const leadHasVideo = Boolean(leadArticle.videoUrl);
    const leadSource = getSourceLabel(leadArticle);

    const hasOddTail = subArticles.length % 2 === 1;
    const pairedSubs = hasOddTail ? subArticles.slice(0, -1) : subArticles;
    const tailSub = hasOddTail ? subArticles[subArticles.length - 1] : null;

    return (
      <View style={styles.hybridStack}>
        {/* 1. Full-Bleed Visual Cover Lead Card */}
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
            styles.leadFullBleedCard,
            {
              backgroundColor: colors.surfaceVariant,
              borderColor: colors.border,
              opacity: pressed ? 0.92 : leadRead ? 0.8 : 1,
            },
          ]}
        >
          {renderThumbnail(leadArticle, leadImgUri, styles.leadCoverImage, 34)}

          <LinearGradient
            colors={[
              'rgba(8, 12, 22, 0.22)',
              'rgba(8, 12, 22, 0)',
              'rgba(8, 12, 22, 0.5)',
              'rgba(8, 12, 22, 0.94)',
            ]}
            locations={[0, 0.28, 0.56, 1]}
            style={styles.leadOverlayGradient}
          >
            <View style={styles.leadTopRow}>
              <View style={styles.leadTopLeftGroup}>
                <View style={[styles.leadSourceBadge, { backgroundColor: withAlpha(group.color, 0.92) }]}>
                  <Text numberOfLines={1} style={[styles.leadSourceBadgeText, { fontSize: 10 * scale }]}>
                    {leadSource}
                  </Text>
                </View>
                {leadHasVideo && (
                  <Pressable
                    hitSlop={6}
                    disabled={!onPlayVideo}
                    onPress={(e) => {
                      e.stopPropagation();
                      onPlayVideo?.(leadArticle, group.key, visual.shortLabel || group.label, group.color);
                    }}
                    style={styles.videoBadgePill}
                  >
                    <MaterialCommunityIcons name="play" size={10.5 * scale} color="#FFFFFF" />
                    <Text style={[styles.videoBadgeText, { fontSize: 9.5 * scale }]}>
                      {isEn ? 'Watch' : 'เล่นวิดีโอ'}
                    </Text>
                  </Pressable>
                )}
                {leadRead && (
                  <View style={styles.readOverlayPill}>
                    <MaterialCommunityIcons name="check" size={10 * scale} color="#E2E8F0" />
                    <Text style={[styles.readOverlayText, { fontSize: 9.5 * scale }]}>
                      {isEn ? 'Read' : 'อ่านแล้ว'}
                    </Text>
                  </View>
                )}
              </View>

              <Pressable
                hitSlop={8}
                onPress={(e) => {
                  e.stopPropagation();
                  toggleBookmark(leadArticle);
                }}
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

            <View style={styles.leadBottomContent}>
              <Text
                numberOfLines={2}
                style={[
                  styles.leadOverlayTitle,
                  {
                    fontSize: 16.5 * scale,
                    lineHeight: 23.5 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {leadArticle.title}
              </Text>

              <View style={styles.leadOverlayFooter}>
                <Text style={[styles.leadOverlayTime, { fontSize: 11 * scale }]}>
                  {leadArticle.publishedMillis
                    ? formatRelative(leadArticle.publishedMillis)
                    : 'ล่าสุด'}
                  {leadArticle.readingTime
                    ? isEn
                      ? ` • ${leadArticle.readingTime} min read`
                      : ` • อ่าน ${leadArticle.readingTime} นาที`
                    : ''}
                </Text>
                <View style={styles.leadOverlayReadPill}>
                  <Text style={[styles.leadOverlayReadText, { fontSize: 10.5 * scale }]}>
                    {isEn ? 'Read →' : 'อ่านต่อ →'}
                  </Text>
                </View>
              </View>
            </View>
          </LinearGradient>
        </Pressable>

        {/* 2. Symmetrical 2-Column Visual Photo Cards */}
        {pairedSubs.length > 0 && (
          <View style={styles.grid}>
            {pairedSubs.map((article, idx) =>
              renderPhotoGridCard(article, idx, 'hybrid-grid', 128),
            )}
          </View>
        )}

        {/* 3. Graceful Full-Width Landscape Photo Card if Odd Remaining Article */}
        {tailSub && (() => {
          const imgUri = getImageUrl(tailSub);
          const isBookmarked = Boolean(bookmarks[tailSub.id]);
          const isRead = isArticleRead(tailSub.id);
          const hasVideo = Boolean(tailSub.videoUrl);
          const sourceLabel = getSourceLabel(tailSub);

          return (
            <Pressable
              onPress={() =>
                onPressArticle(
                  { ...tailSub, imageUrl: tailSub.imageUrl || imgUri },
                  articles,
                  group.key,
                  group.label,
                )
              }
              style={({ pressed }) => [
                styles.landscapePhotoCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  opacity: pressed ? 0.9 : isRead ? 0.76 : 1,
                },
              ]}
            >
              <View style={styles.landscapeBody}>
                <View style={styles.portalMetaTop}>
                  <View style={[styles.portalDot, { backgroundColor: group.color }]} />
                  <Text
                    numberOfLines={1}
                    style={[styles.portalSourceText, { color: colors.muted, fontSize: 10.5 * scale }]}
                  >
                    {sourceLabel}
                  </Text>
                  <Text style={[styles.portalDotSep, { color: colors.muted }]}>•</Text>
                  <Text
                    style={[styles.portalTimeText, { color: colors.muted, fontSize: 10.5 * scale }]}
                  >
                    {tailSub.publishedMillis ? formatRelative(tailSub.publishedMillis) : 'ล่าสุด'}
                  </Text>
                  {isRead && (
                    <MaterialCommunityIcons
                      name="check-circle-outline"
                      size={12 * scale}
                      color={colors.muted}
                      style={{ marginLeft: 5 }}
                    />
                  )}
                </View>

                <Text
                  numberOfLines={2}
                  style={[
                    styles.portalTitle,
                    {
                      color: isRead ? colors.muted : colors.text,
                      fontSize: 13.5 * scale,
                      lineHeight: 19.5 * scale,
                      fontWeight: isRead ? '600' : '700',
                      fontFamily: typography.fontFamily,
                    },
                  ]}
                >
                  {tailSub.title}
                </Text>
              </View>

              <View style={[styles.landscapeThumbWrap, { backgroundColor: colors.surfaceVariant }]}>
                {renderThumbnail(tailSub, imgUri, styles.cardImage, 22)}
                <Pressable
                  hitSlop={6}
                  onPress={(e) => {
                    e.stopPropagation();
                    toggleBookmark(tailSub);
                  }}
                  style={styles.landscapeCornerBookmark}
                >
                  <MaterialCommunityIcons
                    name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                    size={13 * scale}
                    color={isBookmarked ? '#FDE047' : '#FFFFFF'}
                  />
                </Pressable>
                {hasVideo && (
                  <Pressable
                    hitSlop={6}
                    disabled={!onPlayVideo}
                    onPress={(e) => {
                      e.stopPropagation();
                      onPlayVideo?.(tailSub, group.key, visual.shortLabel || group.label, group.color);
                    }}
                    style={styles.miniVideoBadge}
                  >
                    <MaterialCommunityIcons name="play" size={9.5 * scale} color="#FFFFFF" />
                  </Pressable>
                )}
              </View>
            </Pressable>
          );
        })()}
      </View>
    );
  };

  const renderGridLayout = () => (
    <View style={styles.grid}>
      {displayArticles.map((article, idx) =>
        renderPhotoGridCard(article, idx, 'cat-grid', 136),
      )}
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
        const isRead = isArticleRead(article.id);
        const hasVideo = Boolean(article.videoUrl);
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
              isRead && { opacity: 0.76 },
              pressed && { backgroundColor: withAlpha(group.color, 0.06) },
            ]}
          >
            <View
              style={[
                styles.compactThumbWrap,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              {renderThumbnail(article, imgUri, styles.cardImage, 20)}
              {hasVideo && (
                <Pressable
                  hitSlop={6}
                  disabled={!onPlayVideo}
                  onPress={(e) => {
                    e.stopPropagation();
                    onPlayVideo?.(article, group.key, visual.shortLabel || group.label, group.color);
                  }}
                  style={styles.miniVideoBadge}
                >
                  <MaterialCommunityIcons name="play" size={9.5 * scale} color="#FFFFFF" />
                </Pressable>
              )}
            </View>

            <View style={styles.portalRowLeft}>
              <Text
                numberOfLines={2}
                style={[
                  styles.portalTitle,
                  {
                    color: isRead ? colors.muted : colors.text,
                    fontSize: 13.5 * scale,
                    lineHeight: 19 * scale,
                    fontWeight: isRead ? '600' : '700',
                    marginBottom: 5,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {article.title}
              </Text>
              <View style={styles.portalMetaTop}>
                <View style={[styles.portalDot, { backgroundColor: group.color }]} />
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
                {isRead && (
                  <MaterialCommunityIcons
                    name="check-circle-outline"
                    size={12 * scale}
                    color={colors.muted}
                    style={{ marginLeft: 5 }}
                  />
                )}
              </View>
            </View>

            <Pressable
              hitSlop={6}
              onPress={(e) => {
                e.stopPropagation();
                toggleBookmark(article);
              }}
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
                style={[
                  styles.categoryTitle,
                  { color: colors.text, fontSize: 15.5 * scale, fontFamily: typography.fontFamily },
                ]}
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
          onPress={() => setExtraCount((prev) => prev + 4)}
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
      ) : extraCount > 0 ? (
        <Pressable
          onPress={() => setExtraCount(0)}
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
            {isEn ? 'Collapse section' : `ย่อกลับ (แสดง ${baseLimit} ข่าวแรก)`}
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

  // Hybrid Image-First Layout
  hybridStack: {
    gap: 10,
  },
  leadFullBleedCard: {
    height: 222,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 4,
  },
  leadCoverImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  leadOverlayGradient: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 13,
  },
  leadTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  leadTopLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    flexWrap: 'nowrap',
  },
  leadSourceBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 160,
    flexShrink: 1,
  },
  leadSourceBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  videoBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    paddingHorizontal: 7.5,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },
  videoBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  readOverlayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2.5,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    flexShrink: 0,
  },
  readOverlayText: {
    color: '#E2E8F0',
    fontWeight: '700',
  },
  leadBookmarkBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  leadBottomContent: {
    gap: 7,
  },
  leadOverlayTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: -0.25,
    textShadowColor: 'rgba(0, 0, 0, 0.45)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  leadOverlayFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leadOverlayTime: {
    color: 'rgba(241, 245, 249, 0.86)',
    fontWeight: '600',
  },
  leadOverlayReadPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  leadOverlayReadText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  // Landscape Odd-Tail Photo Card
  landscapePhotoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    padding: 10,
    gap: 11,
  },
  landscapeBody: {
    flex: 1,
  },
  landscapeThumbWrap: {
    width: 120,
    height: 84,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  landscapeCornerBookmark: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniVideoBadge: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Compact Mode (Larger 4:3 Landscape Thumbnails)
  portalListBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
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
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 11,
    gap: 11,
  },
  compactThumbWrap: {
    width: 92,
    height: 68,
    borderRadius: 11,
    overflow: 'hidden',
    position: 'relative',
  },

  // Photo Grid Cards (Shared by Hybrid & Grid Modes)
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
  },
  gridCard: {
    width: CARD_WIDTH,
    borderRadius: 15,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  gridMediaWrap: {
    width: '100%',
    height: 132,
    position: 'relative',
  },
  gridCornerBookmark: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.56)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  floatingSource: {
    position: 'absolute',
    bottom: 7,
    left: 7,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 6,
    maxWidth: 110,
  },
  floatingSourceText: {
    color: '#F1F5F9',
    fontWeight: '700',
  },
  cardVideoBadge: {
    position: 'absolute',
    bottom: 7,
    right: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    paddingHorizontal: 6.5,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  cardReadCircle: {
    position: 'absolute',
    bottom: 7,
    right: 7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCardBody: {
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 10,
    justifyContent: 'space-between',
    minHeight: 72,
  },
  gridCardTitle: {
    fontWeight: '700',
    marginBottom: 6,
  },
  gridCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  gridCardTime: {
    fontWeight: '500',
    flex: 1,
  },
  footerReadTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  footerReadText: {
    fontWeight: '600',
  },
  bookmarkIconBtn: {
    padding: 3,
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
