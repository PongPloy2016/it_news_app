import { MaterialCommunityIcons } from '@expo/vector-icons';
import { memo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNews } from '../store/NewsContext';
import { typography } from '../theme';
import { CardLayoutOption, NewsArticle } from '../types';
import {
  cleanLeadText,
  formatDateWithRelative,
  formatRelative,
  getSourceDisplayInfo,
  sanitizeImageUrl,
} from '../utils/content';
import { getDiverseArticleImage } from '../utils/articleVisuals';

interface Props {
  article: NewsArticle;
  isBookmarked: boolean;
  onPress: () => void;
  onToggleBookmark: () => void;
  onMarkRead?: () => void;
  layout?: CardLayoutOption;
}

export const NewsCard = memo(function NewsCard({
  article,
  isBookmarked,
  onPress,
  onToggleBookmark,
  layout,
}: Props) {
  const { colors, scale, settings, isArticleNew, isArticleFresh, isArticleRead } =
    useNews();
  const [imageError, setImageError] = useState(false);
  const [logoError, setLogoError] = useState(false);
  const sourceInfo = getSourceDisplayInfo(article.link, article.author);
  const cleanDescription = cleanLeadText(article.description, article.title) || article.description;
  const rawImageUrl = sanitizeImageUrl(article.imageUrl);
  const fallbackImageUrl = !settings.dataSaverEnabled ? getDiverseArticleImage(article) : undefined;
  const displayImageUrl = !settings.dataSaverEnabled && !imageError ? (rawImageUrl || fallbackImageUrl) : undefined;
  const activeLayout = layout ?? settings.cardLayout;
  const isCompact = activeLayout === 'compact';
  const isGrid = activeLayout === 'grid';
  const isFresh = isArticleFresh(article);
  const isNew = isArticleNew(article);
  const isRead = isArticleRead(article.id);
  const hasVideo = Boolean(article.videoUrl);

  const getBorderColor = () => {
    if (isFresh) return '#EF4444';
    if (isNew) return '#F97316';
    return colors.border;
  };

  if (isGrid) {
    return (
      <Pressable
        onPress={onPress}
        style={[
          styles.gridCard,
          {
            backgroundColor: colors.surface,
            borderColor: getBorderColor(),
            borderTopWidth: isFresh ? 4 : isNew ? 3 : 1,
            borderTopColor: getBorderColor(),
            opacity: isRead ? 0.78 : 1,
          },
        ]}
      >
        {displayImageUrl ? (
          <View style={styles.gridImageWrap}>
            <Image
              source={{ uri: displayImageUrl }}
              style={styles.gridImage}
              resizeMode="cover"
              fadeDuration={0}
              onError={() => setImageError(true)}
            />
            {isFresh ? (
              <View style={[styles.gridBadge, styles.freshBadgeBg]}>
                <MaterialCommunityIcons name="lightning-bolt" size={10} color="#FFFFFF" />
                <Text style={styles.gridBadgeText}>ใหม่</Text>
              </View>
            ) : isNew ? (
              <View style={[styles.gridBadge, styles.newBadgeBg]}>
                <MaterialCommunityIcons name="fire" size={10} color="#FFFFFF" />
                <Text style={styles.gridBadgeText}>ข่าวใหม่</Text>
              </View>
            ) : null}
            {hasVideo && (
              <View style={styles.cardVideoPill}>
                <MaterialCommunityIcons name="play" size={10} color="#FFFFFF" />
                <Text style={styles.cardVideoPillText}>วิดีโอ</Text>
              </View>
            )}
          </View>
        ) : (
          <View style={[styles.gridNoImageWrap, { backgroundColor: colors.surfaceVariant }]}>
            <MaterialCommunityIcons name="newspaper-variant-outline" size={26} color={colors.muted} />
            {isFresh ? (
              <View style={[styles.gridBadge, styles.freshBadgeBg]}>
                <MaterialCommunityIcons name="lightning-bolt" size={10} color="#FFFFFF" />
                <Text style={styles.gridBadgeText}>ใหม่</Text>
              </View>
            ) : isNew ? (
              <View style={[styles.gridBadge, styles.newBadgeBg]}>
                <MaterialCommunityIcons name="fire" size={10} color="#FFFFFF" />
                <Text style={styles.gridBadgeText}>ข่าวใหม่</Text>
              </View>
            ) : null}
            {hasVideo && (
              <View style={styles.cardVideoPill}>
                <MaterialCommunityIcons name="play" size={10} color="#FFFFFF" />
                <Text style={styles.cardVideoPillText}>วิดีโอ</Text>
              </View>
            )}
          </View>
        )}

        <View style={styles.gridBody}>
          <Text
            numberOfLines={3}
            style={[
              styles.gridTitle,
              {
                color: isRead ? colors.muted : colors.text,
                fontSize: 13 * scale,
                fontWeight: isRead ? '600' : '800',
                lineHeight: Math.round(13 * scale * typography.title.lineHeightMultiplier),
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {article.title}
          </Text>

          <View style={styles.gridMetaRow}>
            <View style={styles.gridMetaTextWrap}>
              <View style={styles.cardSourceRow}>
                {sourceInfo.logoUrl && !logoError && !settings.dataSaverEnabled ? (
                  <Image
                    source={{ uri: sourceInfo.logoUrl }}
                    style={styles.cardSourceLogoSm}
                    resizeMode="contain"
                    fadeDuration={0}
                    onError={() => setLogoError(true)}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[styles.gridAuthor, { color: colors.primary, fontSize: 10.5 * scale, flexShrink: 1 }]}
                >
                  {sourceInfo.sourceName}
                </Text>
              </View>
              {article.publishedMillis ? (
                <Text
                  numberOfLines={1}
                  style={[styles.gridDate, { color: colors.muted, fontSize: 10 * scale }]}
                >
                  {formatDateWithRelative(article.publishedMillis, { shortYear: true })}
                </Text>
              ) : null}
            </View>

            <Pressable
              hitSlop={8}
              onPress={(e) => {
                e.stopPropagation();
                onToggleBookmark();
              }}
              style={styles.gridBookmarkBtn}
              accessibilityLabel="บุ๊กมาร์กข่าว"
            >
              <MaterialCommunityIcons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={17}
                color={isBookmarked ? colors.primary : colors.muted}
              />
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
  }

  if (isCompact) {
    return (
      <Pressable
        onPress={onPress}
        style={[
          styles.compactCard,
          {
            backgroundColor: colors.surface,
            borderColor: getBorderColor(),
            borderLeftWidth: isFresh ? 5 : isNew ? 4 : 1,
            borderLeftColor: getBorderColor(),
            opacity: isRead ? 0.78 : 1,
          },
        ]}
      >
        <View style={styles.compactLeft}>
          <View style={styles.compactTitleRow}>
            {isFresh ? (
              <View style={[styles.compactBadge, styles.freshBadgeBg]}>
                <MaterialCommunityIcons name="lightning-bolt" size={11} color="#FFFFFF" />
                <Text style={styles.compactBadgeText}>ใหม่ล่าสุด</Text>
              </View>
            ) : isNew ? (
              <View style={[styles.compactBadge, styles.newBadgeBg]}>
                <MaterialCommunityIcons name="fire" size={11} color="#FFFFFF" />
                <Text style={styles.compactBadgeText}>ข่าวใหม่</Text>
              </View>
            ) : null}

            <Text
              numberOfLines={3}
              style={[
                styles.compactTitle,
                {
                  color: isRead ? colors.muted : colors.text,
                  fontSize: 15 * scale,
                  fontWeight: isRead ? '600' : '800',
                  lineHeight: Math.round(15 * scale * typography.title.lineHeightMultiplier),
                  fontFamily: typography.fontFamily,
                },
              ]}
            >
              {article.title}
            </Text>
          </View>

          <View style={styles.compactMetaRow}>
            <View style={styles.compactMetaTextWrap}>
              {isRead && (
                <View style={styles.readTag}>
                  <MaterialCommunityIcons name="check" size={12} color={colors.muted} />
                  <Text style={[styles.readTagText, { color: colors.muted, fontSize: 10.5 * scale }]}>
                    อ่านแล้ว
                  </Text>
                  <Text style={{ color: colors.muted, marginHorizontal: 3 }}>·</Text>
                </View>
              )}

              <View style={styles.cardSourceRow}>
                {sourceInfo.logoUrl && !logoError && !settings.dataSaverEnabled ? (
                  <Image
                    source={{ uri: sourceInfo.logoUrl }}
                    style={styles.cardSourceLogoSm}
                    resizeMode="contain"
                    fadeDuration={0}
                    onError={() => setLogoError(true)}
                  />
                ) : null}
                <Text
                  numberOfLines={1}
                  style={[styles.compactAuthor, { color: colors.primary, fontSize: 11.5 * scale }]}
                >
                  {sourceInfo.sourceName}
                  {sourceInfo.authorName ? ` · ${sourceInfo.authorName}` : ''}
                </Text>
              </View>
              {article.publishedMillis ? (
                <Text
                  numberOfLines={1}
                  style={[styles.compactDate, { color: colors.muted, fontSize: 11 * scale }]}
                >
                  {' · '}
                  {formatDateWithRelative(article.publishedMillis, { shortYear: true })}
                </Text>
              ) : null}
            </View>

            <Pressable
              hitSlop={10}
              onPress={(e) => {
                e.stopPropagation();
                onToggleBookmark();
              }}
              style={styles.compactBookmarkBtn}
            >
              <MaterialCommunityIcons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={18}
                color={isBookmarked ? colors.primary : colors.muted}
              />
            </Pressable>
          </View>
        </View>

        {displayImageUrl ? (
          <View style={styles.compactImageWrap}>
            <Image
              source={{ uri: displayImageUrl }}
              style={styles.compactImage}
              resizeMode="cover"
              fadeDuration={0}
              onError={() => setImageError(true)}
            />
            {hasVideo && (
              <View style={styles.compactVideoDot}>
                <MaterialCommunityIcons name="play" size={11} color="#FFFFFF" />
              </View>
            )}
          </View>
        ) : null}
      </Pressable>
    );
  }

  // Magazine View
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.magazineCard,
        {
          backgroundColor: colors.surface,
          borderColor: getBorderColor(),
          borderLeftWidth: isFresh ? 5 : isNew ? 4 : 1,
          borderLeftColor: getBorderColor(),
          opacity: isRead ? 0.78 : 1,
          shadowColor: colors.text,
        },
      ]}
    >
      {displayImageUrl ? (
        <View style={styles.imageContainer}>
          <Image
            source={{ uri: displayImageUrl }}
            style={styles.image}
            resizeMode="cover"
            fadeDuration={0}
            onError={() => setImageError(true)}
          />

          {/* Highlight Badge on image */}
          {isFresh ? (
            <View style={[styles.magazineBadge, styles.freshBadgeBg]}>
              <MaterialCommunityIcons name="lightning-bolt" size={12} color="#FFFFFF" />
              <Text style={styles.magazineBadgeText}>ใหม่ล่าสุด</Text>
            </View>
          ) : isNew ? (
            <View style={[styles.magazineBadge, styles.newBadgeBg]}>
              <MaterialCommunityIcons name="fire" size={12} color="#FFFFFF" />
              <Text style={styles.magazineBadgeText}>ข่าวใหม่</Text>
            </View>
          ) : null}

          {hasVideo ? (
            <View style={styles.magazineVideoBadge}>
              <MaterialCommunityIcons name="play" size={12} color="#FFFFFF" />
              <Text style={styles.magazineBadgeText}>วิดีโอ</Text>
            </View>
          ) : null}

          {article.readingTime ? (
            <View style={styles.readingTimeBadge}>
              <MaterialCommunityIcons name="clock-time-four-outline" size={11} color="#FFFFFF" />
              <Text style={styles.readingTimeText}>{article.readingTime} นาที</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.body}>
        <View style={styles.magazineTitleRow}>
          {!displayImageUrl && (
            <>
              {isFresh ? (
                <View style={[styles.compactBadge, styles.freshBadgeBg, { marginBottom: 6 }]}>
                  <MaterialCommunityIcons name="lightning-bolt" size={11} color="#FFFFFF" />
                  <Text style={styles.compactBadgeText}>ใหม่ล่าสุด</Text>
                </View>
              ) : isNew ? (
                <View style={[styles.compactBadge, styles.newBadgeBg, { marginBottom: 6 }]}>
                  <MaterialCommunityIcons name="fire" size={11} color="#FFFFFF" />
                  <Text style={styles.compactBadgeText}>ข่าวใหม่</Text>
                </View>
              ) : null}
            </>
          )}

          <Text
            numberOfLines={2}
            style={[
              styles.title,
              {
                color: isRead ? colors.muted : colors.text,
                fontSize: 16.5 * scale,
                fontWeight: isRead ? '600' : '800',
                lineHeight: Math.round(16.5 * scale * typography.title.lineHeightMultiplier),
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {article.title}
          </Text>
        </View>

        {cleanDescription ? (
          <Text
            numberOfLines={2}
            style={[
              styles.description,
              {
                color: colors.muted,
                fontSize: 13 * scale,
                lineHeight: Math.round(13 * scale * typography.body.lineHeightMultiplier),
                fontFamily: typography.fontFamily,
              },
            ]}
          >
            {cleanDescription}
          </Text>
        ) : null}

        <View style={styles.metaRow}>
          <View style={styles.metaInfoWrap}>
            {isRead && (
              <View style={styles.readTag}>
                <MaterialCommunityIcons name="check" size={12} color={colors.muted} />
                <Text style={[styles.readTagText, { color: colors.muted, fontSize: 11 * scale }]}>
                  อ่านแล้ว
                </Text>
                <Text style={{ color: colors.muted, marginHorizontal: 3 }}>·</Text>
              </View>
            )}

            <View style={styles.cardSourceRow}>
              {sourceInfo.logoUrl && !logoError && !settings.dataSaverEnabled ? (
                <Image
                  source={{ uri: sourceInfo.logoUrl }}
                  style={styles.cardSourceLogo}
                  resizeMode="contain"
                  fadeDuration={0}
                  onError={() => setLogoError(true)}
                />
              ) : null}
              <Text numberOfLines={1} style={[styles.author, { color: colors.primary, fontSize: 11.5 * scale }]}>
                {sourceInfo.sourceName}
                {sourceInfo.authorName ? ` · ${sourceInfo.authorName}` : ''}
              </Text>
            </View>
            {article.publishedMillis ? (
              <Text numberOfLines={1} style={[styles.date, { color: colors.muted, fontSize: 11.5 * scale }]}>
                {' · '}
                {formatDateWithRelative(article.publishedMillis, { shortYear: true })}
              </Text>
            ) : null}
          </View>

          <Pressable
            accessibilityLabel={isBookmarked ? 'ยกเลิกบันทึกข่าว' : 'บันทึกข่าว'}
            hitSlop={10}
            onPress={(event) => {
              event.stopPropagation();
              onToggleBookmark();
            }}
            style={[
              styles.bookmarkBtn,
              {
                backgroundColor: isBookmarked ? colors.primary : colors.surfaceVariant,
              },
            ]}
          >
            <MaterialCommunityIcons
              name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={18}
              color={isBookmarked ? '#FFFFFF' : colors.muted}
            />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  // --- Magazine (รูป 2) Styles ---
  magazineCard: {
    borderRadius: 20,
    borderWidth: 1,
    elevation: 3,
    marginBottom: 14,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  imageContainer: {
    height: 180,
    position: 'relative',
    width: '100%',
  },
  image: {
    backgroundColor: '#E2E8F0',
    height: '100%',
    width: '100%',
  },
  magazineBadge: {
    alignItems: 'center',
    borderRadius: 6,
    flexDirection: 'row',
    gap: 3,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    position: 'absolute',
    top: 10,
  },
  freshBadgeBg: {
    backgroundColor: '#EF4444',
  },
  newBadgeBg: {
    backgroundColor: '#F97316',
  },
  magazineBadgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  readingTimeBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.68)',
    borderRadius: 999,
    bottom: 10,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    position: 'absolute',
    right: 10,
  },
  readingTimeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  body: {
    padding: 16,
  },
  magazineTitleRow: {
    marginBottom: 2,
  },
  title: {
    letterSpacing: -0.2,
  },
  description: {
    marginTop: 6,
  },
  metaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  metaInfoWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    marginRight: 10,
  },
  readTag: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 2,
  },
  readTagText: {
    fontWeight: '600',
  },
  author: {
    fontWeight: '700',
  },
  cardSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  cardSourceLogo: {
    width: 15,
    height: 15,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
  },
  cardSourceLogoSm: {
    width: 13,
    height: 13,
    borderRadius: 3.5,
    backgroundColor: '#FFFFFF',
  },
  date: {
    fontWeight: '500',
  },
  bookmarkBtn: {
    alignItems: 'center',
    borderRadius: 999,
    height: 32,
    justifyContent: 'center',
    width: 32,
  },

  // --- Compact (รูป 1) Styles ---
  compactCard: {
    borderRadius: 16,
    borderWidth: 1,
    elevation: 2,
    flexDirection: 'row',
    marginBottom: 10,
    padding: 12,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  compactLeft: {
    flex: 1,
    justifyContent: 'space-between',
  },
  compactTitleRow: {
    flex: 1,
  },
  compactBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 4,
    flexDirection: 'row',
    gap: 2.5,
    marginBottom: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  compactBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  compactTitle: {
    letterSpacing: -0.2,
  },
  compactMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  compactMetaTextWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    marginRight: 8,
  },
  compactAuthor: {
    fontWeight: '700',
  },
  compactDate: {
    fontWeight: '500',
  },
  compactBookmarkBtn: {
    padding: 2,
  },
  compactImageWrap: {
    alignItems: 'center',
    borderRadius: 12,
    height: 76,
    justifyContent: 'center',
    marginLeft: 12,
    overflow: 'hidden',
    position: 'relative',
    width: 106,
  },
  compactImage: {
    backgroundColor: '#E2E8F0',
    height: '100%',
    width: '100%',
  },
  compactVideoDot: {
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    borderRadius: 11,
    bottom: 5,
    height: 22,
    justifyContent: 'center',
    position: 'absolute',
    right: 5,
    width: 22,
  },
  magazineVideoBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    borderRadius: 6,
    bottom: 8,
    flexDirection: 'row',
    gap: 3,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    position: 'absolute',
  },
  cardVideoPill: {
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.92)',
    borderRadius: 5,
    bottom: 6,
    flexDirection: 'row',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    position: 'absolute',
    right: 6,
  },
  cardVideoPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },

  // --- Grid (รูปที่ 3) Styles ---
  gridCard: {
    borderRadius: 14,
    borderWidth: 1,
    elevation: 2,
    flex: 1,
    marginBottom: 10,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  gridImageWrap: {
    backgroundColor: '#1E293B',
    height: 105,
    overflow: 'hidden',
    position: 'relative',
    width: '100%',
  },
  gridImage: {
    height: '100%',
    width: '100%',
  },
  gridNoImageWrap: {
    alignItems: 'center',
    height: 70,
    justifyContent: 'center',
    position: 'relative',
    width: '100%',
  },
  gridBadge: {
    alignItems: 'center',
    borderRadius: 4,
    flexDirection: 'row',
    gap: 2,
    left: 6,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    position: 'absolute',
    top: 6,
  },
  gridBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  gridBody: {
    flex: 1,
    justifyContent: 'space-between',
    padding: 10,
  },
  gridTitle: {
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  gridMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 'auto',
  },
  gridMetaTextWrap: {
    flex: 1,
    marginRight: 4,
  },
  gridAuthor: {
    fontWeight: '700',
  },
  gridDate: {
    fontWeight: '500',
    marginTop: 1,
  },
  gridBookmarkBtn: {
    padding: 2,
  },
});
