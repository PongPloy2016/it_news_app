import { MaterialCommunityIcons } from '@expo/vector-icons';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { createDrawerNavigator, DrawerContentComponentProps, DrawerContentScrollView, useDrawerStatus } from '@react-navigation/drawer';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { DrawerActions, getFocusedRouteNameFromRoute, RouteProp } from '@react-navigation/native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, BackHandler, DeviceEventEmitter, Dimensions, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArticleDetailScreen } from '../screens/ArticleDetailScreen';
import { BookmarksScreen } from '../screens/BookmarksScreen';
import { BOOKMARKS_SYNC_EVENT } from '../screens/bookmarks/useBookmarksViewModel';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { CategoryDetailScreen } from '../screens/CategoryDetailScreen';
import { LatestScreen } from '../screens/LatestScreen';
import { SearchScreen } from '../screens/SearchScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { VideoPlayerScreen } from '../screens/VideoPlayerScreen';
import { WebViewScreen } from '../screens/WebViewScreen';
import { useNews } from '../store/NewsContext';
import { MainTabParamList, RootStackParamList } from '../types';
import { formatRelative } from '../utils/content';
import { analyticsService } from '../services/analyticsService';
import { InterstitialLoadingState, subscribeInterstitialLoading } from '../services/interstitialService';
import { getCategoryVisual, getCategoryShortLabel, getCategoryTitle } from '../config/categoryVisuals';
import { typography } from '../theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const Drawer = createDrawerNavigator();

