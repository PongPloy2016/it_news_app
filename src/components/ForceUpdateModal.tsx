import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Animated,
  Easing,
  StatusBar,
  Platform,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const APP_LOGO = require('../../assets/icon.png');
import { useNews } from '../store/NewsContext';
import {
  CheckUpdateStatus,
  inAppUpdateService,
  CURRENT_APP_VERSION,
  CURRENT_VERSION_CODE,
  formatUpdateVersionLabel,
  parseUpdateReleaseNotes,
  UpdateHighlightCategory,
} from '../services/inAppUpdateService';

interface ForceUpdateModalProps {
  visible: boolean;
  updateStatus: CheckUpdateStatus | null;
  onDismiss?: () => void;
}

type ModalStep = 'prompt' | 'downloading';

const CATEGORY_VISUALS: Record<
  UpdateHighlightCategory,
  {
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    accent: string;
    bgLight: string;
    bgDark: string;
  }
> = {
  video: {
    icon: 'play-circle-outline',
    accent: '#EF4444',
    bgLight: '#FEE2E2',
    bgDark: 'rgba(239, 68, 68, 0.16)',
  },
  ui: {
    icon: 'palette-outline',
    accent: '#8B5CF6',
    bgLight: '#EDE9FE',
    bgDark: 'rgba(139, 92, 246, 0.18)',
  },
  ai: {
    icon: 'creation-outline',
    accent: '#6366F1',
    bgLight: '#E0E7FF',
    bgDark: 'rgba(99, 102, 241, 0.18)',
  },
  fix: {
    icon: 'wrench-outline',
    accent: '#D97706',
    bgLight: '#FEF3C7',
    bgDark: 'rgba(245, 158, 11, 0.16)',
  },
  system: {
    icon: 'shield-check-outline',
    accent: '#059669',
    bgLight: '#D1FAE5',
    bgDark: 'rgba(16, 185, 129, 0.16)',
  },
  new: {
    icon: 'star-four-points-outline',
    accent: '#2563EB',
    bgLight: '#DBEAFE',
    bgDark: 'rgba(59, 130, 246, 0.18)',
  },
};

