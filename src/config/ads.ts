import mobileAds, { TestIds } from 'react-native-google-mobile-ads';

export const ADMOB_APP_ID = 'ca-app-pub-4252101594093237~5088377311';
export const PRODUCTION_BANNER_AD_UNIT_ID = 'ca-app-pub-4252101594093237/5342640132';
export const PRODUCTION_INTERSTITIAL_AD_UNIT_ID = 'ca-app-pub-4252101594093237/7473979454';
// Populate with your AdMob App Open Ad Unit ID once created in AdMob Console, or configure via Supabase app_settings
export const PRODUCTION_APP_OPEN_AD_UNIT_ID: string | null = null;

/**
 * Flag to force Test Ads across the entire app.
 * Set to true: Always serves Google official Test Ads (TestIds.BANNER, TestIds.INTERSTITIAL, TestIds.APP_OPEN)
 * Set to false: Uses real production Ad Unit IDs.
 */
export const USE_TEST_ADS = false;

// Google official sample/test ad units (Safe for development and store testing)
export const TEST_BANNER_AD_UNIT_ID = TestIds.BANNER;
export const TEST_INTERSTITIAL_AD_UNIT_ID = TestIds.INTERSTITIAL;
export const TEST_APP_OPEN_AD_UNIT_ID = TestIds.APP_OPEN;

export const BANNER_AD_UNIT_ID = USE_TEST_ADS ? TEST_BANNER_AD_UNIT_ID : PRODUCTION_BANNER_AD_UNIT_ID;
export const INTERSTITIAL_AD_UNIT_ID = USE_TEST_ADS ? TEST_INTERSTITIAL_AD_UNIT_ID : PRODUCTION_INTERSTITIAL_AD_UNIT_ID;

/**
 * Returns the effective Banner Ad Unit ID. If USE_TEST_ADS is true, forces Google Test Banner.
 * Also safely validates publisher ID matches App ID to prevent HTTP 403 errors.
 */
export function getBannerAdUnitId(remoteId?: string | null): string {
  if (USE_TEST_ADS) {
    return TEST_BANNER_AD_UNIT_ID;
  }
  const candidateId = remoteId || PRODUCTION_BANNER_AD_UNIT_ID;
  const appPublisher = ADMOB_APP_ID.split('~')[0];
  if (candidateId && !candidateId.startsWith(appPublisher)) {
    if (__DEV__) {
      console.warn(
        `[AdMob] Banner ID (${candidateId}) publisher does not match App ID (${appPublisher}). Falling back to Production ID.`
      );
    }
    return PRODUCTION_BANNER_AD_UNIT_ID;
  }
  return candidateId || TEST_BANNER_AD_UNIT_ID;
}

/**
 * Returns the effective Interstitial Ad Unit ID. If USE_TEST_ADS is true, forces Google Test Interstitial.
 * Also safely falls back to Test ID if the configured ID belongs to a different publisher to prevent HTTP 403.
 */
export function getInterstitialAdUnitId(remoteId?: string | null): string {
  if (USE_TEST_ADS) {
    return TEST_INTERSTITIAL_AD_UNIT_ID;
  }
  const candidateId = remoteId || PRODUCTION_INTERSTITIAL_AD_UNIT_ID;
  const appPublisher = ADMOB_APP_ID.split('~')[0];
  if (candidateId && !candidateId.startsWith(appPublisher)) {
    if (__DEV__) {
      console.warn(
        `[AdMob] Interstitial ID (${candidateId}) publisher does not match App ID (${appPublisher}). Falling back to Test ID to prevent HTTP 403.`
      );
    }
    return TEST_INTERSTITIAL_AD_UNIT_ID;
  }
  return candidateId || TEST_INTERSTITIAL_AD_UNIT_ID;
}

/**
 * Returns the effective App Open Ad Unit ID, or null if not yet configured.
 * Guards against publisher mismatch and accidentally reusing Banner/Interstitial unit IDs.
 */
export function getAppOpenAdUnitId(remoteId?: string | null): string | null {
  if (USE_TEST_ADS) {
    return TEST_APP_OPEN_AD_UNIT_ID;
  }
  const candidateId = (remoteId || PRODUCTION_APP_OPEN_AD_UNIT_ID || '').trim();
  if (!candidateId) {
    return null;
  }
  const appPublisher = ADMOB_APP_ID.split('~')[0];
  if (!candidateId.startsWith(`${appPublisher}/`)) {
    if (__DEV__) {
      console.warn(
        `[AdMob] App Open ID (${candidateId}) does not match App publisher (${appPublisher}). Disabling App Open Ad.`
      );
    }
    return null;
  }
  if (
    candidateId === PRODUCTION_BANNER_AD_UNIT_ID ||
    candidateId === PRODUCTION_INTERSTITIAL_AD_UNIT_ID
  ) {
    console.warn('[AdMob] App Open ID cannot reuse Banner or Interstitial Ad Unit ID.');
    return null;
  }
  return candidateId;
}

let isAdsInitialized = false;
let adsInitPromise: Promise<void> | null = null;

export function isMobileAdsInitialized(): boolean {
  return isAdsInitialized;
}

/**
 * Initializes the Google Mobile Ads SDK. Safe to call multiple times concurrently.
 */
export async function initializeMobileAds(): Promise<void> {
  if (isAdsInitialized) return;
  if (adsInitPromise) return adsInitPromise;

  adsInitPromise = (async () => {
    try {
      try {
        await mobileAds().setRequestConfiguration({
          testDeviceIdentifiers: ['70229655BD49A6A1C7FD896931E8B71C', 'EMULATOR'],
        });
      } catch (configError) {
        console.warn('[AdMob] Request configuration warning:', configError);
      }
      const adapterStatuses = await mobileAds().initialize();
      isAdsInitialized = true;
      if (__DEV__) {
        console.log('[AdMob] Initialized successfully:', adapterStatuses);
      }
    } catch (error) {
      console.warn('[AdMob] Initialization failed:', error);
    } finally {
      adsInitPromise = null;
    }
  })();

  return adsInitPromise;
}
