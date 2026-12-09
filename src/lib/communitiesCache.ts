'use client';

import type { Community } from '@/types';

const CACHE_TTL_MS = 30_000;

let cachedCommunities: Community[] | null = null;
let cachedAt = 0;
let inflightRequest: Promise<Community[]> | null = null;
const subscribers = new Set<(communities: Community[]) => void>();

function notifySubscribers(list: Community[]) {
  subscribers.forEach((cb) => {
    try {
      cb(list);
    } catch {
      // ignore
    }
  });
}

export function seedCommunitiesCache(communities: Community[]): void {
  if (!Array.isArray(communities) || communities.length === 0) return;
  cachedCommunities = communities;
  cachedAt = Date.now();
  notifySubscribers(communities);
}

export function subscribeCommunitiesCache(
  cb: (communities: Community[]) => void
): () => void {
  subscribers.add(cb);
  if (cachedCommunities) {
    cb(cachedCommunities);
  }
  return () => {
    subscribers.delete(cb);
  };
}

export function upsertCommunityInCache(newComm: Community): void {
  const base = cachedCommunities || [];
  const next = [newComm, ...base.filter((c) => c.name !== newComm.name)];
  cachedCommunities = next;
  cachedAt = Date.now();
  notifySubscribers(next);
}

/**
 * Deduplicated fetch for /api/communities across LeftSidebar, CategoryFilter,
 * CommunitySidebar, and Navbar search so the endpoint is hit once instead of 3-4 times.
 */
export async function fetchCommunitiesCached(force = false): Promise<Community[]> {
  const now = Date.now();
  if (!force && cachedCommunities && now - cachedAt < CACHE_TTL_MS) {
    return cachedCommunities;
  }

  if (inflightRequest) {
    return inflightRequest;
  }

  inflightRequest = fetch('/api/communities')
    .then((res) => res.json())
    .then((data) => {
      const list = Array.isArray(data?.communities) ? (data.communities as Community[]) : [];
      if (list.length > 0 || !cachedCommunities) {
        cachedCommunities = list;
        cachedAt = Date.now();
        notifySubscribers(list);
      }
      return cachedCommunities || [];
    })
    .catch(() => cachedCommunities || [])
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}
