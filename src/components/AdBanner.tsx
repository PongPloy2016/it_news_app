import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';
import { getBannerAdUnitId, initializeMobileAds, isMobileAdsInitialized } from '../config/ads';
import { useNews } from '../store/NewsContext';
import { crashlyticsService } from '../services/crashlyticsService';

const RETRY_DELAYS_MS = [15000, 30000, 60000];
const COMPACT_BANNER_WIDTH = 320;
const ANCHORED_FALLBACK_SIZES: readonly BannerAdSize[] = [
  BannerAdSize.BANNER,
  BannerAdSize.ANCHORED_ADAPTIVE_BANNER,
];

interface AdBannerProps {
  unitId?: string;
  size?: BannerAdSize | string;
  maxHeight?: number;
  width?: number;
  style?: StyleProp<ViewStyle>;
}

export function AdBanner({
  unitId,
  size,
  maxHeight,
  width,
  style,
}: AdBannerProps) {
  const { remoteSettings } = useNews();
  const [isAdLoaded, setIsAdLoaded] = useState(false);
  const [fallbackIndex, setFallbackIndex] = useState(0);
  const [retryCycle, setRetryCycle] = useState(0);
  const [isWaitingRetry, setIsWaitingRetry] = useState(false);
  const [hasExhaustedRetries, setHasExhaustedRetries] = useState(false);
  const [isSdkReady, setIsSdkReady] = useState(isMobileAdsInitialized());
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // If ads are disabled globally or banner ads are off in Supabase
  const isBannerEnabled = remoteSettings.ads_enabled && remoteSettings.banner_ads_enabled;
  const effectiveUnitId = getBannerAdUnitId(unitId || remoteSettings.admob_banner_id_android);
  const sizeLadder = useMemo<(BannerAdSize | string)[]>(
    () => (size ? [size] : [...ANCHORED_FALLBACK_SIZES]),
    [size],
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

  useEffect(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    setIsAdLoaded(false);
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
  const isAdaptive =
    activeSize === BannerAdSize.ANCHORED_ADAPTIVE_BANNER ||
    activeSize === BannerAdSize.LARGE_ANCHORED_ADAPTIVE_BANNER ||
    activeSize === BannerAdSize.INLINE_ADAPTIVE_BANNER;
  const effectiveWidth = isAdaptive ? (width ?? COMPACT_BANNER_WIDTH) : width;

  return (
    <View
      style={[
        styles.container,
        isAdLoaded ? styles.containerLoaded : null,
        isAdLoaded ? style : null,
      ]}
    >
      <View style={[styles.adFrame, isAdLoaded ? styles.adFrameLoaded : null]}>
        <BannerAd
          key={`${effectiveUnitId}-${activeSize}-${retryCycle}`}
          unitId={effectiveUnitId}
          size={activeSize}
          width={effectiveWidth}
          maxHeight={maxHeight}
          onAdLoaded={() => {
            if (retryTimerRef.current) {
              clearTimeout(retryTimerRef.current);
              retryTimerRef.current = null;
            }
            setIsAdLoaded(true);
            setHasExhaustedRetries(false);
          }}
          onAdFailedToLoad={(error) => {
            const message = error?.message || String(error);
            console.warn(
              `[AdMob Banner] Failed to load unit "${effectiveUnitId}" (${activeSize}, cycle ${retryCycle}):`,
              message,
            );
            crashlyticsService.log(
              `[AdMob Banner] Failed unit=${effectiveUnitId} size=${activeSize} cycle=${retryCycle} err=${message}`,
            );
            setIsAdLoaded(false);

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
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  containerLoaded: {
    paddingVertical: 5,
  },
  adFrame: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  adFrameLoaded: {
    borderRadius: 10,
    overflow: 'hidden',
  },
});
