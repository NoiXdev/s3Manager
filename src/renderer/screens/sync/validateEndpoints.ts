import type { EndpointVM } from '../../views/types';

/**
 * `identical`: the same account, bucket and prefix. `overlap`: the same bucket and one prefix starts
 * with the other (copying a prefix into itself would never end). Incomplete endpoints are not judged.
 */
export function validateEndpoints(source: EndpointVM, dest: EndpointVM): 'identical' | 'overlap' | null {
  if (!source.accountId || !source.bucket || !dest.accountId || !dest.bucket) return null;
  if (source.accountId !== dest.accountId || source.bucket !== dest.bucket) return null;
  if (source.prefix === dest.prefix) return 'identical';
  if (source.prefix.startsWith(dest.prefix) || dest.prefix.startsWith(source.prefix)) return 'overlap';
  return null;
}
