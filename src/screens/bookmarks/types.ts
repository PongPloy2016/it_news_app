import { EdgeInsets } from 'react-native-safe-area-context';
import { AppColors } from '../../theme';
import { AppSettings, NewsArticle, RemoteAppSettings } from '../../types';

export type BookmarkSortOrder = 'newest' | 'oldest';
export type BookmarkReadFilter = 'all' | 'unread';
export type SyncFeedbackTone = 'success' | 'error' | 'info';

export interface SourceFilterItem {
  key: string;
  label: string;
  count: number;
  logoUrl?: string;
}

export interface BookmarksViewModel {
  allArticles: NewsArticle[];
  filteredArticles: NewsArticle[];
  availableSources: SourceFilterItem[];
  selectedSource: string;
  setSelectedSource: (s: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  sortOrder: BookmarkSortOrder;
  toggleSortOrder: () => void;
  readFilter: BookmarkReadFilter;
  setReadFilter: (filter: BookmarkReadFilter) => void;
  unreadCount: number;
  hasActiveFilters: boolean;
  resetFilters: () => void;
  isCloudSyncActive: boolean;
  setCloudSyncEnabled: (val: boolean) => void;
  isSyncingBookmarks: boolean;
  isManualSyncing: boolean;
  lastSyncedTime: Date | null;
  syncFeedback: string | null;
  syncFeedbackTone: SyncFeedbackTone;
  handleSyncDown: (triggerSkeleton?: boolean) => Promise<void>;
  handleConfirmClearAll: () => void;
  handleArticlePress: (item: NewsArticle) => void;
  handleLayoutToggle: () => void;
  toggleBookmark: (article: NewsArticle) => void;
  colors: AppColors;
  scale: number;
  isDark: boolean;
  insets: EdgeInsets;
  settings: AppSettings;
  remoteSettings: RemoteAppSettings;
  resolvedLanguage: 'th' | 'en';
}
