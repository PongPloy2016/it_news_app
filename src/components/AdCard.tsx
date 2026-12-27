import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { getBannerAdUnitId, initializeMobileAds, isMobileAdsInitialized } from '../config/ads';
import { crashlyticsService } from '../services/crashlyticsService';
import { useNews } from '../store/NewsContext';

const DEFAULT_TALL_MAX_HEIGHT = 600;
const RETRY_DELAYS_MS = [15000, 30000, 60000];
const TALL_FALLBACK_SIZES: readonly BannerAdSize[] = [
  BannerAdSize.INLINE_ADAPTIVE_BANNER,
  BannerAdSize.MEDIUM_RECTANGLE,
  BannerAdSize.LARGE_BANNER,
  BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER,
];

interface AdCardProps {
  unitId?: string;
  size?: BannerAdSize | string;
  maxHeight?: number;
  width?: number;
  style?: StyleProp<ViewStyle>;
  title?: string;
}

export function AdCard({
  unitId,
  size,
  maxHeight = DEFAULT_TALL_MAX_HEIGHT,
  width,
  style,
  title = 'ผู้สนับสนุน / สปอนเซอร์',
}: AdCardProps) {
  const { colors, scale, remoteSettings } = useNews();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [isAdLoaded, setIsAdLoaded] = useState(false);
  const [loadedHeight, setLoadedHeight] = useState(0);
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [retryCycle, setRetryCycle] = useState(0);
  const [isWaitingRetry, setIsWaitingRetry] = useState(false);
  const [hasExhaustedRetries, setHasExhaustedRetries] = useState(false);
  const [isSdkReady, setIsSdkReady] = useState(isMobileAdsInitialized());
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isBannerEnabled = remoteSettings.ads_enabled && remoteSettings.banner_ads_enabled;
  const effectiveUnitId = getBannerAdUnitId(unitId || remoteSettings.admob_banner_id_android);
  const sizeLadder = useMemo<(BannerAdSize | string)[]>(
    () => (size ? [size] : [...TALL_FALLBACK_SIZES]),
    [size],
  );

  // Compute generous inline adaptive width & tall maxHeight (up to 600dp / 78% viewport)
  const maxSafeWidth = Math.max(280, Math.floor(windowWidth - 40));
  const effectiveWidth =
    width ?? Math.min(maxSafeWidth, Math.max(300, Math.floor(windowWidth - 52)));
  const effectiveMaxHeight = Math.max(
    250,
    Math.min(maxHeight, Math.floor(windowHeight * 0.78)),
  );

  useEffect(() => {
    let isMounted = true;
    if (isBannerEnabled) {
      if (!isMobileAdsInitialized()) {
        void initializeMobileAds().then(() => {
          if (isMounted) {
            setIsSdkReady(true);
          }
        });
      } else {
        setIsSdkReady(true);
      }
    }
    return () => {
      isMounted = false;
    };
  }, [isBannerEnabled]);

  // Reset ad state cleanly whenever remote ad config or requested size changes
  useEffect(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setIsAdLoaded(false);
    setLoadedHeight(0);
    setFallbackIndex(0);
    setRetryCycle(0);
    setIsWaitingRetry(false);
    setHasExhaustedRetries(false);

    return () => {
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [isBannerEnabled, effectiveUnitId, size]);

  if (!isBannerEnabled || !isSdkReady || hasExhaustedRetries || isWaitingRetry) {
    return null;
  }

  const activeSize = sizeLadder[Math.min(fallbackIndex, sizeLadder.length - 1)];
  const isInlineAdaptive = activeSize === BannerAdSize.INLINE_ADAPTIVE_BANNER;
  const isAdaptive =
    isInlineAdaptive ||
    activeSize === BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER ||
    activeSize === BannerAdSize.ANCHORED_ADAPTIVE_BANNER;

  return (
    <View
      style={
        isAdLoaded
          ? [
              styles.card,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              style,
            ]
          : styles.loadingWrapper
      }
    >
      {/* Top Header Badge (only shown once an ad creative actually loads) */}
      {isAdLoaded ? (
        <View style={styles.headerRow}>
          <View style={[styles.badge, { backgroundColor: colors.surfaceVariant }]}>
            <MaterialCommunityIcons name="bullhorn-outline" size={12 * scale} color={colors.muted} />
            <Text style={[styles.badgeText, { color: colors.muted, fontSize: 11 * scale }]}>
              {title}
            </Text>
          </View>
          <Text style={[styles.sponsoredLabel, { color: colors.muted, fontSize: 10 * scale }]}>
            โฆษณา
          </Text>
        </View>
      ) : null}

      {/* Ad Content (same tree slot before & after load to avoid remounting BannerAd) */}
      <View
        style={[
          styles.adWrap,
          isAdLoaded && loadedHeight > 0 ? { minHeight: loadedHeight } : null,
        ]}
      >
        <BannerAd
          key={`${effectiveUnitId}-${activeSize}-${retryCycle}`}
          unitId={effectiveUnitId}
          size={activeSize}
          width={isAdaptive ? effectiveWidth : undefined}
          maxHeight={isInlineAdaptive ? effectiveMaxHeight : undefined}
          onAdLoaded={(dimensions) => {
            if (retryTimerRef.current) {
              clearTimeout(retryTimerRef.current);
              retryTimerRef.current = null;
            }
            if (dimensions?.height) {
              setLoadedHeight(Math.round(dimensions.height));
            }
            setIsAdLoaded(true);
            setHasExhaustedRetries(false);
          }}
          onSizeChange={(dimensions) => {
            if (dimensions?.height) {
              setLoadedHeight(Math.round(dimensions.height));
            }
          }}
          onAdFailedToLoad={(error) => {
            const message = error?.message || String(error);
            console.warn(
              `[AdMob AdCard] Failed to load unit "${effectiveUnitId}" (${activeSize}, cycle ${retryCycle}):`,
              message,
            );
            crashlyticsService.log(
              `[AdMob AdCard] Failed unit=${effectiveUnitId} size=${activeSize} cycle=${retryCycle} err=${message}`,
            );
            setIsAdLoaded(false);
            setLoadedHeight(0);

            if (fallbackIndex + 1 < sizeLadder.length) {
              setFallbackIndex((prev) => prev + 1);
              return;
            }

            if (retryCycle < RETRY_DELAYS_MS.length) {
              const delay = RETRY_DELAYS_MS[retryCycle];
              setIsWaitingRetry(true);
              if (retryTimerRef.current) {
                clearTimeout(retryTimerRef.current);
              }
              retryTimerRef.current = setTimeout(() => {
                retryTimerRef.current = null;
                setRetryCycle((prev) => prev + 1);
                setFallbackIndex(0);
                setIsWaitingRetry(false);
              }, delay);
            } else {
              setHasExhaustedRetries(true);
            }
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 10,
    marginVertical: 12,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeText: {
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  sponsoredLabel: {
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  adWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
});
