import { AdEventType, AppOpenAd } from 'react-native-google-mobile-ads';
import { getAppOpenAdUnitId, initializeMobileAds, isMobileAdsInitialized } from '../config/ads';
import { getCurrentRemoteSettings } from './appSettingsService';
import { crashlyticsService } from './crashlyticsService';
import { isInterstitialActive, markExternalFullscreenAdShown } from './interstitialService';

// Google AdMob App Open Ads expire 4 hours after load
const APP_OPEN_EXPIRY_MS = 4 * 60 * 60 * 1000;
const RETRY_DELAYS_MS = [15000, 30000, 60000];
const DEFAULT_MIN_DELAY_SEC = 180;

let appOpenAd: AppOpenAd | null = null;
let activeUnitId: string | null = null;
let isLoaded = false;
let isLoading = false;
let isShowing = false;
let loadedTimestamp = 0;
let lastShownTimestamp = 0;
let retryAttempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let pendingOnComplete: (() => void) | null = null;

let unsubscribeLoaded: (() => void) | null = null;
let unsubscribeOpened: (() => void) | null = null;
let unsubscribeClosed: (() => void) | null = null;
let unsubscribeError: (() => void) | null = null;

function clearRetryTimer(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function cleanupListeners(): void {
  if (unsubscribeLoaded) {
    unsubscribeLoaded();
    unsubscribeLoaded = null;
  }
  if (unsubscribeOpened) {
    unsubscribeOpened();
    unsubscribeOpened = null;
  }
  if (unsubscribeClosed) {
    unsubscribeClosed();
    unsubscribeClosed = null;
  }
  if (unsubscribeError) {
    unsubscribeError();
    unsubscribeError = null;
  }
}

function flushPendingComplete(): void {
  if (pendingOnComplete) {
    const fn = pendingOnComplete;
    pendingOnComplete = null;
    try {
      fn();
    } catch {}
  }
}

function isAdFresh(): boolean {
  if (!isLoaded || loadedTimestamp <= 0) return false;
  return Date.now() - loadedTimestamp < APP_OPEN_EXPIRY_MS;
}

function isAppOpenEnabled(): boolean {
  const remote = getCurrentRemoteSettings();
  if (!remote.ads_enabled) return false;
  if (remote.app_open_ads_enabled === false) return false;
  return Boolean(getAppOpenAdUnitId(remote.admob_app_open_id_android));
}

function setupAdInstance(forceRecreate = false): void {
  const remote = getCurrentRemoteSettings();
  if (!remote.ads_enabled || remote.app_open_ads_enabled === false) {
    return;
  }

  const adUnitId = getAppOpenAdUnitId(remote.admob_app_open_id_android);
  if (!adUnitId) {
    return;
  }

  // Keep already-loaded (and fresh) or in-flight ad for the same unit ID
  if (
    !forceRecreate &&
    appOpenAd &&
    activeUnitId === adUnitId &&
    (isLoading || isAdFresh())
  ) {
    return;
  }

  clearRetryTimer();
  cleanupListeners();

  if (appOpenAd) {
    try {
      appOpenAd.destroy();
    } catch {}
    appOpenAd = null;
  }

  isLoaded = false;
  isLoading = false;
  loadedTimestamp = 0;
  activeUnitId = adUnitId;

  try {
    appOpenAd = AppOpenAd.createForAdRequest(adUnitId);

    unsubscribeLoaded = appOpenAd.addAdEventListener(AdEventType.LOADED, () => {
      isLoaded = true;
      isLoading = false;
      loadedTimestamp = Date.now();
      retryAttempt = 0;
      clearRetryTimer();
      if (__DEV__) {
        console.log('[AdMob AppOpen] Ad loaded and ready');
      }
    });

    unsubscribeOpened = appOpenAd.addAdEventListener(AdEventType.OPENED, () => {
      isShowing = true;
    });

    unsubscribeClosed = appOpenAd.addAdEventListener(AdEventType.CLOSED, () => {
      isLoaded = false;
      isLoading = false;
      isShowing = false;
      loadedTimestamp = 0;
      flushPendingComplete();

      // Preload next App Open Ad cleanly after dismissal
      setTimeout(() => {
        setupAdInstance(true);
        loadAppOpenAd();
      }, 600);
    });

    unsubscribeError = appOpenAd.addAdEventListener(AdEventType.ERROR, (error) => {
      isLoaded = false;
      isLoading = false;
      isShowing = false;
      loadedTimestamp = 0;
      const errorMsg = String(error?.message || error || '');
      console.warn(`[AdMob AppOpen] Failed to load unit "${adUnitId}":`, errorMsg);
      crashlyticsService.log(`[AdMob AppOpen] Failed unit=${adUnitId} err=${errorMsg}`);

      flushPendingComplete();

      const delayIdx = Math.min(retryAttempt, RETRY_DELAYS_MS.length - 1);
      const retryDelayMs = RETRY_DELAYS_MS[delayIdx];
      retryAttempt += 1;

      clearRetryTimer();
      retryTimer = setTimeout(() => {
        retryTimer = null;
        setupAdInstance(true);
        loadAppOpenAd();
      }, retryDelayMs);
    });
  } catch (err) {
    if (__DEV__) {
      console.warn('[AdMob AppOpen] createForAdRequest error:', err);
    }
  }
}

export function isAppOpenAdShowing(): boolean {
  return isShowing;
}

/**
 * Requests loading an App Open Ad if enabled, configured, and not already loaded/loading.
 */
export function loadAppOpenAd(): void {
  if (!isAppOpenEnabled()) return;
  if (isLoading || isAdFresh()) return;

  if (!isMobileAdsInitialized()) {
    void initializeMobileAds().then(() => {
      loadAppOpenAd();
    });
    return;
  }

  if (!appOpenAd || !isAdFresh()) {
    setupAdInstance(Boolean(appOpenAd && isLoaded && !isAdFresh()));
  }

  if (!appOpenAd) return;

  try {
    isLoading = true;
    appOpenAd.load();
  } catch (error) {
    isLoading = false;
    if (__DEV__) {
      console.warn('[AdMob AppOpen] Failed to call load():', error);
    }
  }
}

/**
 * Initializes App Open Ad service and preloads the first ad (no-op if no App Open Unit ID is set).
 */
export function initAppOpenAd(): void {
  if (!isAppOpenEnabled()) return;
  setupAdInstance(false);
  loadAppOpenAd();
}

/**
 * Shows a preloaded, non-expired App Open Ad when returning to the app (or opening from a notification).
 * Strictly respects cooldown, 4-hour freshness, and never stacks on top of an active Interstitial.
 * Invokes onComplete immediately if no ad is shown, or once the ad is dismissed.
 */
export async function showAppOpenAdIfReady(onComplete?: () => void): Promise<boolean> {
  const runComplete = () => {
    if (onComplete) {
      try {
        onComplete();
      } catch {}
    }
  };

  if (!isAppOpenEnabled() || isShowing || isInterstitialActive()) {
    runComplete();
    return false;
  }

  const remote = getCurrentRemoteSettings();
  const minDelaySec = Math.max(0, remote.app_open_min_delay_sec ?? DEFAULT_MIN_DELAY_SEC);
  const now = Date.now();
  const elapsedSec = lastShownTimestamp === 0 ? Infinity : (now - lastShownTimestamp) / 1000;

  if (elapsedSec < minDelaySec) {
    if (!isAdFresh() && !isLoading) {
      loadAppOpenAd();
    }
    runComplete();
    return false;
  }

  if (!appOpenAd || !isAdFresh()) {
    // Expired or not loaded yet: never block user, preload for next return
    setupAdInstance(Boolean(appOpenAd && isLoaded && !isAdFresh()));
    loadAppOpenAd();
    runComplete();
    return false;
  }

  isShowing = true;
  lastShownTimestamp = now;
  markExternalFullscreenAdShown();

  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  pendingOnComplete = () => {
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    isShowing = false;
    runComplete();
  };

  safetyTimer = setTimeout(() => {
    flushPendingComplete();
  }, 7000);

  try {
    await appOpenAd.show();
    return true;
  } catch (err) {
    if (__DEV__) {
      console.warn('[AdMob AppOpen] Failed to show ad:', err);
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
    pendingOnComplete = null;
    isShowing = false;
    runComplete();

    setupAdInstance(true);
    loadAppOpenAd();
    return false;
  }
}
