import { NavigationContainer, DarkTheme, DefaultTheme, useNavigationContainerRef } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NewsProvider, useNews } from './src/store/NewsContext';
import { RootNavigator } from './src/navigation/RootNavigator';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { initializeMobileAds } from './src/config/ads';
import { initInterstitialAd } from './src/services/interstitialService';
import { initAppOpenAd, showAppOpenAdIfReady } from './src/services/appOpenAdService';
import { crashlyticsService } from './src/services/crashlyticsService';
import {
  DEFAULT_FCM_TOPIC,
  notificationService,
  ParsedNotificationPayload,
} from './src/services/notificationService';
import { oneSignalService } from './src/services/oneSignalService';
import { analyticsService } from './src/services/analyticsService';
import { inAppUpdateService, CheckUpdateStatus } from './src/services/inAppUpdateService';
import { ForceUpdateModal } from './src/components/ForceUpdateModal';
import { InAppNotificationBanner } from './src/components/InAppNotificationBanner';
import { WelcomeNotificationModal } from './src/components/WelcomeNotificationModal';
import { FEED_GROUPS } from './src/config/categories';
import { NewsArticle } from './src/types';

function resolveThaiScreenInfo(route?: { name: string; params?: any }): {
  screenName: string;
  screenClass: string;
  pageTitle: string;
  extraParams?: Record<string, any>;
} {
  if (!route) {
    return {
      screenName: 'หน้าแรก - รวมทุกหมวด',
      screenClass: 'LatestScreen',
      pageTitle: 'หน้าแรก - รวมทุกหมวด',
    };
  }

  switch (route.name) {
    case 'Latest':
    case 'DrawerHome':
      return {
        screenName: 'หน้าแรก - รวมทุกหมวด',
        screenClass: 'LatestScreen',
        pageTitle: 'หน้าแรก - รวมทุกหมวด',
      };
    case 'CategoryDetail': {
      const groupKey = route.params?.groupKey;
      const group = FEED_GROUPS.find((g) => g.key === groupKey);
      const label = group?.label || 'หมวดหมู่ข่าว';
      return {
        screenName: `หมวดหมู่ - ${label}`,
        screenClass: 'CategoryDetailScreen',
        pageTitle: `หมวดหมู่ - ${label}`,
        extraParams: { category: label, category_id: groupKey },
      };
    }
    case 'Article': {
      const art = route.params?.article;
      return {
        screenName: 'อ่านข่าว',
        screenClass: 'ArticleDetailScreen',
        pageTitle: art?.title ? `อ่านข่าว: ${art.title.slice(0, 60)}` : 'อ่านข่าว',
      };
    }
    case 'VideoPlayer': {
      const videos = route.params?.videos;
      const idx = route.params?.initialIndex ?? 0;
      const current = Array.isArray(videos) ? videos[idx] : undefined;
      return {
        screenName: 'วิดีโอข่าว',
        screenClass: 'VideoPlayerScreen',
        pageTitle: current?.article?.title
          ? `วิดีโอข่าว: ${current.article.title.slice(0, 60)}`
          : 'วิดีโอข่าว',
      };
    }
    case 'Categories':
      return {
        screenName: 'หมวดหมู่ข่าวสารทั้งหมด',
        screenClass: 'CategoriesScreen',
        pageTitle: 'หมวดหมู่ข่าวสารทั้งหมด',
      };
    case 'Bookmarks':
      return {
        screenName: 'ข่าวที่บันทึกไว้',
        screenClass: 'BookmarksScreen',
        pageTitle: 'ข่าวที่บันทึกไว้',
      };
    case 'Search':
      return {
        screenName: 'ค้นหาข่าวสาร',
        screenClass: 'SearchScreen',
        pageTitle: 'ค้นหาข่าวสาร',
      };
    case 'Settings':
      return {
        screenName: 'ตั้งค่าระบบ',
        screenClass: 'SettingsScreen',
        pageTitle: 'ตั้งค่าระบบ',
      };
    case 'WebView':
      return {
        screenName: 'เว็บต้นฉบับข่าว',
        screenClass: 'WebViewScreen',
        pageTitle: route.params?.title ? `เว็บต้นฉบับ: ${route.params.title.slice(0, 50)}` : 'เว็บต้นฉบับข่าว',
      };
    default:
      return {
        screenName: route.name,
        screenClass: route.name,
        pageTitle: route.name,
      };
  }
}

