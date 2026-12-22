import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { styles } from '../styles';
import { SettingsViewModel } from '../types';
import { CategoryGroupHeader } from './CategoryGroupHeader';
import { Section } from './Section';

interface NotificationSectionProps {
  vm: SettingsViewModel;
}

export function NotificationSection({ vm }: NotificationSectionProps) {
  const {
    colors,
    scale,
    isDark,
    settings,
    hasNotificationPermission,
    isUpdatingNotification,
    handleTogglePushNotifications,
    handleOpenSystemNotificationSettings,
    t,
  } = vm;

  const isSettingEnabled = settings.pushNotificationsEnabled !== false;
  const isNotificationActive = isSettingEnabled && hasNotificationPermission;
  const isOsDenied = isSettingEnabled && !hasNotificationPermission;

  const statusDotColor = isNotificationActive
    ? '#10B981'
    : isOsDenied
    ? '#EF4444'
    : '#94A3B8';

  const statusTitle = isNotificationActive
    ? t.push_notif_status_on
    : isOsDenied
    ? t.push_notif_status_denied
    : t.push_notif_status_off;

  const statusSub = isNotificationActive
    ? t.push_notif_status_on_sub
    : isOsDenied
    ? t.push_notif_status_denied_sub
    : t.push_notif_status_off_sub;

  const rowDesc = isNotificationActive
    ? t.push_notif_active_desc
    : isOsDenied
    ? t.push_notif_os_denied_desc
    : t.push_notif_disabled_desc;

  return (
    <>
      <CategoryGroupHeader
        title={t.group_notifications}
        color="#F59E0B"
        scale={scale}
        isDark={isDark}
      />

      <Section
        icon={isNotificationActive ? 'bell-ring-outline' : 'bell-off-outline'}
        gradientColors={isNotificationActive ? ['#F59E0B', '#EA580C'] : ['#64748B', '#475569']}
        title={t.push_notif_section_title}
        subtitle={t.push_notif_section_sub}
        isDark={isDark}
        colors={colors}
        scale={scale}
      >
        {/* Main On/Off Toggle Row */}
        <View style={localStyles.toggleRow}>
          <View style={localStyles.toggleLeft}>
            <LinearGradient
              colors={isNotificationActive ? ['#F59E0B', '#D97706'] : ['#64748B', '#475569']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.rowItemIconBadge}
            >
              <MaterialCommunityIcons
                name={isNotificationActive ? 'bell-ring-outline' : 'bell-off-outline'}
                size={16}
                color="#FFFFFF"
              />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowItemTitle, { color: colors.text, fontSize: 14 * scale }]}>
                {t.push_notif_title}
              </Text>
              <Text style={[styles.rowItemDesc, { color: colors.muted, fontSize: 11.5 * scale }]}>
                {rowDesc}
              </Text>
            </View>
          </View>

          {isUpdatingNotification ? (
            <ActivityIndicator size="small" color="#F59E0B" style={{ marginRight: 6 }} />
          ) : (
            <Switch
              value={isNotificationActive}
              onValueChange={(val) => {
                void handleTogglePushNotifications(val);
              }}
              trackColor={{ false: colors.border, true: '#F59E0B' }}
              thumbColor={isNotificationActive ? '#FFFFFF' : '#94A3B8'}
            />
          )}
        </View>

        {/* Live Notification Status Card */}
        <View
          style={[
            localStyles.statusBox,
            {
              backgroundColor: isDark ? '#181C28' : '#F8FAFC',
              borderColor: isOsDenied
                ? 'rgba(239, 68, 68, 0.35)'
                : isDark
                ? 'rgba(255,255,255,0.06)'
                : colors.border,
            },
          ]}
        >
          <View style={[localStyles.statusDot, { backgroundColor: statusDotColor }]} />
          <View style={{ flex: 1 }}>
            <Text style={[localStyles.statusTitle, { color: colors.text, fontSize: 12.5 * scale }]}>
              {statusTitle}
            </Text>
            <Text style={[localStyles.statusSub, { color: colors.muted, fontSize: 11 * scale }]}>
              {statusSub}
            </Text>
          </View>
        </View>

        {/* System Settings Action Button */}
        <Pressable
          onPress={handleOpenSystemNotificationSettings}
          style={({ pressed }) => [
            localStyles.systemBtn,
            {
              backgroundColor: isOsDenied
                ? 'rgba(239, 68, 68, 0.12)'
                : isDark
                ? '#181C28'
                : '#F1F5F9',
              borderColor: isOsDenied
                ? 'rgba(239, 68, 68, 0.4)'
                : isDark
                ? 'rgba(255,255,255,0.08)'
                : colors.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <MaterialCommunityIcons
            name="cog-outline"
            size={16}
            color={isOsDenied ? '#EF4444' : '#F59E0B'}
          />
          <Text
            style={[
              localStyles.systemBtnText,
              {
                color: isOsDenied ? '#EF4444' : colors.text,
                fontSize: 12.5 * scale,
              },
            ]}
          >
            {isOsDenied ? t.btn_open_settings : t.push_notif_system_settings}
          </Text>
          <MaterialCommunityIcons
            name="chevron-right"
            size={16}
            color={isOsDenied ? '#EF4444' : colors.muted}
          />
        </Pressable>
      </Section>
    </>
  );
}

const localStyles = StyleSheet.create({
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 4,
  },
  toggleLeft: {
    flex: 1,
    marginRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusTitle: {
    fontWeight: '700',
  },
  statusSub: {
    marginTop: 2,
    lineHeight: 16,
  },
  systemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  systemBtnText: {
    flex: 1,
    fontWeight: '600',
  },
});
