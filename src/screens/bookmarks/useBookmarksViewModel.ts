import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, DeviceEventEmitter } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { analyticsService } from '../../services/analyticsService';
import { showInterstitialAndNavigate } from '../../services/interstitialService';
import { useNews } from '../../store/NewsContext';
import { CardLayoutOption, NewsArticle, RootStackParamList } from '../../types';
import { getSourceDisplayInfo } from '../../utils/content';
import {
  BookmarkReadFilter,
  BookmarkSortOrder,
  BookmarksViewModel,
  SourceFilterItem,
  SyncFeedbackTone,
} from './types';

export const BOOKMARKS_SYNC_EVENT = 'BOOKMARKS_SYNC_REQUEST';

export function useBookmarksViewModel(): BookmarksViewModel {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const {
    bookmarks,
    toggleBookmark,
    clearBookmarks,
    syncCloudBookmarks,
    isSyncingBookmarks,
    isCloudSyncActive,
    setCloudSyncEnabled,
    setCardLayout,
    isArticleRead,
    remoteSettings,
    colors,
    scale,
    isDark,
    settings,
    resolvedLanguage,
  } = useNews();

  const isEn = resolvedLanguage === 'en';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSource, setSelectedSource] = useState('all');
  const [sortOrder, setSortOrder] = useState<BookmarkSortOrder>('newest');
  const [readFilter, setReadFilter] = useState<BookmarkReadFilter>('all');
  const [lastSyncedTime, setLastSyncedTime] = useState<Date | null>(() =>
    isCloudSyncActive ? new Date() : null,
  );
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [syncFeedbackTone, setSyncFeedbackTone] = useState<SyncFeedbackTone>('info');
  const [isManualSyncing, setIsManualSyncing] = useState(false);
  const userClearedLocalRef = useRef(false);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showFeedback = useCallback((message: string, tone: SyncFeedbackTone, durationMs = 3500) => {
    if (feedbackTimerRef.current) {
      clearTimeout(feedbackTimerRef.current);
    }
    setSyncFeedback(message);
    setSyncFeedbackTone(tone);
    feedbackTimerRef.current = setTimeout(() => {
      setSyncFeedback(null);
      feedbackTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) {
        clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      void analyticsService.logScreenView('ข่าวที่บันทึกไว้', 'BookmarksScreen', {
        page_title: 'ข่าวที่บันทึกไว้',
      });
      if (!isCloudSyncActive) return;
      if (userClearedLocalRef.current) return;
      void syncCloudBookmarks().then((res) => {
        if (res.success) {
          setLastSyncedTime(new Date());
        }
      });
    }, [isCloudSyncActive, syncCloudBookmarks]),
  );

  const allArticles = useMemo(() => {
    return Object.values(bookmarks).sort((a, b) => {
      const diff = (b.publishedMillis ?? 0) - (a.publishedMillis ?? 0);
      return sortOrder === 'newest' ? diff : -diff;
    });
  }, [bookmarks, sortOrder]);

  const sourceMap = useMemo(() => {
    const map = new Map<string, { sourceName: string; logoUrl?: string }>();
    for (const article of allArticles) {
      const info = getSourceDisplayInfo(article.link, article.author);
      map.set(article.id, {
        sourceName: info.sourceName || (isEn ? 'General' : 'ทั่วไป'),
        logoUrl: info.logoUrl,
      });
    }
    return map;
  }, [allArticles, isEn]);

  const availableSources = useMemo<SourceFilterItem[]>(() => {
    const counts = new Map<string, { count: number; logoUrl?: string }>();
    for (const article of allArticles) {
      const resolved = sourceMap.get(article.id);
      const name = resolved?.sourceName || (isEn ? 'General' : 'ทั่วไป');
      const existing = counts.get(name);
      if (existing) {
        existing.count += 1;
        if (!existing.logoUrl && resolved?.logoUrl) {
          existing.logoUrl = resolved.logoUrl;
        }
      } else {
        counts.set(name, { count: 1, logoUrl: resolved?.logoUrl });
      }
    }

    const sources: SourceFilterItem[] = Array.from(counts.entries())
      .map(([key, meta]) => ({
        key,
        label: key,
        count: meta.count,
        logoUrl: meta.logoUrl,
      }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    return [
      { key: 'all', label: isEn ? 'All' : 'ทั้งหมด', count: allArticles.length },
      ...sources,
    ];
  }, [allArticles, sourceMap, isEn]);

  useEffect(() => {
    if (selectedSource !== 'all' && !availableSources.some((s) => s.key === selectedSource)) {
      setSelectedSource('all');
    }
  }, [availableSources, selectedSource]);

  const unreadCount = useMemo(() => {
    let count = 0;
    for (const article of allArticles) {
      if (!isArticleRead(article.id)) {
        count += 1;
      }
    }
    return count;
  }, [allArticles, isArticleRead]);

  const filteredArticles = useMemo(() => {
    let list = allArticles;

    if (selectedSource !== 'all') {
      list = list.filter((a) => {
        const name = sourceMap.get(a.id)?.sourceName || (isEn ? 'General' : 'ทั่วไป');
        return name === selectedSource;
      });
    }

    if (readFilter === 'unread') {
      list = list.filter((a) => !isArticleRead(a.id));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((a) => {
        const sourceName = sourceMap.get(a.id)?.sourceName?.toLowerCase() || '';
        return (
          a.title.toLowerCase().includes(q) ||
          (a.description && a.description.toLowerCase().includes(q)) ||
          (a.author && a.author.toLowerCase().includes(q)) ||
          sourceName.includes(q)
        );
      });
    }

    return list;
  }, [allArticles, selectedSource, readFilter, searchQuery, sourceMap, isArticleRead, isEn]);

  const hasActiveFilters =
    selectedSource !== 'all' || readFilter !== 'all' || searchQuery.trim().length > 0;

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedSource('all');
    setReadFilter('all');
  }, []);

  const toggleSortOrder = useCallback(() => {
    setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'));
  }, []);

  const handleLayoutToggle = useCallback(() => {
    const next: CardLayoutOption =
      settings.cardLayout === 'compact'
        ? 'magazine'
        : settings.cardLayout === 'magazine'
          ? 'grid'
          : 'compact';
    setCardLayout(next);
  }, [settings.cardLayout, setCardLayout]);

  const handleSyncDown = useCallback(
    async (triggerSkeleton = false) => {
      userClearedLocalRef.current = false;
      if (triggerSkeleton) {
        setIsManualSyncing(true);
      }
      try {
        const res = await syncCloudBookmarks();
        if (res.success) {
          setLastSyncedTime(new Date());
          showFeedback(
            isEn
              ? `Synced ${res.count} saved articles from Cloud`
              : `ซิงค์สำเร็จ พบข่าวที่บันทึกไว้ ${res.count} รายการ`,
            'success',
            3500,
          );
        } else {
          showFeedback(
            isEn
              ? 'Unable to connect to Cloud. Please try again.'
              : 'ไม่สามารถเชื่อมต่อ Cloud ได้ โปรดลองใหม่อีกครั้ง',
            'error',
            4000,
          );
        }
      } finally {
        if (triggerSkeleton) {
          setIsManualSyncing(false);
        }
      }
    },
    [syncCloudBookmarks, showFeedback, isEn],
  );

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(BOOKMARKS_SYNC_EVENT, () => {
      if (isCloudSyncActive && !isSyncingBookmarks && !isManualSyncing) {
        void handleSyncDown(false);
      }
    });
    return () => sub.remove();
  }, [handleSyncDown, isCloudSyncActive, isManualSyncing, isSyncingBookmarks]);

  const handleConfirmClearAll = useCallback(() => {
    if (allArticles.length === 0) return;
    const title = isEn ? 'Clear Local Bookmarks' : 'ล้างข่าวที่บันทึกในเครื่อง';
    const confirmMessage = isEn
      ? isCloudSyncActive
        ? `Remove all ${allArticles.length} saved articles from this device?\n\nYour Cloud backup will remain safe and can be restored anytime.`
        : `Remove all ${allArticles.length} saved articles from this device?`
      : isCloudSyncActive
        ? `คุณต้องการลบข่าวที่บันทึกไว้ทั้งหมด (${allArticles.length} รายการ) ออกจากเครื่องนี้ใช่หรือไม่?\n\nข้อมูลบน Cloud จะยังคงอยู่ และสามารถกด "ดึงข่าวลง" เพื่อนำกลับมาได้ทุกเมื่อ`
        : `คุณต้องการลบข่าวที่บันทึกไว้ทั้งหมด (${allArticles.length} รายการ) ออกจากเครื่องนี้ใช่หรือไม่?`;

    Alert.alert(title, confirmMessage, [
      { text: isEn ? 'Cancel' : 'ยกเลิก', style: 'cancel' },
      {
        text: isEn ? 'Remove' : 'ลบออกจากเครื่อง',
        style: 'destructive',
        onPress: () => {
          userClearedLocalRef.current = true;
          clearBookmarks();
          setSelectedSource('all');
          setReadFilter('all');
          setSearchQuery('');
          showFeedback(
            isEn
              ? isCloudSyncActive
                ? 'Cleared local bookmarks (Cloud backup intact)'
                : 'Cleared all local bookmarks'
              : isCloudSyncActive
                ? 'ลบข่าวออกจากเครื่องเรียบร้อยแล้ว (ข้อมูลบน Cloud ยังคงอยู่)'
                : 'ลบข่าวที่บันทึกไว้เรียบร้อยแล้ว',
            'info',
            4000,
          );
        },
      },
    ]);
  }, [allArticles.length, clearBookmarks, isCloudSyncActive, isEn, showFeedback]);

  const handleArticlePress = useCallback(
    (item: NewsArticle) => {
      void showInterstitialAndNavigate(() => {
        navigation.navigate('Article', {
          articleId: item.id,
          article: item,
          articles: filteredArticles,
        });
      });
    },
    [filteredArticles, navigation],
  );

  return {
    allArticles,
    filteredArticles,
    availableSources,
    selectedSource,
    setSelectedSource,
    searchQuery,
    setSearchQuery,
    sortOrder,
    toggleSortOrder,
    readFilter,
    setReadFilter,
    unreadCount,
    hasActiveFilters,
    resetFilters,
    isCloudSyncActive,
    setCloudSyncEnabled,
    isSyncingBookmarks,
    isManualSyncing,
    lastSyncedTime,
    syncFeedback,
    syncFeedbackTone,
    handleSyncDown,
    handleConfirmClearAll,
    handleArticlePress,
    handleLayoutToggle,
    toggleBookmark,
    colors,
    scale,
    isDark,
    insets,
    settings,
    remoteSettings,
    resolvedLanguage,
  };
}
