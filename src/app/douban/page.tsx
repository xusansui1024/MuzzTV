/* eslint-disable no-console,react-hooks/exhaustive-deps */
'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { getDoubanCategories, getDoubanList } from '@/lib/douban.client';
import { DoubanItem } from '@/lib/types';

import DoubanCardSkeleton from '@/components/DoubanCardSkeleton';
import DoubanSelector from '@/components/DoubanSelector';
import PageLayout from '@/components/PageLayout';
import VideoCard from '@/components/VideoCard';

// 扩展类型，支持分组显示
type DisplayItem = DoubanItem & {
  isGroup?: boolean;
  groupItems?: DoubanItem[];
};

// 唯一指纹：用于最终列表的硬去重
const getUniqueKey = (item: DisplayItem) => {
  return item.id ? item.id : `${(item.title || '').trim()}_${item.year || '0'}`;
};

// 分组聚合键：提取标题核心，将同名/不同版本的剧集聚类
// （剥除"泰剧"后缀，使"天生一对泰剧"与"天生一对"合并为同一部）
const getGroupKey = (item: DisplayItem) => {
  return (item.title || '')
    .toLowerCase()
    .replace(
      /[()（].*?[)）]|[\d\s\-:]|hd|高清|未删减|泰剧|泰版|粤语|日语|韩语|美剧/g,
      ''
    )
    .trim();
};

// 各分类（电影/剧集/综艺）最近一次所选的筛选条件，存会话存储；
// 看完影片返回分类页时恢复上次的分区/地区，避免回到默认项。
const filterKey = (t: string) => `doubanFilter:${t}`;

const defaultPrimary = (t: string) => (t === 'movie' ? '热门' : '');
const defaultSecondary = (t: string) =>
  t === 'movie' ? '全部' : t === 'tv' ? 'tv' : t === 'show' ? 'show' : '全部';

const loadSavedFilter = (
  t: string
): { primary?: string; secondary?: string } | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(filterKey(t));
    return raw
      ? (JSON.parse(raw) as { primary?: string; secondary?: string })
      : null;
  } catch {
    return null;
  }
};

