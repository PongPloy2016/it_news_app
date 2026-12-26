import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ScreenState } from '../../../components/ScreenState';
import { typography } from '../../../theme';
import { BookmarksViewModel } from '../types';

interface BookmarksEmptyViewProps {
  vm: BookmarksViewModel;
  header: React.ReactNode;
}

export function BookmarksEmptyView({ vm, header }: BookmarksEmptyViewProps) {
  const {
    isSyncingBookmarks,
    isCloudSyncActive,
    remoteSettings,
    handleSyncDown,
    colors,
    scale,
    insets,
    resolvedLanguage,
  } = vm;

  const isEn = resolvedLanguage === 'en';
  const showCloudPull =
    remoteSettings.cloud_sync_enabled !== false && isCloudSyncActive;

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        styles.emptyScroll,
        { paddingBottom: 120 + insets.bottom },
      ]}
    >
      {header}
      <View style={styles.emptyWrap}>
        <ScreenState
          icon="bookmark-outline"
          title={isEn ? 'No Saved Articles Yet' : 'ยังไม่มีข่าวที่บันทึก'}
          subtitle={
            showCloudPull
              ? isEn
                ? 'Tap the bookmark icon on any story to save it for later, or pull your saved items from Cloud.'
                : 'แตะไอคอนบุ๊กมาร์กบนข่าวที่สนใจเพื่อเก็บไว้อ่านภายหลัง หรือดึงข่าวที่เคยบันทึกจาก Cloud'
              : isEn
                ? 'Tap the bookmark icon on any story to save it for offline reading.'
                : 'แตะไอคอนบุ๊กมาร์กบนข่าวที่สนใจเพื่อเก็บไว้อ่านภายหลังได้ทันที'
          }
        />

        {showCloudPull && (
          <Pressable
            onPress={() => void handleSyncDown(true)}
            disabled={isSyncingBookmarks}
            style={({ pressed }) => [
              styles.emptyActionBtnWrap,
              { opacity: pressed || isSyncingBookmarks ? 0.8 : 1 },
            ]}
          >
            <LinearGradient
              colors={[colors.primary, colors.accent]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.emptyActionBtn}
            >
              {isSyncingBookmarks ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <MaterialCommunityIcons
                  name="cloud-download-outline"
                  size={18}
                  color={colors.onPrimary}
                />
              )}
              <Text
                style={[
                  styles.emptyActionBtnText,
                  {
                    color: colors.onPrimary,
                    fontSize: 13.5 * scale,
                    fontFamily: typography.fontFamily,
                  },
                ]}
              >
                {isSyncingBookmarks
                  ? isEn
                    ? 'Syncing from Cloud...'
                    : 'กำลังดึงข่าวจาก Cloud...'
                  : isEn
                    ? 'Pull Saved News from Cloud'
                    : 'ดึงข่าวทั้งหมดจาก Cloud'}
              </Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  emptyScroll: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  emptyWrap: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
    paddingBottom: 48,
  },
  emptyActionBtnWrap: {
    borderRadius: 14,
    marginTop: 20,
    overflow: 'hidden',
  },
  emptyActionBtn: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  emptyActionBtnText: {
    fontWeight: '700',
  },
});
