import { Platform, PermissionsAndroid, Alert, NativeModules, DeviceEventEmitter } from 'react-native';
import { getMessaging } from '@react-native-firebase/messaging';
import type { RemoteMessage } from '@react-native-firebase/messaging';

const { LocalNotificationModule } = NativeModules;

/**
 * Default FCM topic used for cronjob / scheduled broadcast push notifications.
 * Must match `'fcm_topic'` on the server (`home/push_config.local.php`).
 */
export const DEFAULT_FCM_TOPIC = 'all';

/**
 * Android notification channel ID created natively in MainApplication.kt
 * and referenced in AndroidManifest.xml.
 */
export const ANDROID_NOTIFICATION_CHANNEL_ID = 'news_alerts';

export interface ParsedNotificationPayload {
  title: string;
  body: string;
  url?: string;
  detailUrl?: string;
  articleId?: string;
  imageUrl?: string;
  videoUrl?: string;
  author?: string;
  categoryKey?: string;
}

function pickString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

/**
 * Service to manage Firebase Cloud Messaging (FCM) push notifications.
 */
export const notificationService = {
  /**
   * Check current OS notification permission status without prompting.
   */
  async hasPermission(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        if (Platform.Version >= 33) {
          return await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
        }
        return true;
      }
      const authStatus = await getMessaging().hasPermission();
      return authStatus === 1 || authStatus === 2;
    } catch (error) {
      console.warn('[NotificationService] Check permission failed:', error);
      return false;
    }
  },

  /**
   * Request permission to receive push notifications.
   * Handles Android 13+ (POST_NOTIFICATIONS) and iOS authorization.
   */
  async requestPermission(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        if (Platform.Version >= 33) {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
          );
          return granted === PermissionsAndroid.RESULTS.GRANTED;
        }
        return true;
      } else {
        const authStatus = await getMessaging().requestPermission();
        const enabled =
          authStatus === 1 || // AuthorizationStatus.AUTHORIZED
          authStatus === 2; // AuthorizationStatus.PROVISIONAL
        return enabled;
      }
    } catch (error) {
      console.warn('[NotificationService] Request permission failed:', error);
      return false;
    }
  },

  /**
   * Retrieve the device's FCM registration token.
   */
  async getFCMToken(): Promise<string | null> {
    try {
      const messaging = getMessaging();
      const token = await messaging.getToken();
      console.log('[NotificationService] FCM Token:', token);
      return token;
    } catch (error) {
      console.warn('[NotificationService] Get FCM token error:', error);
      return null;
    }
  },

  /**
   * Listen for token refreshes.
   */
  onTokenRefresh(callback: (token: string) => void): () => void {
    try {
      return getMessaging().onTokenRefresh(callback);
    } catch (error) {
      console.warn('[NotificationService] onTokenRefresh error:', error);
      return () => {};
    }
  },

  /**
   * Subscribe to a topic (e.g. 'news', 'breaking_news').
   */
  async subscribeToTopic(topic: string = DEFAULT_FCM_TOPIC): Promise<boolean> {
    try {
      await getMessaging().subscribeToTopic(topic);
      console.log(`[NotificationService] Subscribed to topic: ${topic}`);
      return true;
    } catch (error) {
      console.warn(`[NotificationService] Subscribe to topic ${topic} error:`, error);
      return false;
    }
  },

  /**
   * Unsubscribe from a topic.
   */
  async unsubscribeFromTopic(topic: string = DEFAULT_FCM_TOPIC): Promise<boolean> {
    try {
      await getMessaging().unsubscribeFromTopic(topic);
      console.log(`[NotificationService] Unsubscribed from topic: ${topic}`);
      return true;
    } catch (error) {
      console.warn(`[NotificationService] Unsubscribe from topic ${topic} error:`, error);
      return false;
    }
  },

  /**
   * Sync device subscription state for the given topic based on user preference.
   */
  async syncTopicSubscription(
    enabled: boolean,
    topic: string = DEFAULT_FCM_TOPIC
  ): Promise<boolean> {
    if (enabled) {
      return this.subscribeToTopic(topic);
    }
    return this.unsubscribeFromTopic(topic);
  },

  /**
   * Extract normalized notification details from an incoming FCM RemoteMessage.
   */
  extractNotificationPayload(remoteMessage: RemoteMessage): ParsedNotificationPayload {
    const data = remoteMessage.data ?? {};
    const title =
      pickString(remoteMessage.notification?.title) ||
      pickString(data.title) ||
      'Thailand News - ข่าวไทย';
    const body =
      pickString(remoteMessage.notification?.body) ||
      pickString(data.body) ||
      pickString(data.message) ||
      '';
    const link =
      pickString(data.link) ||
      pickString(data.url) ||
      pickString(data.article_url) ||
      pickString(data.articleUrl) ||
      pickString(data.news_url) ||
      pickString(data.newsUrl);
    const detailUrl = pickString(data.detail_url) || pickString(data.detailUrl);
    const url = link || detailUrl;
    const articleId =
      pickString(data.article_id) ||
      pickString(data.articleId) ||
      pickString(data.id);
    const imageUrl =
      pickString(data.image) ||
      pickString(data.imageUrl) ||
      pickString(data.image_url) ||
      pickString(remoteMessage.notification?.android?.imageUrl);
    const videoUrl = pickString(data.video_url) || pickString(data.videoUrl);
    const author =
      pickString(data.source_label) ||
      pickString(data.sourceLabel) ||
      pickString(data.source) ||
      pickString(data.author);
    const categoryKey =
      pickString(data.group_key) ||
      pickString(data.groupKey) ||
      pickString(data.category) ||
      pickString(data.category_key) ||
      pickString(data.categoryKey);

    return {
      title,
      body,
      url,
      detailUrl,
      articleId,
      imageUrl,
      videoUrl,
      author,
      categoryKey,
    };
  },

  /**
   * Display a native OS notification banner (and add to notification shade) on Android
   * when an FCM message arrives in the foreground.
   * Returns true if native notification was posted, false otherwise.
   */
  async showForegroundNotification(remoteMessage: RemoteMessage): Promise<boolean> {
    if (Platform.OS !== 'android' || !LocalNotificationModule?.showNotification) {
      return false;
    }

    try {
      const parsed = this.extractNotificationPayload(remoteMessage);
      const rawData: Record<string, string> = {
        ...(remoteMessage.data as Record<string, string> | undefined),
      };
      if (parsed.imageUrl && !rawData.image) {
        rawData.image = parsed.imageUrl;
      }
      const shown = await LocalNotificationModule.showNotification(
        parsed.title,
        parsed.body,
        rawData
      );
      return Boolean(shown);
    } catch (error) {
      console.warn('[NotificationService] showForegroundNotification error:', error);
      return false;
    }
  },

  /**
   * Extract normalized notification details from raw data object (used when tapping local OS notification).
   */
  extractPayloadFromData(data: Record<string, unknown>): ParsedNotificationPayload {
    return this.extractNotificationPayload({
      data: data as Record<string, string>,
    } as RemoteMessage);
  },

  /**
   * Setup listeners for foreground notifications and notification clicks.
   */
  setupListeners(callbacks?: {
    onForegroundMessage?: (message: RemoteMessage) => void;
    onNotificationOpened?: (message: RemoteMessage) => void;
    onLocalNotificationOpened?: (payload: ParsedNotificationPayload) => void;
  }): () => void {
    const messaging = getMessaging();

    // 1. Foreground message handler
    const unsubscribeForeground = messaging.onMessage(async (remoteMessage) => {
      console.log('[NotificationService] Foreground message received:', remoteMessage);

      if (callbacks?.onForegroundMessage) {
        callbacks.onForegroundMessage(remoteMessage);
      } else {
        const shown = await this.showForegroundNotification(remoteMessage);
        if (!shown) {
          const title = remoteMessage.notification?.title || 'Thailand News - ข่าวไทย';
          const body = remoteMessage.notification?.body || '';
          if (title || body) {
            Alert.alert(title, body);
          }
        }
      }
    });

    // 2. Notification opened from background
    const unsubscribeNotificationOpened = messaging.onNotificationOpenedApp((remoteMessage) => {
      console.log('[NotificationService] App opened from background by notification:', remoteMessage);
      callbacks?.onNotificationOpened?.(remoteMessage);
    });

    // 3. App opened from quit/killed state
    messaging
      .getInitialNotification()
      .then((remoteMessage) => {
        if (remoteMessage) {
          console.log('[NotificationService] App opened from quit state by notification:', remoteMessage);
          callbacks?.onNotificationOpened?.(remoteMessage);
        }
      })
      .catch((err) => {
        console.warn('[NotificationService] getInitialNotification error:', err);
      });

    // 4. Local OS foreground notification opened (Android)
    const localOpenedSub = DeviceEventEmitter.addListener(
      'onLocalNotificationOpened',
      (jsonStr: string) => {
        try {
          const data = JSON.parse(jsonStr);
          callbacks?.onLocalNotificationOpened?.(this.extractPayloadFromData(data));
        } catch (err) {
          console.warn('[NotificationService] Parse local notification payload error:', err);
        }
      }
    );

    if (Platform.OS === 'android' && LocalNotificationModule?.getInitialLocalNotification) {
      LocalNotificationModule.getInitialLocalNotification()
        .then((jsonStr: string | null) => {
          if (!jsonStr) return;
          const data = JSON.parse(jsonStr);
          callbacks?.onLocalNotificationOpened?.(this.extractPayloadFromData(data));
        })
        .catch((err: unknown) => {
          console.warn('[NotificationService] getInitialLocalNotification error:', err);
        });
    }

    return () => {
      unsubscribeForeground();
      unsubscribeNotificationOpened();
      localOpenedSub.remove();
    };
  },
};

export default notificationService;