function DoubanPageClient() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [doubanData, setDoubanData] = useState<DisplayItem[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<DisplayItem | null>(null); // 控制弹窗
  const [loading, setLoading] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [selectorsReady, setSelectorsReady] = useState(false);

  const loadingRef = useRef<HTMLDivElement>(null);
  const debounceTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // 防止 observer 与滚动兜底在同一时刻重复触发下一页（跳页）
  const moreInFlightRef = useRef(false);

  const type = searchParams.get('type') || 'movie';
  const tag = searchParams.get('tag') || '';
  const custom = searchParams.get('custom') === 'true';
  const name = searchParams.get('name') || '';
  // 选中的分区/地区（二级）与电影分类（一级）同步进 URL，返回上页时随地址一并恢复
  const regionParam = searchParams.get('region') || '';
  const categoryParam = searchParams.get('category') || '';

  const resolvePrimary = (): string => {
    if (categoryParam) return categoryParam;
    const saved = loadSavedFilter(type);
    return saved?.primary ?? defaultPrimary(type);
  };
  const resolveSecondary = (): string => {
    if (regionParam) return regionParam;
    const saved = loadSavedFilter(type);
    return saved?.secondary ?? defaultSecondary(type);
  };

  const [primarySelection, setPrimarySelection] =
    useState<string>(resolvePrimary);
  const [secondarySelection, setSecondarySelection] =
    useState<string>(resolveSecondary);

  // 切换分类（type）或地址栏参数变化时：URL 参数 > 上次保存 > 默认项。
  useEffect(() => {
    setSelectorsReady(false);
    setLoading(true);

    setPrimarySelection(resolvePrimary());
    setSecondarySelection(resolveSecondary());

    const timer = setTimeout(() => setSelectorsReady(true), 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, tag, custom, categoryParam, regionParam]);

  // 用户改动筛选后写入会话存储，观影返回后仍按所选分区展示。
  useEffect(() => {
    if (custom) return;
    try {
      sessionStorage.setItem(
        filterKey(type),
        JSON.stringify({
          primary: primarySelection,
          secondary: secondarySelection,
        })
      );
    } catch {
      // 存储不可用时忽略，不影响浏览
    }
  }, [type, primarySelection, secondarySelection, custom]);

  // 把当前选中项写回地址栏（不刷新页面、不滚动），保证返回/刷新后仍是该分区
  const syncFilterToUrl = (nextPrimary: string, nextSecondary: string) => {
    const params = new URLSearchParams(searchParams.toString());
    if (type === 'movie') params.set('category', nextPrimary);
    params.set('region', nextSecondary);
    router.replace(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const getRequestParams = useCallback(
    (pageStart: number) => ({
      kind:
        type === 'tv' || type === 'show'
          ? ('tv' as const)
          : (type as 'tv' | 'movie'),
      category: type === 'tv' || type === 'show' ? type : primarySelection,
      type: secondarySelection,
      pageLimit: 25,
      pageStart,
    }),
    [type, primarySelection, secondarySelection]
  );

  const fetchData = useCallback(
    async (pageStart: number, isMore: boolean) => {
      try {
        if (isMore) {
          setIsLoadingMore(true);
          moreInFlightRef.current = true;
        } else setLoading(true);

        let rawList: DoubanItem[] = [];

        // 1. 获取基础数据
        if (secondarySelection === 'tv_Thailand') {
          // 泰剧走后端聚合接口（/api/douban/thailand）：
          // 12 个关键词 × 20 个源在服务器端并行搜索、过滤、去重后一次返回，
          // 浏览器只需 1 次请求，避免原来 12 个搜索请求逐个等待造成卡顿。
          // 带版本参数的 URL 用于绕开 CDN / 浏览器里按 URL 缓存的旧数据
          // （评分接入前的那版列表会长期命中旧缓存，导致卡片看不到分数）
          const data = await fetch('/api/douban/thailand?ver=20261128rate', {
            cache: 'no-store',
          }).then((r) => r.json());
          if (data.code === 200) rawList = data.list;
        } else if (custom) {
          const data = await getDoubanList({
            tag,
            type,
            pageLimit: 25,
            pageStart,
          });
          if (data.code === 200) rawList = data.list;
        } else {
          const data = await getDoubanCategories(getRequestParams(pageStart));
          if (data.code === 200) rawList = data.list;
        }

        // 2. 全局清洗：强制对齐所有数据的封面字段，修复封面丢失问题
        rawList.forEach((item) => {
          const src = item as unknown as Record<string, string>;
          item.poster =
            src.poster || src.cover || src.pic || src.thumbnail || '';
        });

        // 3. 全局黑名单过滤（应用到所有分类，而不仅仅是泰剧）
        const blacklist = [
          'AFC',
          '锦标赛',
          '足球',
          '比赛',
          '亚足联',
          '预选赛',
          '世界杯',
          'Logo',
          '积分榜',
          '女足',
          'NBA',
          '亚洲杯',
          '泰国性痴迷',
          '亚运会',
          '男足',
          '回放',
          '世预赛',
          '世预亚',
          '狂野泰国',
          '冲游泰国',
          '到了30岁还是处男',
          '男足',
          '亚残运会',
          '泰国大象医院',
          '冲遊泰国',
          '野性泰国',
          'T台新面孔',
          '泰国72小时粤语',
          '觉醒眼神后',
          '觉醒神眼后',
          '幸存者',
          '空中看泰国',
          '南洋大宝荐',
          '短剧',
          '爽文',
          '微剧',
          'LoveLive',
          'Sunshine',
          '宝石宠物',
          '二次元',
          '动漫',
          '动画',
          '剧场版',
          'REBD',
          '写真',
          'JAV',
          'AV',
          '无码',
          '有码',
          'Adult',
          'Yuria',
          'Yui3',
          'Towa',
          '分手后林先生来泰国了',
          '东盟杯',
          '战爷',
          '你装傻我充楞',
          '跑男',
          '禁忌女孩(日版)',
        ];
        const filteredList = rawList.filter((item) => {
          const title = item.title || '';
          return !blacklist.some((kw) => title.includes(kw));
        });

        // 4. 同名聚合分组逻辑
        const groupMap = new Map<string, DoubanItem[]>();
        filteredList.forEach((item) => {
          const key = getGroupKey(item);
          const arr = groupMap.get(key);
          if (arr) arr.push(item);
          else groupMap.set(key, [item]);
        });

        const processedList: DisplayItem[] = Array.from(groupMap.values()).map(
          (items) => {
            if (items.length > 1)
              return { ...items[0], isGroup: true, groupItems: items };
            return items[0];
          }
        );

        // 5. 更新状态并处理分页
        setDoubanData((prev) => {
          const combined = isMore ? [...prev, ...processedList] : processedList;
          // 最后通过 ID 进行一次硬去重，防止分页重叠
          const finalMap = new Map();
          combined.forEach((item) => finalMap.set(getUniqueKey(item), item));
          return Array.from(finalMap.values()).sort(
            (a, b) => parseInt(b.year || '0') - parseInt(a.year || '0')
          );
        });

        // 泰剧聚合接口一次返回全部合并结果，无需无限滚动
        setHasMore(secondarySelection !== 'tv_Thailand' && rawList.length > 0);
      } catch (err) {
        console.error('加载数据出错:', err);
        // 首次加载失败时清空旧数据：避免切换分类后仍显示上一个分类的内容（看起来像"没反应"）
        if (!isMore) setDoubanData([]);
        setHasMore(false);
      } finally {
        if (isMore) {
          setIsLoadingMore(false);
          moreInFlightRef.current = false;
        } else setLoading(false);
      }
    },
    [type, tag, custom, secondarySelection, getRequestParams]
  );

  useEffect(() => {
    if (!selectorsReady && !custom) return;
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    debounceTimeoutRef.current = setTimeout(() => {
      setCurrentPage(0);
      fetchData(0, false);
    }, 100);
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    };
  }, [
    selectorsReady,
    type,
    tag,
    custom,
    primarySelection,
    secondarySelection,
    fetchData,
  ]);

  useEffect(() => {
    if (currentPage > 0) fetchData(currentPage * 25, true);
  }, [currentPage]);

  useEffect(() => {
    if (!hasMore || isLoadingMore || loading || !loadingRef.current) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !moreInFlightRef.current) {
          moreInFlightRef.current = true;
          setCurrentPage((p) => p + 1);
        }
      },
      // 提前 240px 进入视口即预取下一页，避免滑到底部才等待加载
      { threshold: 0.01, rootMargin: '240px 0px' }
    );
    observer.observe(loadingRef.current);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loading]);

  // 兜底滚动监听：部分内嵌滚动容器 / 旧版 WebView 下 IntersectionObserver
  // 可能不触发，这里再按「底部占位进入可视区」补一次下一页加载。
  useEffect(() => {
    const maybeLoad = () => {
      if (
        !hasMore ||
        isLoadingMore ||
        loading ||
        !loadingRef.current ||
        moreInFlightRef.current
      )
        return;
      const rect = loadingRef.current.getBoundingClientRect();
      if (rect.top <= window.innerHeight + 200) {
        moreInFlightRef.current = true;
        setCurrentPage((p) => p + 1);
      }
    };
    window.addEventListener('scroll', maybeLoad, { passive: true });
    window.addEventListener('resize', maybeLoad);
    maybeLoad();
    return () => {
      window.removeEventListener('scroll', maybeLoad);
      window.removeEventListener('resize', maybeLoad);
    };
  }, [hasMore, isLoadingMore, loading]);

  return (
    <PageLayout activePath={`/douban?type=${type}&tag=${tag}`}>
      <div className='px-4 sm:px-10 py-4 sm:py-8'>
        <div className='mb-6 sm:mb-8 space-y-4'>
          <h1 className='text-2xl sm:text-3xl font-bold'>
            {name ||
              (custom
                ? tag
                : type === 'movie'
                ? '电影'
                : type === 'tv'
                ? '电视剧'
                : '综艺')}
          </h1>
          {!custom && (
            <div className='bg-white/85 dark:bg-gray-900/85 rounded-2xl p-4 border border-gray-200/30 dark:border-gray-700/60 backdrop-blur-sm'>
              <DoubanSelector
                type={type as 'movie' | 'tv' | 'show'}
                primarySelection={primarySelection}
                secondarySelection={secondarySelection}
                onPrimaryChange={(v) => {
                  if (v === primarySelection) return;
                  setPrimarySelection(v);
                  syncFilterToUrl(v, secondarySelection);
                }}
                onSecondaryChange={(v) => {
                  if (v === secondarySelection) return;
                  setSecondarySelection(v);
                  syncFilterToUrl(primarySelection, v);
                }}
              />
            </div>
          )}
        </div>

        <div className='grid grid-cols-3 gap-x-2 gap-y-12 sm:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] sm:gap-x-8 sm:gap-y-20'>
          {loading && doubanData.length === 0
            ? Array.from({ length: 10 }, (_, i) => (
                <DoubanCardSkeleton key={i} />
              ))
            : doubanData.map((item, i) => (
                <div
                  key={`${item.id}-${i}`}
                  className='relative group transition-transform hover:scale-105'
                >
                  {/* 遮罩拦截层：只要是分组节点，这层透明遮罩会吞掉一切点击事件，不让子元素跳转 */}
                  {item.isGroup && (
                    <div
                      className='absolute inset-0 z-50 cursor-pointer'
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setSelectedGroup(item);
                      }}
                    />
                  )}

                  {/* 原生卡片渲染区 */}
                  <div className={item.isGroup ? 'pointer-events-none' : ''}>
                    <VideoCard
                      from='douban'
                      title={item.title}
                      poster={item.poster}
                      douban_id={item.id}
                      rate={item.rate}
                      year={item.year}
                      type={type === 'movie' ? 'movie' : ''}
                    />
                  </div>

                  {/* 分组标识角标已移除：不再显示"N 版本"文字 */}
                </div>
              ))}
        </div>

        {/* 聚合弹窗层 */}
        {selectedGroup && (
          <div
            className='overlay-fade fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4'
            onClick={() => setSelectedGroup(null)}
          >
            <div
              className='bg-white rounded-xl p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto'
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className='text-xl font-bold mb-4'>
                {selectedGroup.title} 的所有版本
              </h2>
              <div className='grid grid-cols-2 sm:grid-cols-3 gap-4'>
                {selectedGroup.groupItems?.map((child, idx) => (
                  <VideoCard
                    key={idx}
                    from='douban'
                    title={child.title}
                    poster={child.poster}
                    douban_id={child.id}
                    rate={child.rate}
                    year={child.year}
                    type={type === 'movie' ? 'movie' : ''}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {hasMore && !loading && <div ref={loadingRef} className='h-20' />}
        {!loading && doubanData.length === 0 && (
          <div className='text-center py-20'>暂无相关内容</div>
        )}
      </div>
    </PageLayout>
  );
}

export default function DoubanPage() {
  return (
    <Suspense>
      <DoubanPageClient />
    </Suspense>
  );
}
