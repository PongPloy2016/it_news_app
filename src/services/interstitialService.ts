import { InterstitialAd, AdEventType } from 'react-native-google-mobile-ads';
import { getInterstitialAdUnitId, initializeMobileAds, isMobileAdsInitialized } from '../config/ads';
import { getCurrentRemoteSettings } from './appSettingsService';
import { crashlyticsService } from './crashlyticsService';

const RETRY_DELAYS_MS = [15000, 30000, 60000];

let interstitialAd: InterstitialAd | null = null;
let activeUnitId: string | null = null;
let isLoaded = false;
let isLoading = false;
let retryAttempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeLoaded: (() => void) | null = null;
let unsubscribeOpened: (() => void) | null = null;
let unsubscribeClosed: (() => void) | null = null;
let unsubscribeError: (() => void) | null = null;
let pendingNavigate: (() => void) | null = null;
let clicksSinceLastAd = 0;
let lastAdShownTimestamp = 0;
let isTransitioning = false;

export interface InterstitialLoadingState {
  visible: boolean;
  message: string;
}

type LoadingListener = (state: InterstitialLoadingState) => void;
const loadingListeners = new Set<LoadingListener>();
let currentLoadingState: InterstitialLoadingState = { visible: false, message: '' };

function setLoadingState(visible: boolean, message = ''): void {
  currentLoadingState = { visible, message };
  loadingListeners.forEach((listener) => listener(currentLoadingState));
}

export function subscribeInterstitialLoading(listener: LoadingListener): () => void {
  loadingListeners.add(listener);
  listener(currentLoadingState);
  return () => {
    loadingListeners.delete(listener);
  };
}