function normalizeArticleUrl(url?: string): string {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

function AppShell() {
  const { colors, isDark, remoteSettings, articles, settings, isHydrated } = useNews();
  const navigationRef = useNavigationContainerRef<any>();
  const routeKeyRef = useRef<string | undefined>(undefined);
  const articlesRef = useRef<NewsArticle[]>(articles);
  const pushEnabledRef = useRef<boolean>(settings.pushNotificationsEnabled !== false);
  const pendingNotificationRef = useRef<ParsedNotificationPayload | null>(null);
  const [updateStatus, setUpdateStatus] = useState<CheckUpdateStatus | null>(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [foregroundBanner, setForegroundBanner] = useState<ParsedNotificationPayload | null>(null);

  useEffect(() => {
    articlesRef.current = articles;
  }, [articles]);

  useEffect(() => {
    pushEnabledRef.current = settings.pushNotificationsEnabled !== false;
  }, [settings.pushNotificationsEnabled]);

  const openNotificationTarget = useCallback(
    (payload: ParsedNotificationPayload) => {
      if (!navigationRef.isReady()) {
        pendingNotificationRef.current = payload;
        return;
      }

      const navigateToPayload = () => {
        const normalizedTargetUrl = normalizeArticleUrl(payload.url);
        const matched = articlesRef.current.find(
          (item) =>
            (payload.articleId && item.id === payload.articleId) ||
            (normalizedTargetUrl && normalizeArticleUrl(item.link) === normalizedTargetUrl)
        );

        if (matched) {
          navigationRef.navigate('Article', {
            articleId: matched.id,
            article: matched,
            articles: articlesRef.current,
            categoryKey: payload.categoryKey,
          });
          return;
        }

        if (payload.url && /^https?:\/\//i.test(payload.url)) {
          const syntheticArticle: NewsArticle = {
            id: payload.articleId || payload.url,
            title: payload.title,
            link: payload.url,
            description: payload.body,
            imageUrl: payload.imageUrl,
            videoUrl: payload.videoUrl,
            author: payload.author,
            readingTime: 2,
          };
          navigationRef.navigate('Article', {
            articleId: syntheticArticle.id,
            article: syntheticArticle,
            categoryKey: payload.categoryKey,
            categoryLabel: payload.author,
          });
          return;
        }

        if (payload.categoryKey) {
          navigationRef.navigate('CategoryDetail', {
            groupKey: payload.categoryKey,
          });
        }
      };

      void showAppOpenAdIfReady(navigateToPayload);
    },
    [navigationRef]
  );

  useEffect(() => {
    let isMounted = true;

    // Google Play In-App Update / Force Update Check (Jake Lee Architecture)
    const checkAppUpdate = async () => {
      try {
        const status = await inAppUpdateService.evaluateUpdateStatus(remoteSettings);
        if (!isMounted) return;

        if (status.isUpdateAvailable) {
          // If Google Play native In-App Update (Immediate) is available and allowed, launch Google's official immediate flow
          if (
            status.source === 'google_play' &&
            status.playUpdateInfo?.isImmediateAllowed &&
            status.isForceUpdate
          ) {
            try {
              const result = await inAppUpdateService.startImmediateUpdate();
              if (result.status === 'cancelled') {
                // If user cancels mandatory update, display blocking modal
                setUpdateStatus(status);
                setShowUpdateModal(true);
              }
            } catch (flowErr) {
              console.warn('[App] Google Play In-App Update flow error, showing modal fallback:', flowErr);
              setUpdateStatus(status);
              setShowUpdateModal(true);
            }
          } else {
            // Show custom in-app update prompt (covers remote config force update or flexible update)
            setUpdateStatus(status);
            setShowUpdateModal(true);
          }
        }
      } catch (err) {
        console.warn('[App] Failed to check for app update:', err);
      }
    };

    void checkAppUpdate();

    return () => {
      isMounted = false;
    };
  }, [remoteSettings]);

  useEffect(() => {
    crashlyticsService.log('App initialized');
    void analyticsService.logAppOpen();

    // Initialize OneSignal SDK with Push Subscription Verification Dialog
    oneSignalService.initialize();

    // Set up FCM foreground & background listeners
    const unsubscribeNotifications = notificationService.setupListeners({
      onForegroundMessage: (remoteMessage) => {
        if (!pushEnabledRef.current) return;
        const payload = notificationService.extractNotificationPayload(remoteMessage);
        void notificationService.showForegroundNotification(remoteMessage).then((shown) => {
          if (!shown) {
            setForegroundBanner(payload);
          }
        });
      },
      onNotificationOpened: (remoteMessage) => {
        const payload = notificationService.extractNotificationPayload(remoteMessage);
        openNotificationTarget(payload);
      },
      onLocalNotificationOpened: (payload) => {
        openNotificationTarget(payload);
      },
    });

    return () => {
      unsubscribeNotifications();
    };
  }, [openNotificationTarget]);

  // Initialize AdMob SDK, Interstitial, and App Open Ads whenever remote ad config updates
  useEffect(() => {
    if (!remoteSettings.ads_enabled) return;
    void initializeMobileAds().then(() => {
      if (remoteSettings.interstitial_ads_enabled) {
        initInterstitialAd();
      }
      if (remoteSettings.app_open_ads_enabled !== false) {
        initAppOpenAd();
      }
    });
  }, [
    remoteSettings.ads_enabled,
    remoteSettings.interstitial_ads_enabled,
    remoteSettings.app_open_ads_enabled,
    remoteSettings.admob_interstitial_id_android,
    remoteSettings.admob_app_open_id_android,
  ]);

  // Show App Open Ad cleanly when user returns to the app from background (>= 5s away)
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const backgroundedAtRef = useRef<number>(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background') {
        backgroundedAtRef.current = Date.now();
        return;
      }

      if (prevState === 'background' && nextState === 'active') {
        const awayMs = backgroundedAtRef.current > 0 ? Date.now() - backgroundedAtRef.current : 0;
        if (awayMs >= 5000 && !showUpdateModal) {
          void showAppOpenAdIfReady();
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [showUpdateModal]);

  useEffect(() => {
    if (!isHydrated) return;

    const enabled = settings.pushNotificationsEnabled !== false;
    const syncFcm = async () => {
      if (enabled) {
        await notificationService.requestPermission();
      }
      oneSignalService.setPushSubscriptionEnabled(enabled);
      await notificationService.syncTopicSubscription(enabled, DEFAULT_FCM_TOPIC);
    };

    void syncFcm();

    const unsubscribeTokenRefresh = notificationService.onTokenRefresh(() => {
      if (enabled) {
        void notificationService.subscribeToTopic(DEFAULT_FCM_TOPIC);
      }
    });

    return () => {
      unsubscribeTokenRefresh();
    };
  }, [isHydrated, settings.pushNotificationsEnabled]);
  const navigationTheme = {
    ...(isDark ? DarkTheme : DefaultTheme),
    colors: {
      ...(isDark ? DarkTheme.colors : DefaultTheme.colors),
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
      notification: colors.accent,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <NavigationContainer
        ref={navigationRef}
        theme={navigationTheme}
        onReady={() => {
          const currentRoute = navigationRef.getCurrentRoute();
          routeKeyRef.current = currentRoute?.key;
          if (currentRoute) {
            const info = resolveThaiScreenInfo(currentRoute);
            void analyticsService.logScreenView(info.screenName, info.screenClass, {
              page_title: info.pageTitle,
              ...info.extraParams,
            });
          }
          if (pendingNotificationRef.current) {
            const pending = pendingNotificationRef.current;
            pendingNotificationRef.current = null;
            openNotificationTarget(pending);
          }
        }}
        onStateChange={() => {
          const previousRouteKey = routeKeyRef.current;
          const currentRoute = navigationRef.getCurrentRoute();
          const currentRouteKey = currentRoute?.key;

          if (currentRoute && previousRouteKey !== currentRouteKey) {
            routeKeyRef.current = currentRouteKey;
            const info = resolveThaiScreenInfo(currentRoute);
            void analyticsService.logScreenView(info.screenName, info.screenClass, {
              page_title: info.pageTitle,
              ...info.extraParams,
            });
          }
        }}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <RootNavigator />
      </NavigationContainer>
      <ForceUpdateModal
        visible={showUpdateModal}
        updateStatus={updateStatus}
        onDismiss={() => setShowUpdateModal(false)}
      />
      {!showUpdateModal && <WelcomeNotificationModal />}
      <InAppNotificationBanner
        notification={foregroundBanner}
        onPress={openNotificationTarget}
        onDismiss={() => setForegroundBanner(null)}
      />
    </GestureHandlerRootView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <NewsProvider>
        <AppShell />
      </NewsProvider>
    </SafeAreaProvider>
  );
}
