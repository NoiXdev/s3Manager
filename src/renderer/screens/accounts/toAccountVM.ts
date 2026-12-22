import type { Account } from '../../../main/storage/accountsRepo';
import type { ProviderId } from '../../../main/s3/providers';
import type { AccountVM } from '../../views/types';

const PROVIDER_VM: Record<ProviderId, AccountVM['provider']> = {
  'amazon-s3': 'aws',
  hetzner: 'hetzner',
  custom: 'custom',
};

/** The view-model provider for a stored provider id. */
export function toProviderKind(provider: ProviderId): AccountVM['provider'] {
  return PROVIDER_VM[provider];
}

export function toAccountVM(account: Account): AccountVM {
  return {
    id: account.id,
    label: account.label,
    provider: toProviderKind(account.provider),
    region: account.region,
    ...(account.endpoint ? { endpoint: account.endpoint } : {}),
  };
}

const PROVIDER_ID: Record<AccountVM['provider'], ProviderId> = {
  aws: 'amazon-s3',
  hetzner: 'hetzner',
  custom: 'custom',
};

/** The provider id the main process stores for a view-model provider. */
export function toProviderId(provider: AccountVM['provider']): ProviderId {
  return PROVIDER_ID[provider];
}