export function ForceUpdateModal({
  visible,
  updateStatus,
  onDismiss,
}: ForceUpdateModalProps) {
  const { colors, isDark } = useNews();
  const [step, setStep] = useState<ModalStep>('prompt');

  // Card entrance animation
  const cardScale = useRef(new Animated.Value(0.94)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;

  // Google Dots Staggered Pulse Animation
  const dotScale1 = useRef(new Animated.Value(1)).current; // Cyan (Top-Left)
  const dotScale2 = useRef(new Animated.Value(1)).current; // Coral (Top-Right)
  const dotScale3 = useRef(new Animated.Value(1)).current; // Green (Bottom-Left)
  const dotScale4 = useRef(new Animated.Value(1)).current; // Yellow (Bottom-Right)

  // Download Progress Animation (0% to 100%)
  const progressAnim = useRef(new Animated.Value(0)).current;

  // Reset step to 'prompt' and play crisp entrance animation whenever modal opens
  useEffect(() => {
    if (visible) {
      setStep('prompt');
      progressAnim.setValue(0);
      cardScale.setValue(0.94);
      cardOpacity.setValue(0);
      Animated.parallel([
        Animated.spring(cardScale, {
          toValue: 1,
          tension: 75,
          friction: 10,
          useNativeDriver: true,
        }),
        Animated.timing(cardOpacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, progressAnim, cardScale, cardOpacity]);

  // Handle animation loop and simulated download during 'downloading' step
  useEffect(() => {
    if (step !== 'downloading' || !visible) return;

    progressAnim.setValue(0);

    // Staggered Clockwise Pulse Wave (Top-Left -> Top-Right -> Bottom-Right -> Bottom-Left)
    const createPulse = (val: Animated.Value) =>
      Animated.sequence([
        Animated.timing(val, {
          toValue: 1.35,
          duration: 320,
          easing: Easing.bezier(0.4, 0.0, 0.2, 1),
          useNativeDriver: true,
        }),
        Animated.timing(val, {
          toValue: 1.0,
          duration: 320,
          easing: Easing.bezier(0.4, 0.0, 0.2, 1),
          useNativeDriver: true,
        }),
      ]);

    const pulseLoop = Animated.loop(
      Animated.stagger(160, [
        createPulse(dotScale1),
        createPulse(dotScale2),
        createPulse(dotScale4),
        createPulse(dotScale3),
      ]),
    );

    pulseLoop.start();

    // Progress Bar Animation (Smooth 5.5s progress mimicking Google Play download)
    const progressAnimation = Animated.timing(progressAnim, {
      toValue: 1,
      duration: 5500,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: false,
    });

    progressAnimation.start(({ finished }) => {
      if (finished) {
        // Once downloaded, open Google Play Store to finish install
        void inAppUpdateService.openPlayStore(updateStatus?.remoteSettings?.play_store_url);
        onDismiss?.();
      }
    });

    return () => {
      pulseLoop.stop();
      progressAnimation.stop();
    };
  }, [step, visible, updateStatus, dotScale1, dotScale2, dotScale3, dotScale4, progressAnim, onDismiss]);

  const releaseNotes = useMemo(() => {
    const rawMsg =
      updateStatus?.remoteSettings?.force_update_message || updateStatus?.message;
    return parseUpdateReleaseNotes(rawMsg);
  }, [updateStatus?.remoteSettings?.force_update_message, updateStatus?.message]);

  if (!visible || !updateStatus || !updateStatus.isUpdateAvailable) {
    return null;
  }

  const targetVersionLabel = formatUpdateVersionLabel(
    updateStatus.targetVersion,
    updateStatus.playUpdateInfo?.availableVersionCode,
  );
  const currentVersionLabel = `v${CURRENT_APP_VERSION}`;
  const currentBuildLabel = CURRENT_VERSION_CODE ? ` (Build ${CURRENT_VERSION_CODE})` : '';
  const isForceUpdate = Boolean(updateStatus.isForceUpdate);
  const headerBadgeText =
    updateStatus.remoteSettings?.force_update_title?.trim() || 'เวอร์ชันใหม่พร้อมใช้งาน';

  const handleConfirmUpdate = async () => {
    // 1. Immediately switch to Google Play Downloading screen!
    setStep('downloading');

    try {
      // If native Google Play in-app update is supported on this device
      if (updateStatus.source === 'google_play') {
        if (updateStatus.playUpdateInfo?.isImmediateAllowed) {
          const result = await inAppUpdateService.startImmediateUpdate();
          if (result.status === 'completed') {
            onDismiss?.();
            return;
          }
        } else if (updateStatus.playUpdateInfo?.isFlexibleAllowed) {
          await inAppUpdateService.startFlexibleUpdate();
          return;
        }
      }
    } catch (err) {
      console.warn('[ForceUpdateModal] Native update trigger error (fallback to simulated downloading screen):', err);
    }
  };

  const handleCancelDownloading = () => {
    setStep('prompt');
    if (!isForceUpdate) {
      onDismiss?.();
    }
  };

  const handleBackdropDismiss = () => {
    if (!isForceUpdate) {
      onDismiss?.();
    }
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  // STEP 2: Google Play Downloading Screen
  if (step === 'downloading') {
    return (
      <Modal
        visible={visible}
        transparent={false}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={handleCancelDownloading}
      >
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.downloadContainer}>
          {/* Center: 4 Google Play Pulsating Dots */}
          <View style={styles.centerContainer}>
            <View style={styles.dotsRow}>
              {/* Top-Left: Cyan */}
              <Animated.View
                style={[
                  styles.dot,
                  { backgroundColor: '#00BCD4', transform: [{ scale: dotScale1 }] },
                ]}
              />
              {/* Top-Right: Coral / Red */}
              <Animated.View
                style={[
                  styles.dot,
                  { backgroundColor: '#FF5722', transform: [{ scale: dotScale2 }] },
                ]}
              />
            </View>
            <View style={styles.dotsRow}>
              {/* Bottom-Left: Green */}
              <Animated.View
                style={[
                  styles.dot,
                  { backgroundColor: '#4CAF50', transform: [{ scale: dotScale3 }] },
                ]}
              />
              {/* Bottom-Right: Yellow */}
              <Animated.View
                style={[
                  styles.dot,
                  { backgroundColor: '#FFC107', transform: [{ scale: dotScale4 }] },
                ]}
              />
            </View>
          </View>

          {/* Lower Section: Downloading... + Progress Bar + Play Protect */}
          <View style={styles.progressSection}>
            {/* Header Row: Downloading... + Cancel Button */}
            <View style={styles.progressHeaderRow}>
              <Text style={styles.downloadingText}>Downloading...</Text>
              <TouchableOpacity
                onPress={handleCancelDownloading}
                hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                activeOpacity={0.6}
                accessibilityLabel="Cancel update"
              >
                <MaterialCommunityIcons name="close" size={22} color="#5F6368" />
              </TouchableOpacity>
            </View>

            {/* Progress Bar Track & Fill */}
            <View style={styles.progressBarTrack}>
              <Animated.View style={[styles.progressBarFill, { width: progressWidth }]} />
            </View>

            {/* Verified by Play Protect Badge */}
            <View style={styles.playProtectRow}>
              <MaterialCommunityIcons name="shield-check" size={16} color="#0F9D58" />
              <Text style={styles.playProtectText}>Verified by Play Protect</Text>
            </View>
          </View>

          {/* Bottom: Google Play Official Branding */}
          <View style={styles.footerBranding}>
            <MaterialCommunityIcons
              name="google-play"
              size={26}
              color="#0086F8"
              style={{ marginRight: 8 }}
            />
            <Text style={styles.googlePlayText}>Google Play</Text>
          </View>
        </View>
      </Modal>
    );
  }

  // STEP 1: Modern Editorial Update Prompt Modal
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleBackdropDismiss}
    >
      <TouchableWithoutFeedback onPress={handleBackdropDismiss}>
        <View style={styles.overlay}>
          <TouchableWithoutFeedback>
            <Animated.View
              style={[
                styles.card,
                {
                  backgroundColor: isDark ? '#121826' : '#FFFFFF',
                  borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(15, 23, 42, 0.08)',
                  opacity: cardOpacity,
                  transform: [{ scale: cardScale }],
                },
              ]}
            >
              {/* Gradient Hero Header */}
              <LinearGradient
                colors={
                  isDark
                    ? ['#0F172A', '#1E3A8A', '#2563EB']
                    : ['#1E40AF', '#2563EB', '#3B82F6']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.heroBanner}
              >
                {/* Decorative Soft Orbs */}
                <View style={styles.heroOrbTopLeft} pointerEvents="none" />
                <View style={styles.heroOrbBottomRight} pointerEvents="none" />

                {/* Close (X) Button */}
                {!isForceUpdate && (
                  <TouchableOpacity
                    style={styles.closeButton}
                    onPress={onDismiss}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    activeOpacity={0.75}
                    accessibilityLabel="ปิดหน้าต่าง"
                  >
                    <MaterialCommunityIcons name="close" size={17} color="#FFFFFF" />
                  </TouchableOpacity>
                )}

                {/* Real App Logo with Soft Glowing Ring & Update Badge */}
                <View style={styles.heroLogoWrap}>
                  <View style={styles.heroIconRing}>
                    <Image
                      source={APP_LOGO}
                      style={styles.heroLogoImage}
                      resizeMode="cover"
                      accessibilityLabel="โลโก้แอป Thailand News"
                    />
                  </View>
                  <View style={styles.heroUpdateBadge}>
                    <MaterialCommunityIcons
                      name="arrow-up-bold"
                      size={13}
                      color="#FFFFFF"
                    />
                  </View>
                </View>

                {/* Status Pill */}
                <View style={styles.heroPill}>
                  <MaterialCommunityIcons
                    name="creation-outline"
                    size={13}
                    color="#DBEAFE"
                    style={{ marginRight: 5 }}
                  />
                  <Text style={styles.heroPillText}>{headerBadgeText}</Text>
                </View>

                {/* App Title */}
                <Text style={styles.heroTitle}>Thailand News</Text>

                {/* Clean Version Transition Pill (No more "vbuild 33") */}
                <View style={styles.versionPillRow}>
                  <View style={styles.versionCurrentChip}>
                    <Text style={styles.versionCurrentText}>
                      {currentVersionLabel}
                    </Text>
                  </View>
                  <MaterialCommunityIcons
                    name="arrow-right"
                    size={14}
                    color="#BFDBFE"
                  />
                  <View style={styles.versionTargetChip}>
                    <MaterialCommunityIcons
                      name="check-decagram"
                      size={13}
                      color="#1D4ED8"
                      style={{ marginRight: 4 }}
                    />
                    <Text style={styles.versionTargetChipText}>
                      {targetVersionLabel}
                    </Text>
                  </View>
                </View>
              </LinearGradient>

              {/* Card Body */}
              <View style={styles.cardBody}>
                {/* Subtitle */}
                <Text style={[styles.message, { color: colors.muted }]}>
                  {releaseNotes.subtitle}
                </Text>

                {/* Categorized "What's New" Changelog Card */}
                <View
                  style={[
                    styles.changelogCard,
                    {
                      backgroundColor: isDark ? 'rgba(255, 255, 255, 0.035)' : '#F8FAFC',
                      borderColor: isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0',
                    },
                  ]}
                >
                  <View style={styles.changelogHeader}>
                    <View style={styles.changelogHeaderLeft}>
                      <MaterialCommunityIcons
                        name="creation-outline"
                        size={15}
                        color={colors.primary}
                      />
                      <Text style={[styles.changelogTitle, { color: colors.text }]}>
                        มีอะไรใหม่ใน {targetVersionLabel}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.changelogCountPill,
                        {
                          backgroundColor: isDark
                            ? 'rgba(59, 130, 246, 0.16)'
                            : '#EFF6FF',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.changelogCountText,
                          { color: isDark ? '#93C5FD' : '#2563EB' },
                        ]}
                      >
                        {releaseNotes.items.length} รายการ
                      </Text>
                    </View>
                  </View>

                  <ScrollView
                    style={styles.changelogScroll}
                    contentContainerStyle={styles.changelogList}
                    showsVerticalScrollIndicator={false}
                    nestedScrollEnabled
                  >
                    {releaseNotes.items.map((item, idx) => {
                      const visual = CATEGORY_VISUALS[item.category] || CATEGORY_VISUALS.new;
                      const chipBg = isDark ? visual.bgDark : visual.bgLight;
                      return (
                        <View
                          key={`changelog-${idx}-${item.category}`}
                          style={[
                            styles.changelogItem,
                            idx > 0 && {
                              borderTopWidth: StyleSheet.hairlineWidth,
                              borderTopColor: isDark
                                ? 'rgba(255, 255, 255, 0.06)'
                                : 'rgba(15, 23, 42, 0.06)',
                              paddingTop: 10,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.featureIconTile,
                              { backgroundColor: chipBg },
                            ]}
                          >
                            <MaterialCommunityIcons
                              name={visual.icon}
                              size={15}
                              color={visual.accent}
                            />
                          </View>

                          <View style={styles.changelogItemContent}>
                            <View
                              style={[
                                styles.categoryTag,
                                { backgroundColor: chipBg },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.categoryTagText,
                                  { color: visual.accent },
                                ]}
                              >
                                {item.badge}
                              </Text>
                            </View>
                            <Text style={[styles.changelogText, { color: colors.text }]}>
                              {item.text}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </ScrollView>

                  {/* Installed version footnote */}
                  <View
                    style={[
                      styles.versionFooter,
                      {
                        borderTopColor: isDark
                          ? 'rgba(255, 255, 255, 0.07)'
                          : 'rgba(15, 23, 42, 0.07)',
                      },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name="cellphone-check"
                      size={13}
                      color={colors.muted}
                      style={{ marginRight: 5 }}
                    />
                    <Text style={[styles.versionLabel, { color: colors.muted }]}>
                      ติดตั้งอยู่: {currentVersionLabel}
                      {currentBuildLabel}
                    </Text>
                  </View>
                </View>

                {/* Primary Action Button */}
                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={handleConfirmUpdate}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#1D4ED8', '#2563EB', '#3B82F6']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.buttonGradient}
                  >
                    <MaterialCommunityIcons
                      name="google-play"
                      size={20}
                      color="#FFFFFF"
                      style={{ marginRight: 8 }}
                    />
                    <Text style={styles.primaryButtonText}>
                      อัปเดตบน Google Play
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>

                {/* Secondary Action - Dismiss / Skip */}
                {!isForceUpdate && (
                  <TouchableOpacity
                    style={[
                      styles.secondaryButton,
                      {
                        backgroundColor: isDark
                          ? 'rgba(255, 255, 255, 0.04)'
                          : 'rgba(15, 23, 42, 0.04)',
                      },
                    ]}
                    onPress={onDismiss}
                    activeOpacity={0.7}
                    hitSlop={{ top: 6, bottom: 6, left: 16, right: 16 }}
                  >
                    <Text style={[styles.secondaryButtonText, { color: colors.muted }]}>
                      ไว้คราวหลัง
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </Animated.View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // STEP 1: Prompt Modal Styles
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 28,
    borderWidth: 1,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.3,
    shadowRadius: 30,
    elevation: 18,
  },
  heroBanner: {
    width: '100%',
    paddingTop: 22,
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  heroOrbTopLeft: {
    position: 'absolute',
    top: -36,
    left: -28,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  heroOrbBottomRight: {
    position: 'absolute',
    bottom: -40,
    right: -24,
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: 'rgba(147, 197, 253, 0.14)',
  },
  closeButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  heroLogoWrap: {
    position: 'relative',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 11,
  },
  heroIconRing: {
    padding: 4,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.32,
    shadowRadius: 14,
    elevation: 8,
  },
  heroLogoImage: {
    width: 64,
    height: 64,
    borderRadius: 18,
  },
  heroUpdateBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#10B981',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    marginBottom: 8,
  },
  heroPillText: {
    color: '#EFF6FF',
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    marginBottom: 10,
  },
  versionPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  versionCurrentChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.32)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  versionCurrentText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '700',
  },
  versionTargetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  versionTargetChipText: {
    color: '#1D4ED8',
    fontSize: 12,
    fontWeight: '800',
  },
  cardBody: {
    paddingTop: 16,
    paddingBottom: 18,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  message: {
    fontSize: 12.5,
    lineHeight: 18.5,
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  changelogCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    marginBottom: 16,
  },
  changelogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  changelogHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  changelogTitle: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  changelogCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  changelogCountText: {
    fontSize: 11,
    fontWeight: '700',
  },
  changelogScroll: {
    maxHeight: 224,
  },
  changelogList: {
    gap: 10,
  },
  changelogItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  featureIconTile: {
    width: 28,
    height: 28,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  changelogItemContent: {
    flex: 1,
    gap: 3,
  },
  categoryTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  categoryTagText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  changelogText: {
    fontSize: 12.5,
    lineHeight: 18,
    fontWeight: '500',
  },
  versionFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 11,
    paddingTop: 9,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  versionLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  primaryButton: {
    width: '100%',
    borderRadius: 15,
    overflow: 'hidden',
    marginBottom: 8,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  buttonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13.5,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  secondaryButton: {
    width: '100%',
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  secondaryButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // STEP 2: Google Play Downloading Screen Styles
  downloadContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 28,
  },
  centerContainer: {
    position: 'absolute',
    top: '41%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 15,
    marginBottom: 15,
  },
  dot: {
    width: 17,
    height: 17,
    borderRadius: 8.5,
  },
  progressSection: {
    position: 'absolute',
    top: '60%',
    width: '100%',
    maxWidth: 320,
    alignSelf: 'center',
  },
  progressHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  downloadingText: {
    fontSize: 14,
    color: '#5F6368',
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  progressBarTrack: {
    width: '100%',
    height: 3.5,
    borderRadius: 2,
    backgroundColor: '#D7EFE1',
    overflow: 'hidden',
    marginBottom: 10,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#0F9D58',
    borderRadius: 2,
  },
  playProtectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playProtectText: {
    fontSize: 12.5,
    color: '#5F6368',
    fontWeight: '400',
  },
  footerBranding: {
    position: 'absolute',
    bottom: Platform.OS === 'android' ? 44 : 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googlePlayText: {
    fontSize: 22,
    fontWeight: '500',
    color: '#5F6368',
    letterSpacing: -0.3,
  },
});
