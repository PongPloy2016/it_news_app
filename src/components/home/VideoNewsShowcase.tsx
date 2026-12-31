import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { memo, useCallback, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { withAlpha } from '../../screens/latest/constants';
import { HomeVideoEntry } from '../../services/homeSectionsService';
import { useNews } from '../../store/NewsContext';
import { typography } from '../../theme';
import { NewsArticle } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import {
  extractYouTubeId,
  formatRelative,
  getSourceDisplayInfo,
  getYouTubeThumbnailUrl,
  sanitizeImageUrl,
} from '../../utils/content';

const SCREEN_WIDTH = Dimensions.get('window').width;
const VIDEO_CARD_WIDTH = Math.min(266, Math.max(228, Math.round(SCREEN_WIDTH * 0.68)));
const VIDEO_CARD_GAP = 11;

interface Props {
  videos: HomeVideoEntry[];
  onPlayVideo: (entry: HomeVideoEntry, index: number) => void;
  onViewAllVideos?: () => void;
  onPressArticle: (
    article: NewsArticle,
    categoryArticles?: NewsArticle[],
    categoryKey?: string,
    categoryLabel?: string,
  ) => void;
}

export const VideoNewsShowcase = memo(function VideoNewsShowcase({
  videos,
  onPlayVideo,
  onViewAllVideos,
  onPressArticle,
}: Props) {
  const {
    colors,
    scale,
    bookmarks,
    toggleBookmark,
    isArticleRead,
    isDark,
    resolvedLanguage,
  } = useNews();
  const [imageErrors, setImageErrors] = useState<Record<string, number>>({});
  const [logoErrors, setLogoErrors] = useState<Record<string, boolean>>({});

  const isEn = resolvedLanguage === 'en';

  const getThumbUrl = useCallback(
    (entry: HomeVideoEntry) => {
      const errCount = imageErrors[entry.article.id] || 0;
      if (errCount === 0) {
        const direct =
          sanitizeImageUrl(entry.article.imageUrl) ||
          getYouTubeThumbnailUrl(entry.article.videoUrl || entry.article.link);
        if (direct) return direct;
      } else if (errCount === 1) {
        const ytThumb = getYouTubeThumbnailUrl(entry.article.videoUrl || entry.article.link);
        if (ytThumb && ytThumb !== entry.article.imageUrl) return ytThumb;
      }
      return getDiverseArticleImage(entry.article, entry.categoryKey, errCount);
    },
    [imageErrors],
  );

  const handleImageError = useCallback((id: string) => {
    setImageErrors((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));
  }, []);

  if (!videos || videos.length === 0) return null;

  const allVideoArticles = videos.map((v) => v.article);

  const renderVideoCard = ({ item, index }: { item: HomeVideoEntry; index: number }) => {
    const { article, categoryKey, categoryLabel, categoryColor } = item;
    const thumbUri = getThumbUrl(item);
    const isBookmarked = Boolean(bookmarks[article.id]);
    const isRead = isArticleRead(article.id);
    const isYouTube = Boolean(extractYouTubeId(article.videoUrl || article.link));
    const isYouTubeNativeLink = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)/i.test(
      article.link || '',
    );
    const sourceInfo = getSourceDisplayInfo(article.link, article.author, categoryLabel);
    const showLogo = Boolean(sourceInfo.logoUrl && !logoErrors[sourceInfo.logoUrl]);

    return (
      <Pressable
        onPress={() => onPlayVideo(item, index)}
        style={({ pressed }) => [
          styles.videoCard,
          {
            width: VIDEO_CARD_WIDTH,
            backgroundColor: colors.surface,
            borderColor: colors.border,
            opacity: pressed ? 0.92 : isRead ? 0.78 : 1,
          },
        ]}
      >
        {/* 16:9 Video Thumbnail with Center Play Button */}
        <View style={[styles.mediaWrap, { backgroundColor: colors.surfaceVariant }]}>
          <Image
            source={{ uri: thumbUri }}
            style={styles.thumbImg}
            resizeMode="cover"
            fadeDuration={0}
            onError={() => handleImageError(article.id)}
          />
          <LinearGradient
            colors={[
              'rgba(8, 12, 22, 0.34)',
              'rgba(8, 12, 22, 0.14)',
              'rgba(8, 12, 22, 0.76)',
            ]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* Top-Left Category Pill */}
          <View style={[styles.catBadge, { backgroundColor: withAlpha(categoryColor, 0.92) }]}>
            <Text numberOfLines={1} style={[styles.catBadgeText, { fontSize: 9.5 * scale }]}>
              {categoryLabel}
            </Text>
          </View>

          {/* Top-Right Bookmark Button */}
          <Pressable
            hitSlop={6}
            onPress={(e) => {
              e.stopPropagation();
              toggleBookmark(article);
            }}
            style={styles.bookmarkBtn}
            accessibilityLabel={isBookmarked ? 'ลบออกจากบุ๊กมาร์ก' : 'บันทึกข่าวนี้'}
          >
            <MaterialCommunityIcons
              name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={14 * scale}
              color={isBookmarked ? '#FDE047' : '#FFFFFF'}
            />
          </Pressable>

          {/* Center Play Circle */}
          <View style={styles.playCenterWrap} pointerEvents="none">
            <View style={styles.playOuterRing}>
              <View style={styles.playCircle}>
                <MaterialCommunityIcons
                  name="play"
                  size={24 * scale}
                  color="#FFFFFF"
                  style={{ marginLeft: 2 }}
                />
              </View>
            </View>
          </View>

          {/* Bottom-Left Publisher Chip */}
          <View style={styles.sourceChip}>
            {showLogo && sourceInfo.logoUrl ? (
              <Image
                source={{ uri: sourceInfo.logoUrl }}
                style={styles.sourceFavicon}
                resizeMode="cover"
                onError={() =>
                  setLogoErrors((prev) => ({
                    ...prev,
                    [sourceInfo.logoUrl!]: true,
                  }))
                }
              />
            ) : null}
            <Text numberOfLines={1} style={[styles.sourceChipText, { fontSize: 9.5 * scale }]}>
              {sourceInfo.sourceName}
            </Text>
          </View>

          {/* Bottom-Right Platform Badge (YouTube / Video) */}
          <View style={styles.videoTypePill}>
            <MaterialCommunityIcons
              name={isYouTube ? 'youtube' : 'play'}
              size={11 * scale}
              color="#FFFFFF"
            />
            <Text style={[styles.videoTypeText, { fontSize: 9 * scale }]}>
              {isYouTube ? 'YouTube' : isEn ? 'Video' : 'วิดีโอ'}
            </Text>
          </View>
        </View>

        {/* Card Body */}
        <View style={styles.cardBody}>
          <Text
            numberOfLines={2}
            style={[
              styles.cardTitle,
              {
                color: isRead ? colors.muted : colors.text,
                fontSize: 13 * scale,
                lineHeight: 18.5 * scale,
                fontWeight: isRead ? '600' : '700',
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {article.title}
          </Text>

          <View style={styles.cardFooter}>
            <View style={styles.timeRow}>
              <Text
                numberOfLines={1}
                style={[styles.timeText, { color: colors.muted, fontSize: 10.5 * scale }]}
              >
                {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
              </Text>
              {isRead && (
                <View style={styles.readChip}>
                  <MaterialCommunityIcons name="check" size={10 * scale} color={colors.muted} />
                  <Text style={[styles.readChipText, { color: colors.muted, fontSize: 9.5 * scale }]}>
                    {isEn ? 'Watched' : 'ดูแล้ว'}
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              hitSlop={6}
              onPress={(e) => {
                e.stopPropagation();
                if (isYouTubeNativeLink) {
                  onPlayVideo(item, index);
                } else {
                  onPressArticle(
                    { ...article, imageUrl: article.imageUrl || thumbUri },
                    allVideoArticles,
                    categoryKey,
                    categoryLabel,
                  );
                }
              }}
              style={({ pressed }) => [
                styles.readStoryChip,
                {
                  backgroundColor: withAlpha(
                    isYouTubeNativeLink ? '#EF4444' : colors.primary,
                    isDark ? 0.2 : 0.1,
                  ),
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.readStoryText,
                  {
                    color: isYouTubeNativeLink ? '#EF4444' : colors.primary,
                    fontSize: 10 * scale,
                  },
                ]}
              >
                {isYouTubeNativeLink
                  ? isEn
                    ? 'Watch'
                    : 'ดูคลิป'
                  : isEn
                  ? 'Article'
                  : 'อ่านข่าว'}
              </Text>
              <MaterialCommunityIcons
                name="chevron-right"
                size={12 * scale}
                color={isYouTubeNativeLink ? '#EF4444' : colors.primary}
              />
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      {/* Section Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View
            style={[
              styles.iconBox,
              { backgroundColor: withAlpha('#EF4444', isDark ? 0.22 : 0.12) },
            ]}
          >
            <MaterialCommunityIcons
              name="play-circle"
              size={16 * scale}
              color="#EF4444"
            />
          </View>
          <Text
            style={[
              styles.sectionTitle,
              {
                color: colors.text,
                fontSize: 15 * scale,
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {isEn ? 'Video News' : 'วิดีโอข่าวแนะนำ'}
          </Text>
          <View
            style={[
              styles.countBadge,
              { backgroundColor: withAlpha('#EF4444', isDark ? 0.22 : 0.1) },
            ]}
          >
            <Text style={[styles.countText, { color: '#EF4444', fontSize: 10 * scale }]}>
              {isEn ? `${videos.length} clips` : `${videos.length} คลิป`}
            </Text>
          </View>
        </View>

        <Pressable
          hitSlop={8}
          onPress={() => {
            if (onViewAllVideos) {
              onViewAllVideos();
            } else if (videos[0]) {
              onPlayVideo(videos[0], 0);
            }
          }}
          style={({ pressed }) => [
            styles.swipeHint,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.swipeHintText, { color: colors.primary, fontSize: 11 * scale }]}>
            {isEn ? 'Watch all' : 'ดูทั้งหมด'}
          </Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={14 * scale}
            color={colors.primary}
          />
        </Pressable>
      </View>

      {/* Horizontal Cinema Video Cards */}
      <FlatList
        data={videos}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={VIDEO_CARD_WIDTH + VIDEO_CARD_GAP}
        decelerationRate="fast"
        contentContainerStyle={styles.listContent}
        keyExtractor={(item, idx) => `home-video-${item.article.id}-${idx}`}
        getItemLayout={(_, index) => ({
          length: VIDEO_CARD_WIDTH + VIDEO_CARD_GAP,
          offset: (VIDEO_CARD_WIDTH + VIDEO_CARD_GAP) * index,
          index,
        })}
        renderItem={renderVideoCard}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  iconBox: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  countText: {
    fontWeight: '800',
  },
  swipeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  swipeHintText: {
    fontWeight: '600',
  },
  listContent: {
    gap: VIDEO_CARD_GAP,
    paddingRight: 4,
  },
  videoCard: {
    borderRadius: 17,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 3,
  },
  mediaWrap: {
    width: '100%',
    height: 146,
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  catBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    maxWidth: 140,
  },
  catBadgeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  bookmarkBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCenterWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playOuterRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(239, 68, 68, 0.94)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 5,
  },
  sourceChip: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 7.5,
    paddingVertical: 3,
    borderRadius: 7,
    maxWidth: 136,
  },
  sourceFavicon: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  sourceChipText: {
    color: '#F8FAFC',
    fontWeight: '700',
    flexShrink: 1,
  },
  videoTypePill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  videoTypeText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  cardBody: {
    paddingHorizontal: 11,
    paddingTop: 10,
    paddingBottom: 11,
    gap: 8,
  },
  cardTitle: {
    letterSpacing: -0.15,
    minHeight: 37,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  timeText: {
    fontWeight: '500',
  },
  readChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  readChipText: {
    fontWeight: '600',
  },
  readStoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 8,
    paddingRight: 5,
    paddingVertical: 3.5,
    borderRadius: 999,
    gap: 1,
  },
  readStoryText: {
    fontWeight: '700',
  },
});
