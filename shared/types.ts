export interface BlockSummary {
  name: string;
  elapsedMs: number | null;
  error: boolean;
  warning: boolean;
}

export interface TraceSummary {
  id: string;
  botId: string;
  receivedAt: string;
  user: string;
  channel: string;
  input: string;
  elapsedMs: number | null;
  error: boolean;
  warning: boolean;
  actionCount: number;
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
  routerId: string | null;
}

export interface BotSuggestion {
  botId: string;
  name: string;
}

export interface BulkTracingResult {
  botId: string;
  working: boolean;
  published: boolean;
  error?: string;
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
