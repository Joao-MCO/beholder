export interface BlockSummary {
  name: string;
  elapsedMs: number | null;
  error: boolean;
}

export interface TraceSummary {
  id: string;
  receivedAt: string;
  user: string;
  channel: string;
  input: string;
  elapsedMs: number | null;
  error: boolean;
  blocks: BlockSummary[];
}

export interface TracePage {
  items: TraceSummary[];
  hasMore: boolean;
}

export interface Bot {
  botId: string;
  name: string;
  tenant: string;
}

export interface TracingStatus {
  botId: string;
  working: boolean;
  published: boolean;
}

export interface Usage {
  usedMb: number;
  limitMb: number;
}
