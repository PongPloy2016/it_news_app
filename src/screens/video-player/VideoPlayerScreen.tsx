import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AdBanner } from '../../components/AdBanner';
import { AdCard } from '../../components/AdCard';
import { ArticleVideoPlayer } from '../../components/ArticleVideoPlayer';
import { ScreenState } from '../../components/ScreenState';
import { showInterstitialAndNavigate } from '../../services/interstitialService';
import { withAlpha } from '../latest/constants';
import { useNews } from '../../store/NewsContext';
import { typography } from '../../theme';
import { RootStackParamList, VideoPlayerItem } from '../../types';
import { getDiverseArticleImage } from '../../utils/articleVisuals';
import {
  cleanLeadText,
  extractYouTubeId,
  formatRelative,
  getSourceDisplayInfo,
  getWatchableVideoUrl,
  getYouTubeThumbnailUrl,
  sanitizeImageUrl,
  sanitizeVideoUrl,
} from '../../utils/content';

type Props = NativeStackScreenProps<RootStackParamList, 'VideoPlayer'>;

export function VideoPlayerScreen({ route, navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const {
    colors,
    scale,
    isDark,
    bookmarks,
    toggleBookmark,
    markAsRead,
    resolvedLanguage,
    remoteSettings,
  } = useNews();

  const isEn = resolvedLanguage === 'en';
  const hasBottomAd = remoteSettings.ads_enabled && remoteSettings.banner_ads_enabled;
  const pagerRef = useRef<FlatList<VideoPlayerItem> | null>(null);

  // Strictly keep only real playable videos
  const validVideos = useMemo<VideoPlayerItem[]>(() => {
    const rawList = route.params?.videos ?? [];
    const cleaned: VideoPlayerItem[] = [];
    for (const entry of rawList) {
      const cleanVideoUrl = sanitizeVideoUrl(entry?.article?.videoUrl || entry?.article?.link);
      if (!cleanVideoUrl) continue;
      cleaned.push({
        ...entry,
        article: {
          ...entry.article,
          videoUrl: cleanVideoUrl,
        },
      });
    }
    return cleaned;
  }, [route.params?.videos]);

  const safeInitialIndex = useMemo(() => {
    const rawIdx = route.params?.initialIndex ?? 0;
    if (validVideos.length === 0) return 0;
    return Math.max(0, Math.min(rawIdx, validVideos.length - 1));
  }, [route.params?.initialIndex, validVideos.length]);

  const [currentIndex, setCurrentIndex] = useState(safeInitialIndex);

  useEffect(() => {
    setCurrentIndex(safeInitialIndex);
  }, [safeInitialIndex]);

  const activeItem = validVideos[currentIndex] ?? validVideos[0];

  useEffect(() => {
    if (activeItem?.article?.id) {
      markAsRead(activeItem.article.id);
    }
  }, [activeItem?.article?.id, markAsRead]);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0 || nextIndex >= validVideos.length) return;
      setCurrentIndex(nextIndex);
      pagerRef.current?.scrollToIndex({ index: nextIndex, animated: true });
    },
    [validVideos.length],
  );

  const handleMomentumScrollEnd = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offsetX = event.nativeEvent.contentOffset.x;
      if (screenWidth <= 0) return;
      const idx = Math.round(offsetX / screenWidth);
      if (idx >= 0 && idx < validVideos.length && idx !== currentIndex) {
        setCurrentIndex(idx);
      }
    },
    [screenWidth, validVideos.length, currentIndex],
  );

  const handleShareVideo = useCallback(async (item: VideoPlayerItem) => {
    const watchUrl =
      getWatchableVideoUrl(item.article.videoUrl || item.article.link) || item.article.link;
    try {
      await Share.share({
        title: item.article.title,
        message: `${item.article.title}\n${watchUrl}`,
        url: watchUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  }, []);

  const handleOpenExternalVideo = useCallback((item: VideoPlayerItem) => {
    const watchUrl =
      getWatchableVideoUrl(item.article.videoUrl || item.article.link) || item.article.link;
    if (!watchUrl) return;
    Linking.openURL(watchUrl).catch(() => {});
  }, []);

  const handleOpenFullArticle = useCallback(
    (item: VideoPlayerItem) => {
      void showInterstitialAndNavigate(() => {
        navigation.navigate('Article', {
          articleId: item.article.id,
          article: item.article,
          articles: validVideos.map((v) => v.article),
          categoryKey: item.categoryKey,
          categoryLabel: item.categoryLabel,
        });
      });
    },
    [navigation, validVideos],
  );

  if (!activeItem || validVideos.length === 0) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <View style={[styles.topBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <Pressable
            hitSlop={10}
            onPress={() => navigation.goBack()}
            style={[styles.iconBtn, { backgroundColor: colors.surfaceVariant }]}
            accessibilityLabel={isEn ? 'Back' : 'ย้อนกลับ'}
          >
            <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
          </Pressable>
          <Text style={[styles.headerTitleFallback, { color: colors.text, fontSize: 15 * scale }]}>
            {isEn ? 'Video News' : 'วิดีโอข่าว'}
          </Text>
          <View style={styles.iconBtnSpacer} />
        </View>
        <ScreenState
          icon="video-off-outline"
          title={isEn ? 'No playable video found' : 'ไม่พบลิงก์วิดีโอที่เล่นได้'}
          subtitle={
            isEn
              ? 'Please pull to refresh on Home to load the latest video clips.'
              : 'ลองดึงลงเพื่อรีเฟรชที่หน้าแรกเพื่อโหลดคลิปวิดีโอข่าวล่าสุด'
          }
        />
      </View>
    );
  }

  const activeIsYouTube = Boolean(extractYouTubeId(activeItem.article.videoUrl || activeItem.article.link));
  const activeIsBookmarked = Boolean(bookmarks[activeItem.article.id]);
  const activeAccent = activeItem.categoryColor || colors.primary;

  const renderVideoPage = ({ item, index }: { item: VideoPlayerItem; index: number }) => {
    const isActive = index === currentIndex;
    const { article } = item;
    const videoUrl = article.videoUrl!;
    const ytId = extractYouTubeId(videoUrl || article.link);
    const isYouTube = Boolean(ytId);
    const watchUrl = getWatchableVideoUrl(videoUrl || article.link) || article.link;
    const isYouTubeOnlyArticle =
      /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)/i.test(article.link || '');
    const sourceInfo = getSourceDisplayInfo(article.link, article.author, item.categoryLabel);
    const summary = cleanLeadText(article.description, article.title);
    const thumbUri =
      sanitizeImageUrl(article.imageUrl) ||
      getYouTubeThumbnailUrl(videoUrl || article.link) ||
      getDiverseArticleImage(article, item.categoryKey, 0);

    return (
      <ScrollView
        style={{ width: screenWidth, flex: 1 }}
        contentContainerStyle={[
          styles.pageContent,
          { paddingBottom: 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Full-Width 16:9 Real Video Player (only active page mounts WebView for clean audio & 120fps swipe) */}
        <View style={styles.playerSection}>
          {isActive ? (
            <ArticleVideoPlayer
              key={`video-page-player-${article.id}`}
              videoUrl={videoUrl}
              autoPlay
              style={styles.fullBleedPlayer}
            />
          ) : (
            <Pressable
              onPress={() => goToIndex(index)}
              style={styles.inactiveThumbWrap}
            >
              <Image source={{ uri: thumbUri }} style={styles.inactiveThumb} resizeMode="cover" />
              <View style={styles.inactiveOverlay}>
                <View style={styles.inactivePlayCircle}>
                  <MaterialCommunityIcons name="play" size={30} color="#FFFFFF" style={{ marginLeft: 3 }} />
                </View>
              </View>
            </Pressable>
          )}
        </View>

        {/* 2. Video Details & Real Source Link */}
        <View style={styles.detailsSection}>
          <Text
            style={[
              styles.videoTitle,
              {
                color: colors.text,
                fontSize: 17 * scale,
                lineHeight: 24.5 * scale,
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {article.title}
          </Text>

          <View style={styles.metaRow}>
            <View
              style={[
                styles.channelPill,
                { backgroundColor: withAlpha(activeAccent, isDark ? 0.2 : 0.12) },
              ]}
            >
              <MaterialCommunityIcons
                name={isYouTube ? 'youtube' : 'television-play'}
                size={13 * scale}
                color={isYouTube ? '#EF4444' : activeAccent}
              />
              <Text
                numberOfLines={1}
                style={[styles.channelText, { color: colors.text, fontSize: 12 * scale }]}
              >
                {sourceInfo.sourceName}
              </Text>
            </View>

            <Text style={[styles.dotSep, { color: colors.muted }]}>•</Text>
            <Text style={[styles.timeText, { color: colors.muted, fontSize: 11.5 * scale }]}>
              {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
            </Text>
          </View>

          {/* Real Watchable Video URL Banner (tap to open directly in YouTube / source) */}
          <Pressable
            onPress={() => handleOpenExternalVideo(item)}
            style={({ pressed }) => [
              styles.realLinkBar,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.78 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={isYouTube ? 'youtube' : 'link-variant'}
              size={16 * scale}
              color={isYouTube ? '#EF4444' : colors.primary}
            />
            <Text
              numberOfLines={1}
              style={[styles.realLinkText, { color: colors.muted, fontSize: 11.5 * scale }]}
            >
              {watchUrl.replace(/^https?:\/\/(?:www\.)?/i, '')}
            </Text>
            <MaterialCommunityIcons name="open-in-new" size={14 * scale} color={colors.primary} />
          </Pressable>

          {/* Action Buttons */}
          <View style={styles.actionsRow}>
            <Pressable
              onPress={() => handleOpenExternalVideo(item)}
              style={({ pressed }) => [
                styles.primaryActionBtn,
                {
                  backgroundColor: isYouTube ? '#EF4444' : colors.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={isYouTube ? 'youtube' : 'open-in-new'}
                size={17 * scale}
                color="#FFFFFF"
              />
              <Text style={[styles.primaryActionText, { fontSize: 13 * scale }]}>
                {isYouTube
                  ? isEn
                    ? 'Watch on YouTube'
                    : 'เปิดดูใน YouTube'
                  : isEn
                  ? 'Open Video Link'
                  : 'เปิดลิงก์วิดีโอจริง'}
              </Text>
            </Pressable>

            {!isYouTubeOnlyArticle ? (
              <Pressable
                onPress={() => handleOpenFullArticle(item)}
                style={({ pressed }) => [
                  styles.secondaryActionBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="newspaper-variant-outline"
                  size={16 * scale}
                  color={colors.primary}
                />
                <Text
                  style={[
                    styles.secondaryActionText,
                    { color: colors.text, fontSize: 12.5 * scale },
                  ]}
                >
                  {isEn ? 'Read Article' : 'อ่านข่าวเต็ม'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => void handleShareVideo(item)}
                style={({ pressed }) => [
                  styles.secondaryActionBtn,
                  {
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="share-variant-outline"
                  size={16 * scale}
                  color={colors.primary}
                />
                <Text
                  style={[
                    styles.secondaryActionText,
                    { color: colors.text, fontSize: 12.5 * scale },
                  ]}
                >
                  {isEn ? 'Share Link' : 'แชร์วิดีโอ'}
                </Text>
              </Pressable>
            )}
          </View>

          {summary ? (
            <View
              style={[
                styles.summaryBox,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.summaryText,
                  {
                    color: colors.muted,
                    fontSize: 13 * scale,
                    lineHeight: 20 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {summary}
              </Text>
            </View>
          ) : null}

          {/* Tall In-Page Ad Card */}
          {isActive ? <AdCard title="ผู้สนับสนุน" maxHeight={500} style={styles.pageAdCard} /> : null}

          {/* Up Next Playlist (tap to jump to any page) */}
          {validVideos.length > 1 ? (
            <View style={styles.playlistSection}>
              <View style={styles.playlistHeader}>
                <View style={styles.playlistTitleRow}>
                  <MaterialCommunityIcons name="playlist-play" size={19 * scale} color={colors.primary} />
                  <Text style={[styles.playlistTitle, { color: colors.text, fontSize: 14.5 * scale }]}>
                    {isEn ? 'More News Videos' : 'คลิปวิดีโอข่าวทั้งหมด'}
                  </Text>
                </View>
                <Text style={[styles.playlistCount, { color: colors.muted, fontSize: 11.5 * scale }]}>
                  {index + 1} / {validVideos.length}
                </Text>
              </View>

              {validVideos.map((entry, idx) => {
                const isCurrent = idx === currentIndex;
                const entryThumb =
                  sanitizeImageUrl(entry.article.imageUrl) ||
                  getYouTubeThumbnailUrl(entry.article.videoUrl || entry.article.link) ||
                  getDiverseArticleImage(entry.article, entry.categoryKey, 0);
                const entrySource = getSourceDisplayInfo(
                  entry.article.link,
                  entry.article.author,
                  entry.categoryLabel,
                );

                return (
                  <Pressable
                    key={`queue-${entry.article.id}-${idx}`}
                    onPress={() => goToIndex(idx)}
                    style={({ pressed }) => [
                      styles.queueItem,
                      {
                        backgroundColor: isCurrent
                          ? withAlpha(colors.primary, isDark ? 0.18 : 0.1)
                          : colors.surface,
                        borderColor: isCurrent ? colors.primary : colors.border,
                        opacity: pressed ? 0.8 : 1,
                      },
                    ]}
                  >
                    <View style={styles.queueThumbWrap}>
                      <Image source={{ uri: entryThumb }} style={styles.queueThumb} resizeMode="cover" />
                      <View style={styles.queuePlayMini}>
                        <MaterialCommunityIcons
                          name={isCurrent ? 'equalizer' : 'play'}
                          size={12}
                          color="#FFFFFF"
                        />
                      </View>
                    </View>

                    <View style={styles.queueInfo}>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.queueTitle,
                          {
                            color: isCurrent ? colors.primary : colors.text,
                            fontSize: 12.5 * scale,
                            lineHeight: 17.5 * scale,
                          },
                        ]}
                      >
                        {entry.article.title}
                      </Text>
                      <View style={styles.queueMetaRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.queueSource, { color: colors.muted, fontSize: 10.5 * scale }]}
                        >
                          {entrySource.sourceName}
                        </Text>
                        {isCurrent ? (
                          <View style={[styles.nowPlayingPill, { backgroundColor: colors.primary }]}>
                            <Text style={styles.nowPlayingText}>
                              {isEn ? 'Playing' : 'กำลังเล่น'}
                            </Text>
                          </View>
                        ) : (
                          <Text style={[styles.queuePageNum, { color: colors.muted, fontSize: 10.5 * scale }]}>
                            #{idx + 1}
                          </Text>
                        )}
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Full-Page Top Navigation Header */}
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + 8,
            backgroundColor: colors.surface,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable
          hitSlop={10}
          onPress={() => navigation.goBack()}
          style={({ pressed }) => [
            styles.iconBtn,
            { backgroundColor: colors.surfaceVariant, opacity: pressed ? 0.72 : 1 },
          ]}
          accessibilityLabel={isEn ? 'Go back' : 'ย้อนกลับ'}
        >
          <MaterialCommunityIcons name="arrow-left" size={20} color={colors.text} />
        </Pressable>

        <View style={styles.topCenter}>
          <View style={styles.videoTagPill}>
            <MaterialCommunityIcons
              name={activeIsYouTube ? 'youtube' : 'play-circle'}
              size={13 * scale}
              color="#FFFFFF"
            />
            <Text style={[styles.videoTagText, { fontSize: 10.5 * scale }]}>
              {activeIsYouTube ? 'YouTube' : isEn ? 'Video' : 'วิดีโอข่าว'}
            </Text>
          </View>

          {activeItem.categoryLabel ? (
            <View
              style={[
                styles.catPill,
                { backgroundColor: withAlpha(activeAccent, 0.14) },
              ]}
            >
              <Text
                numberOfLines={1}
                style={[styles.catPillText, { color: activeAccent, fontSize: 10.5 * scale }]}
              >
                {activeItem.categoryLabel}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.topRightActions}>
          <Pressable
            hitSlop={8}
            onPress={() => void handleShareVideo(activeItem)}
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: colors.surfaceVariant, opacity: pressed ? 0.72 : 1 },
            ]}
            accessibilityLabel={isEn ? 'Share video' : 'แชร์วิดีโอ'}
          >
            <MaterialCommunityIcons name="share-variant-outline" size={18} color={colors.text} />
          </Pressable>

          <Pressable
            hitSlop={8}
            onPress={() => toggleBookmark(activeItem.article)}
            style={({ pressed }) => [
              styles.iconBtn,
              {
                backgroundColor: activeIsBookmarked
                  ? withAlpha('#F59E0B', 0.18)
                  : colors.surfaceVariant,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
            accessibilityLabel={activeIsBookmarked ? 'ยกเลิกบันทึก' : 'บันทึกข่าว'}
          >
            <MaterialCommunityIcons
              name={activeIsBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={activeIsBookmarked ? '#F59E0B' : colors.text}
            />
          </Pressable>
        </View>
      </View>

      {/* Horizontal Swipeable Page-by-Page Video FlatList */}
      <FlatList
        ref={pagerRef}
        style={styles.pagerList}
        data={validVideos}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, idx) => `video-page-${item.article.id}-${idx}`}
        getItemLayout={(_, index) => ({
          length: screenWidth,
          offset: screenWidth * index,
          index,
        })}
        initialScrollIndex={safeInitialIndex}
        onScrollToIndexFailed={(info) => {
          setTimeout(() => {
            pagerRef.current?.scrollToIndex({ index: info.index, animated: false });
          }, 50);
        }}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        windowSize={3}
        maxToRenderPerBatch={1}
        initialNumToRender={1}
        removeClippedSubviews={Platform.OS === 'android'}
        renderItem={renderVideoPage}
      />

      {/* Bottom Page-by-Page Controls (Prev / Page Counter / Next) */}
      {validVideos.length > 1 ? (
        <View
          style={[
            styles.bottomPagerBar,
            {
              paddingBottom: hasBottomAd ? 10 : Math.max(insets.bottom, 10),
              backgroundColor: colors.surface,
              borderTopColor: colors.border,
            },
          ]}
        >
          <Pressable
            disabled={currentIndex <= 0}
            onPress={() => goToIndex(currentIndex - 1)}
            style={({ pressed }) => [
              styles.pagerNavBtn,
              {
                backgroundColor: colors.surfaceVariant,
                opacity: currentIndex <= 0 ? 0.38 : pressed ? 0.75 : 1,
              },
            ]}
          >
            <MaterialCommunityIcons name="chevron-left" size={19} color={colors.text} />
            <Text style={[styles.pagerNavText, { color: colors.text, fontSize: 12 * scale }]}>
              {isEn ? 'Prev' : 'ก่อนหน้า'}
            </Text>
          </Pressable>

          <View style={styles.pagerCenterInfo}>
            <Text style={[styles.pagerCounterText, { color: colors.text, fontSize: 12.5 * scale }]}>
              {isEn ? `Page ${currentIndex + 1} / ${validVideos.length}` : `หน้า ${currentIndex + 1} / ${validVideos.length}`}
            </Text>
            <Text style={[styles.pagerSwipeSub, { color: colors.muted, fontSize: 10 * scale }]}>
              {isEn ? 'Swipe left or right' : 'ปัดซ้าย-ขวาเปลี่ยนคลิป'}
            </Text>
          </View>

          <Pressable
            disabled={currentIndex >= validVideos.length - 1}
            onPress={() => goToIndex(currentIndex + 1)}
            style={({ pressed }) => [
              styles.pagerNavBtn,
              {
                backgroundColor: colors.primary,
                opacity: currentIndex >= validVideos.length - 1 ? 0.38 : pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.pagerNavText, { color: colors.onPrimary, fontSize: 12 * scale }]}>
              {isEn ? 'Next' : 'ถัดไป'}
            </Text>
            <MaterialCommunityIcons name="chevron-right" size={19} color={colors.onPrimary} />
          </Pressable>
        </View>
      ) : null}

      {/* Compact Sticky Bottom Ad Banner (320x50) */}
      <AdBanner
        style={[
          styles.bottomAdBanner,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 5),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  topCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    overflow: 'hidden',
  },
  topRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  headerTitleFallback: {
    fontWeight: '800',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnSpacer: {
    width: 36,
  },
  videoTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EF4444',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  videoTagText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  catPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 150,
  },
  catPillText: {
    fontWeight: '800',
  },
  pageContent: {
    flexGrow: 1,
  },
  playerSection: {
    width: '100%',
    backgroundColor: '#000000',
  },
  fullBleedPlayer: {
    borderRadius: 0,
    marginVertical: 0,
  },
  inactiveThumbWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000000',
    position: 'relative',
  },
  inactiveThumb: {
    width: '100%',
    height: '100%',
  },
  inactiveOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.34)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactivePlayCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsSection: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  videoTitle: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    flexWrap: 'wrap',
    gap: 6,
  },
  channelPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: 210,
  },
  channelText: {
    fontWeight: '700',
  },
  dotSep: {
    marginHorizontal: 2,
  },
  timeText: {
    fontWeight: '500',
  },
  realLinkBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  realLinkText: {
    flex: 1,
    fontWeight: '600',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  primaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryActionText: {
    fontWeight: '700',
  },
  summaryBox: {
    marginTop: 14,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  summaryText: {
    fontWeight: '400',
  },
  pageAdCard: {
    marginTop: 14,
    marginBottom: 6,
  },
  playlistSection: {
    marginTop: 18,
    gap: 9,
  },
  playlistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  playlistTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playlistTitle: {
    fontWeight: '800',
  },
  playlistCount: {
    fontWeight: '700',
  },
  queueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 9,
    borderRadius: 14,
    borderWidth: 1,
  },
  queueThumbWrap: {
    width: 108,
    height: 62,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#000000',
    position: 'relative',
  },
  queueThumb: {
    width: '100%',
    height: '100%',
  },
  queuePlayMini: {
    position: 'absolute',
    right: 5,
    bottom: 5,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  queueInfo: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 5,
  },
  queueTitle: {
    fontWeight: '700',
  },
  queueMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  queueSource: {
    flex: 1,
    fontWeight: '600',
  },
  nowPlayingPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  nowPlayingText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  queuePageNum: {
    fontWeight: '700',
  },
  pagerList: {
    flex: 1,
  },
  bottomPagerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bottomAdBanner: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 5,
  },
  pagerNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    minWidth: 94,
  },
  pagerNavText: {
    fontWeight: '800',
  },
  pagerCenterInfo: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  pagerCounterText: {
    fontWeight: '800',
  },
  pagerSwipeSub: {
    fontWeight: '500',
    marginTop: 1,
  },
});