const withAlpha = (hex: string, alpha: number) => {
  const clean = hex.replace('#', '');
  const safe = clean.length === 3 ? clean.split('').map((char) => char + char).join('') : clean;
  const value = Number.parseInt(safe, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

function DrawerContent(props: DrawerContentComponentProps) {
  const {
    feedGroups,
    colors,
    scale,
    selectedFeedKey,
    setSelectedFeedKey,
    activeGroupKey,
    setActiveGroupKey,
    bookmarks,
    isDark,
    setThemeMode,
    lastUpdated,
    refresh,
    isRefreshing,
    articles,
    channelStats,
    isArticleNew,
    resolvedLanguage,
  } = useNews();
  const insets = useSafeAreaInsets();

  const bookmarkCount = Object.keys(bookmarks).length;
  const [filterGroupKey, setFilterGroupKey] = useState<string>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [isCategoryPickerOpen, setIsCategoryPickerOpen] = useState(false);
  const isDrawerOpen = useDrawerStatus() === 'open';

  const closeDrawer = () => {
    try {
      if (props.state?.key) {
        props.navigation.dispatch({
          ...DrawerActions.closeDrawer(),
          target: props.state.key,
        });
      } else {
        props.navigation.dispatch(DrawerActions.closeDrawer());
      }
    } catch {}

    try {
      if (typeof (props.navigation as any).closeDrawer === 'function') {
        (props.navigation as any).closeDrawer();
      }
    } catch {}
  };

  // Handle Android hardware back button when drawer is open
  useEffect(() => {
    if (!isDrawerOpen) return;
    const onBackPress = () => {
      closeDrawer();
      return true;
    };
    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isDrawerOpen]);

  const navigateToTab = (screenName: keyof MainTabParamList) => {
    closeDrawer();
    setTimeout(() => {
      (props.navigation as any).navigate('DrawerHome', { screen: screenName });
    }, 60);
  };

  const navigateToHomeAll = () => {
    closeDrawer();
    setActiveGroupKey('all');
    setTimeout(() => {
      (props.navigation as any).navigate('DrawerHome', { screen: 'Latest' });
    }, 60);
  };

  // Build list of channels with their parent group color
  const channels = useMemo(() => {
    return feedGroups.flatMap((group) =>
      group.sources.map((source) => ({
        ...source,
        groupKey: group.key,
        groupLabel: group.label,
        groupColor: group.color,
      }))
    );
  }, [feedGroups]);

  // Find active group based on currently selected feed
  const activeFeedGroupKey = useMemo(() => {
    for (const group of feedGroups) {
      if (group.sources.some((s) => s.key === selectedFeedKey)) {
        return group.key;
      }
    }
    return feedGroups[0]?.key || 'tech-business';
  }, [feedGroups, selectedFeedKey]);

  // Keep the active group open by default, collapse others
  useEffect(() => {
    setCollapsedGroups((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      const initial: Record<string, boolean> = {};
      for (const group of feedGroups) {
        initial[group.key] = group.key !== activeFeedGroupKey;
      }
      return initial;
    });
  }, [feedGroups, activeFeedGroupKey]);

  const toggleGroupCollapse = (groupKey: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [groupKey]: !prev[groupKey],
    }));
  };

  const displayedGroups = useMemo(() => {
    if (filterGroupKey === 'all') return feedGroups;
    return feedGroups.filter((g) => g.key === filterGroupKey);
  }, [feedGroups, filterGroupKey]);

  const areAllExpanded = displayedGroups.every((g) => !collapsedGroups[g.key]);

  const toggleExpandAll = () => {
    const nextState = areAllExpanded;
    const updated: Record<string, boolean> = { ...collapsedGroups };
    for (const g of displayedGroups) {
      updated[g.key] = nextState;
    }
    setCollapsedGroups(updated);
  };

  const getShortLabel = (key: string, label: string) => {
    return getCategoryShortLabel(key, resolvedLanguage, label);
  };

  const getCategoryIcon = (key: string): keyof typeof MaterialCommunityIcons.glyphMap => {
    return getCategoryVisual(key, undefined, undefined, resolvedLanguage).icon;
  };

  const handleSelectChannel = (channel: (typeof channels)[number]) => {
    // 1. Instantly trigger native drawer close animation
    closeDrawer();

    // 2. Ensure navigation to Latest tab if user was on another screen/tab
    try {
      (props.navigation as any).navigate('DrawerHome', { screen: 'Latest' });
    } catch {}

    // 3. Defer feed state update until drawer animation begins to prevent freezing
    setTimeout(() => {
      setSelectedFeedKey(channel.key);
      setActiveGroupKey(channel.groupKey);
      const grp = feedGroups.find((g) => g.key === channel.groupKey);
      if (grp) {
        void analyticsService.logCategoryView(grp.key, grp.label, 'drawer');
      }
    }, 60);
  };

  const renderChannelRow = (channel: (typeof channels)[number]) => {
    const isSelected = channel.key === selectedFeedKey;
    const stat = channelStats[channel.key];
    const newCount = isSelected ? articles.filter(isArticleNew).length : (stat?.newCount ?? 0);
    const hasNew = newCount > 0;
    const isAggregate = channel.type === 'aggregate';

    return (
      <Pressable
        key={`${channel.groupKey}-${channel.key}`}
        onPress={() => handleSelectChannel(channel)}
        style={({ pressed }) => [
          styles.channelRow,
          {
            backgroundColor: isSelected
              ? withAlpha(channel.groupColor, 0.16)
              : isAggregate
              ? withAlpha(channel.groupColor, 0.05)
              : pressed
              ? withAlpha(channel.groupColor, 0.08)
              : 'transparent',
            borderBottomColor: withAlpha(colors.border, 0.4),
          },
        ]}
      >
        {/* Left accent indicator bar */}
        <View
          style={[
            styles.channelIndicatorBar,
            {
              backgroundColor: isSelected ? channel.groupColor : isAggregate ? channel.groupColor : 'transparent',
            },
          ]}
        />

        {/* Channel Name */}
        <View style={styles.channelNameWrap}>
          {isAggregate ? (
            <MaterialCommunityIcons name="lightning-bolt" size={15} color={channel.groupColor} style={{ marginRight: 4 }} />
          ) : (
            <View style={[styles.channelDot, { backgroundColor: withAlpha(channel.groupColor, isSelected ? 1 : 0.45) }]} />
          )}
          <Text
            numberOfLines={1}
            style={[
              styles.channelName,
              {
                color: isSelected ? channel.groupColor : colors.text,
                fontWeight: isSelected ? '800' : isAggregate ? '700' : '500',
                fontSize: 13.5 * scale,
              },
            ]}
          >
            {isAggregate
              ? `รวมข่าว${channel.groupLabel.replace('ข่าว', '')}`
              : channel.label}
          </Text>
          {hasNew && <View style={styles.channelNewDot} />}
        </View>

        {/* Right count / badge */}
        <View style={styles.channelCountWrap}>
          {hasNew ? (
            <View style={styles.drawerNewBadge}>
              <Text style={styles.drawerNewBadgeText}>{newCount} ใหม่</Text>
            </View>
          ) : (
            <Text
              style={[
                styles.channelCount,
                {
                  color: isSelected ? channel.groupColor : colors.muted,
                  fontWeight: isSelected ? '800' : '500',
                  fontSize: 12 * scale,
                },
              ]}
            >
              {isSelected ? `${articles.length || 50}` : `${stat?.total ?? 50}`}
            </Text>
          )}
          {isSelected && (
            <MaterialCommunityIcons name="check-circle" size={15} color={channel.groupColor} style={{ marginLeft: 6 }} />
          )}
        </View>
      </Pressable>
    );
  };

  return (
    <View
      collapsable={false}
      style={[styles.drawerContainer, { backgroundColor: colors.surface, paddingTop: insets.top }]}
    >
      {/* 1. Modern Unified Header */}
      <View
        collapsable={false}
        style={[styles.topHeader, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}
      >
        <View collapsable={false} style={styles.topHeaderLeft}>
          <View style={styles.titleRow}>
            <Text style={[styles.drawerTitle, { color: colors.text, fontSize: 16 * scale }]}>
              หมวดหมู่ข่าวสาร
            </Text>
            <View style={[styles.totalCountBadge, { backgroundColor: withAlpha(colors.primary, 0.14) }]}>
              <Text style={[styles.totalCountText, { color: colors.primary, fontSize: 11 * scale }]}>
                {channels.length} ช่อง
              </Text>
            </View>
          </View>
          <View style={styles.updateRow}>
            <View style={styles.liveDot} />
            <Text style={[styles.updateText, { color: colors.muted, fontSize: 11 * scale }]}>
              อัปเดต : {lastUpdated ? formatRelative(lastUpdated) : 'เมื่อสักครู่'}
            </Text>
          </View>
        </View>

        <View collapsable={false} style={styles.topHeaderActions}>
          <Pressable
            collapsable={false}
            hitSlop={6}
            onPress={() => void refresh(true)}
            disabled={isRefreshing}
            style={({ pressed }) => [
              styles.headerActionCircle,
              {
                backgroundColor: pressed ? withAlpha(colors.primary, 0.18) : colors.surfaceVariant,
              },
            ]}
            accessibilityLabel="รีเฟรชข่าว"
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <MaterialCommunityIcons name="reload" size={18} color={colors.text} />
            )}
          </Pressable>

          <Pressable
            collapsable={false}
            hitSlop={10}
            onPress={closeDrawer}
            style={({ pressed }) => [
              styles.headerActionCircle,
              {
                backgroundColor: pressed ? withAlpha(colors.primary, 0.22) : colors.surfaceVariant,
                marginLeft: 10,
              },
            ]}
            accessibilityLabel="ปิดเมนูข้าง"
          >
            <MaterialCommunityIcons name="close" size={19} color={colors.text} />
          </Pressable>
        </View>
      </View>

      {/* 2. Modern Category Quick-Filter Module Pills (GestureHandler ScrollView with disallowInterruption) */}
      <View style={[styles.filterBarContainer, { borderBottomColor: colors.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          nestedScrollEnabled={true}
          contentContainerStyle={styles.filterScroll}
          style={styles.filterScrollView}
        >
          <Pressable
            onPress={() => {
              setFilterGroupKey('all');
              setIsCategoryPickerOpen(false);
            }}
            style={[
              styles.filterPill,
              {
                backgroundColor: filterGroupKey === 'all' ? colors.primary : colors.surfaceVariant,
                borderColor: filterGroupKey === 'all' ? colors.primary : colors.border,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="view-grid-outline"
              size={13}
              color={filterGroupKey === 'all' ? '#FFFFFF' : colors.muted}
            />
            <Text
              style={[
                styles.filterPillText,
                {
                  color: filterGroupKey === 'all' ? '#FFFFFF' : colors.muted,
                  fontWeight: filterGroupKey === 'all' ? '800' : '600',
                  fontSize: 11.5 * scale,
                },
              ]}
            >
              {resolvedLanguage === 'en' ? 'All' : 'ทั้งหมด'} ({channels.length})
            </Text>
          </Pressable>

          {feedGroups.map((group) => {
            const isSelected = filterGroupKey === group.key;
            return (
              <Pressable
                key={group.key}
                onPress={() => {
                  if (isSelected && group.sources[0]) {
                    handleSelectChannel({
                      ...group.sources[0],
                      groupKey: group.key,
                      groupLabel: group.label,
                      groupColor: group.color,
                    });
                    return;
                  }
                  setFilterGroupKey(group.key);
                  setCollapsedGroups((prev) => ({ ...prev, [group.key]: false }));
                  setIsCategoryPickerOpen(false);
                  void analyticsService.logCategoryView(group.key, group.label, 'drawer_filter');
                }}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected ? group.color : colors.surfaceVariant,
                    borderColor: isSelected ? group.color : colors.border,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name={getCategoryIcon(group.key)}
                  size={13}
                  color={isSelected ? '#FFFFFF' : group.color}
                />
                <Text
                  style={[
                    styles.filterPillText,
                    {
                      color: isSelected ? '#FFFFFF' : colors.text,
                      fontWeight: isSelected ? '800' : '600',
                      fontSize: 11.5 * scale,
                    },
                  ]}
                >
                  {getShortLabel(group.key, group.label)} ({group.sources.length})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Quick Dropdown Toggle Button on the right */}
        <Pressable
          hitSlop={8}
          onPress={() => setIsCategoryPickerOpen((prev) => !prev)}
          style={[
            styles.filterDropdownToggle,
            {
              backgroundColor: isCategoryPickerOpen ? withAlpha(colors.primary, 0.15) : colors.surfaceVariant,
              borderColor: isCategoryPickerOpen ? colors.primary : colors.border,
            },
          ]}
          accessibilityLabel="เมนูเลือกหมวดหมู่"
        >
          <MaterialCommunityIcons
            name={isCategoryPickerOpen ? 'chevron-up' : 'format-list-bulleted'}
            size={16}
            color={isCategoryPickerOpen ? colors.primary : colors.muted}
          />
        </Pressable>
      </View>

      {/* Quick Dropdown Picker Menu Popup */}
      {isCategoryPickerOpen && (
        <>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsCategoryPickerOpen(false)}
            accessibilityLabel="ปิดเมนูเลือกหมวดหมู่"
          />
          <View
            style={[
              styles.pickerMenuCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              ...Platform.select({
                android: { elevation: 8 },
                ios: {
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.25,
                  shadowRadius: 8,
                },
              }),
            },
          ]}
        >
          {/* Option All */}
          <Pressable
            onPress={() => {
              setFilterGroupKey('all');
              setIsCategoryPickerOpen(false);
              navigateToHomeAll();
            }}
            style={[
              styles.pickerMenuItem,
              filterGroupKey === 'all' && { backgroundColor: withAlpha(colors.primary, 0.12) },
              { borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.pickerMenuItemLeft}>
              <View style={[styles.pickerMenuDot, { backgroundColor: colors.primary }]} />
              <Text
                style={[
                  styles.pickerMenuItemText,
                  {
                    color: filterGroupKey === 'all' ? colors.primary : colors.text,
                    fontWeight: filterGroupKey === 'all' ? '800' : '600',
                    fontSize: 12.5 * scale,
                  },
                ]}
              >
                {resolvedLanguage === 'en' ? 'Home (All Categories)' : 'หน้าแรก (รวมทุกหมวด)'}
              </Text>
            </View>
            <Text style={[styles.pickerMenuCount, { color: colors.muted, fontSize: 11.5 * scale }]}>
              {channels.length} {resolvedLanguage === 'en' ? 'sources' : 'ช่อง'}
            </Text>
          </Pressable>

          {/* Each Group */}
          {feedGroups.map((group) => {
            const isSelected = filterGroupKey === group.key;
            const groupVisual = getCategoryVisual(group.key, group.label, group.color, resolvedLanguage);
            return (
              <Pressable
                key={group.key}
                onPress={() => {
                  setFilterGroupKey(group.key);
                  setCollapsedGroups((prev) => ({ ...prev, [group.key]: false }));
                  setIsCategoryPickerOpen(false);
                  if (group.sources[0]) {
                    handleSelectChannel({
                      ...group.sources[0],
                      groupKey: group.key,
                      groupLabel: group.label,
                      groupColor: group.color,
                    });
                  }
                  void analyticsService.logCategoryView(group.key, group.label, 'drawer_filter');
                }}
                style={[
                  styles.pickerMenuItem,
                  isSelected && { backgroundColor: withAlpha(group.color, 0.12) },
                  { borderBottomColor: colors.border },
                ]}
              >
                <View style={styles.pickerMenuItemLeft}>
                  <View style={[styles.pickerMenuThumbWrap, { borderColor: withAlpha(group.color, 0.45) }]}>
                    <Image source={{ uri: groupVisual.image }} style={styles.pickerMenuThumbImage} resizeMode="cover" />
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.pickerMenuItemText,
                      {
                        color: isSelected ? group.color : colors.text,
                        fontWeight: isSelected ? '800' : '600',
                        fontSize: 12.5 * scale,
                      },
                    ]}
                  >
                    {getCategoryTitle(group.key, resolvedLanguage, group.label)}
                  </Text>
                </View>
                <Text style={[styles.pickerMenuCount, { color: colors.muted, fontSize: 11.5 * scale }]}>
                  {group.sources.length} {resolvedLanguage === 'en' ? 'sources' : 'ช่อง'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </>
    )}

      {/* 3. Section Action Bar (Expand/Collapse All) */}
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeaderText, { color: colors.muted, fontSize: 11.5 * scale }]}>
          {resolvedLanguage === 'en' ? 'Categories' : 'โมดูลหมวดหมู่'} ({displayedGroups.length})
        </Text>
        <Pressable
          onPress={toggleExpandAll}
          hitSlop={8}
          style={styles.expandAllBtn}
        >
          <MaterialCommunityIcons
            name={areAllExpanded ? 'arrow-collapse-vertical' : 'arrow-expand-vertical'}
            size={13}
            color={colors.primary}
          />
          <Text style={[styles.expandAllText, { color: colors.primary, fontSize: 11 * scale }]}>
            {areAllExpanded ? 'ย่อทั้งหมด' : 'ขยายทั้งหมด'}
          </Text>
        </Pressable>
      </View>

      {/* 4. Modular Category Cards (Card Modules) */}
      <ScrollView
        showsVerticalScrollIndicator={true}
        nestedScrollEnabled={true}
        contentContainerStyle={styles.channelScrollContent}
        style={styles.channelScrollView}
      >
        {/* Quick Nav to Home (All Categories) */}
        <Pressable
          onPress={navigateToHomeAll}
          style={({ pressed }) => [
            styles.homeAllCard,
            {
              backgroundColor: activeGroupKey === 'all' ? withAlpha(colors.primary, 0.14) : colors.surfaceVariant,
              borderColor: activeGroupKey === 'all' ? colors.primary : colors.border,
              opacity: pressed ? 0.75 : 1,
            },
            activeGroupKey === 'all' && {
              borderLeftWidth: 3.5,
              borderLeftColor: colors.primary,
            },
          ]}
        >
          <View style={[styles.homeAllIconWrap, { backgroundColor: withAlpha(colors.primary, 0.15) }]}>
            <MaterialCommunityIcons name="newspaper-variant-outline" size={18} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.homeAllTitle,
                {
                  color: activeGroupKey === 'all' ? colors.primary : colors.text,
                  fontWeight: activeGroupKey === 'all' ? '800' : '700',
                  fontSize: 13.5 * scale,
                },
              ]}
            >
              หน้าแรก (รวมทุกหมวด)
            </Text>
            <Text style={[styles.homeAllSubtitle, { color: colors.muted, fontSize: 11 * scale }]}>
              รวมข่าวเด่นและข่าวล่าสุดจากทุกหมวดหมู่
            </Text>
          </View>
          <MaterialCommunityIcons
            name="chevron-right"
            size={18}
            color={activeGroupKey === 'all' ? colors.primary : colors.muted}
          />
        </Pressable>
        {displayedGroups.map((group) => {
          const isCollapsed = Boolean(collapsedGroups[group.key]);
          const visual = getCategoryVisual(group.key, group.label, group.color, resolvedLanguage);
          const groupChannels = channels.filter((c) => c.groupKey === group.key);
          const hasSelectedChannel = groupChannels.some((c) => c.key === selectedFeedKey);
          const groupNewCount = groupChannels.reduce((sum, c) => {
            const stat = channelStats[c.key];
            const n = c.key === selectedFeedKey ? articles.filter(isArticleNew).length : (stat?.newCount ?? 0);
            return sum + (n > 0 ? n : 0);
          }, 0);

          return (
            <View
              key={group.key}
              collapsable={false}
              style={[
                styles.moduleCard,
                {
                  backgroundColor: colors.surfaceVariant,
                  borderColor: hasSelectedChannel
                    ? group.color
                    : withAlpha(group.color, isCollapsed ? 0.22 : 0.45),
                },
                hasSelectedChannel && {
                  borderLeftWidth: 3.5,
                  borderLeftColor: group.color,
                },
              ]}
            >
              {/* Module Header Tile */}
              <Pressable
                collapsable={false}
                onPress={() => toggleGroupCollapse(group.key)}
                style={({ pressed }) => [
                  styles.moduleHeader,
                  {
                    backgroundColor: pressed
                      ? withAlpha(group.color, 0.12)
                      : hasSelectedChannel
                      ? withAlpha(group.color, 0.08)
                      : 'transparent',
                    borderBottomColor: withAlpha(colors.border, 0.5),
                    borderBottomWidth: !isCollapsed ? StyleSheet.hairlineWidth : 0,
                  },
                ]}
              >
                <View collapsable={false} style={styles.moduleHeaderLeft}>
                  {/* Category Image Thumbnail with theme overlay & mini icon badge */}
                  <View
                    collapsable={false}
                    style={[
                      styles.moduleThumbWrap,
                      {
                        borderColor: hasSelectedChannel
                          ? group.color
                          : withAlpha(group.color, 0.35),
                        backgroundColor: withAlpha(group.color, 0.15),
                      },
                    ]}
                  >
                    <Image
                      source={{ uri: visual.image }}
                      style={styles.moduleThumbImage}
                      resizeMode="cover"
                      fadeDuration={0}
                    />
                    <View
                      style={[
                        styles.moduleThumbOverlay,
                        { backgroundColor: withAlpha(group.color, 0.18) },
                      ]}
                    />
                    <View
                      style={[
                        styles.moduleThumbIconBadge,
                        {
                          backgroundColor: group.color,
                          borderColor: colors.surfaceVariant,
                        },
                      ]}
                    >
                      <MaterialCommunityIcons name={visual.icon} size={9} color="#FFFFFF" />
                    </View>
                  </View>

                  {/* Title & Metadata */}
                  <View collapsable={false} style={styles.moduleTitleWrap}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.moduleTitleText,
                        {
                          color: colors.text,
                          fontWeight: hasSelectedChannel ? '800' : '700',
                          fontSize: 13.5 * scale,
                        },
                      ]}
                    >
                      {visual.label || getCategoryTitle(group.key, resolvedLanguage, group.label)}
                    </Text>

                    <View style={styles.moduleMetaRow}>
                      <View style={[styles.moduleCountPill, { backgroundColor: withAlpha(colors.text, 0.06) }]}>
                        <Text style={[styles.moduleCountPillText, { color: colors.muted, fontSize: 10.5 * scale }]}>
                          {group.sources.length} {resolvedLanguage === 'en' ? 'sources' : 'ช่องข่าว'}
                        </Text>
                      </View>

                      {hasSelectedChannel && (
                        <View style={[styles.activePill, { backgroundColor: withAlpha(group.color, 0.16) }]}>
                          <View style={[styles.activeDot, { backgroundColor: group.color }]} />
                          <Text style={[styles.activePillText, { color: group.color, fontSize: 10 * scale }]}>
                            กำลังอ่าน
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                <View collapsable={false} style={styles.moduleHeaderRight}>
                  {groupNewCount > 0 && (
                    <View style={styles.groupNewBadge}>
                      <Text style={styles.groupNewBadgeText}>{groupNewCount} ใหม่</Text>
                    </View>
                  )}
                  <View
                    style={[
                      styles.chevronCircle,
                      {
                        backgroundColor: hasSelectedChannel
                          ? withAlpha(group.color, 0.14)
                          : withAlpha(colors.text, 0.06),
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={isCollapsed ? 'chevron-down' : 'chevron-up'}
                      size={18}
                      color={isCollapsed ? colors.muted : group.color}
                    />
                  </View>
                </View>
              </Pressable>

              {/* Module Channels List */}
              {!isCollapsed && (
                <View collapsable={false} style={styles.moduleContent}>
                  {groupChannels.map(renderChannelRow)}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* 5. Minimal Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <Pressable
          hitSlop={8}
          onPress={() => navigateToTab('Bookmarks')}
          style={styles.bottomBarItem}
        >
          <MaterialCommunityIcons name="bookmark-outline" size={18} color={colors.primary} />
          <Text style={[styles.bottomBarText, { color: colors.text, fontSize: 11 * scale }]}>
            บันทึก ({bookmarkCount})
          </Text>
        </Pressable>

        <View style={[styles.bottomDivider, { backgroundColor: colors.border }]} />

        <Pressable
          hitSlop={8}
          onPress={() => navigateToTab('Search')}
          style={styles.bottomBarItem}
        >
          <MaterialCommunityIcons name="magnify" size={18} color={colors.primary} />
          <Text style={[styles.bottomBarText, { color: colors.text, fontSize: 11 * scale }]}>
            ค้นหา
          </Text>
        </Pressable>

        <View style={[styles.bottomDivider, { backgroundColor: colors.border }]} />

        <Pressable
          hitSlop={8}
          onPress={() => setThemeMode(isDark ? 'light' : 'dark')}
          style={styles.bottomBarItem}
        >
          <MaterialCommunityIcons
            name={isDark ? 'weather-night' : 'white-balance-sunny'}
            size={18}
            color={isDark ? '#8DB9FF' : '#F59E0B'}
          />
          <Text style={[styles.bottomBarText, { color: colors.text, fontSize: 11 * scale }]}>
            {isDark ? 'มืด' : 'สว่าง'}
          </Text>
        </Pressable>

        <View style={[styles.bottomDivider, { backgroundColor: colors.border }]} />

        <Pressable
          hitSlop={8}
          onPress={() => navigateToTab('Settings')}
          style={styles.bottomBarItem}
        >
          <MaterialCommunityIcons name="cog-outline" size={18} color={colors.muted} />
          <Text style={[styles.bottomBarText, { color: colors.text, fontSize: 11 * scale }]}>
            ตั้งค่า
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function CustomBottomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { colors, scale, isDark, setActiveGroupKey } = useNews();
  const insets = useSafeAreaInsets();
  const centerScaleAnim = useRef(new Animated.Value(1)).current;

  const bottomInset = insets.bottom;
  const paddingBottom = Math.max(bottomInset, 6);
  const tabHeight = 58 + paddingBottom;

  const handleCenterPressIn = () => {
    Animated.spring(centerScaleAnim, {
      toValue: 0.88,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handleCenterPressOut = () => {
    Animated.spring(centerScaleAnim, {
      toValue: 1,
      friction: 8,
      tension: 100,
      useNativeDriver: true,
    }).start();
  };

  const handleCenterPress = () => {
    try {
      navigation.dispatch(DrawerActions.openDrawer());
    } catch {
      navigation.getParent()?.dispatch(DrawerActions.openDrawer());
    }
  };

  return (
    <View
      style={[
        styles.customTabBarContainer,
        {
          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
          borderTopColor: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
          height: tabHeight,
          paddingBottom,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === index;
        const color = isFocused ? colors.primary : colors.muted;

        if (route.name === 'Categories') {
          return (
            <View key={route.key} style={styles.centerTabItem}>
              <Animated.View style={{ transform: [{ scale: centerScaleAnim }] }}>
                <Pressable
                  onPress={handleCenterPress}
                  onPressIn={handleCenterPressIn}
                  onPressOut={handleCenterPressOut}
                  style={[styles.floatingMenuButton, { shadowColor: colors.primary }]}
                  accessibilityLabel="เปิดเมนูหมวดหมู่ข่าวทั้งหมด"
                >
                  <LinearGradient
                    colors={[colors.primary, colors.accent]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[
                      styles.floatingMenuGradient,
                      { borderColor: colors.surface },
                    ]}
                  >
                    <MaterialCommunityIcons name="view-grid" size={25 * scale} color="#FFFFFF" />
                  </LinearGradient>
                </Pressable>
              </Animated.View>
              <Pressable onPress={handleCenterPress} hitSlop={4}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.centerTabLabel,
                    {
                      color: isFocused ? colors.primary : colors.muted,
                      fontSize: 10 * scale,
                      fontWeight: isFocused ? '800' : '600',
                    },
                  ]}
                >
                  {options.tabBarLabel?.toString() || options.title || 'หมวดหมู่'}
                </Text>
              </Pressable>
            </View>
          );
        }

        const onPress = () => {
          if (route.name === 'Latest') {
            setActiveGroupKey('all');
          }

          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });

          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            style={styles.customTabItem}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
          >
            {options.tabBarIcon?.({
              focused: isFocused,
              color,
              size: 21 * scale,
            })}
            <Text
              numberOfLines={1}
              style={[
                styles.customTabLabel,
                {
                  color,
                  fontSize: 10 * scale,
                  fontWeight: isFocused ? '800' : '600',
                },
              ]}
            >
              {options.tabBarLabel?.toString() || options.title || route.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function HeaderRunningText({
  text,
  color,
  scale,
  isDark,
  primaryColor,
}: {
  text: string;
  color: string;
  scale: number;
  isDark: boolean;
  primaryColor: string;
}) {
  const [singleWidth, setSingleWidth] = useState(0);
  const translateX = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  // Clean spacing between loops - absolutely NO bullet dots or ellipsis
  const repeatedText = `${text}             `;

  useEffect(() => {
    if (singleWidth <= 0) return;

    if (animRef.current) {
      animRef.current.stop();
    }

    translateX.setValue(0);

    // Speed: ~38 px/sec for smooth, continuous reading of full text
    const duration = (singleWidth / 38) * 1000;

    const loopAnim = Animated.loop(
      Animated.timing(translateX, {
        toValue: -singleWidth,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    animRef.current = loopAnim;
    loopAnim.start();

    return () => {
      if (animRef.current) {
        animRef.current.stop();
      }
    };
  }, [text, singleWidth, translateX]);

  const fadeEdgeColor = isDark ? withAlpha(primaryColor, 0.28) : withAlpha(primaryColor, 0.16);

  return (
    <View style={styles.marqueeViewport}>
      <ScrollView
        horizontal
        scrollEnabled={false}
        showsHorizontalScrollIndicator={false}
        pointerEvents="none"
        contentContainerStyle={{ alignItems: 'center' }}
      >
        <Animated.View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            transform: [{ translateX }],
          }}
        >
          <Text
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 50 && Math.abs(w - singleWidth) > 3) {
                setSingleWidth(w);
              }
            }}
            style={[
              styles.marqueeText,
              {
                color,
                fontSize: 8 * scale,
              },
            ]}
          >
            {repeatedText}
          </Text>
          <Text
            style={[
              styles.marqueeText,
              {
                color,
                fontSize: 8 * scale,
              },
            ]}
          >
            {repeatedText}
          </Text>
        </Animated.View>
      </ScrollView>

      {/* Left Fade Gradient Mask */}
      <LinearGradient
        colors={[fadeEdgeColor, withAlpha(primaryColor, 0)]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.marqueeFadeLeft}
        pointerEvents="none"
      />

      {/* Right Fade Gradient Mask */}
      <LinearGradient
        colors={[withAlpha(primaryColor, 0), fadeEdgeColor]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.marqueeFadeRight}
        pointerEvents="none"
      />
    </View>
  );
}

function BrandHeaderTitle() {
  const { colors, scale, isDark, resolvedLanguage } = useNews();
  const slogan =
    resolvedLanguage === 'en'
      ? 'Thailand News - The ultimate answer for the digital era! Breaking news, politics, economy, tech, AI & world trends all in one app!'
      : 'Thailand News - แอปพลิเคชัน ข่าวไทย คือคำตอบของคนทันกระแสยุคดิจิทัล! แอปเดียวที่รวมทุกความเคลื่อนไหว เกาะติดสถานการณ์สำคัญในสังคม การเมือง เศรษฐกิจ เทคโนโลยี AI และประเด็นร้อนรอบโลก จากสำนักข่าวชั้นนำทั่วประเทศและต่างประเทศ อัปเดตสดใหม่ รวดเร็ว ครบ จบ ในที่เดียว!';

  const handleHeaderPress = () => {
    DeviceEventEmitter.emit('SCROLL_TO_TOP');
  };

  return (
    <Pressable
      onPress={handleHeaderPress}
      style={({ pressed }) => [
        styles.brandHeaderContainer,
        {
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel="Thailand News - กลับสู่ด้านบนสุด"
    >
      {/* 1. App Logo & Thailand News Title */}
      <View style={styles.brandTitleRow}>
        <Image
          source={require('../../assets/icon.png')}
          style={styles.brandAppLogo}
          resizeMode="cover"
        />
        <Text
          style={[
            styles.brandHeaderTitleText,
            {
              fontSize: 15 * scale,
              fontFamily: typography.fontFamily,
            },
          ]}
        >
          <Text style={{ color: colors.text }}>Thailand </Text>
          <Text style={{ color: colors.primary }}>News</Text>
        </Text>
      </View>

      {/* 2. Running Marquee Tagline Capsule - No live dot, fully unconstrained long text */}
      <View
        style={[
          styles.brandMarqueeBadge,
          {
            backgroundColor: isDark ? withAlpha(colors.primary, 0.16) : withAlpha(colors.primary, 0.08),
            borderColor: withAlpha(colors.primary, 0.28),
          },
        ]}
      >
        <HeaderRunningText
          text={slogan}
          color={isDark ? colors.text : colors.primary}
          scale={scale}
          isDark={isDark}
          primaryColor={colors.primary}
        />
      </View>
    </Pressable>
  );
}

function LatestHeaderRight({ navigation }: { navigation: any }) {
  const { colors } = useNews();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginRight: 14 }}>
      <Pressable
        hitSlop={10}
        style={({ pressed }) => [
          styles.headerRoundBtn,
          {
            backgroundColor: withAlpha(colors.text, pressed ? 0.12 : 0.05),
          },
        ]}
        onPress={() => navigation.navigate('DrawerHome', { screen: 'Search' })}
        accessibilityLabel="ค้นหาข่าว"
      >
        <MaterialCommunityIcons name="magnify" size={21} color={colors.text} />
      </Pressable>
    </View>
  );
}

function getDrawerHeaderTitle(route: RouteProp<Record<string, object | undefined>, string>, t: any): string {
  const routeName = getFocusedRouteNameFromRoute(route) ?? 'Latest';
  switch (routeName) {
    case 'Latest':
      return 'Thailand News';
    case 'Categories':
      return t.tab_categories;
    case 'Search':
      return t.tab_search;
    case 'Bookmarks':
      return t.tab_bookmarks;
    case 'Settings':
      return t.tab_settings;
    default:
      return 'Thailand News';
  }
}

function BookmarksHeaderRight() {
  const { isSyncingBookmarks, isCloudSyncActive, colors, isDark } = useNews();

  if (!isCloudSyncActive) return null;

  return (
    <Pressable
      hitSlop={10}
      onPress={() => DeviceEventEmitter.emit(BOOKMARKS_SYNC_EVENT)}
      disabled={isSyncingBookmarks}
      style={({ pressed }) => [
        styles.headerRoundBtn,
        {
          marginRight: 14,
          backgroundColor: withAlpha(
            colors.primary,
            pressed ? (isDark ? 0.24 : 0.16) : isDark ? 0.15 : 0.09,
          ),
        },
      ]}
      accessibilityLabel="ซิงค์บุ๊กมาร์กกับ Cloud"
    >
      {isSyncingBookmarks ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <MaterialCommunityIcons name="cloud-sync-outline" size={20} color={colors.primary} />
      )}
    </Pressable>
  );
}

function MainTabs() {
  const { colors, t, setActiveGroupKey } = useNews();

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tab.Navigator
        tabBar={(props) => <CustomBottomTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
        }}
      >
        <Tab.Screen
          name="Latest"
          component={LatestScreen}
          options={{
            title: t.tab_latest,
            tabBarLabel: t.tab_latest,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="newspaper-variant-outline" size={size} color={color} />
            ),
          }}
          listeners={{
            tabPress: () => {
              setActiveGroupKey('all');
            },
          }}
        />
        <Tab.Screen
          name="Search"
          component={SearchScreen}
          options={{
            title: t.tab_search,
            tabBarLabel: t.tab_search,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="magnify" size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="Categories"
          component={CategoriesScreen}
          options={{
            title: t.tab_categories,
            tabBarLabel: t.tab_categories,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="view-grid-outline" size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="Bookmarks"
          component={BookmarksScreen}
          options={{
            title: t.tab_bookmarks,
            tabBarLabel: t.tab_bookmarks,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="bookmark-outline" size={size} color={color} />
            ),
          }}
        />
        <Tab.Screen
          name="Settings"
          component={SettingsScreen}
          options={{
            title: t.tab_settings,
            tabBarLabel: t.tab_settings,
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="cog-outline" size={size} color={color} />
            ),
          }}
        />
      </Tab.Navigator>
    </View>
  );
}

function MainDrawer() {
  const { colors, scale, t, isDark } = useNews();
  const insets = useSafeAreaInsets();
  const screenWidth = Dimensions.get('window').width;
  const drawerWidth = Math.min(320, Math.round(screenWidth * 0.80));

  return (
    <Drawer.Navigator
      drawerContent={(props) => <DrawerContent {...props} />}
      screenOptions={({ navigation }) => ({
        headerShown: true,
        headerTitleAlign: 'center',
        headerStatusBarHeight: insets.top,
        headerStyle: {
          backgroundColor: colors.surface,
          height: (Platform.OS === 'ios' ? 56 : 58) + insets.top,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: withAlpha(colors.border, isDark ? 0.35 : 0.55),
          elevation: 2.5,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 1.5 },
          shadowOpacity: isDark ? 0.35 : 0.05,
          shadowRadius: 3.5,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: '800',
          fontSize: 18 * scale,
          fontFamily: typography.fontFamily,
        },
        drawerStyle: { backgroundColor: colors.surface, width: drawerWidth },
        drawerType: 'front',
        swipeEnabled: true,
        overlayColor: 'rgba(0, 0, 0, 0.55)',
        drawerActiveTintColor: colors.primary,
        drawerInactiveTintColor: colors.text,
        drawerLabelStyle: { fontWeight: '700', fontSize: 14 * scale },
        drawerItemStyle: { borderRadius: 12, marginHorizontal: 10, marginVertical: 2 },
        headerLeft: () => (
          <Pressable
            hitSlop={12}
            style={({ pressed }) => [
              styles.headerRoundBtn,
              {
                backgroundColor: withAlpha(colors.text, pressed ? 0.12 : 0.05),
                marginLeft: 14,
              },
            ]}
            onPress={() => navigation.dispatch(DrawerActions.openDrawer())}
            accessibilityLabel="เปิดเมนูหมวดหมู่"
          >
            <MaterialCommunityIcons name="menu" size={23} color={colors.text} />
          </Pressable>
        ),
      })}
    >
      <Drawer.Screen
        name="DrawerHome"
        component={MainTabs}
        options={({ route, navigation }) => {
          const routeName = getFocusedRouteNameFromRoute(route) ?? 'Latest';
          return {
            headerTitle:
              routeName === 'Latest'
                ? () => <BrandHeaderTitle />
                : getDrawerHeaderTitle(route, t),
            headerRight:
              routeName === 'Bookmarks'
                ? () => <BookmarksHeaderRight />
                : routeName === 'Latest'
                ? () => <LatestHeaderRight navigation={navigation} />
                : undefined,
          };
        }}
      />
    </Drawer.Navigator>
  );
}

function NavigationLoadingOverlay() {
  const { colors, scale } = useNews();
  const [loadingState, setLoadingState] = useState<InterstitialLoadingState>({
    visible: false,
    message: '',
  });

  useEffect(() => {
    return subscribeInterstitialLoading(setLoadingState);
  }, []);

  if (!loadingState.visible) return null;

  return (
    <View style={styles.navLoadingOverlay} pointerEvents="auto">
      <View
        style={[
          styles.navLoadingCard,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.navLoadingText, { color: colors.text, fontSize: 13.5 * scale }]}>
          {loadingState.message || 'กำลังเปิดข่าว...'}
        </Text>
      </View>
    </View>
  );
}

export function RootNavigator() {
  const { colors, scale } = useNews();
  return (
    <View style={{ flex: 1 }}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800', fontSize: 18 * scale },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="MainTabs" component={MainDrawer} options={{ headerShown: false }} />
        <Stack.Screen name="Article" component={ArticleDetailScreen} options={{ headerShown: false }} />
        <Stack.Screen name="VideoPlayer" component={VideoPlayerScreen} options={{ headerShown: false }} />
        <Stack.Screen
          name="CategoryDetail"
          component={CategoryDetailScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="WebView"
          component={WebViewScreen}
          options={({ route }) => ({ title: route.params.title ?? 'เปิดข่าว' })}
        />
      </Stack.Navigator>
      <NavigationLoadingOverlay />
    </View>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    flex: 1,
  },
  homeAllCard: {
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  homeAllIconWrap: {
    alignItems: 'center',
    borderRadius: 10,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  homeAllTitle: {},
  homeAllSubtitle: {
    marginTop: 2,
  },
  topHeader: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  topHeaderLeft: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  drawerTitle: {
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  totalCountBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  totalCountText: {
    fontWeight: '700',
  },
  updateRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 5,
  },
  liveDot: {
    backgroundColor: '#10B981',
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  updateText: {
    fontWeight: '500',
  },
  topHeaderActions: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  headerActionCircle: {
    alignItems: 'center',
    borderRadius: 18,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  filterBarContainer: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    paddingRight: 10,
  },
  filterScrollView: {
    flex: 1,
  },
  filterScroll: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  filterDropdownToggle: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    height: 32,
    justifyContent: 'center',
    marginLeft: 4,
    width: 32,
  },
  pickerMenuCard: {
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
    marginHorizontal: 12,
    marginTop: 6,
    overflow: 'hidden',
  },
  pickerMenuItem: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickerMenuItemLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },
  pickerMenuThumbWrap: {
    borderRadius: 7,
    borderWidth: 1,
    height: 24,
    overflow: 'hidden',
    width: 24,
  },
  pickerMenuThumbImage: {
    height: '100%',
    width: '100%',
  },
  pickerMenuDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  pickerMenuItemText: {
    flex: 1,
    letterSpacing: -0.1,
  },
  pickerMenuCount: {
    fontWeight: '600',
  },
  filterPill: {
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
  },
  filterPillText: {
    letterSpacing: -0.2,
  },
  sectionHeaderRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 6,
  },
  sectionHeaderText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  expandAllBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 4,
  },
  expandAllText: {
    fontWeight: '700',
  },
  channelScrollView: {
    flex: 1,
  },
  channelScrollContent: {
    gap: 10,
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 20,
  },
  moduleCard: {
    borderRadius: 14,
    borderWidth: 1.2,
  },
  moduleHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingHorizontal: 12,
    paddingVertical: 10,
    width: '100%',
  },
  moduleHeaderLeft: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 11,
    paddingRight: 6,
  },
  moduleThumbWrap: {
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1.2,
    height: 44,
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    width: 44,
  },
  moduleThumbImage: {
    borderRadius: 11,
    height: 44,
    width: 44,
  },
  moduleThumbOverlay: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  moduleThumbIconBadge: {
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1.5,
    bottom: -1,
    height: 16,
    justifyContent: 'center',
    position: 'absolute',
    right: -1,
    width: 16,
  },
  moduleTitleWrap: {
    flex: 1,
    gap: 3,
  },
  moduleTitleText: {
    letterSpacing: -0.2,
  },
  moduleMetaRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  moduleCountPill: {
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  moduleCountPillText: {
    fontWeight: '600',
  },
  activePill: {
    alignItems: 'center',
    borderRadius: 6,
    flexDirection: 'row',
    gap: 3.5,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
  },
  activeDot: {
    borderRadius: 999,
    height: 5,
    width: 5,
  },
  activePillText: {
    fontWeight: '700',
  },
  moduleSubtitleText: {
    fontWeight: '500',
  },
  moduleHeaderRight: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  groupNewBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  groupNewBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  chevronCircle: {
    alignItems: 'center',
    borderRadius: 14,
    height: 28,
    justifyContent: 'center',
    width: 28,
  },
  moduleContent: {
    borderBottomLeftRadius: 13,
    borderBottomRightRadius: 13,
    borderTopWidth: 0,
    overflow: 'hidden',
  },
  channelRow: {
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    height: 44,
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    position: 'relative',
  },
  channelIndicatorBar: {
    borderRadius: 1.5,
    bottom: 6,
    left: 2,
    position: 'absolute',
    top: 6,
    width: 3,
  },
  channelNameWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    paddingLeft: 6,
    paddingRight: 6,
  },
  channelDot: {
    borderRadius: 999,
    height: 5,
    marginRight: 8,
    width: 5,
  },
  channelName: {
    letterSpacing: -0.2,
  },
  channelNewDot: {
    backgroundColor: '#EF4444',
    borderRadius: 999,
    height: 6,
    marginLeft: 6,
    width: 6,
  },
  channelCountWrap: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  channelCount: {
    letterSpacing: 0.2,
  },
  drawerNewBadge: {
    backgroundColor: '#EF4444',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  drawerNewBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  bottomBar: {
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 8,
  },
  bottomBarItem: {
    alignItems: 'center',
    flex: 1,
    gap: 3,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  bottomBarText: {
    fontWeight: '600',
  },
  bottomDivider: {
    height: 20,
    width: StyleSheet.hairlineWidth,
  },
  customTabBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 8,
    overflow: 'visible',
  },
  customTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  customTabLabel: {
    letterSpacing: -0.2,
  },
  centerTabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'visible',
  },
  floatingMenuButton: {
    width: 52,
    height: 52,
    borderRadius: 26,
    marginTop: -22,
    shadowColor: '#0EA5E9',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingMenuGradient: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
  },
  centerTabLabel: {
    letterSpacing: -0.2,
    marginTop: 3,
  },
  brandHeaderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2.5,
  },
  brandTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5.5,
  },
  brandAppLogo: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 0.7,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    shadowColor: '#2F6FED',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 1.5,
    elevation: 2,
  },
  brandHeaderTitleText: {
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandMarqueeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 1,
    height: 16,
    borderRadius: 8,
    borderWidth: 0.7,
    maxWidth: 256,
  },
  brandLiveDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginRight: 4,
  },
  marqueeViewport: {
    width: 232,
    height: 14.5,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  marqueeFadeLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 8,
    zIndex: 2,
  },
  marqueeFadeRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 8,
    zIndex: 2,
  },
  marqueeText: {
    fontWeight: '500',
    letterSpacing: -0.1,
    lineHeight: 12.5,
  },
  headerRoundBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 10, 20, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
  },
  navLoadingCard: {
    minWidth: 180,
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
  },
  navLoadingText: {
    fontWeight: '700',
    textAlign: 'center',
  },
});
