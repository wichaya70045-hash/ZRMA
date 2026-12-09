import React from 'react';
import ThreadDetailClient from '@/components/ThreadDetailClient';
import { getThreadById, getCommentsByThread } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ThreadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [initialThread, initialComments] = await Promise.all([
    getThreadById(id).catch(() => null),
    getCommentsByThread(id).catch(() => []),
  ]);

  return (
    <ThreadDetailClient
      threadId={id}
      initialThread={initialThread}
      initialComments={initialComments}
    />
  );
}
