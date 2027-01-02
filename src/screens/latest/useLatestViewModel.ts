import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeviceEventEmitter, FlatList, ScrollView } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { UnderlineTabItem } from '../../components/UnderlineTabBar';
import { FeedSource } from '../../config';
import { getCategoryShortLabel, getCategoryVisual } from '../../config/categoryVisuals';
import { storage } from '../../data/database';
import { articleRepository } from '../../data/database/articles';
import { feedService } from '../../services/feedService';
import { homeSectionsService, HomeVideoEntry } from '../../services/homeSectionsService';
import { imageService } from '../../services/imageService';
import { showInterstitialAndNavigate } from '../../services/interstitialService';
import { analyticsService } from '../../services/analyticsService';
import { videoFeedService } from '../../services/videoFeedService';
import { useNews } from '../../store/NewsContext';
import { CardLayoutOption, NewsArticle, RootStackParamList } from '../../types';
import { sanitizeVideoUrl } from '../../utils/content';
import { GROUP_ICONS, PAGE_SIZE } from './constants';
import { HomePreferences, HomeSectionLayout, LatestViewModel, StatusFilter } from './types';

const HOME_PREFS_STORAGE_KEY = 'app.home_preferences';
const FOLLOWED_CATEGORIES_STORAGE_KEY = 'app.followed_categories';

export const DEFAULT_HOME_PREFERENCES: HomePreferences = {
  sectionLayout: 'hybrid',
  showTicker: true,
  showHero: true,
  showVideos: true,
  showQuickNav: true,
  hiddenCategories: [],
};

