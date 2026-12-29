export interface BlockSummary {
    name: string;
    elapsedMs: number | null;
    error: boolean;
    warning: boolean;
    trackings?: Tracking[];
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
    trackings?: Tracking[];
}

export interface TracePage {
    items: TraceSummary[];
    hasMore: boolean;
}

export type BotEnvironment = 'production' | 'test';

export interface Bot {
    botId: string;
    name: string;
    tenant: string;
    routerId: string | null;
    environment: BotEnvironment | null;
}

export interface BotSuggestion {
    botId: string;
    name: string;
}

export interface BulkTracingResult {
    botId: string;
    working: boolean;
    published: boolean;
    expiresAt?: string | null;
    error?: string;
}

export interface TracingStatus {
    botId: string;
    working: boolean;
    published: boolean;
    expiresAt?: string | null;
}

export interface BlockErrors {
    botId: string;
    block: string;
    errors: number;
    total: number;
}

export interface Usage {
    usedMb: number;
    limitMb: number;
}

export interface Tracking {
    category: string;
    action: string;
    extras: Record<string, string>;
}

export interface ContextVariable {
    name: string;
    value: string;
    type: string;
}

export interface UserContact {
    identity: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
    extras: Record<string, string>;
}

export interface ContactView {
    identity: string;
    owner: string;
    variables: ContextVariable[];
    contact: UserContact | null;
}
