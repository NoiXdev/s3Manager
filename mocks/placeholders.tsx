import type { ComponentType } from 'react';
import type { AccountVM, BucketVM, MockState, Section } from '../src/renderer/views/types';

/** State the mock app owns and hands to every section. */
export interface SectionProps {
  mockState: MockState;
  account: AccountVM | null;
  bucket: BucketVM | null;
  prefix: string;
  selection: string[];
  setSection: (section: Section) => void;
  setAccountId: (id: string) => void;
  setBucketName: (name: string | null) => void;
  setPrefix: (prefix: string) => void;
  setSelection: (keys: string[]) => void;
}

function makePlaceholder(title: string, task: number): ComponentType<SectionProps> {
  function Placeholder({ mockState, account, bucket, prefix, selection }: SectionProps) {
    return (
      <div className="p-6" data-testid={`placeholder-${title}`}>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="opacity-70">Placeholder - replaced by the view built in Task {task}.</p>
        <dl className="mt-4 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <dt>mockState</dt>
          <dd>{mockState}</dd>
          <dt>account</dt>
          <dd>{account?.label ?? '-'}</dd>
          <dt>bucket</dt>
          <dd>{bucket?.name ?? '-'}</dd>
          <dt>prefix</dt>
          <dd>{JSON.stringify(prefix)}</dd>
          <dt>selection</dt>
          <dd>{JSON.stringify(selection)}</dd>
        </dl>
      </div>
    );
  }
  Placeholder.displayName = `${title}Placeholder`;
  return Placeholder;
}

export const DashboardPlaceholder = makePlaceholder('Dashboard', 8);
export const FilesPlaceholder = makePlaceholder('Files', 6);
export const BucketSettingsPlaceholder = makePlaceholder('Bucket settings', 7);
export const SyncPlaceholder = makePlaceholder('Sync', 7);
export const AccountsPlaceholder = makePlaceholder('Accounts', 8);
export const SettingsPlaceholder = makePlaceholder('Settings', 9);
