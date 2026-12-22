import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ParsedNotificationPayload } from '../services/notificationService';
import { useNews } from '../store/NewsContext';

interface InAppNotificationBannerProps {
  notification: ParsedNotificationPayload | null;
  onPress: (notification: ParsedNotificationPayload) => void;
  onDismiss: () => void;
}

export function InAppNotificationBanner({
  notification,
  onPress,
  onDismiss,
}: InAppNotificationBannerProps) {
  const { colors, isDark } = useNews();
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(-160)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!notification) return;

    translateY.setValue(-160);
    opacity.setValue(0);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        damping: 18,
        stiffness: 220,
        mass: 0.85,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      handleClose();
    }, 5500);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notification]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -160,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onDismiss();
    });
  };

  if (!notification) return null;

  const bg = isDark ? '#111827' : '#FFFFFF';
  const borderColor = isDark ? 'rgba(59, 130, 246, 0.35)' : 'rgba(15, 23, 42, 0.12)';

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, 10) + 6,
          opacity,
          transform: [{ translateY }],
        },
      ]}
    >
      <Pressable
        onPress={() => {
          const target = notification;
          handleClose();
          onPress(target);
        }}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: bg,
            borderColor,
            opacity: pressed ? 0.94 : 1,
          },
        ]}
      >
        {notification.imageUrl ? (
          <Image source={{ uri: notification.imageUrl }} style={styles.thumb} resizeMode="cover" />
        ) : (
          <View style={[styles.iconBox, { backgroundColor: colors.primary }]}>
            <MaterialCommunityIcons name="bell-ring" size={20} color="#FFFFFF" />
          </View>
        )}

        <View style={styles.textWrap}>
          <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
            {notification.title}
          </Text>
          {Boolean(notification.body) && (
            <Text numberOfLines={2} style={[styles.body, { color: colors.muted }]}>
              {notification.body}
            </Text>
          )}
        </View>

        <Pressable
          onPress={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          hitSlop={10}
          style={styles.closeBtn}
          accessibilityLabel="ปิดแจ้งเตือน"
        >
          <MaterialCommunityIcons name="close" size={18} color={colors.muted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 9999,
    elevation: 16,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 16,
    elevation: 10,
    gap: 11,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  body: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  closeBtn: {
    padding: 4,
  },
});
