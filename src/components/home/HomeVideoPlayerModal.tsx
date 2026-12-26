import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { typography } from '../../theme';
import { NewsArticle } from '../../types';
import {
  cleanLeadText,
  extractYouTubeId,
  formatRelative,
  getSourceDisplayInfo,
} from '../../utils/content';
import { ArticleVideoPlayer } from '../ArticleVideoPlayer';

export interface ActiveVideoModalItem {
  article: NewsArticle;
  categoryKey?: string;
  categoryLabel?: string;
  categoryColor?: string;
}

interface Props {
  item: ActiveVideoModalItem | null;
  onClose: () => void;
  onOpenArticle: (
    article: NewsArticle,
    categoryKey?: string,
    categoryLabel?: string,
  ) => void;
}

export function HomeVideoPlayerModal({ item, onClose, onOpenArticle }: Props) {
  const insets = useSafeAreaInsets();
  const {
    colors,
    scale,
    bookmarks,
    toggleBookmark,
    markAsRead,
    resolvedLanguage,
  } = useNews();

  const article = item?.article;
  const videoUrl = article?.videoUrl;

  useEffect(() => {
    if (article?.id) {
      markAsRead(article.id);
    }
  }, [article?.id, markAsRead]);

  if (!item || !article || !videoUrl) return null;

  const isEn = resolvedLanguage === 'en';
  const isBookmarked = Boolean(bookmarks[article.id]);
  const sourceInfo = getSourceDisplayInfo(
    article.link,
    article.author,
    item.categoryLabel,
  );
  const isYouTube = Boolean(extractYouTubeId(videoUrl));
  const summary = cleanLeadText(article.description, article.title);
  const accent = item.categoryColor || colors.primary;

  return (
    <Modal
      visible={Boolean(item)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel={isEn ? 'Close video player' : 'ปิดหน้าต่างวิดีโอ'}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              marginBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          {/* Header: Video pill + Source + Close */}
          <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={styles.videoTagPill}>
                <MaterialCommunityIcons
                  name={isYouTube ? 'youtube' : 'play-circle'}
                  size={13 * scale}
                  color="#FFFFFF"
                />
                <Text style={[styles.videoTagText, { fontSize: 10 * scale }]}>
                  {isYouTube ? 'YouTube' : isEn ? 'Video' : 'วิดีโอข่าว'}
                </Text>
              </View>

              {item.categoryLabel ? (
                <View
                  style={[
                    styles.catPill,
                    { backgroundColor: withAlpha(accent, 0.14) },
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.catPillText,
                      { color: accent, fontSize: 10 * scale },
                    ]}
                  >
                    {item.categoryLabel}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              hitSlop={10}
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                {
                  backgroundColor: colors.surfaceVariant,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
              accessibilityLabel={isEn ? 'Close' : 'ปิด'}
            >
              <MaterialCommunityIcons
                name="close"
                size={18 * scale}
                color={colors.text}
              />
            </Pressable>
          </View>

          {/* 16:9 Embedded Player */}
          <ArticleVideoPlayer
            key={`home-modal-video-${article.id}`}
            videoUrl={videoUrl}
            autoPlay
            style={styles.modalPlayer}
          />

          {/* Article Title + Summary + Meta */}
          <View style={styles.body}>
            <Text
              numberOfLines={3}
              style={[
                styles.title,
                {
                  color: colors.text,
                  fontSize: 15.5 * scale,
                  lineHeight: 22 * scale,
                  fontFamily: typography.fontFamily,
                },
              ]}
            >
              {article.title}
            </Text>

            {summary ? (
              <Text
                numberOfLines={2}
                style={[
                  styles.summary,
                  {
                    color: colors.muted,
                    fontSize: 12.5 * scale,
                    lineHeight: 18.5 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {summary}
              </Text>
            ) : null}

            <View style={styles.metaRow}>
              <Text
                numberOfLines={1}
                style={[styles.sourceText, { color: colors.primary, fontSize: 11.5 * scale }]}
              >
                {sourceInfo.sourceName}
              </Text>
              <Text style={[styles.dotSep, { color: colors.muted }]}>•</Text>
              <Text style={[styles.timeText, { color: colors.muted, fontSize: 11 * scale }]}>
                {article.publishedMillis ? formatRelative(article.publishedMillis) : 'ล่าสุด'}
              </Text>
            </View>
          </View>

          {/* Footer Actions: Bookmark + Read Full Article */}
          <View style={[styles.footerRow, { borderTopColor: colors.border }]}>
            <Pressable
              onPress={() => toggleBookmark(article)}
              style={({ pressed }) => [
                styles.bookmarkBtn,
                {
                  backgroundColor: isBookmarked
                    ? withAlpha('#F59E0B', 0.16)
                    : colors.surfaceVariant,
                  borderColor: isBookmarked
                    ? withAlpha('#F59E0B', 0.4)
                    : colors.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={16 * scale}
                color={isBookmarked ? '#F59E0B' : colors.text}
              />
              <Text
                style={[
                  styles.bookmarkBtnText,
                  {
                    color: isBookmarked ? '#F59E0B' : colors.text,
                    fontSize: 12 * scale,
                  },
                ]}
              >
                {isBookmarked
                  ? isEn
                    ? 'Saved'
                    : 'บันทึกแล้ว'
                  : isEn
                  ? 'Save'
                  : 'บันทึกข่าว'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                onClose();
                onOpenArticle(article, item.categoryKey, item.categoryLabel);
              }}
              style={({ pressed }) => [
                styles.readFullBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: pressed ? 0.86 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.readFullBtnText,
                  { color: colors.onPrimary, fontSize: 12.5 * scale },
                ]}
              >
                {isEn ? 'Read Full Story' : 'อ่านข่าวฉบับเต็ม'}
              </Text>
              <MaterialCommunityIcons
                name="arrow-right"
                size={16 * scale}
                color={colors.onPrimary}
              />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.34,
    shadowRadius: 18,
    elevation: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  videoTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EF4444',
    paddingHorizontal: 8.5,
    paddingVertical: 3.5,
    borderRadius: 999,
  },
  videoTagText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  catPill: {
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 999,
    maxWidth: 150,
  },
  catPillText: {
    fontWeight: '800',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPlayer: {
    borderRadius: 0,
    marginVertical: 0,
  },
  body: {
    paddingHorizontal: 15,
    paddingTop: 13,
    paddingBottom: 12,
    gap: 6,
  },
  title: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  summary: {
    fontWeight: '400',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  sourceText: {
    fontWeight: '700',
    maxWidth: 180,
  },
  dotSep: {
    marginHorizontal: 6,
  },
  timeText: {
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  bookmarkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  bookmarkBtnText: {
    fontWeight: '700',
  },
  readFullBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9.5,
    borderRadius: 12,
  },
  readFullBtnText: {
    fontWeight: '800',
  },
});
