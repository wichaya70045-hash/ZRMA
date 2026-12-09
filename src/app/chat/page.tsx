import React from 'react';
import ChatPageClient from '@/components/ChatPageClient';
import { getGhostRooms, getChatMessages } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ChatPage() {
  const [initialGhostRooms, initialGlobalMessages] = await Promise.all([
    getGhostRooms().catch(() => []),
    getChatMessages('global').catch(() => []),
  ]);

  return (
    <ChatPageClient
      initialGhostRooms={initialGhostRooms}
      initialGlobalMessages={initialGlobalMessages}
    />
  );
}
