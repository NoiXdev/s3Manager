import { Badge } from '@noix-dev/brix-react';
import { UI_PROVIDERS } from '../../lib/providers';
import type { AccountVM } from '../types';

type ProviderKind = AccountVM['provider'];

/** The view model says `aws`; the provider registry (and stored accounts) say `amazon-s3`. */
const REGISTRY_ID: Record<ProviderKind, string> = { aws: 'amazon-s3', hetzner: 'hetzner', custom: 'custom' };

export function providerLabel(provider: ProviderKind): string {
  return UI_PROVIDERS.find((p) => p.id === REGISTRY_ID[provider])?.label ?? provider;
}

/** The provider choices, valued by view-model provider and labelled from the registry. */
export const PROVIDER_OPTIONS: { value: ProviderKind; label: string }[] = (
  Object.keys(REGISTRY_ID) as ProviderKind[]
).map((value) => ({ value, label: providerLabel(value) }));

export function ProviderBadge({ provider }: { provider: ProviderKind }) {
  return <Badge>{providerLabel(provider)}</Badge>;
}
