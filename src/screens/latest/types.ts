import { FlatList, ScrollView } from 'react-native';
import { UnderlineTabItem } from '../../components/UnderlineTabBar';
import { FeedGroup, FeedSource } from '../../config';
import { HomeVideoEntry } from '../../services/homeSectionsService';
import { AppColors } from '../../theme';
import { AppSettings, NewsArticle, RemoteAppSettings } from '../../types';

export type StatusFilter = 'all' | 'new' | 'read';

export type HomeSectionLayout = 'hybrid' | 'grid' | 'compact';

export interface HomePreferences {
  sectionLayout: HomeSectionLayout;
  showTicker: boolean;
  showHero: boolean;
  showVideos: boolean;
  showQuickNav: boolean;
  hiddenCategories: string[];
}

export interface LatestViewModel {
  // Navigation & Screen context
  colors: AppColors;
  scale: number;
  isDark: boolean;
  resolvedLanguage: 'th' | 'en';
  settings: AppSettings;
  remoteSettings: RemoteAppSettings;

  // Tab & Category State
  activeGroupKey: string;
  activeGroup?: FeedGroup;
  feedGroups: FeedGroup[];
  orderedHomeGroups: FeedGroup[];
  categoryTabs: UnderlineTabItem[];
  selectedFeed: FeedSource;
  selectedFeedKey: string;
  activeSources: FeedSource[];
  isHtmlFeed: boolean;

  // Home Customization & Follow State
  homePrefs: HomePreferences;
  followedCategories: string[];
  isHomeCustomizerOpen: boolean;
  setIsHomeCustomizerOpen: (open: boolean) => void;
  setHomeSectionLayout: (layout: HomeSectionLayout) => void;
  cycleHomeSectionLayout: () => void;
  toggleHomeWidget: (key: 'showTicker' | 'showHero' | 'showVideos' | 'showQuickNav') => void;
  toggleFollowCategory: (categoryKey: string) => void;
  toggleHideCategory: (categoryKey: string) => void;
  resetHomePreferences: () => void;

  // Articles & Data
  articles: NewsArticle[];
  filteredArticles: NewsArticle[];
  visibleArticles: NewsArticle[];
  visibleCount: number;
  hasMore: boolean;
  newArticlesCount: number;
  readArticlesCount: number;
  bookmarks: Record<string, NewsArticle>;
  lastRefreshNewCount: number;
  lastUpdated?: number;
  isShowingCachedFeed: boolean;

  // Status Filter ('all' | 'new' | 'read')
  statusFilter: StatusFilter;
  setStatusFilter: (filter: StatusFilter) => void;

  // Home Editorial Sections ("รวมทุกหมวด")
  categorySections: Record<string, NewsArticle[]>;
  isSectionsLoading: boolean;
  loadProgress: number;
  loadingStageText: string;
  heroArticles: NewsArticle[];
  highlightArticles: NewsArticle[];
  videoArticles: HomeVideoEntry[];
  tickerArticles: NewsArticle[];
  totalAllArticlesCount: number;
  homeScrollRef: React.RefObject<FlatList<any> | null>;
  flatListRef: React.RefObject<FlatList<NewsArticle> | null>;

  // Loading & Error States
  isRefreshing: boolean;
  isInitialLoading: boolean;
  isSwitchingFeed: boolean;
  isWaitingForLoading: boolean;
  hasFetchError: boolean;

  // Category Editorial Data (เมื่ออยู่ในหน้า "ทั้งหมด (All)" ของแต่ละหมวดหมู่)
  isAggregateFeed: boolean;
  categoryHeroArticles: NewsArticle[];
  categoryHighlightArticles: NewsArticle[];
  categoryVideoArticles: HomeVideoEntry[];
  categoryTickerArticles: NewsArticle[];
  sourceSections: { source: FeedSource; articles: NewsArticle[] }[];
  sourceLayouts: Record<string, number>;
  setSourceLayout: (key: string, y: number) => void;
  scrollToSource: (key: string) => void;

  // Actions
  handleRefreshAll: (force?: boolean) => Promise<void>;
  handlePressArticle: (
    item: NewsArticle,
    customArticles?: NewsArticle[],
    categoryKey?: string,
    categoryLabel?: string,
  ) => void;
  handleOpenVideoPlayer: (videos: HomeVideoEntry[], initialIndex?: number) => void;
  handleViewAllCategory: (groupKey: string) => void;
  handleSelectCategoryQuickNav: (groupKey: string) => void;
  handleCategoryTabChange: (key: string) => void;
  handleSourceSelect: (key: string) => void;
  handleLayoutToggle: () => void;
  handleEndReached: () => void;
  toggleBookmark: (article: NewsArticle) => void;
  markAllAsRead: () => void;
  clearFreshCount: () => void;
  setCategoryLayout: (key: string, y: number) => void;
}
