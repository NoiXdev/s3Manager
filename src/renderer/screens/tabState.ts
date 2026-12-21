import type { TabState } from '../views/shared/TabGate';

/** Data wins over a later failed refetch: it was read, and is still what the forms edit. */
export function tabStateOf(query: { data: unknown; isError: boolean; error: unknown }): TabState {
  if (query.data !== undefined) return { state: 'ready' };
  return query.isError ? { state: 'error', message: (query.error as Error).message } : { state: 'loading' };
}