function clearRetryTimer(): void {
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function setupAdInstance(forceRecreate = false): void {
  const remote = getCurrentRemoteSettings();
  if (!remote.ads_enabled || !remote.interstitial_ads_enabled) {
    return;
  }

  const adUnitId = getInterstitialAdUnitId(remote.admob_interstitial_id_android);

  // Preserve an already-loaded or in-flight ad for the same unit ID so remoteSettings re-renders don't cancel preloads
  if (!forceRecreate && interstitialAd && activeUnitId === adUnitId && (isLoaded || isLoading)) {
    return;
  }

  clearRetryTimer();

  // Clean up any existing listeners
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

  // Destroy previous ad instance if any
  if (interstitialAd) {
    try {
      interstitialAd.destroy();
    } catch (_) {}
    interstitialAd = null;
  }

  isLoaded = false;
  isLoading = false;
  activeUnitId = adUnitId;

  try {
    interstitialAd = InterstitialAd.createForAdRequest(adUnitId);

    unsubscribeLoaded = interstitialAd.addAdEventListener(AdEventType.LOADED, () => {
      isLoaded = true;
      isLoading = false;
      retryAttempt = 0;
      clearRetryTimer();
      if (__DEV__) {
        console.log('[AdMob Interstitial] Ad loaded and ready to display');
      }
    });

    unsubscribeOpened = interstitialAd.addAdEventListener(AdEventType.OPENED, () => {
      // Ad is now visible fullscreen; hide pre-ad loading overlay
      setLoadingState(false);
    });

    unsubscribeClosed = interstitialAd.addAdEventListener(AdEventType.CLOSED, () => {
      isLoaded = false;
      isLoading = false;
      if (__DEV__) {
        console.log('[AdMob Interstitial] Ad closed by user');
      }

      // Trigger pending navigation callback immediately
      if (pendingNavigate) {
        const fn = pendingNavigate;
        pendingNavigate = null;
        fn();
      } else {
        setLoadingState(false);
        isTransitioning = false;
      }

      // Preload next interstitial ad instance
      setTimeout(() => {
        setupAdInstance(true);
        loadInterstitialAd();
      }, 500);
    });

    unsubscribeError = interstitialAd.addAdEventListener(AdEventType.ERROR, (error) => {
      isLoaded = false;
      isLoading = false;
      const errorMsg = String(error?.message || error || '');
      console.warn(`[AdMob Interstitial] Failed to load unit "${adUnitId}":`, errorMsg);
      crashlyticsService.log(`[AdMob Interstitial] Failed unit=${adUnitId} err=${errorMsg}`);

      // If user was waiting on navigation, proceed immediately
      if (pendingNavigate) {
        const fn = pendingNavigate;
        pendingNavigate = null;
        fn();
      } else {
        setLoadingState(false);
        isTransitioning = false;
      }

      // Exponential backoff retry (15s -> 30s -> 60s)
      const delayIdx = Math.min(retryAttempt, RETRY_DELAYS_MS.length - 1);
      const retryDelayMs = RETRY_DELAYS_MS[delayIdx];
      retryAttempt += 1;

      clearRetryTimer();
      retryTimer = setTimeout(() => {
        retryTimer = null;
        setupAdInstance(true);
        loadInterstitialAd();
      }, retryDelayMs);
    });
  } catch (err) {
    if (__DEV__) {
      console.warn('[AdMob Interstitial] createForAdRequest error:', err);
    }
  }
}

/**
 * Request loading the interstitial ad if not already loaded or loading.
 */
export function loadInterstitialAd(): void {
  const remote = getCurrentRemoteSettings();
  if (!remote.ads_enabled || !remote.interstitial_ads_enabled) return;
  if (isLoaded || isLoading) return;

  if (!isMobileAdsInitialized()) {
    void initializeMobileAds().then(() => {
      loadInterstitialAd();
    });
    return;
  }

  if (!interstitialAd) {
    setupAdInstance(false);
  }

  try {
    isLoading = true;
    interstitialAd?.load();
  } catch (error) {
    isLoading = false;
    if (__DEV__) {
      console.warn('[AdMob Interstitial] Failed to call load():', error);
    }
  }
}

/**
 * Returns true while an interstitial transition/fullscreen display is active.
 */
export function isInterstitialActive(): boolean {
  return isTransitioning;
}

/**
 * Records that another fullscreen ad (e.g. App Open Ad) just displayed so an
 * interstitial will respect the cooldown and never stack back-to-back.
 */
export function markExternalFullscreenAdShown(): void {
  lastAdShownTimestamp = Date.now();
  clicksSinceLastAd = 0;
}

/**
 * Initializes the interstitial ad system and preloads the first ad.
 */
export function initInterstitialAd(): void {
  const remote = getCurrentRemoteSettings();
  if (!remote.ads_enabled || !remote.interstitial_ads_enabled) return;
  setupAdInstance(false);
  loadInterstitialAd();
}

/**
 * Shows a loading indicator immediately on tap, displays the interstitial ad if ready,
 * and invokes the navigation callback once the ad closes (or immediately if no ad is shown).
 *
 * @param onNavigate The navigation function to execute when ad closes or if ad is unavailable
 */
export async function showInterstitialAndNavigate(onNavigate: () => void): Promise<void> {
  if (isTransitioning) return;
  isTransitioning = true;

  const navigateImmediately = () => {
    try {
      onNavigate();
    } finally {
      setLoadingState(false);
      setTimeout(() => {
        isTransitioning = false;
      }, 200);
    }
  };

  const remote = getCurrentRemoteSettings();

  // If ads are disabled globally or interstitial ads are off in Supabase
  if (!remote.ads_enabled || !remote.interstitial_ads_enabled) {
    navigateImmediately();
    return;
  }

  clicksSinceLastAd += 1;
  const intervalClicks = Math.max(1, remote.interstitial_interval_clicks || 4);
  const minDelaySec = Math.max(0, remote.interstitial_min_delay_sec ?? 60);
  const now = Date.now();
  const timeSinceLastAd = lastAdShownTimestamp === 0 ? Infinity : (now - lastAdShownTimestamp) / 1000;

  // Ensure an interstitial is preloaded ahead of time
  if (!isLoaded && !isLoading) {
    loadInterstitialAd();
  }

  // Only trigger once click threshold AND minimum cooldown have been reached
  if (clicksSinceLastAd < intervalClicks || timeSinceLastAd < minDelaySec) {
    navigateImmediately();
    return;
  }

  if (isLoaded && interstitialAd) {
    clicksSinceLastAd = 0;
    lastAdShownTimestamp = now;
    setLoadingState(true, 'กำลังเตรียมโฆษณา...');
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;

    pendingNavigate = () => {
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      navigateImmediately();
    };

    // Safety timeout: If the ad freezes or CLOSED does not fire within 7 seconds, force navigate
    safetyTimer = setTimeout(() => {
      if (pendingNavigate) {
        if (__DEV__) {
          console.warn('[AdMob Interstitial] Safety timeout reached, proceeding with navigation');
        }
        const fn = pendingNavigate;
        pendingNavigate = null;
        fn();
      }
    }, 7000);

    try {
      await interstitialAd.show();
    } catch (showError) {
      if (__DEV__) {
        console.warn('[AdMob Interstitial] Failed to show ad:', showError);
      }
      if (safetyTimer) {
        clearTimeout(safetyTimer);
        safetyTimer = null;
      }
      pendingNavigate = null;
      navigateImmediately();

      // Reset and reload
      setupAdInstance(true);
      loadInterstitialAd();
    }
  } else {
    // Ad not loaded yet — keep clicksSinceLastAd queued so the very next tap shows once ready
    navigateImmediately();
    loadInterstitialAd();
  }
}
