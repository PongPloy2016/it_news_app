import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { typography } from '../../../theme';
import { withAlpha } from '../../latest/constants';
import { BookmarksViewModel } from '../types';

export function CloudSyncBanner({ vm }: { vm: BookmarksViewModel }) {
  const {
    allArticles,
    isCloudSyncActive,
    setCloudSyncEnabled,
    isManualSyncing,
    isSyncingBookmarks,
    lastSyncedTime,
    remoteSettings,
    colors,
    scale,
    isDark,
    resolvedLanguage,
    handleSyncDown,
    handleConfirmClearAll,
  } = vm;

  const isEn = resolvedLanguage === 'en';
  const isCloudFeatureEnabled = remoteSettings.cloud_sync_enabled !== false;
  const canClearAll =
    allArticles.length > 0 && remoteSettings.clear_bookmarks_enabled !== false;

  if (!isCloudFeatureEnabled && !canClearAll) {
    return null;
  }

  const formatSyncTime = (date: Date | null) => {
    if (!date) return isEn ? 'Not synced yet' : 'ยังไม่เคยซิงค์';
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return isEn ? `Today ${hours}:${minutes}` : `วันนี้ ${hours}:${minutes} น.`;
  };

  const isBusy = isManualSyncing || isSyncingBookmarks;
  const showFooterActions = (isCloudFeatureEnabled && isCloudSyncActive) || canClearAll;
  const statusAccent = isDark ? '#34D399' : '#059669';

  return (
    <View style={styles.wrapper}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.surface,
            borderColor:
              isCloudFeatureEnabled && isCloudSyncActive
                ? withAlpha(colors.primary, isDark ? 0.36 : 0.24)
                : colors.border,
            shadowColor: colors.text,
          },
        ]}
      >
        {isCloudFeatureEnabled && isCloudSyncActive && (
          <LinearGradient
            pointerEvents="none"
            colors={[
              withAlpha(colors.primary, isDark ? 0.14 : 0.08),
              withAlpha(colors.accent, isDark ? 0.05 : 0.02),
              'transparent',
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        )}

        {/* Row 1: Icon + Status Info + Switch */}
        {isCloudFeatureEnabled && (
          <View style={styles.topRow}>
            {isCloudSyncActive ? (
              <LinearGradient
                colors={[colors.primary, colors.accent]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.iconBadge}
              >
                <MaterialCommunityIcons
                  name="cloud-check-outline"
                  size={20}
                  color={colors.onPrimary}
                />
              </LinearGradient>
            ) : (
              <View
                style={[
                  styles.iconBadge,
                  { backgroundColor: colors.surfaceVariant },
                ]}
              >
                <MaterialCommunityIcons
                  name="cloud-off-outline"
                  size={20}
                  color={colors.muted}
                />
              </View>
            )}

            <View style={styles.textBlock}>
              <View style={styles.titleRow}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.title,
                    {
                      color: colors.text,
                      fontSize: 14 * scale,
                      fontFamily: typography.fontFamily,
                    },
                  ]}
                >
                  Cloud Sync
                </Text>

                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor: isCloudSyncActive
                        ? 'rgba(16, 185, 129, 0.14)'
                        : withAlpha(colors.muted, 0.14),
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: isCloudSyncActive
                          ? '#10B981'
                          : colors.muted,
                      },
                    ]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.statusText,
                      {
                        color: isCloudSyncActive ? statusAccent : colors.muted,
                        fontSize: 10.5 * scale,
                      },
                    ]}
                  >
                    {isCloudSyncActive
                      ? isEn
                        ? 'Connected'
                        : 'เชื่อมต่อแล้ว'
                      : isEn
                        ? 'Offline'
                        : 'ออฟไลน์'}
                  </Text>
                </View>
              </View>

              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[
                  styles.subtitle,
                  {
                    color: colors.muted,
                    fontSize: 11.5 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {isCloudSyncActive
                  ? isEn
                    ? `Auto-sync · ${formatSyncTime(lastSyncedTime)}`
                    : `ซิงค์อัตโนมัติ · ${formatSyncTime(lastSyncedTime)}`
                  : isEn
                    ? 'Saved on this device only'
                    : 'บันทึกเฉพาะในเครื่องนี้'}
              </Text>
            </View>

            <Switch
              value={isCloudSyncActive}
              onValueChange={setCloudSyncEnabled}
              trackColor={{
                false: withAlpha(colors.muted, 0.35),
                true: withAlpha(colors.primary, 0.65),
              }}
              thumbColor={
                isCloudSyncActive
                  ? Platform.OS === 'android'
                    ? colors.primary
                    : '#FFFFFF'
                  : isDark
                    ? '#CBD5E1'
                    : '#FFFFFF'
              }
              style={Platform.OS === 'ios' ? styles.iosSwitch : undefined}
              accessibilityLabel={
                isEn ? 'Toggle Cloud Sync' : 'เปิดหรือปิดการซิงค์ Cloud'
              }
            />
          </View>
        )}

        {/* Row 2: Action Bar (Pull from Cloud & Clear Local) */}
        {showFooterActions && (
          <View
            style={[
              styles.actionsRow,
              isCloudFeatureEnabled && {
                marginTop: 11,
                paddingTop: 10,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: withAlpha(colors.border, isDark ? 0.7 : 0.85),
              },
            ]}
          >
            {isCloudFeatureEnabled && isCloudSyncActive ? (
              <Pressable
                onPress={() => void handleSyncDown(false)}
                disabled={isBusy}
                style={({ pressed }) => [
                  styles.primaryBtnWrap,
                  { opacity: pressed || isBusy ? 0.75 : 1 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  isEn
                    ? 'Pull saved articles from Cloud'
                    : 'ดึงข่าวทั้งหมดจาก Cloud ลงมาที่เครื่อง'
                }
              >
                <LinearGradient
                  colors={[colors.primary, colors.accent]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryBtn}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <MaterialCommunityIcons
                      name="cloud-download-outline"
                      size={16}
                      color={colors.onPrimary}
                    />
                  )}
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.primaryBtnText,
                      {
                        color: colors.onPrimary,
                        fontSize: 12.5 * scale,
                        fontFamily: typography.fontFamily,
                      },
                    ]}
                  >
                    {isBusy
                      ? isEn
                        ? 'Syncing...'
                        : 'กำลังซิงค์ข้อมูล...'
                      : isEn
                        ? 'Pull from Cloud'
                        : 'ดึงข่าวจาก Cloud'}
                  </Text>
                </LinearGradient>
              </Pressable>
            ) : (
              <View style={styles.localHintWrap}>
                <MaterialCommunityIcons
                  name="bookmark-multiple-outline"
                  size={15}
                  color={colors.muted}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.localHintText,
                    { color: colors.muted, fontSize: 12 * scale },
                  ]}
                >
                  {isEn
                    ? `${allArticles.length} saved on device`
                    : `เก็บไว้ในเครื่อง ${allArticles.length} ข่าว`}
                </Text>
              </View>
            )}

            {canClearAll && (
              <Pressable
                onPress={handleConfirmClearAll}
                disabled={isBusy}
                hitSlop={6}
                style={({ pressed }) => [
                  styles.clearBtn,
                  {
                    backgroundColor: isDark
                      ? 'rgba(239, 68, 68, 0.16)'
                      : 'rgba(239, 68, 68, 0.08)',
                    borderColor: isDark
                      ? 'rgba(239, 68, 68, 0.32)'
                      : 'rgba(239, 68, 68, 0.22)',
                    opacity: pressed || isBusy ? 0.65 : 1,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  isEn ? 'Clear local bookmarks' : 'ล้างข่าวที่บันทึกในเครื่อง'
                }
              >
                <MaterialCommunityIcons
                  name="trash-can-outline"
                  size={16}
                  color={isDark ? '#FCA5A5' : '#DC2626'}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.clearBtnText,
                    {
                      color: isDark ? '#FCA5A5' : '#DC2626',
                      fontSize: 12 * scale,
                      fontFamily: typography.fontFamily,
                    },
                  ]}
                >
                  {isEn ? 'Clear' : 'ล้าง'}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 10,
    marginTop: 4,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    elevation: 2,
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
  },
  topRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 11,
  },
  iconBadge: {
    alignItems: 'center',
    borderRadius: 12,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  textBlock: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  title: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  statusPill: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  statusDot: {
    borderRadius: 3,
    height: 5.5,
    width: 5.5,
  },
  statusText: {
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2.5,
  },
  iosSwitch: {
    transform: [{ scale: 0.88 }],
  },
  actionsRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
  },
  primaryBtnWrap: {
    borderRadius: 11,
    flex: 1,
    overflow: 'hidden',
  },
  primaryBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  primaryBtnText: {
    fontWeight: '700',
  },
  localHintWrap: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  localHintText: {
    fontWeight: '600',
  },
  clearBtn: {
    alignItems: 'center',
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    height: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  clearBtnText: {
    fontWeight: '700',
  },
});
