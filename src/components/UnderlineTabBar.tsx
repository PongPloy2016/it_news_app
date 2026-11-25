import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  LayoutChangeEvent,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useNews } from '../store/NewsContext';

const withAlpha = (hex: string, alpha: number): string => {
  const clean = hex.replace('#', '');
  const safe =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const value = Number.parseInt(safe, 16);
  if (Number.isNaN(value)) return `rgba(59, 130, 246, ${alpha})`;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export interface UnderlineTabItem<T extends string = string> {
  key: T;
  label: string;
  iconName?: keyof typeof MaterialCommunityIcons.glyphMap;
  imageUrl?: string;
  color?: string;
  badge?: number | string;
  badgeColor?: string;
  isPinned?: boolean;
}

interface UnderlineTabBarProps<T extends string = string> {
  tabs: UnderlineTabItem<T>[];
  activeKey: T;
  onChange: (key: T) => void;
  indicatorColor?: string;
  style?: StyleProp<ViewStyle>;
  scrollable?: boolean;
  showUnderline?: boolean;
  onPressMenu?: () => void;
  onPressCustomize?: () => void;
  hasCustomizations?: boolean;
}

function getOptimizedThumbnail(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.includes('images.unsplash.com')) {
    return url.replace(/w=\d+/, 'w=120');
  }
  return url;
}

