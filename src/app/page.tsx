import React, { Suspense } from 'react';
import HomeClient from '@/components/HomeClient';
import { getThreads, getChatMessages } from '@/lib/db';
import type { RedditSort, JobType, MarketStatus } from '@/types';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams: Promise<{
    category?: string;
    sort?: string;
    q?: string;
    job_type?: string;
    market_status?: string;
  }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  const rawCat = params.category;
  const initialCategory = rawCat ? rawCat.replace(/^[zr]\//i, '') : 'all';

  const rawSort = params.sort || 'hot';
  const initialSort: RedditSort =
    rawSort === 'breaking' || rawSort === 'new' || rawSort === 'top' || rawSort === 'rising'
      ? rawSort
      : rawSort === 'latest'
      ? 'new'
      : 'hot';

  const initialJobType: 'all' | JobType =
    params.job_type === 'hiring' || params.job_type === 'seeking' ? params.job_type : 'all';

  const initialMarketStatus: 'all' | MarketStatus =
    params.market_status === 'available' || params.market_status === 'sold'
      ? params.market_status
      : 'all';

  const initialQuery = params.q ?? '';

  const [initialThreads, initialChatMessages] = await Promise.all([
    getThreads(
      initialCategory !== 'all' ? initialCategory : undefined,
      initialSort,
      { jobType: initialCategory === 'jobs' && initialJobType !== 'all' ? initialJobType : undefined },
      {
        status:
          initialCategory === 'market' && initialMarketStatus !== 'all'
            ? initialMarketStatus
            : undefined,
      }
    ).catch(() => []),
    getChatMessages('global').catch(() => []),
  ]);

  return (
    <Suspense
      fallback={
        <div className="space-y-3 py-4">
          <div className="h-24 bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.06] rounded-xl animate-pulse" />
          <div className="h-36 bg-white dark:bg-[#101217] border border-zinc-200 dark:border-white/[0.06] rounded-xl animate-pulse" />
        </div>
      }
    >
      <HomeClient
        initialThreads={initialThreads}
        initialChatMessages={initialChatMessages}
        initialCategory={initialCategory}
        initialSort={initialSort}
        initialJobType={initialJobType}
        initialMarketStatus={initialMarketStatus}
        initialQuery={initialQuery}
      />
    </Suspense>
  );
}