export function useLatestViewModel(): LatestViewModel {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const {
    feedGroups,
    articles,
    bookmarks,
    colors,
    scale,
    isDark,
    resolvedLanguage,
    settings,
    remoteSettings,
    setCardLayout,
    isHydrated,
    isRefreshing,
    hasFetchError,
    isShowingCachedFeed,
    lastUpdated,
    refresh,
    selectedFeed,
    selectedFeedKey,
    setSelectedFeedKey,
    activeGroupKey,
    setActiveGroupKey,
    toggleBookmark,
    markAsRead,
    markAllAsRead,
    isArticleNew,
    isArticleRead,
    lastRefreshNewCount,
    clearFreshCount,
  } = useNews();

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  // Home Customization & Follow State
  const [homePrefs, setHomePrefs] = useState<HomePreferences>(DEFAULT_HOME_PREFERENCES);
  const [followedCategories, setFollowedCategories] = useState<string[]>([]);
  const [isHomeCustomizerOpen, setIsHomeCustomizerOpen] = useState(false);

  // Load persisted Home preferences & followed categories
  useEffect(() => {
    let isMounted = true;
    void (async () => {
      try {
        const [savedPrefs, savedFollowed] = await Promise.all([
          storage.get<Partial<HomePreferences>>(HOME_PREFS_STORAGE_KEY),
          storage.get<string[]>(FOLLOWED_CATEGORIES_STORAGE_KEY),
        ]);
        if (!isMounted) return;
        if (savedPrefs && typeof savedPrefs === 'object') {
          setHomePrefs({
            sectionLayout:
              savedPrefs.sectionLayout === 'grid' ||
              savedPrefs.sectionLayout === 'compact' ||
              savedPrefs.sectionLayout === 'hybrid'
                ? savedPrefs.sectionLayout
                : 'hybrid',
            showTicker: savedPrefs.showTicker ?? true,
            showHero: savedPrefs.showHero ?? true,
            showVideos: savedPrefs.showVideos ?? true,
            showQuickNav: savedPrefs.showQuickNav ?? true,
            hiddenCategories: Array.isArray(savedPrefs.hiddenCategories)
              ? savedPrefs.hiddenCategories
              : [],
          });
        }
        if (Array.isArray(savedFollowed)) {
          setFollowedCategories(savedFollowed.filter((k) => k && k !== 'all'));
        }
      } catch {
        // Fallback to defaults silently
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const persistHomePrefs = useCallback((updater: (prev: HomePreferences) => HomePreferences) => {
    setHomePrefs((prev) => {
      const next = updater(prev);
      void storage.set(HOME_PREFS_STORAGE_KEY, next);
      return next;
    });
  }, []);

  const setHomeSectionLayout = useCallback(
    (layout: HomeSectionLayout) => {
      persistHomePrefs((prev) => ({ ...prev, sectionLayout: layout }));
    },
    [persistHomePrefs],
  );

  const cycleHomeSectionLayout = useCallback(() => {
    persistHomePrefs((prev) => ({
      ...prev,
      sectionLayout:
        prev.sectionLayout === 'hybrid'
          ? 'grid'
          : prev.sectionLayout === 'grid'
          ? 'compact'
          : 'hybrid',
    }));
  }, [persistHomePrefs]);

  const toggleHomeWidget = useCallback(
    (key: 'showTicker' | 'showHero' | 'showVideos' | 'showQuickNav') => {
      persistHomePrefs((prev) => ({ ...prev, [key]: !prev[key] }));
    },
    [persistHomePrefs],
  );

  const toggleFollowCategory = useCallback((categoryKey: string) => {
    if (!categoryKey || categoryKey === 'all') return;
    setFollowedCategories((prev) => {
      const exists = prev.includes(categoryKey);
      const next = exists ? prev.filter((k) => k !== categoryKey) : [...prev, categoryKey];
      void storage.set(FOLLOWED_CATEGORIES_STORAGE_KEY, next);
      return next;
    });
    // Ensure followed category is visible on Home if it was hidden
    persistHomePrefs((prev) => {
      if (!prev.hiddenCategories.includes(categoryKey)) return prev;
      return {
        ...prev,
        hiddenCategories: prev.hiddenCategories.filter((k) => k !== categoryKey),
      };
    });
  }, [persistHomePrefs]);

  const toggleHideCategory = useCallback(
    (categoryKey: string) => {
      if (!categoryKey || categoryKey === 'all') return;
      persistHomePrefs((prev) => {
        const isHidden = prev.hiddenCategories.includes(categoryKey);
        if (isHidden) {
          return {
            ...prev,
            hiddenCategories: prev.hiddenCategories.filter((k) => k !== categoryKey),
          };
        }
        // Prevent hiding every single category so Home never turns completely empty
        const visibleRemaining = feedGroups.filter(
          (g) => g.key !== categoryKey && !prev.hiddenCategories.includes(g.key),
        );
        if (visibleRemaining.length === 0) {
          return prev;
        }
        return {
          ...prev,
          hiddenCategories: [...prev.hiddenCategories, categoryKey],
        };
      });
    },
    [feedGroups, persistHomePrefs],
  );

  const resetHomePreferences = useCallback(() => {
    setHomePrefs(DEFAULT_HOME_PREFERENCES);
    setFollowedCategories([]);
    void storage.set(HOME_PREFS_STORAGE_KEY, DEFAULT_HOME_PREFERENCES);
    void storage.set(FOLLOWED_CATEGORIES_STORAGE_KEY, []);
  }, []);

  // Home Editorial category sections state
  const [categorySections, setCategorySections] = useState<Record<string, NewsArticle[]>>({});
  const [liveYouTubeVideos, setLiveYouTubeVideos] = useState<HomeVideoEntry[]>([]);
  const [isSectionsLoading, setIsSectionsLoading] = useState(true);
  const [loadProgress, setLoadProgress] = useState(0.12);
  const [loadingStageText, setLoadingStageText] = useState('กำลังเชื่อมต่อแหล่งข่าว...');
  const categoryLayoutsRef = useRef<Record<string, number>>({});
  const [sourceLayouts, setSourceLayouts] = useState<Record<string, number>>({});
  const homeScrollRef = useRef<FlatList<any> | null>(null);
  const flatListRef = useRef<FlatList<NewsArticle> | null>(null);

  // Listen to Tap on Brand Header -> Smooth Scroll to top
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('SCROLL_TO_TOP', () => {
      if (activeGroupKey === 'all') {
        homeScrollRef.current?.scrollToOffset({ offset: 0, animated: true });
      } else {
        flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
      }
    });
    return () => sub.remove();
  }, [activeGroupKey]);

  const setSourceLayout = (key: string, y: number) => {
    setSourceLayouts((prev) => ({ ...prev, [key]: y }));
  };

  const scrollToSource = (key: string) => {
    const y = sourceLayouts[key];
    if (y !== undefined) {
      flatListRef.current?.scrollToOffset({ offset: Math.max(0, y - 8), animated: true });
    } else {
      setSelectedFeedKey(key);
    }
  };

  // Initial loading & feed switching state
  const [isInitialLoading, setIsInitialLoading] = useState(false);
  const [isSwitchingFeed, setIsSwitchingFeed] = useState(false);
  const prevFeedKeyRef = useRef(selectedFeedKey);
  const enrichedHomeIdsRef = useRef<Set<string>>(new Set());

  // Track screen view with Thai category name whenever tab switches
  useEffect(() => {
    if (activeGroupKey === 'all') {
      void analyticsService.logScreenView(
        'หน้าแรก - รวมทุกหมวด',
        'LatestScreen',
        { page_title: 'หน้าแรก - รวมทุกหมวด', category: 'รวมทุกหมวด', category_id: 'all' },
      );
    } else {
      const group = feedGroups.find((g) => g.key === activeGroupKey);
      if (group) {
        void analyticsService.logScreenView(
          `หมวดหมู่ - ${group.label}`,
          'LatestScreen',
          { page_title: `หมวดหมู่ - ${group.label}`, category: group.label, category_id: group.key },
        );
      }
    }
  }, [activeGroupKey, feedGroups]);

  const activeGroup = useMemo(
    () =>
      feedGroups.find((group) => group.key === activeGroupKey) ??
      feedGroups.find((group) => group.sources.some((item) => item.key === selectedFeedKey)) ??
      feedGroups[0],
    [feedGroups, activeGroupKey, selectedFeedKey],
  );

  // Ordered visible groups for Home ("รวมทุกหมวด"): Pinned/Followed first, excluding hidden
  const orderedHomeGroups = useMemo(() => {
    const hiddenSet = new Set(homePrefs.hiddenCategories);
    const followedSet = new Set(followedCategories);
    const visible = feedGroups.filter((g) => !hiddenSet.has(g.key));
    const baseList = visible.length > 0 ? visible : feedGroups;

    const pinned = baseList.filter((g) => followedSet.has(g.key));
    const unpinned = baseList.filter((g) => !followedSet.has(g.key));
    return [...pinned, ...unpinned];
  }, [feedGroups, homePrefs.hiddenCategories, followedCategories]);

  const newArticlesCount = useMemo(
    () => articles.filter(isArticleNew).length,
    [articles, isArticleNew],
  );

  const readArticlesCount = useMemo(
    () => articles.filter((item) => isArticleRead(item.id)).length,
    [articles, isArticleRead],
  );

  const filteredArticles = useMemo(() => {
    if (statusFilter === 'new') return articles.filter(isArticleNew);
    if (statusFilter === 'read') return articles.filter((item) => isArticleRead(item.id));
    return articles;
  }, [articles, isArticleNew, isArticleRead, statusFilter]);

  useEffect(() => {
    setVisibleCount((current) =>
      Math.min(Math.max(current, PAGE_SIZE), filteredArticles.length || PAGE_SIZE),
    );
  }, [filteredArticles.length]);

  // Load ALL category sections completely before unlocking Home (shows Shimmer wait screen until ready)
  useEffect(() => {
    let isMounted = true;
    setIsSectionsLoading(true);
    void (async () => {
      try {
        const cached = await homeSectionsService.getCachedCategorySections();
        const activeKeySet = new Set(feedGroups.map((g) => g.key));

        const filteredCached: Record<string, NewsArticle[]> = {};
        for (const [k, list] of Object.entries(cached)) {
          if (activeKeySet.size === 0 || activeKeySet.has(k)) {
            filteredCached[k] = list;
          }
        }

        if (feedGroups.length > 0) {
          const fresh = await homeSectionsService.fetchAllCategorySections(
            feedGroups,
            (ratio, label) => {
              if (isMounted) {
                setLoadProgress(0.1 + ratio * 0.9);
                if (label) {
                  setLoadingStageText(`กำลังโหลดข่าว${label}...`);
                }
              }
            },
          );
          if (isMounted && Object.keys(fresh).length > 0) {
            const nextFresh: Record<string, NewsArticle[]> = {};
            for (const [k, v] of Object.entries(fresh)) {
              if (activeKeySet.has(k)) {
                nextFresh[k] = v;
              }
            }
            setCategorySections(nextFresh);
            setLoadProgress(1);
            setLoadingStageText('โหลดข่าวครบทุกหมวดหมู่แล้ว');
          } else if (isMounted && Object.keys(filteredCached).length > 0) {
            // Offline fallback: use cached sections if network returned empty
            setCategorySections(filteredCached);
            setLoadProgress(1);
            setLoadingStageText('แสดงข่าวจากแคช');
          } else if (isMounted && articles.length > 0) {
            setCategorySections({ 'tech-business': articles });
            setLoadProgress(1);
          }
        } else if (isMounted && Object.keys(filteredCached).length > 0) {
          setCategorySections(filteredCached);
          setLoadProgress(1);
        }
      } catch (err) {
        console.warn('[useLatestViewModel] Category sections load error:', err);
      } finally {
        if (isMounted) setIsSectionsLoading(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [feedGroups]);

  // Load real official Thai News/Tech/Mobile/EV YouTube videos (cached first, then live Atom RSS)
  useEffect(() => {
    let isMounted = true;
    void (async () => {
      try {
        const cachedVideos = await videoFeedService.getCachedLiveVideos(feedGroups, resolvedLanguage);
        if (isMounted && cachedVideos.length > 0) {
          setLiveYouTubeVideos(cachedVideos);
        }
        const freshVideos = await videoFeedService.fetchLiveVideos(feedGroups, resolvedLanguage, false);
        if (isMounted && freshVideos.length > 0) {
          setLiveYouTubeVideos(freshVideos);
        }
      } catch {
        // Best-effort live video feed fetch
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [feedGroups, resolvedLanguage]);

  // Listen for live video discoveries from ArticleDetailItem so Home updates immediately
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(
      'ARTICLE_VIDEO_DISCOVERED',
      (payload?: { id?: string; link?: string; videoUrl?: string }) => {
        const cleanVideoUrl = sanitizeVideoUrl(payload?.videoUrl);
        if (!cleanVideoUrl) return;
        const { id, link } = payload || {};
        setCategorySections((prev) => {
          let changed = false;
          const next: Record<string, NewsArticle[]> = {};
          for (const [k, list] of Object.entries(prev)) {
            next[k] = list.map((item) => {
              if ((item.id === id || (link && item.link === link)) && !sanitizeVideoUrl(item.videoUrl)) {
                changed = true;
                return { ...item, videoUrl: cleanVideoUrl };
              }
              return item;
            });
          }
          if (changed) {
            void articleRepository.saveCachedCategoryArticles(next);
            return next;
          }
          return prev;
        });
      },
    );
    return () => sub.remove();
  }, []);

  // Enrich home articles without images with real OpenGraph thumbnails & video metadata from web
  useEffect(() => {
    const visibleNeedImages: NewsArticle[] = [];
    const remainingNeedImages: NewsArticle[] = [];

    for (const list of Object.values(categorySections)) {
      list.slice(0, 4).forEach((a) => {
        if (!a.imageUrl && !enrichedHomeIdsRef.current.has(a.id)) {
          visibleNeedImages.push(a);
        }
      });
      list.slice(4).forEach((a) => {
        if (!a.imageUrl && !enrichedHomeIdsRef.current.has(a.id)) {
          remainingNeedImages.push(a);
        }
      });
    }

    const needImages = [...visibleNeedImages, ...remainingNeedImages].slice(0, 40);

    if (needImages.length === 0) return;

    for (const a of needImages) {
      enrichedHomeIdsRef.current.add(a.id);
    }

    void imageService.enrichArticlesWithOgImage(needImages, (updated) => {
      const updatedMap = new Map(updated.map((item) => [item.id, item]));
      setCategorySections((prev) => {
        let hasChange = false;
        const next: Record<string, NewsArticle[]> = {};
        for (const [k, list] of Object.entries(prev)) {
          next[k] = list.map((item) => {
            const enriched = updatedMap.get(item.id);
            if (!enriched) return item;
            const nextImg = enriched.imageUrl && enriched.imageUrl !== item.imageUrl ? enriched.imageUrl : item.imageUrl;
            const nextVideo = enriched.videoUrl && enriched.videoUrl !== item.videoUrl ? enriched.videoUrl : item.videoUrl;
            const nextLink = enriched.link && enriched.link !== item.link ? enriched.link : item.link;
            if (nextImg !== item.imageUrl || nextVideo !== item.videoUrl || nextLink !== item.link) {
              hasChange = true;
              return {
                ...item,
                link: nextLink,
                ...(nextImg ? { imageUrl: nextImg } : {}),
                ...(nextVideo ? { videoUrl: nextVideo } : {}),
              };
            }
            return item;
          });
        }
        if (hasChange) {
          void articleRepository.saveCachedCategoryArticles(next);
          feedService.registerArticles(Array.from(updatedMap.values()));
          return next;
        }
        return prev;
      });
    });
  }, [categorySections]);

  useEffect(() => {
    if (articles.length > 0 || Object.keys(categorySections).length > 0) {
      setIsInitialLoading(false);
      setIsSwitchingFeed(false);
    }
  }, [articles.length, categorySections]);

  useEffect(() => {
    if (prevFeedKeyRef.current !== selectedFeedKey) {
      prevFeedKeyRef.current = selectedFeedKey;
      if (!articles.length) {
        setIsSwitchingFeed(true);
      }
    }
  }, [selectedFeedKey, articles.length]);

  useEffect(() => {
    if (isSwitchingFeed && !isRefreshing) {
      const timer = setTimeout(() => {
        setIsSwitchingFeed(false);
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isSwitchingFeed, isRefreshing]);

  const handleRefreshAll = async (force: boolean = true) => {
    enrichedHomeIdsRef.current.clear();
    setIsSectionsLoading(true);
    setLoadProgress(0.12);
    setLoadingStageText('กำลังเริ่มดึงข้อมูลข่าวสารทุกหมวดหมู่...');
    try {
      await Promise.allSettled([
        refresh(force),
        (async () => {
          if (feedGroups.length > 0) {
            const fresh = await homeSectionsService.fetchAllCategorySections(
              feedGroups,
              (ratio, label) => {
                setLoadProgress(0.15 + ratio * 0.85);
                if (label) {
                  setLoadingStageText(`กำลังอัปเดต${label}...`);
                }
              },
            );
            if (Object.keys(fresh).length > 0) {
              setCategorySections((prev) => {
                const activeKeySet = new Set(feedGroups.map((g) => g.key));
                const prevFlat = Object.values(prev).flat();
                const prevKnownImages = new Map(
                  prevFlat.filter((a) => a.imageUrl).map((a) => [a.id, a.imageUrl]),
                );
                const prevKnownVideos = new Map(
                  prevFlat
                    .map((a) => [a.id, sanitizeVideoUrl(a.videoUrl)] as const)
                    .filter((pair): pair is [string, string] => Boolean(pair[1])),
                );
                const preserved: Record<string, NewsArticle[]> = {};
                for (const [k, list] of Object.entries(fresh)) {
                  if (activeKeySet.has(k)) {
                    preserved[k] = list.map((a) => {
                      const videoUrl = sanitizeVideoUrl(a.videoUrl) ?? prevKnownVideos.get(a.id);
                      const imageUrl = a.imageUrl ?? prevKnownImages.get(a.id);
                      return {
                        ...a,
                        ...(imageUrl ? { imageUrl } : {}),
                        videoUrl,
                      };
                    });
                  }
                }
                void articleRepository.saveCachedCategoryArticles(preserved, Array.from(activeKeySet));
                return preserved;
              });
            }
            setLoadProgress(1);
          }
        })(),
        (async () => {
          try {
            const freshVideos = await videoFeedService.fetchLiveVideos(
              feedGroups,
              resolvedLanguage,
              true,
            );
            if (freshVideos.length > 0) {
              setLiveYouTubeVideos(freshVideos);
            }
          } catch {
            // Non-blocking video feed refresh
          }
        })(),
      ]);
    } finally {
      setIsSectionsLoading(false);
    }
  };

  const handleOpenVideoPlayer = useCallback(
    (videos: HomeVideoEntry[], initialIndex: number = 0) => {
      if (!videos || videos.length === 0) return;
      const validList = videos.filter((v) => sanitizeVideoUrl(v?.article?.videoUrl || v?.article?.link));
      if (validList.length === 0) return;
      const safeIndex = Math.max(0, Math.min(initialIndex, validList.length - 1));
      void showInterstitialAndNavigate(() => {
        navigation.navigate('VideoPlayer', {
          videos: validList,
          initialIndex: safeIndex,
        });
      });
    },
    [navigation],
  );

  const handlePressArticle = (
    item: NewsArticle,
    customArticles?: NewsArticle[],
    categoryKey?: string,
    categoryLabel?: string,
  ) => {
    void showInterstitialAndNavigate(() => {
      let targetArticles = customArticles;
      let resolvedCatKey = categoryKey;
      let resolvedCatLabel = categoryLabel;

      if (!targetArticles || targetArticles.length === 0) {
        for (const [gKey, gList] of Object.entries(categorySections)) {
          if (gList.some((a) => a.id === item.id)) {
            targetArticles = gList;
            resolvedCatKey = gKey;
            const grp = feedGroups.find((g) => g.key === gKey);
            if (grp) resolvedCatLabel = grp.label;
            break;
          }
        }
      }

      if (!targetArticles || targetArticles.length === 0) {
        if (activeGroupKey !== 'all' && activeGroup) {
          targetArticles = filteredArticles;
          resolvedCatKey = activeGroup.key;
          resolvedCatLabel = activeGroup.label;
        } else {
          if (item.author) {
            const authorLower = item.author.toLowerCase();
            const matched = feedGroups.find((g) =>
              g.sources.some(
                (s) =>
                  authorLower.includes(s.label.toLowerCase()) ||
                  s.label.toLowerCase().includes(authorLower),
              ),
            );
            if (matched) {
              resolvedCatKey = matched.key;
              resolvedCatLabel = matched.label;
              if (categorySections[matched.key]?.length > 0) {
                targetArticles = categorySections[matched.key];
              }
            }
          }
        }
      }

      if (!targetArticles || targetArticles.length === 0) {
        targetArticles = filteredArticles;
      }

      navigation.navigate('Article', {
        articleId: item.id,
        article: item,
        articles: targetArticles,
        categoryKey: resolvedCatKey,
        categoryLabel: resolvedCatLabel,
      });
    });
  };

  const handleViewAllCategory = (groupKey: string) => {
    setActiveGroupKey(groupKey);
    const grp = feedGroups.find((g) => g.key === groupKey);
    if (grp?.sources[0]) {
      setSelectedFeedKey(grp.sources[0].key);
    }
    if (grp) {
      void analyticsService.logCategoryView(grp.key, grp.label, 'section_view_all');
    }
  };

  const handleSelectCategoryQuickNav = (groupKey: string) => {
    if (groupKey === 'all') {
      homeScrollRef.current?.scrollToOffset({ offset: 0, animated: true });
      return;
    }
    const grp = feedGroups.find((g) => g.key === groupKey);
    if (grp) {
      void analyticsService.logCategoryView(grp.key, grp.label, 'quick_nav');
    }
    const visibleGroups = orderedHomeGroups.filter(
      (g) => (categorySections[g.key]?.length || 0) > 0,
    );
    const targetIdx = visibleGroups.findIndex((g) => g.key === groupKey);
    if (targetIdx >= 0 && homeScrollRef.current) {
      try {
        homeScrollRef.current.scrollToIndex({
          index: targetIdx,
          animated: true,
          viewOffset: 8,
        });
        return;
      } catch {}
    }
    const y = categoryLayoutsRef.current[groupKey];
    if (y !== undefined) {
      homeScrollRef.current?.scrollToOffset({ offset: Math.max(0, y - 8), animated: true });
    } else {
      handleViewAllCategory(groupKey);
    }
  };

  const handleCategoryTabChange = (key: string) => {
    setActiveGroupKey(key);
    if (key !== 'all') {
      const group = feedGroups.find((g) => g.key === key);
      const firstFeed = group?.sources[0];
      if (firstFeed) setSelectedFeedKey(firstFeed.key);
      if (group) {
        void analyticsService.logCategoryView(group.key, group.label, 'home_tab');
      }
    } else {
      void analyticsService.logCategoryView('all', 'รวมทุกหมวด', 'home_tab');
    }
  };

  const handleSourceSelect = (key: string) => {
    setSelectedFeedKey(key);
  };

  const handleLayoutToggle = () => {
    const next: CardLayoutOption =
      settings.cardLayout === 'compact'
        ? 'magazine'
        : settings.cardLayout === 'magazine'
        ? 'grid'
        : 'compact';
    setCardLayout(next);
  };

  const handleEndReached = () => {
    if (!isRefreshing && hasMore) {
      setVisibleCount((current) => Math.min(current + PAGE_SIZE, filteredArticles.length));
    }
  };

  const setCategoryLayout = useCallback((key: string, y: number) => {
    categoryLayoutsRef.current[key] = y;
  }, []);

  // Hero, highlights, and ticker derived data (respecting visible Home categories)
  const visibleHomeKeySet = useMemo(
    () => new Set(orderedHomeGroups.map((g) => g.key)),
    [orderedHomeGroups],
  );

  const heroArticles = useMemo(() => {
    return homeSectionsService.getFeaturedHeroArticles(categorySections, visibleHomeKeySet);
  }, [categorySections, visibleHomeKeySet]);

  const heroIds = useMemo(() => new Set(heroArticles.map((a) => a.id)), [heroArticles]);

  const highlightArticles = useMemo(() => {
    return homeSectionsService.getTrendingHighlights(
      categorySections,
      heroIds,
      12,
      visibleHomeKeySet,
    );
  }, [categorySections, heroIds, visibleHomeKeySet]);

  const videoArticles = useMemo(() => {
    return homeSectionsService.getVideoArticles(
      categorySections,
      feedGroups,
      visibleHomeKeySet,
      16,
      resolvedLanguage,
      liveYouTubeVideos,
    );
  }, [categorySections, feedGroups, visibleHomeKeySet, resolvedLanguage, liveYouTubeVideos]);

  const tickerArticles = useMemo(() => {
    const visibleSections: Record<string, NewsArticle[]> = {};
    for (const [k, list] of Object.entries(categorySections)) {
      if (visibleHomeKeySet.has(k)) {
        visibleSections[k] = list;
      }
    }
    const target =
      Object.keys(visibleSections).length > 0 ? visibleSections : categorySections;
    return homeSectionsService.getFlashTickerArticles(target, 20);
  }, [categorySections, visibleHomeKeySet]);

  const totalAllArticlesCount = useMemo(() => {
    return orderedHomeGroups.reduce(
      (acc, g) => acc + (categorySections[g.key]?.length || 0),
      0,
    );
  }, [orderedHomeGroups, categorySections]);

  const visibleArticles = filteredArticles.slice(0, visibleCount);
  const hasMore = visibleCount < filteredArticles.length;
  const activeSources = activeGroup?.sources ?? [];
  const isHtmlFeed = selectedFeed.type === 'html';

  const isWaitingForLoading =
    !isHydrated ||
    (!articles.length && (isInitialLoading || isSwitchingFeed || isRefreshing));

  // Top Category Tabs including "หน้าแรก" / "ข่าว" (with pinned categories promoted right after 'all')
  const categoryTabs: UnderlineTabItem[] = useMemo(() => {
    const allVisual = getCategoryVisual('all', undefined, undefined, resolvedLanguage);
    const allTab: UnderlineTabItem = {
      key: 'all',
      label: resolvedLanguage === 'en' ? 'For You' : 'หน้าแรก',
      iconName: allVisual.icon || 'newspaper',
      imageUrl: allVisual.image,
      color: colors.primary,
    };

    const followedSet = new Set(followedCategories);
    const sortedGroups = [
      ...feedGroups.filter((g) => followedSet.has(g.key)),
      ...feedGroups.filter((g) => !followedSet.has(g.key)),
    ];

    const groupTabs: UnderlineTabItem[] = sortedGroups.map((group) => {
      const shortLabel = getCategoryShortLabel(group.key, resolvedLanguage, group.label);
      const icon = GROUP_ICONS[group.key] || 'newspaper';
      const visual = getCategoryVisual(group.key, group.label, group.color, resolvedLanguage);
      return {
        key: group.key,
        label: shortLabel,
        iconName: icon,
        imageUrl: visual.image,
        color: group.color,
        isPinned: followedSet.has(group.key),
      };
    });
    return [allTab, ...groupTabs];
  }, [feedGroups, resolvedLanguage, followedCategories, colors.primary]);

  const isAggregateFeed = useMemo(() => {
    if (activeGroupKey === 'all') return false;
    return (
      selectedFeed.type === 'aggregate' ||
      selectedFeedKey === activeGroup?.sources[0]?.key
    );
  }, [activeGroupKey, selectedFeed.type, selectedFeedKey, activeGroup]);

  // Derived Category Hero, Highlight, Video, Ticker for "ทั้งหมด (All)" of each category
  const categoryHeroArticles = useMemo(() => {
    if (!isAggregateFeed) return [];
    const catArticles = articles.length > 0 ? articles : (categorySections[activeGroupKey] || []);
    const withImages = catArticles.filter((a) => a.imageUrl && a.imageUrl.startsWith('http'));
    if (withImages.length >= 3) {
      return withImages.slice(0, 6);
    }
    return catArticles.slice(0, 6);
  }, [isAggregateFeed, articles, categorySections, activeGroupKey]);

  const categoryHeroIds = useMemo(
    () => new Set(categoryHeroArticles.map((a) => a.id)),
    [categoryHeroArticles],
  );

  const categoryHighlightArticles = useMemo(() => {
    if (!isAggregateFeed) return [];
    const catArticles = articles.length > 0 ? articles : (categorySections[activeGroupKey] || []);
    return catArticles.filter((a) => !categoryHeroIds.has(a.id)).slice(0, 12);
  }, [isAggregateFeed, articles, categorySections, activeGroupKey, categoryHeroIds]);

  const categoryVideoArticles = useMemo(() => {
    if (!isAggregateFeed || !activeGroupKey) return [];
    const catArticles = articles.length > 0 ? articles : (categorySections[activeGroupKey] || []);
    const matchingLive = liveYouTubeVideos.filter((v) => v.categoryKey === activeGroupKey);
    return homeSectionsService.getVideoArticles(
      { [activeGroupKey]: catArticles },
      feedGroups,
      undefined,
      10,
      resolvedLanguage,
      matchingLive,
    );
  }, [
    isAggregateFeed,
    activeGroupKey,
    articles,
    categorySections,
    feedGroups,
    resolvedLanguage,
    liveYouTubeVideos,
  ]);

  const categoryTickerArticles = useMemo(() => {
    if (!isAggregateFeed) return [];
    const catArticles = articles.length > 0 ? articles : (categorySections[activeGroupKey] || []);
    return catArticles.slice(0, 15);
  }, [isAggregateFeed, articles, categorySections, activeGroupKey]);

  const sourceSections = useMemo(() => {
    if (!isAggregateFeed || !activeGroup) return [];
    const childSources = activeGroup.sources.filter(
      (s) => s.type !== 'aggregate' && s.type !== 'html',
    );
    const catArticles = articles.length > 0 ? articles : (categorySections[activeGroupKey] || []);
    const sections: { source: FeedSource; articles: NewsArticle[] }[] = [];
    const assignedIds = new Set<string>();

    for (const source of childSources) {
      const matched = catArticles.filter(
        (a) =>
          !assignedIds.has(a.id) &&
          (a.author?.toLowerCase().includes(source.label.toLowerCase()) ||
            source.label.toLowerCase().includes((a.author || '').toLowerCase()) ||
            (a.link || '').toLowerCase().includes(source.key.toLowerCase())),
      );
      if (matched.length > 0) {
        matched.forEach((a) => assignedIds.add(a.id));
        sections.push({ source, articles: matched });
      }
    }

    return sections;
  }, [isAggregateFeed, activeGroup, articles, categorySections, activeGroupKey]);

  return {
    colors,
    scale,
    isDark,
    resolvedLanguage,
    settings,
    remoteSettings,
    activeGroupKey,
    activeGroup,
    feedGroups,
    orderedHomeGroups,
    categoryTabs,
    selectedFeed,
    selectedFeedKey,
    activeSources,
    isHtmlFeed,
    isAggregateFeed,
    homePrefs,
    followedCategories,
    isHomeCustomizerOpen,
    setIsHomeCustomizerOpen,
    setHomeSectionLayout,
    cycleHomeSectionLayout,
    toggleHomeWidget,
    toggleFollowCategory,
    toggleHideCategory,
    resetHomePreferences,
    articles,
    filteredArticles,
    visibleArticles,
    visibleCount,
    hasMore,
    newArticlesCount,
    readArticlesCount,
    bookmarks,
    lastRefreshNewCount,
    lastUpdated,
    isShowingCachedFeed,
    statusFilter,
    setStatusFilter,
    categorySections,
    isSectionsLoading,
    loadProgress,
    loadingStageText,
    heroArticles,
    highlightArticles,
    videoArticles,
    tickerArticles,
    categoryHeroArticles,
    categoryHighlightArticles,
    categoryVideoArticles,
    categoryTickerArticles,
    sourceSections,
    sourceLayouts,
    setSourceLayout,
    scrollToSource,
    totalAllArticlesCount,
    homeScrollRef,
    flatListRef,
    isRefreshing,
    isInitialLoading,
    isSwitchingFeed,
    isWaitingForLoading,
    hasFetchError,
    handleRefreshAll,
    handlePressArticle,
    handleOpenVideoPlayer,
    handleViewAllCategory,
    handleSelectCategoryQuickNav,
    handleCategoryTabChange,
    handleSourceSelect,
    handleLayoutToggle,
    handleEndReached,
    toggleBookmark,
    markAllAsRead,
    clearFreshCount,
    setCategoryLayout,
  };
}
