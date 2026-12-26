import { MaterialCommunityIcons } from '@expo/vector-icons';
import React from 'react';
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getCategoryTitle, getCategoryVisual } from '../../config/categoryVisuals';
import { withAlpha } from '../../screens/latest/constants';
import { HomeSectionLayout, LatestViewModel } from '../../screens/latest/types';

interface HomeCustomizerModalProps {
  vm: LatestViewModel;
}

export function HomeCustomizerModal({ vm }: HomeCustomizerModalProps) {
  const insets = useSafeAreaInsets();
  const {
    colors,
    scale,
    isDark,
    resolvedLanguage,
    feedGroups,
    categorySections,
    homePrefs,
    followedCategories,
    isHomeCustomizerOpen,
    setIsHomeCustomizerOpen,
    setHomeSectionLayout,
    toggleHomeWidget,
    toggleFollowCategory,
    toggleHideCategory,
    resetHomePreferences,
    remoteSettings,
  } = vm;

  if (remoteSettings.home_customizer_enabled === false) {
    return null;
  }

  const isEn = resolvedLanguage === 'en';

  const layoutOptions: {
    key: HomeSectionLayout;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    title: string;
    desc: string;
  }[] = [
    {
      key: 'hybrid',
      icon: 'view-dashboard-outline',
      title: isEn ? 'Editorial' : 'ผสมผสาน',
      desc: isEn ? '1 Full Photo + 2-Col Photos' : '1 ภาพใหญ่เต็มใบ + กริดรูปคู่',
    },
    {
      key: 'grid',
      icon: 'view-grid-outline',
      title: isEn ? 'Magazine' : 'แมกกาซีน',
      desc: isEn ? 'Visual 2x2 Cards' : 'การ์ดรูปภาพ 2 คอลัมน์',
    },
    {
      key: 'compact',
      icon: 'format-list-bulleted',
      title: isEn ? 'Compact' : 'กระชับ',
      desc: isEn ? '4:3 Photos • Fast Scan' : 'รูปแนวนอน 4:3 อ่านได้เยอะ',
    },
  ];

  const widgetOptions: {
    key: 'showTicker' | 'showHero' | 'showVideos' | 'showQuickNav';
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    accent: string;
    title: string;
    subtitle: string;
  }[] = [
    {
      key: 'showTicker',
      icon: 'lightning-bolt',
      accent: '#EF4444',
      title: isEn ? 'Breaking News Ticker' : 'แถบข่าวด่วนวิ่ง (Flash Ticker)',
      subtitle: isEn
        ? 'Live scrolling headlines at the top'
        : 'แสดงพาดหัวข่าวด่วนอัปเดตสดด้านบน',
    },
    {
      key: 'showHero',
      icon: 'star-four-points',
      accent: '#F59E0B',
      title: isEn ? 'Hero & Trending Showcase' : 'สไลด์ข่าวเด่น & ข่าวกำลังมาแรง',
      subtitle: isEn
        ? 'Featured cover carousel and top ranked stories'
        : 'การ์ดภาพใหญ่เรื่องเด่น และอันดับข่าวฮิต',
    },
    {
      key: 'showVideos',
      icon: 'play-circle',
      accent: '#EF4444',
      title: isEn ? 'Video News Showcase' : 'วิดีโอข่าวแนะนำ (Video News)',
      subtitle: isEn
        ? 'Watch news clips directly from the Home screen'
        : 'รวมข่าวที่มีคลิปวิดีโอ กดเล่นได้ทันทีบนหน้าแรก',
    },
    {
      key: 'showQuickNav',
      icon: 'compass-outline',
      accent: colors.primary,
      title: isEn ? 'Quick Topic Jump Bar' : 'แถบทางลัดข้ามหมวดหมู่',
      subtitle: isEn
        ? 'One-tap jump pills to each category section'
        : 'การ์ดภาพทางลัดเลื่อนไปยังหมวดหมู่ต่างๆ ทันที',
    },
  ];

  const visibleCount = feedGroups.filter(
    (g) => !homePrefs.hiddenCategories.includes(g.key),
  ).length;

  return (
    <Modal
      visible={isHomeCustomizerOpen}
      transparent
      animationType="slide"
      onRequestClose={() => setIsHomeCustomizerOpen(false)}
    >
      <View style={styles.overlay}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => setIsHomeCustomizerOpen(false)}
          accessibilityLabel="ปิดหน้าต่างปรับแต่ง"
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          {/* Drag Handle */}
          <View style={styles.handleWrap}>
            <View
              style={[
                styles.handleBar,
                { backgroundColor: withAlpha(colors.muted, 0.35) },
              ]}
            />
          </View>

          {/* Sheet Header */}
          <View style={[styles.headerRow, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View
                style={[
                  styles.headerIconBox,
                  { backgroundColor: withAlpha(colors.primary, 0.14) },
                ]}
              >
                <MaterialCommunityIcons
                  name="tune-variant"
                  size={19 * scale}
                  color={colors.primary}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.headerTitle,
                    { color: colors.text, fontSize: 16.5 * scale },
                  ]}
                >
                  {isEn ? 'Customize Home' : 'ปรับแต่งหน้าแรก'}
                </Text>
                <Text
                  style={[
                    styles.headerSub,
                    { color: colors.muted, fontSize: 11.5 * scale },
                  ]}
                >
                  {isEn
                    ? 'Personalize layout, widgets, and pinned topics'
                    : 'เลือกรูปแบบการ์ด วิดเจ็ต และหมวดหมู่ที่ต้องการเน้น'}
                </Text>
              </View>
            </View>

            <Pressable
              hitSlop={8}
              onPress={() => setIsHomeCustomizerOpen(false)}
              style={[
                styles.closeCircle,
                { backgroundColor: colors.surfaceVariant },
              ]}
            >
              <MaterialCommunityIcons
                name="close"
                size={18 * scale}
                color={colors.text}
              />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* 1. Section Card Layout Mode */}
            <Text
              style={[
                styles.sectionLabel,
                { color: colors.text, fontSize: 13.5 * scale },
              ]}
            >
              {isEn ? 'Category Section Style' : '1. รูปแบบบล็อกข่าวแต่ละหมวด'}
            </Text>

            <View style={styles.layoutCardsRow}>
              {layoutOptions.map((opt) => {
                const isSelected = homePrefs.sectionLayout === opt.key;
                return (
                  <Pressable
                    key={opt.key}
                    onPress={() => setHomeSectionLayout(opt.key)}
                    style={({ pressed }) => [
                      styles.layoutCard,
                      {
                        backgroundColor: isSelected
                          ? withAlpha(colors.primary, isDark ? 0.18 : 0.1)
                          : colors.surfaceVariant,
                        borderColor: isSelected ? colors.primary : colors.border,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.layoutIconCircle,
                        {
                          backgroundColor: isSelected
                            ? colors.primary
                            : withAlpha(colors.text, 0.08),
                        },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={opt.icon}
                        size={18 * scale}
                        color={isSelected ? colors.onPrimary : colors.text}
                      />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.layoutTitle,
                        {
                          color: isSelected ? colors.primary : colors.text,
                          fontSize: 12.5 * scale,
                        },
                      ]}
                    >
                      {opt.title}
                    </Text>
                    <Text
                      numberOfLines={2}
                      style={[
                        styles.layoutDesc,
                        { color: colors.muted, fontSize: 10 * scale },
                      ]}
                    >
                      {opt.desc}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* 2. Home Widgets Toggle */}
            <Text
              style={[
                styles.sectionLabel,
                { color: colors.text, fontSize: 13.5 * scale, marginTop: 18 },
              ]}
            >
              {isEn ? 'Home Screen Sections' : '2. ส่วนแสดงผลบนหน้าแรก'}
            </Text>

            <View
              style={[
                styles.groupBox,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            >
              {widgetOptions.map((w, idx) => {
                const enabled = homePrefs[w.key];
                return (
                  <Pressable
                    key={w.key}
                    onPress={() => toggleHomeWidget(w.key)}
                    style={[
                      styles.widgetRow,
                      idx < widgetOptions.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.widgetIconWrap,
                        { backgroundColor: withAlpha(w.accent, 0.15) },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={w.icon}
                        size={17 * scale}
                        color={w.accent}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.widgetTitle,
                          { color: colors.text, fontSize: 13 * scale },
                        ]}
                      >
                        {w.title}
                      </Text>
                      <Text
                        style={[
                          styles.widgetSub,
                          { color: colors.muted, fontSize: 11 * scale },
                        ]}
                      >
                        {w.subtitle}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.togglePill,
                        {
                          backgroundColor: enabled
                            ? colors.primary
                            : withAlpha(colors.muted, 0.28),
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.toggleThumb,
                          {
                            backgroundColor: enabled ? colors.onPrimary : '#FFFFFF',
                            transform: [{ translateX: enabled ? 16 : 0 }],
                          },
                        ]}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </View>

            {/* 3. Pin & Show/Hide Categories */}
            <View style={styles.catSectionHeader}>
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.sectionLabel,
                    { color: colors.text, fontSize: 13.5 * scale, marginBottom: 2 },
                  ]}
                >
                  {isEn
                    ? '3. Pin & Manage Topics'
                    : '3. ปักหมุดและเลือกหมวดหมู่ที่สนใจ'}
                </Text>
                <Text
                  style={[
                    styles.catSectionHint,
                    { color: colors.muted, fontSize: 11 * scale },
                  ]}
                >
                  {isEn
                    ? `★ Pin moves topic to top • Showing ${visibleCount}/${feedGroups.length}`
                    : `กด ★ เพื่อดันหมวดขึ้นแสดงบนสุด • แสดงอยู่ ${visibleCount}/${feedGroups.length} หมวด`}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.groupBox,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: colors.border,
                },
              ]}
            >
              {feedGroups.map((group, idx) => {
                const isPinned = followedCategories.includes(group.key);
                const isHidden = homePrefs.hiddenCategories.includes(group.key);
                const visual = getCategoryVisual(
                  group.key,
                  group.label,
                  group.color,
                  resolvedLanguage,
                );
                const count = categorySections[group.key]?.length || 0;

                return (
                  <View
                    key={group.key}
                    style={[
                      styles.categoryRow,
                      idx < feedGroups.length - 1 && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: colors.border,
                      },
                      isHidden && { opacity: 0.52 },
                    ]}
                  >
                    <View
                      style={[
                        styles.catThumbWrap,
                        { borderColor: withAlpha(group.color, 0.45) },
                      ]}
                    >
                      <Image
                        source={{ uri: visual.image }}
                        style={styles.catThumbImg}
                        resizeMode="cover"
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.catRowTitle,
                          { color: colors.text, fontSize: 13 * scale },
                        ]}
                      >
                        {getCategoryTitle(group.key, resolvedLanguage, group.label)}
                      </Text>
                      <Text
                        style={[
                          styles.catRowMeta,
                          { color: colors.muted, fontSize: 10.5 * scale },
                        ]}
                      >
                        {count > 0
                          ? isEn
                            ? `${count} stories`
                            : `${count} ข่าวล่าสุด`
                          : isEn
                          ? `${group.sources.length} sources`
                          : `${group.sources.length} ช่องข่าว`}
                        {isPinned
                          ? isEn
                            ? ' • Pinned to top'
                            : ' • แสดงด้านบนสุด'
                          : ''}
                        {isHidden ? (isEn ? ' • Hidden' : ' • ซ่อนอยู่') : ''}
                      </Text>
                    </View>

                    {/* Pin / Follow Button */}
                    <Pressable
                      hitSlop={6}
                      onPress={() => toggleFollowCategory(group.key)}
                      style={[
                        styles.catIconBtn,
                        {
                          backgroundColor: isPinned
                            ? withAlpha('#F59E0B', 0.18)
                            : withAlpha(colors.text, 0.06),
                          borderColor: isPinned
                            ? withAlpha('#F59E0B', 0.5)
                            : 'transparent',
                        },
                      ]}
                      accessibilityLabel={isPinned ? 'เลิกปักหมุด' : 'ปักหมุดหมวดนี้'}
                    >
                      <MaterialCommunityIcons
                        name={isPinned ? 'star' : 'star-outline'}
                        size={17 * scale}
                        color={isPinned ? '#F59E0B' : colors.muted}
                      />
                    </Pressable>

                    {/* Hide / Show Button */}
                    <Pressable
                      hitSlop={6}
                      onPress={() => toggleHideCategory(group.key)}
                      style={[
                        styles.catIconBtn,
                        {
                          backgroundColor: !isHidden
                            ? withAlpha(colors.primary, 0.12)
                            : withAlpha(colors.text, 0.06),
                        },
                      ]}
                      accessibilityLabel={isHidden ? 'แสดงหมวดนี้' : 'ซ่อนหมวดนี้'}
                    >
                      <MaterialCommunityIcons
                        name={isHidden ? 'eye-off-outline' : 'eye-outline'}
                        size={17 * scale}
                        color={isHidden ? colors.muted : colors.primary}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </ScrollView>

          {/* Bottom Footer Bar */}
          <View style={[styles.footerBar, { borderTopColor: colors.border }]}>
            <Pressable
              onPress={resetHomePreferences}
              style={({ pressed }) => [
                styles.resetBtn,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.surfaceVariant,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="restore"
                size={16 * scale}
                color={colors.muted}
              />
              <Text
                style={[
                  styles.resetBtnText,
                  { color: colors.text, fontSize: 12.5 * scale },
                ]}
              >
                {isEn ? 'Reset Default' : 'คืนค่าเริ่มต้น'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setIsHomeCustomizerOpen(false)}
              style={({ pressed }) => [
                styles.doneBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <MaterialCommunityIcons
                name="check"
                size={17 * scale}
                color={colors.onPrimary}
              />
              <Text
                style={[
                  styles.doneBtnText,
                  { color: colors.onPrimary, fontSize: 13.5 * scale },
                ]}
              >
                {isEn ? 'Done' : 'บันทึกเรียบร้อย'}
              </Text>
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
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontWeight: '500',
    marginTop: 1,
  },
  closeCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 24,
  },
  sectionLabel: {
    fontWeight: '800',
    marginBottom: 10,
    letterSpacing: -0.2,
  },
  layoutCardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  layoutCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  layoutIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 7,
  },
  layoutTitle: {
    fontWeight: '800',
    marginBottom: 2,
    textAlign: 'center',
  },
  layoutDesc: {
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 13.5,
  },
  groupBox: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  widgetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 10,
  },
  widgetIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetTitle: {
    fontWeight: '700',
  },
  widgetSub: {
    fontWeight: '500',
    marginTop: 1,
  },
  togglePill: {
    width: 40,
    height: 24,
    borderRadius: 12,
    padding: 3,
    justifyContent: 'center',
  },
  toggleThumb: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  catSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 10,
  },
  catSectionHint: {
    fontWeight: '500',
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 10,
  },
  catThumbWrap: {
    width: 32,
    height: 32,
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 1,
  },
  catThumbImg: {
    width: '100%',
    height: '100%',
  },
  catRowTitle: {
    fontWeight: '700',
  },
  catRowMeta: {
    fontWeight: '500',
    marginTop: 1,
  },
  catIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
  },
  resetBtnText: {
    fontWeight: '700',
  },
  doneBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
  },
  doneBtnText: {
    fontWeight: '800',
  },
});
