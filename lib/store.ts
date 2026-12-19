export interface FeedEntry {
  id: string;
  roundId: number;
  attemptId: number;
  player: `0x${string}`;
  message: string;
  reply: string;
  won: boolean;
  txHash: `0x${string}`;
  releaseHash?: `0x${string}`;
  newPool: string;
  timestamp: number;
}

interface ArenaStore {
  feed: FeedEntry[];
  processedTxs: Set<string>;
  faucetAddresses: Set<string>;
  faucetIps: Set<string>;
}

const globalForArena = globalThis as unknown as {
  __kasayiIknaEtStore?: ArenaStore;
};

export const arenaStore: ArenaStore =
  globalForArena.__kasayiIknaEtStore ??
  (globalForArena.__kasayiIknaEtStore = {
    feed: [],
    processedTxs: new Set<string>(),
    faucetAddresses: new Set<string>(),
    faucetIps: new Set<string>(),
  });

const MAX_FEED_ITEMS = 50;

export function addFeedEntry(entry: FeedEntry) {
  arenaStore.feed.unshift(entry);
  if (arenaStore.feed.length > MAX_FEED_ITEMS) {
    arenaStore.feed.length = MAX_FEED_ITEMS;
  }
}

export function getFeedEntries(): FeedEntry[] {
  return arenaStore.feed;
}
