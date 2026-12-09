'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Thread, ChatMessage, RedditSort, JobType, MarketStatus } from '@/types';
import ThreadCard from '@/components/ThreadCard';
import CategoryFilter from '@/components/CategoryFilter';
import CommunitySidebar from '@/components/CommunitySidebar';
import LiveChatBox from '@/components/LiveChatBox';
import PinnedBreakingBanner from '@/components/PinnedBreakingBanner';
import { useSettings } from '@/lib/settings';
import { subscribeRoomEvents } from '@/lib/sseClient';
import { Plus, Radio, FileText } from 'lucide-react';

interface HomeClientProps {
  initialThreads: Thread[];
  initialChatMessages: ChatMessage[];
  initialCategory: string;
  initialSort: RedditSort;
  initialJobType: 'all' | JobType;
  initialMarketStatus: 'all' | MarketStatus;
  initialQuery: string;
}

function buildFilterKey(
  category: string,
  sort: RedditSort,
  jobType: 'all' | JobType,
  marketStatus: 'all' | MarketStatus
) {
  return `${category}|${sort}|${category === 'jobs' ? jobType : 'all'}|${
    category === 'market' ? marketStatus : 'all'
  }`;
}

export default function HomeClient({
  initialThreads,
  initialChatMessages,
  initialCategory,
  initialSort,
  initialJobType,
  initialMarketStatus,
  initialQuery,
}: HomeClientProps) {
  const searchParams = useSearchParams();
  const { settings, updateSetting, isReady } = useSettings();
  const [threads, setThreads] = useState<Thread[]>(initialThreads);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedSort, setSelectedSort] = useState<RedditSort>(initialSort);
  const [selectedJobType, setSelectedJobType] = useState<'all' | JobType>(initialJobType);
  const [selectedMarketStatus, setSelectedMarketStatus] =
    useState<'all' | MarketStatus>(initialMarketStatus);
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [activeTabMobile, setActiveTabMobile] = useState<'threads' | 'chat'>('threads');

  const lastLoadedKeyRef = useRef<string>(
    buildFilterKey(initialCategory, initialSort, initialJobType, initialMarketStatus)
  );

  useEffect(() => {
    const cat = searchParams.get('category');
    const sort = searchParams.get('sort');
    const q = searchParams.get('q');
    const jt = searchParams.get('job_type');
    const ms = searchParams.get('market_status');

    setSelectedCategory(cat ? cat.replace(/^[zr]\//i, '') : 'all');
    if (jt === 'hiring' || jt === 'seeking') {
      setSelectedJobType(jt);
    } else {
      setSelectedJobType('all');
    }

    if (ms === 'available' || ms === 'sold') {
      setSelectedMarketStatus(ms);
    } else {
      setSelectedMarketStatus('all');
    }

    if (sort && ['hot', 'breaking', 'new', 'top', 'rising'].includes(sort)) {
      setSelectedSort(sort as RedditSort);
    } else if (!sort && isReady && settings.defaultSort) {
      setSelectedSort(settings.defaultSort);
    }

    if (q !== null) {
      setSearchQuery(q);
    } else if (!cat && !sort) {
      setSearchQuery('');
    }
  }, [searchParams, settings.defaultSort, isReady]);

  const fetchThreads = useCallback(async (
    cat: string,
    sort: RedditSort,
    jobType: 'all' | JobType,
    marketStatus: 'all' | MarketStatus
  ) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (cat && cat !== 'all') {
        params.append('category', cat);
      }
      if (cat === 'jobs' && (jobType === 'hiring' || jobType === 'seeking')) {
        params.append('job_type', jobType);
      }
      if (cat === 'market' && (marketStatus === 'available' || marketStatus === 'sold')) {
        params.append('market_status', marketStatus);
      }
      params.append('sort', sort);

      const res = await fetch(`/api/threads?${params.toString()}`);
      const data = await res.json();
      if (data.threads) {
        setThreads(data.threads);
      }
    } catch (err) {
      console.error('Error fetching threads:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const nextKey = buildFilterKey(
      selectedCategory,
      selectedSort,
      selectedJobType,
      selectedMarketStatus
    );
    if (nextKey === lastLoadedKeyRef.current) {
      return;
    }
    lastLoadedKeyRef.current = nextKey;
    fetchThreads(selectedCategory, selectedSort, selectedJobType, selectedMarketStatus);
  }, [selectedCategory, selectedSort, selectedJobType, selectedMarketStatus, fetchThreads]);

  useEffect(() => {
    return subscribeRoomEvents('global', {
      new_thread: (newThread: Thread) => {
        setThreads((prev) => {
          if (prev.some((t) => t.id === newThread.id)) return prev;
          return [newThread, ...prev];
        });
      },
      content_hidden: (payload: { target_type?: string; id?: string }) => {
        if (payload?.target_type === 'thread' && payload.id) {
          setThreads((prev) =>
            prev.map((t) => (t.id === payload.id ? { ...t, is_hidden: 1 } : t))
          );
        }
      },
    });
  }, []);

  const filteredThreads = threads.filter((t) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const matchesJob = t.job
      ? (t.job.skills || []).some((s) => s.toLowerCase().includes(q)) ||
        Boolean(t.job.budget && t.job.budget.toLowerCase().includes(q)) ||
        Boolean(t.job.work_mode && t.job.work_mode.toLowerCase().includes(q))
      : false;
    const matchesMarket = t.market
      ? Boolean(t.market.item_name && t.market.item_name.toLowerCase().includes(q)) ||
        Boolean(t.market.price && t.market.price.toLowerCase().includes(q)) ||
        Boolean(t.market.location && t.market.location.toLowerCase().includes(q)) ||
        Boolean(t.market.condition && t.market.condition.toLowerCase().includes(q))
      : false;
    return (
      t.title.toLowerCase().includes(q) ||
      t.content.toLowerCase().includes(q) ||
      t.author_alias.toLowerCase().includes(q) ||
      t.category.toLowerCase().includes(q) ||
      matchesJob ||
      matchesMarket
    );
  });

  return (
    <div className="space-y-4 w-full max-w-full overflow-hidden">
      {/* Mobile Segmented Switcher */}
      <div className="flex lg:hidden bg-zinc-200/70 dark:bg-black/40 p-1 rounded-lg border border-zinc-300/70 dark:border-white/[0.06] text-xs">
        <button
          onClick={() => setActiveTabMobile('threads')}
          className={`flex-1 py-1.5 rounded font-medium transition-colors ${
            activeTabMobile === 'threads'
              ? 'bg-red-600 text-white font-semibold shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          ฟีดโพสต์ ({filteredThreads.length})
        </button>
        <button
          onClick={() => setActiveTabMobile('chat')}
          className={`flex-1 py-1.5 rounded font-medium flex items-center justify-center gap-1.5 transition-colors ${
            activeTabMobile === 'chat'
              ? 'bg-yellow-400 text-zinc-950 font-bold shadow-sm'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
          }`}
        >
          <Radio
            size={12}
            className={
              activeTabMobile === 'chat' ? 'text-zinc-950' : 'text-amber-600 dark:text-yellow-400'
            }
          />
          <span>ห้องแชทสด</span>
        </button>
      </div>

      {/* Main Grid: Feed (Left 8 cols) & Community Sidebar (Right 4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start w-full max-w-full">
        {/* Left Column: Feed and Controls */}
        <section
          className={`lg:col-span-8 space-y-3.5 min-w-0 w-full ${
            activeTabMobile === 'chat' ? 'hidden lg:block' : 'block'
          }`}
        >
          <CategoryFilter
            selectedCategory={selectedCategory}
            onSelectCategory={(cat) => {
              setSelectedCategory(cat);
              if (cat !== 'jobs') setSelectedJobType('all');
              if (cat !== 'market') setSelectedMarketStatus('all');
            }}
            selectedSort={selectedSort}
            onSelectSort={(sort) => setSelectedSort(sort as RedditSort)}
            selectedJobType={selectedJobType}
            onSelectJobType={setSelectedJobType}
            selectedMarketStatus={selectedMarketStatus}
            onSelectMarketStatus={setSelectedMarketStatus}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            layout={settings.feedLayout}
            onLayoutChange={(l) => updateSetting('feedLayout', l)}
            threadCount={filteredThreads.length}
          />

          {(selectedCategory === 'all' || selectedCategory === 'breaking') && (
            <PinnedBreakingBanner
              pinnedThread={
                filteredThreads.find((t) => t.is_pinned === 1 && t.category === 'breaking') || null
              }
            />
          )}

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.06] rounded-xl p-4 animate-pulse space-y-2.5"
                >
                  <div className="h-3 bg-zinc-200 dark:bg-white/[0.06] rounded w-1/4"></div>
                  <div className="h-4 bg-zinc-200 dark:bg-white/[0.06] rounded w-3/4"></div>
                  <div className="h-3 bg-zinc-200 dark:bg-white/[0.06] rounded w-full"></div>
                </div>
              ))}
            </div>
          ) : filteredThreads.length === 0 ? (
            <div className="bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.07] rounded-xl p-8 text-center space-y-3">
              <div className="w-10 h-10 rounded-lg bg-zinc-100 dark:bg-white/[0.04] text-zinc-500 dark:text-zinc-400 flex items-center justify-center mx-auto border border-zinc-200 dark:border-white/[0.08]">
                <FileText size={18} />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-200">
                ไม่พบโพสต์ที่ตรงกับเงื่อนไข
              </h3>
              <p className="text-xs text-zinc-500 max-w-sm mx-auto leading-relaxed">
                อาจยังไม่มีโพสต์ในหมวดหมู่นี้ หรือกระทู้อาจหมดอายุและถูกลบทำลายไปแล้วตามนโยบายความเป็นส่วนตัว
              </p>
              <div className="pt-2">
                <Link href="/new" className="btn-secondary text-xs hover:border-red-500/40">
                  <Plus size={13} className="text-red-500 dark:text-red-400" />
                  <span>สร้างโพสต์แรกเลย</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className={settings.feedLayout === 'compact' ? 'space-y-1.5' : 'space-y-3'}>
              {filteredThreads.map((thread) => (
                <ThreadCard
                  key={thread.id}
                  thread={thread}
                  layout={settings.feedLayout}
                  onVoteChange={(id, newScore) => {
                    setThreads((prev) =>
                      prev.map((t) => (t.id === id ? { ...t, score: newScore } : t))
                    );
                  }}
                  onThreadDeleted={(id) => {
                    setThreads((prev) => prev.filter((t) => t.id !== id));
                  }}
                  onThreadUpdated={(updated) => {
                    setThreads((prev) =>
                      prev.map((t) => (t.id === updated.id ? updated : t))
                    );
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Right Column: Single LiveChatBox & CommunitySidebar (reordered via CSS on mobile vs desktop) */}
        <aside
          className={`lg:col-span-4 lg:sticky lg:top-16 flex flex-col gap-4 ${
            activeTabMobile === 'threads' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="order-2 lg:order-1">
            <CommunitySidebar
              currentCategory={selectedCategory}
              onSelectCategory={(cat) => setSelectedCategory(cat)}
            />
          </div>

          <div className="order-1 lg:order-2">
            <LiveChatBox
              roomId="global"
              title="z/lounge ห้องแชทสด"
              initialMessages={initialChatMessages}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
