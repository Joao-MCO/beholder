import type { TracePage, TraceSummary } from '../shared/types';

/** Inserções concorrentes podem aparecer fora de ordem: cada consulta relê esta janela. */
export const OVERLAP_MS = 10_000;

const newestFirst = (a: TraceSummary, b: TraceSummary) =>
  b.receivedAt.localeCompare(a.receivedAt) || b.id.localeCompare(a.id);

export function mergeTraces(current: TraceSummary[], incoming: TraceSummary[]): TraceSummary[] {
  const known = new Set(current.map((t) => t.id));
  const fresh = incoming.filter((t) => !known.has(t.id));
  return fresh.length ? [...current, ...fresh].sort(newestFirst) : current;
}

export async function fetchSince(
  current: TraceSummary[],
  fetchPage: (cursor: Record<string, string>) => Promise<TracePage>,
): Promise<TraceSummary[]> {
  const newest = current[0]?.receivedAt;
  let cursor: Record<string, string> = {
    afterAt: new Date(newest ? Date.parse(newest) - OVERLAP_MS : 0).toISOString(),
  };
  const found: TraceSummary[] = [];
  for (;;) {
    const page = await fetchPage(cursor);
    found.push(...page.items);
    const last = page.items.at(-1);
    if (!page.hasMore || !last) return found;
    cursor = { afterAt: last.receivedAt, afterId: last.id };
  }
}