function TabThumbnail({
  imageUrl,
  iconName,
  fallbackColor,
  isActive,
  isDark,
  scale,
}: {
  imageUrl?: string;
  iconName?: keyof typeof MaterialCommunityIcons.glyphMap;
  fallbackColor?: string;
  isActive: boolean;
  isDark: boolean;
  scale: number;
}) {
  const [hasError, setHasError] = useState(false);
  const size = 22 * scale;
  const radius = size / 2;
  const optimizedUri = getOptimizedThumbnail(imageUrl);

  if (optimizedUri && !hasError) {
    return (
      <View
        style={[
          styles.thumbnailContainer,
          {
            width: size,
            height: size,
            borderRadius: radius,
            borderWidth: isActive ? 1.5 : 0,
            borderColor: 'rgba(255, 255, 255, 0.7)',
            backgroundColor: isActive
              ? 'rgba(255,255,255,0.22)'
              : isDark
              ? 'rgba(255,255,255,0.08)'
              : 'rgba(0,0,0,0.06)',
          },
        ]}
      >
        <Image
          source={{ uri: optimizedUri }}
          style={{ width: size, height: size, borderRadius: radius }}
          resizeMode="cover"
          fadeDuration={0}
          onError={() => setHasError(true)}
        />
      </View>
    );
  }

  return (
    <View
      style={[
        styles.thumbnailContainer,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: isActive
            ? 'rgba(255, 255, 255, 0.22)'
            : fallbackColor || '#3B82F6',
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}
    >
      <MaterialCommunityIcons
        name={iconName || 'newspaper'}
        size={12 * scale}
        color="#FFFFFF"
      />
    </View>
  );
}

export function UnderlineTabBar<T extends string = string>({
  tabs,
  activeKey,
  onChange,
  indicatorColor,
  style,
  scrollable = false,
  showUnderline = false,
  onPressMenu,
  onPressCustomize,
  hasCustomizations = false,
}: UnderlineTabBarProps<T>) {
  const { colors, scale, isDark } = useNews();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const [isInitialized, setIsInitialized] = useState(false);
  const scrollViewRef = useRef<ScrollView>(null);

  const indicatorLeft = useRef(new Animated.Value(0)).current;
  const indicatorWidth = useRef(new Animated.Value(0)).current;

  const handleTabLayout = (key: string, event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;
    setLayouts((prev) => {
      if (prev[key]?.x === x && prev[key]?.width === width) return prev;
      return { ...prev, [key]: { x, width } };
    });
  };

  useEffect(() => {
    const activeLayout = layouts[activeKey];
    if (activeLayout) {
      if (!isInitialized) {
        if (showUnderline) {
          indicatorLeft.setValue(activeLayout.x);
          indicatorWidth.setValue(activeLayout.width);
        }
        setIsInitialized(true);
      } else {
        if (showUnderline) {
          Animated.parallel([
            Animated.spring(indicatorLeft, {
              toValue: activeLayout.x,
              useNativeDriver: false,
              friction: 7,
              tension: 85,
            }),
            Animated.spring(indicatorWidth, {
              toValue: activeLayout.width,
              useNativeDriver: false,
              friction: 7,
              tension: 85,
            }),
          ]).start();
        }

        if (scrollable) {
          scrollViewRef.current?.scrollTo({
            x: Math.max(0, activeLayout.x - 48),
            animated: true,
          });
        }
      }
    }
  }, [activeKey, layouts, isInitialized, scrollable, showUnderline, indicatorLeft, indicatorWidth]);

  const activeIndicatorColor = indicatorColor || colors.primary;

  const tabsContent = (
    <View style={styles.tabsRow}>
      {tabs.map((tab) => {
        const isActive = tab.key === activeKey;
        const isAllTab = tab.key === 'all';
        const accent = isAllTab ? colors.primary : tab.color || colors.primary;
        const hasBadge =
          tab.badge !== undefined &&
          (typeof tab.badge === 'number' ? tab.badge > 0 : Boolean(tab.badge));

        const tabActiveBg = accent;
        const tabActiveText = isAllTab ? colors.onPrimary : '#FFFFFF';
        const tabInactiveBg = tab.isPinned
          ? withAlpha(accent, isDark ? 0.16 : 0.08)
          : colors.surfaceVariant;
        const tabInactiveBorder = tab.isPinned
          ? withAlpha(accent, isDark ? 0.42 : 0.28)
          : withAlpha(colors.border, isDark ? 0.65 : 0.85);

        return (
          <View
            key={tab.key}
            onLayout={(e) => handleTabLayout(tab.key, e)}
            style={styles.tabItemWrap}
          >
            <Pressable
              onPress={() => onChange(tab.key)}
              style={({ pressed }) => [
                styles.tabPill,
                {
                  backgroundColor: isActive
                    ? tabActiveBg
                    : pressed
                    ? withAlpha(accent, 0.18)
                    : tabInactiveBg,
                  borderColor: isActive ? tabActiveBg : tabInactiveBorder,
                  opacity: pressed ? 0.88 : 1,
                },
                isActive && styles.tabPillActiveShadow,
              ]}
              hitSlop={4}
            >
              <TabThumbnail
                imageUrl={tab.imageUrl}
                iconName={tab.iconName}
                fallbackColor={accent}
                isActive={isActive}
                isDark={isDark}
                scale={scale}
              />

              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: isActive ? tabActiveText : colors.text,
                    fontSize: 13 * scale,
                    fontWeight: isActive ? '800' : tab.isPinned ? '700' : '600',
                  },
                ]}
              >
                {tab.label}
              </Text>

              {tab.isPinned && (
                <MaterialCommunityIcons
                  name="star"
                  size={11.5 * scale}
                  color={isActive ? '#FDE047' : '#F59E0B'}
                  style={styles.pinStar}
                />
              )}

              {hasBadge && (
                <View
                  style={[
                    styles.badge,
                    {
                      backgroundColor:
                        tab.badgeColor ||
                        (isActive ? 'rgba(0,0,0,0.24)' : '#EF4444'),
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.badgeText,
                      {
                        color: '#FFFFFF',
                        fontSize: 9.5 * scale,
                      },
                    ]}
                  >
                    {tab.badge}
                  </Text>
                </View>
              )}
            </Pressable>
          </View>
        );
      })}

      {showUnderline && isInitialized && (
        <Animated.View
          style={[
            styles.underlineBar,
            {
              left: indicatorLeft,
              width: indicatorWidth,
              backgroundColor: activeIndicatorColor,
            },
          ]}
        />
      )}
    </View>
  );

  return (
    <View style={[styles.container, style]}>
      <View style={styles.barFlexRow}>
        {onPressMenu && (
          <View style={[styles.leftEdgeAction, { borderRightColor: withAlpha(colors.border, 0.5) }]}>
            <Pressable
              onPress={onPressMenu}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: withAlpha(colors.border, 0.8),
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
              hitSlop={6}
              accessibilityLabel="เปิดเมนูหมวดหมู่ข่าวทั้งหมด"
            >
              <MaterialCommunityIcons
                name="menu"
                size={18 * scale}
                color={colors.text}
              />
            </Pressable>
          </View>
        )}

        {scrollable ? (
          <ScrollView
            ref={scrollViewRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            style={styles.scrollFlex}
          >
            {tabsContent}
          </ScrollView>
        ) : (
          <View style={styles.scrollFlex}>{tabsContent}</View>
        )}

        {onPressCustomize && (
          <View style={[styles.rightEdgeAction, { borderLeftColor: withAlpha(colors.border, 0.5) }]}>
            <Pressable
              onPress={onPressCustomize}
              style={({ pressed }) => [
                styles.iconActionBtn,
                {
                  backgroundColor: hasCustomizations
                    ? withAlpha(colors.primary, 0.15)
                    : colors.surfaceVariant,
                  borderColor: hasCustomizations
                    ? withAlpha(colors.primary, 0.45)
                    : withAlpha(colors.border, 0.8),
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
              hitSlop={6}
              accessibilityLabel="ปรับแต่งหน้าแรก"
            >
              <MaterialCommunityIcons
                name="tune-variant"
                size={17 * scale}
                color={hasCustomizations ? colors.primary : colors.text}
              />
              {hasCustomizations && (
                <View style={[styles.customActiveDot, { backgroundColor: colors.primary }]} />
              )}
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  barFlexRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  leftEdgeAction: {
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  rightEdgeAction: {
    paddingLeft: 8,
    paddingRight: 12,
    paddingVertical: 6,
    borderLeftWidth: StyleSheet.hairlineWidth,
  },
  iconActionBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    position: 'relative',
  },
  customActiveDot: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  scrollFlex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    gap: 7,
  },
  tabItemWrap: {
    alignItems: 'center',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 6,
    paddingRight: 12,
    paddingVertical: 5.5,
    borderRadius: 999,
    borderWidth: 1,
  },
  tabPillActiveShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 4,
    elevation: 2,
  },
  thumbnailContainer: {
    marginRight: 6,
    overflow: 'hidden',
  },
  tabLabel: {
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  pinStar: {
    marginLeft: 4,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 5.5,
    paddingVertical: 1.5,
    marginLeft: 5,
    minWidth: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  underlineBar: {
    position: 'absolute',
    bottom: 0,
    height: 2.5,
    borderRadius: 2,
  },
});
