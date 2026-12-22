import { LinearGradient } from 'expo-linear-gradient';
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { withAlpha } from '../screens/latest/constants';
import { useNews } from '../store/NewsContext';

interface ThemeAmbientBackgroundProps {
  /** Optional category/accent override for top-right orb */
  accentColor?: string;
}

export const ThemeAmbientBackground = memo(function ThemeAmbientBackground({
  accentColor,
}: ThemeAmbientBackgroundProps) {
  const { colors, isDark } = useNews();
  const primaryGlow = accentColor || colors.primary;

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={[colors.background, colors.surface, colors.background]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Top-right primary/category ambient glow */}
      <LinearGradient
        colors={[
          withAlpha(primaryGlow, isDark ? 0.22 : 0.13),
          withAlpha(primaryGlow, isDark ? 0.06 : 0.03),
          'transparent',
        ]}
        start={{ x: 0.85, y: 0 }}
        end={{ x: 0.2, y: 0.8 }}
        style={styles.orbTopRight}
      />

      {/* Top-left theme accent secondary glow */}
      <LinearGradient
        colors={[
          withAlpha(colors.accent, isDark ? 0.16 : 0.09),
          withAlpha(colors.primary, isDark ? 0.05 : 0.02),
          'transparent',
        ]}
        start={{ x: 0.1, y: 0.1 }}
        end={{ x: 0.9, y: 0.9 }}
        style={styles.orbTopLeft}
      />

      {/* Mid-lower theme primary depth glow */}
      <LinearGradient
        colors={[
          withAlpha(colors.primary, isDark ? 0.11 : 0.06),
          'transparent',
        ]}
        start={{ x: 0.5, y: 0.5 }}
        end={{ x: 0.5, y: 0 }}
        style={styles.orbBottom}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  orbTopRight: {
    position: 'absolute',
    top: -60,
    right: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  orbTopLeft: {
    position: 'absolute',
    top: 90,
    left: -100,
    width: 260,
    height: 260,
    borderRadius: 130,
  },
  orbBottom: {
    position: 'absolute',
    bottom: 40,
    right: -60,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
});
