import { MaterialCommunityIcons } from '@expo/vector-icons';
import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { withAlpha } from '../screens/latest/constants';
import { useNews } from '../store/NewsContext';

export type AudioLangCode = 'th-TH' | 'en-US' | 'zh-CN';
export type VoiceGender = 'M' | 'F';

interface AudioNewsPlayerBarProps {
  isPlaying: boolean;
  textLength: number;
  speechRate?: number;
  selectedLang: AudioLangCode;
  voiceGender: VoiceGender;
  onSelectLang: (lang: AudioLangCode) => void;
  onToggleGender: () => void;
  onTogglePlay: () => void;
  onShare: () => void;
}

const LANG_ITEMS: Array<{ code: AudioLangCode; flag: string; label: string }> = [
  { code: 'th-TH', flag: '🇹🇭', label: 'ภาษาไทย' },
  { code: 'en-US', flag: '🇬🇧', label: 'English' },
  { code: 'zh-CN', flag: '🇨🇳', label: '中文' },
];

const WAVE_HEIGHTS = [6, 12, 18, 9, 15, 20, 11, 16, 8, 19, 13, 17, 10, 14, 7];

function formatDuration(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export const AudioNewsPlayerBar = memo(function AudioNewsPlayerBar({
  isPlaying,
  textLength,
  speechRate = 0.9,
  selectedLang,
  voiceGender,
  onSelectLang,
  onToggleGender,
  onTogglePlay,
  onShare,
}: AudioNewsPlayerBarProps) {
  const { colors, isDark, scale } = useNews();
  const [elapsedSec, setElapsedSec] = useState(0);
  const waveAnim = useRef(new Animated.Value(0)).current;

  // Estimate duration (~13 chars/sec at 1.0x)
  const estimatedTotalSec = useMemo(() => {
    const charsPerSec = 13 * speechRate;
    return Math.max(12, Math.round(textLength / Math.max(8, charsPerSec)));
  }, [textLength, speechRate]);

  // Reset elapsed timer when article or playback stops
  useEffect(() => {
    if (!isPlaying) {
      setElapsedSec(0);
      waveAnim.setValue(0);
      return;
    }

    const timer = setInterval(() => {
      setElapsedSec((prev) => (prev < estimatedTotalSec ? prev + 1 : estimatedTotalSec));
    }, 1000);

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnim, { toValue: 1, duration: 480, useNativeDriver: true }),
        Animated.timing(waveAnim, { toValue: 0, duration: 480, useNativeDriver: true }),
      ]),
    );
    loop.start();

    return () => {
      clearInterval(timer);
      loop.stop();
    };
  }, [isPlaying, estimatedTotalSec, waveAnim]);

  const progressRatio = estimatedTotalSec > 0 ? Math.min(1, elapsedSec / estimatedTotalSec) : 0;
  const activeBars = Math.round(progressRatio * WAVE_HEIGHTS.length);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isDark ? colors.surface : '#FFFFFF',
          borderColor: isDark ? withAlpha(colors.border, 0.8) : withAlpha(colors.border, 0.9),
          shadowColor: '#000',
        },
      ]}
    >
      {/* 1. Flag Language Selectors */}
      <View style={styles.flagsGroup}>
        {LANG_ITEMS.map((item) => {
          const isSelected = selectedLang === item.code;
          return (
            <Pressable
              key={item.code}
              hitSlop={4}
              onPress={() => onSelectLang(item.code)}
              accessibilityLabel={`อ่านออกเสียง ${item.label}`}
              style={[
                styles.flagBtn,
                {
                  borderColor: isSelected ? colors.primary : 'transparent',
                  backgroundColor: isSelected ? withAlpha(colors.primary, 0.14) : 'transparent',
                },
              ]}
            >
              <Text style={styles.flagEmoji}>{item.flag}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* 2. Voice Gender Toggle (M / F) */}
      <Pressable
        hitSlop={4}
        onPress={onToggleGender}
        accessibilityLabel={`เปลี่ยนเสียงอ่าน ${voiceGender === 'M' ? 'ผู้ชาย' : 'ผู้หญิง'}`}
        style={[
          styles.genderPill,
          {
            backgroundColor: colors.primary,
            borderColor: withAlpha(colors.primary, 0.4),
          },
        ]}
      >
        <View style={styles.genderIconCircle}>
          <MaterialCommunityIcons
            name={voiceGender === 'M' ? 'account-tie' : 'face-woman'}
            size={15}
            color="#0F172A"
          />
        </View>
        <Text style={[styles.genderText, { fontSize: 11.5 * scale }]}>{voiceGender}</Text>
      </Pressable>

      {/* 3. Play / Stop Button */}
      <Pressable
        hitSlop={6}
        onPress={onTogglePlay}
        accessibilityLabel={isPlaying ? 'หยุดฟังข่าว' : 'ฟังข่าวด้วยเสียง'}
        style={({ pressed }) => [
          styles.playBtn,
          {
            backgroundColor: colors.primary,
            opacity: pressed ? 0.82 : 1,
          },
        ]}
      >
        <MaterialCommunityIcons
          name={isPlaying ? 'pause' : 'play'}
          size={20}
          color="#FFFFFF"
          style={!isPlaying ? { marginLeft: 1.5 } : undefined}
        />
      </Pressable>

      {/* 4. Waveform + Elapsed / Total Duration */}
      <Pressable onPress={onTogglePlay} style={styles.waveCol}>
        <View style={styles.waveBarsRow}>
          {WAVE_HEIGHTS.map((h, idx) => {
            const isFilled = isPlaying ? idx <= activeBars || idx % 2 === 0 : false;
            return (
              <Animated.View
                key={`wave-${idx}`}
                style={[
                  styles.waveBar,
                  {
                    height: h,
                    backgroundColor: isFilled
                      ? colors.primary
                      : withAlpha(colors.primary, isDark ? 0.45 : 0.35),
                    transform: [
                      {
                        scaleY: isPlaying
                          ? waveAnim.interpolate({
                              inputRange: [0, 1],
                              outputRange: idx % 2 === 0 ? [0.65, 1.15] : [1.1, 0.65],
                            })
                          : 1,
                      },
                    ],
                  },
                ]}
              />
            );
          })}
        </View>
        <Text style={[styles.timeText, { color: colors.muted, fontSize: 9.5 * scale }]}>
          {formatDuration(elapsedSec)} / {formatDuration(estimatedTotalSec)}
        </Text>
      </Pressable>

      {/* 5. Share Button */}
      <Pressable
        hitSlop={6}
        onPress={onShare}
        accessibilityLabel="แชร์ข่าว"
        style={({ pressed }) => [
          styles.shareBtn,
          {
            backgroundColor: colors.surfaceVariant,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <MaterialCommunityIcons name="share-variant" size={16} color={colors.primary} />
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 14,
    gap: 6,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  flagsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  flagBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flagEmoji: {
    fontSize: 15,
  },
  genderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingRight: 7,
    paddingLeft: 2,
    paddingVertical: 2,
    gap: 4,
  },
  genderIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  waveCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  waveBarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 22,
    gap: 2,
  },
  waveBar: {
    width: 2,
    borderRadius: 1,
  },
  timeText: {
    fontWeight: '700',
    marginTop: 1,
    includeFontPadding: false,
  },
  shareBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
