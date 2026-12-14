import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { HomeSectionLayout } from '../../screens/latest/types';
import { withAlpha } from '../../screens/latest/constants';
import { useNews } from '../../store/NewsContext';
import { formatRelative } from '../../utils/content';

interface HomeEditorialHeaderProps {
  totalArticlesCount: number;
  visibleCategoriesCount: number;
  followedCount: number;
  lastUpdated?: number;
  sectionLayout: HomeSectionLayout;
  onCycleLayout: () => void;
  onOpenCustomizer?: () => void;
}

const THAI_DAYS = [
  'วันอาทิตย์',
  'วันจันทร์',
  'วันอังคาร',
  'วันพุธ',
  'วันพฤหัสบดี',
  'วันศุกร์',
  'วันเสาร์',
];

const THAI_MONTHS_SHORT = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export function HomeEditorialHeader({
  totalArticlesCount,
  visibleCategoriesCount,
  followedCount,
  lastUpdated,
  sectionLayout,
  onCycleLayout,
  onOpenCustomizer,
}: HomeEditorialHeaderProps) {
  const { colors, scale, resolvedLanguage } = useNews();

  const { dateLabel, greetingTitle, timeIcon } = useMemo(() => {
    const now = new Date();
    const hour = now.getHours();

    let icon: keyof typeof MaterialCommunityIcons.glyphMap = 'white-balance-sunny';
    let thGreeting = 'สรุปข่าวเด่นวันนี้';
    let enGreeting = "Today's Briefing";

    if (hour >= 5 && hour < 11) {
      icon = 'weather-sunset-up';
      thGreeting = 'สวัสดีตอนเช้า • ข่าวเด่นวันนี้';
      enGreeting = 'Good Morning • Top Briefing';
    } else if (hour >= 11 && hour < 17) {
      icon = 'white-balance-sunny';
      thGreeting = 'เกาะติดข่าวเด่นประจำวัน';
      enGreeting = 'Afternoon News Briefing';
    } else if (hour >= 17 && hour < 21) {
      icon = 'weather-sunset-down';
      thGreeting = 'สรุปประเด็นร้อนเย็นนี้';
      enGreeting = 'Evening News Roundup';
    } else {
      icon = 'weather-night';
      thGreeting = 'ทันเหตุการณ์รอบดึก';
      enGreeting = 'Late Night Dispatch';
    }

    if (resolvedLanguage === 'en') {
      const formatted = now.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      });
      return {
        dateLabel: formatted.toUpperCase(),
        greetingTitle: enGreeting,
        timeIcon: icon,
      };
    }

    const dayName = THAI_DAYS[now.getDay()];
    const monthName = THAI_MONTHS_SHORT[now.getMonth()];
    return {
      dateLabel: `${dayName}ที่ ${now.getDate()} ${monthName}`,
      greetingTitle: thGreeting,
      timeIcon: icon,
    };
  }, [resolvedLanguage]);

  const layoutInfo = useMemo(() => {
    if (sectionLayout === 'grid') {
      return {
        icon: 'view-grid-outline' as const,
        label: resolvedLanguage === 'en' ? 'Grid' : 'แมกกาซีน',
      };
    }
    if (sectionLayout === 'compact') {
      return {
        icon: 'format-list-bulleted' as const,
        label: resolvedLanguage === 'en' ? 'Compact' : 'กระชับ',
      };
    }
    return {
      icon: 'view-dashboard-outline' as const,
      label: resolvedLanguage === 'en' ? 'Editorial' : 'ผสมผสาน',
    };
  }, [sectionLayout, resolvedLanguage]);

  return (
    <View style={styles.container}>
      {/* Top Kicker Row: Date + Quick Actions */}
      <View style={styles.topRow}>
        <View
          style={[
            styles.datePill,
            {
              backgroundColor: withAlpha(colors.primary, 0.1),
              borderColor: withAlpha(colors.primary, 0.22),
            },
          ]}
        >
          <MaterialCommunityIcons
            name={timeIcon}
            size={13.5 * scale}
            color={colors.primary}
          />
          <Text
            numberOfLines={1}
            style={[
              styles.dateText,
              { color: colors.primary, fontSize: 11 * scale },
            ]}
          >
            {dateLabel}
          </Text>
        </View>

        <View style={styles.actionsRow}>
          <Pressable
            onPress={onCycleLayout}
            hitSlop={6}
            style={({ pressed }) => [
              styles.actionChip,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
            accessibilityLabel="สลับรูปแบบการแสดงผลหมวดหมู่"
          >
            <MaterialCommunityIcons
              name={layoutInfo.icon}
              size={14 * scale}
              color={colors.primary}
            />
            <Text
              style={[
                styles.actionChipText,
                { color: colors.text, fontSize: 11 * scale },
              ]}
            >
              {layoutInfo.label}
            </Text>
          </Pressable>

          {onOpenCustomizer && (
            <Pressable
              onPress={onOpenCustomizer}
              hitSlop={6}
              style={({ pressed }) => [
                styles.actionChip,
                {
                  backgroundColor: withAlpha(colors.primary, 0.12),
                  borderColor: withAlpha(colors.primary, 0.32),
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
              accessibilityLabel="ปรับแต่งหน้าแรก"
            >
              <MaterialCommunityIcons
                name="tune-variant"
                size={14 * scale}
                color={colors.primary}
              />
              <Text
                style={[
                  styles.actionChipText,
                  { color: colors.primary, fontSize: 11 * scale, fontWeight: '800' },
                ]}
              >
                {resolvedLanguage === 'en' ? 'Customize' : 'ปรับแต่ง'}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Main Editorial Title */}
      <Text
        numberOfLines={1}
        style={[
          styles.mainTitle,
          { color: colors.text, fontSize: 21 * scale },
        ]}
      >
        {greetingTitle}
      </Text>

      {/* Live Status Subtitle */}
      <View style={styles.metaRow}>
        <View style={styles.liveDot} />
        <Text
          numberOfLines={1}
          style={[
            styles.metaText,
            { color: colors.muted, fontSize: 11.5 * scale },
          ]}
        >
          {lastUpdated
            ? resolvedLanguage === 'en'
              ? `Updated ${formatRelative(lastUpdated)}`
              : `อัปเดต ${formatRelative(lastUpdated)}`
            : resolvedLanguage === 'en'
            ? 'Live feed ready'
            : 'พร้อมอัปเดตข่าวสดใหม่'}
          {totalArticlesCount > 0
            ? resolvedLanguage === 'en'
              ? ` • ${visibleCategoriesCount} topics (${totalArticlesCount} stories)`
              : ` • ${visibleCategoriesCount} หมวด (${totalArticlesCount} ข่าว)`
            : ''}
          {followedCount > 0
            ? resolvedLanguage === 'en'
              ? ` • ★ ${followedCount} pinned`
              : ` • ★ ติดตาม ${followedCount} หมวด`
            : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
    paddingTop: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  dateText: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  actionChipText: {
    fontWeight: '700',
  },
  mainTitle: {
    fontWeight: '900',
    letterSpacing: -0.4,
    marginBottom: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 6.5,
    height: 6.5,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  metaText: {
    fontWeight: '500',
    flex: 1,
  },
});

