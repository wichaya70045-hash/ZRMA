'use client';

type EventHandler = (payload: any) => void;

interface RoomSubscription {
  source: EventSource;
  refCount: number;
  eventListeners: Map<string, Set<EventHandler>>;
  boundEvents: Set<string>;
}

const roomSubscriptions = new Map<string, RoomSubscription>();

function ensureEventListener(sub: RoomSubscription, eventName: string) {
  if (sub.boundEvents.has(eventName)) return;
  sub.boundEvents.add(eventName);

  sub.source.addEventListener(eventName, (event: MessageEvent) => {
    const handlers = sub.eventListeners.get(eventName);
    if (!handlers || handlers.size === 0) return;

    let parsed: any = event.data;
    if (typeof event.data === 'string' && event.data.length > 0) {
      try {
        parsed = JSON.parse(event.data);
      } catch {
        parsed = event.data;
      }
    }

    handlers.forEach((fn) => {
      try {
        fn(parsed);
      } catch (err) {
        console.error(`Error handling SSE event "${eventName}":`, err);
      }
    });
  });
}

/**
 * Share a single EventSource connection per room across all components in the tab.
 * Prevents exhausting the browser's HTTP/1.1 6-connection-per-origin limit.
 */
export function subscribeRoomEvents(
  room: string,
  handlers: Record<string, EventHandler>
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let sub = roomSubscriptions.get(room);
  if (!sub) {
    const source = new EventSource(`/api/chat/stream?room=${encodeURIComponent(room)}`);
    sub = {
      source,
      refCount: 0,
      eventListeners: new Map(),
      boundEvents: new Set(),
    };
    roomSubscriptions.set(room, sub);
  }

  sub.refCount += 1;

  const entries = Object.entries(handlers);
  for (const [eventName, fn] of entries) {
    let set = sub.eventListeners.get(eventName);
    if (!set) {
      set = new Set();
      sub.eventListeners.set(eventName, set);
    }
    set.add(fn);
    ensureEventListener(sub, eventName);
  }

  return () => {
    const current = roomSubscriptions.get(room);
    if (!current) return;

    for (const [eventName, fn] of entries) {
      current.eventListeners.get(eventName)?.delete(fn);
    }

    current.refCount -= 1;
    if (current.refCount <= 0) {
      current.source.close();
      roomSubscriptions.delete(room);
    }
  };
}
