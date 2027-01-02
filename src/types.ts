export type ThemeMode =
  | 'system'
  | 'light'
  | 'dark'
  | 'midnight'
  | 'sepia'
  | 'tech'
  | 'forest'
  | 'purple'
  | 'sunset';
export type FontSizeOption = 'small' | 'medium' | 'large';
export type CardLayoutOption = 'compact' | 'magazine' | 'grid';
export type LinkOpenMode = 'in_app' | 'external';
export type LanguageOption = 'system' | 'th' | 'en';

export interface AppSettings {
  themeMode: ThemeMode;
  fontSize: FontSizeOption;
  cardLayout: CardLayoutOption;
  aiReaderEnabled: boolean;
  linkOpenMode?: LinkOpenMode;
  dataSaverEnabled?: boolean;
  cloudSyncEnabled?: boolean;
  pushNotificationsEnabled?: boolean;
  language?: LanguageOption;
}

export interface RemoteAppSettings {
  id: string;
  is_ai_enabled: boolean;
  ai_model_name: string;
  ai_max_tokens: number;
  tts_default_rate: number;
  ads_enabled: boolean;
  banner_ads_enabled: boolean;
  interstitial_ads_enabled: boolean;
  interstitial_interval_clicks: number;
  interstitial_min_delay_sec: number;
  app_open_ads_enabled?: boolean;
  app_open_min_delay_sec?: number;
  admob_banner_id_android?: string | null;
  admob_interstitial_id_android?: string | null;
  admob_app_open_id_android?: string | null;
  min_supported_version: string;
  latest_version: string;
  force_update_title?: string | null;
  force_update_message?: string | null;
  is_maintenance: boolean;
  maintenance_message?: string | null;
  privacy_policy_url?: string | null;
  terms_url?: string | null;
  support_email?: string | null;
  play_store_url?: string | null;
  announcement_active: boolean;
  announcement_message?: string | null;
  breaking_news_active: boolean;
  breaking_news_text?: string | null;
  breaking_news_url?: string | null;
  default_feed_key: string;
  cache_ttl_minutes: number;
  default_card_layout?: CardLayoutOption;
  default_theme_mode?: ThemeMode;
  default_link_open_mode?: LinkOpenMode;
  default_font_size?: FontSizeOption;
  data_saver_default?: boolean;
  cloud_sync_enabled?: boolean;
  clear_bookmarks_enabled?: boolean;
  related_news_limit?: number;
  rss_source_name?: string;
  rss_source_url?: string;
  contact_custom_url?: string | null;
  home_customizer_enabled?: boolean;
  home_ticker_enabled?: boolean;
  home_hero_enabled?: boolean;
  home_quick_nav_enabled?: boolean;
  updated_at?: string;
}

export interface AppFeedback {
  category: 'bug' | 'suggest_feed' | 'general';
  message: string;
  contact?: string;
  app_version?: string;
  device_platform?: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  link: string;
  description: string;
  content?: string;
  imageUrl?: string;
  images?: string[];
  videoUrl?: string;
  author?: string;
  publishedAt?: string;
  publishedMillis?: number;
  readingTime: number;
}

export interface VideoPlayerItem {
  article: NewsArticle;
  categoryKey?: string;
  categoryLabel?: string;
  categoryColor?: string;
}

export type RootStackParamList = {
  MainTabs: { screen?: keyof MainTabParamList } | undefined;
  Article: {
    articleId: string;
    article?: NewsArticle;
    articles?: NewsArticle[];
    categoryKey?: string;
    categoryLabel?: string;
  };
  VideoPlayer: {
    videos: VideoPlayerItem[];
    initialIndex?: number;
  };
  WebView: { url: string; title?: string };
  CategoryDetail: { groupKey: string };
};

export type MainTabParamList = {
  Latest: undefined;
  Categories: undefined;
  Search: undefined;
  Bookmarks: undefined;
  Settings: undefined;
};
