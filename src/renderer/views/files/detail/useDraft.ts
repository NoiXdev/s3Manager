import { useState } from 'react';

/**
 * A local copy of `source` to edit. It starts from `source` and starts over whenever `source` is a
 * different value (a saved object comes back from the parent, or another object is shown), so
 * callers must hand in a stable reference. `dirty` is true once the draft was written to.
 */
export function useDraft<T>(source: T): { draft: T; setDraft: (next: T | ((prev: T) => T)) => void; dirty: boolean } {
  const [state, setState] = useState({ source, draft: source, dirty: false });
  let current = state;
  if (state.source !== source) {
    current = { source, draft: source, dirty: false };
    setState(current);
  }
  const setDraft = (next: T | ((prev: T) => T)) => {
    setState((prev) => {
      const base = prev.source === source ? prev : { source, draft: source, dirty: false };
      return { ...base, draft: typeof next === 'function' ? (next as (prev: T) => T)(base.draft) : next, dirty: true };
    });
  };
  return { draft: current.draft, setDraft, dirty: current.dirty };
}
