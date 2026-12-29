import type { TracePage, TraceSummary } from '../shared/types';

const MAX_PAGES = 10;

export const identityOf = (user: string) => user.split('/')[0];

export async function loadTimeline(
    fetchPage: (path: string) => Promise<TracePage>,
    source: Record<string, string>,
    user: string,
): Promise<{ traces: TraceSummary[]; isTruncated: boolean }> {
    const identity = identityOf(user);
    const found: TraceSummary[] = [];
    let cursor: Record<string, string> = {};
    let hasMore = true;
    for (let page = 0; page < MAX_PAGES && hasMore; page += 1) {
        const result = await fetchPage(`traces?${new URLSearchParams({ ...source, user: identity, ...cursor })}`);
        found.push(...result.items);
        const oldest = result.items.at(-1);
        hasMore = result.hasMore && Boolean(oldest);
        if (oldest) cursor = { beforeAt: oldest.receivedAt, beforeId: oldest.id };
    }
    const ofUser = found.filter((trace) => identityOf(trace.user) === identity);
    return { traces: ofUser.sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)), isTruncated: hasMore };
}
