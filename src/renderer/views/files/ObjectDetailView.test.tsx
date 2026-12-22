import { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrixProviders } from '../../brix/BrixProviders';
import type { GrantVM, MetadataVM, ObjectVM, RetentionVM, VersionVM } from '../types';
import { ObjectDetailView, type ObjectDetailProps, type DetailStatus, type DetailTab } from './ObjectDetailView';

// Radix primitives call these; jsdom lacks them.
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}
if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => undefined;
if (typeof Element.prototype.hasPointerCapture !== 'function') Element.prototype.hasPointerCapture = () => false;

const OBJECT: ObjectVM = {
  key: 'über/Straße #1 & 2.csv',
  name: 'Straße #1 & 2.csv',
  kind: 'object',
  size: 9_320,
  lastModified: '2026-01-15T09:32:00.000Z',
  storageClass: 'STANDARD',
  etag: '"9b2cf535f27731c974343645a3985328"',
  contentType: 'text/csv',
  public: false,
};

const VERSIONS: VersionVM[] = [
  { id: 'v-latest', lastModified: '2026-01-15T09:32:00.000Z', size: 9_320, latest: true, deleteMarker: false },
  { id: 'v-marker', lastModified: '2026-01-14T09:32:00.000Z', size: 0, latest: false, deleteMarker: true },
  { id: 'v-old', lastModified: '2026-01-13T09:32:00.000Z', size: 8_000, latest: false, deleteMarker: false },
];

const OWNER: GrantVM = { grantee: 'owner-canonical-id', type: 'canonical', permission: 'FULL_CONTROL' };
const EVERYONE: GrantVM = {
  grantee: 'http://acs.amazonaws.com/groups/global/AllUsers',
  type: 'group',
  permission: 'READ',
};

const METADATA: MetadataVM = {
  contentType: 'text/csv',
  cacheControl: 'max-age=60',
  contentDisposition: '',
  custom: [
    { key: 'author', value: 'Mara' },
    { key: 'team', value: 'ops' },
  ],
};

const RETENTION: RetentionVM = { mode: null, until: null, legalHold: false };

const READY: DetailStatus = {
  versions: { state: 'ready' },
  permissions: { state: 'ready' },
  metadata: { state: 'ready' },
  retention: { state: 'ready' },
};

type Data = Omit<ObjectDetailProps, 'tab' | 'onTabChange'>;

function baseData(overrides: Partial<Data> = {}): Data {
  return {
    object: OBJECT,
    versions: VERSIONS,
    grants: [OWNER, EVERYONE],
    metadata: METADATA,
    retention: RETENTION,
    objectLockEnabled: true,
    status: READY,
    on: {
      download: vi.fn(),
      copyUrl: vi.fn(),
      togglePublic: vi.fn(),
      restoreVersion: vi.fn(),
      deleteVersion: vi.fn(),
      downloadVersion: vi.fn(),
      saveGrants: vi.fn(),
      saveMetadata: vi.fn(),
      applyRetention: vi.fn(),
      toggleLegalHold: vi.fn(),
      close: vi.fn(),
    },
    ...overrides,
  };
}

function baseProps(overrides: Partial<ObjectDetailProps> = {}): ObjectDetailProps {
  return { tab: 'details', onTabChange: vi.fn(), ...baseData(), ...overrides };
}

/** Owns the tab like the mock does, so clicking a tab really shows its panel. */
function Harness({ initial = 'details', ...props }: Data & { initial?: DetailTab }) {
  const [tab, setTab] = useState<DetailTab>(initial);
  return <ObjectDetailView {...props} tab={tab} onTabChange={setTab} />;
}

function renderDetail(overrides: Partial<Data> = {}, initial: DetailTab = 'details') {
  const props = baseData(overrides);
  const utils = render(
    <BrixProviders language="en">
      <Harness {...props} initial={initial} />
    </BrixProviders>,
  );
  return { props, ...utils };
}

const panel = (name: string) => screen.getByTestId(`tabpanel-${name}`);

describe('ObjectDetailView', () => {
  it('names the object in the heading and closes through the close button', async () => {
    const { props } = renderDetail();
    expect(screen.getByRole('heading', { name: 'Straße #1 & 2.csv' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.on.close).toHaveBeenCalledTimes(1);
  });

  it('draws the five tabs, and an inert retention panel when object lock is off', async () => {
    renderDetail({ objectLockEnabled: false });
    const tabs = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Details', 'Versions', 'Permissions', 'Metadata', 'Retention']);
    await userEvent.click(screen.getByRole('tab', { name: 'Retention' }));
    expect(within(panel('retention')).getByText(/object lock is not enabled/i)).toBeInTheDocument();
    expect(within(panel('retention')).queryByRole('switch')).toBeNull();
    expect(within(panel('retention')).queryByRole('radio')).toBeNull();
    expect(within(panel('retention')).queryByRole('button', { name: 'Apply retention' })).toBeNull();
  });

  it('wraps the tab bar instead of scrolling, so Retention is never cut off in the narrow panel', () => {
    renderDetail();
    const list = screen.getByRole('tablist');
    expect(list.className).toContain('flex-wrap');
    expect(list.className).not.toContain('overflow-x-auto');
  });

  describe('tabs whose data is not read', () => {
    const only = (tab: keyof DetailStatus, state: DetailStatus[typeof tab]): DetailStatus => ({ ...READY, [tab]: state });

    it('shows a loading line and no form or actions while loading', () => {
      renderDetail({ status: { versions: { state: 'loading' }, permissions: { state: 'loading' }, metadata: { state: 'loading' }, retention: { state: 'loading' } } }, 'metadata');
      for (const name of ['versions', 'permissions', 'metadata', 'retention']) {
        expect(within(panel(name)).getByText('Loading…')).toBeInTheDocument();
      }
      expect(screen.queryByRole('button', { name: 'Save metadata' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Save permissions' })).toBeNull();
      expect(screen.queryByRole('textbox', { name: 'Content-Type' })).toBeNull();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByRole('radio')).toBeNull();
    });

    it.each([
      ['metadata', 'Save metadata'],
      ['permissions', 'Save permissions'],
    ] as const)('shows the %s error instead of the form', (tab, save) => {
      renderDetail({ status: only(tab, { state: 'error', message: 'AccessDenied: nope' }) }, tab);
      expect(within(panel(tab)).getByText('AccessDenied: nope')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: save })).toBeNull();
    });

    it('shows the versions error, not the empty state', () => {
      renderDetail({ versions: [], status: only('versions', { state: 'error', message: 'AccessDenied: nope' }) }, 'versions');
      expect(within(panel('versions')).getByText('AccessDenied: nope')).toBeInTheDocument();
      expect(within(panel('versions')).queryByText(/no versions found/i)).toBeNull();
    });

    it('shows the retention error and no picker, but the inert note when object lock is off', () => {
      const failed = only('retention', { state: 'error', message: 'AccessDenied: nope' });
      const { unmount } = renderDetail({ status: failed }, 'retention');
      expect(within(panel('retention')).getByText('AccessDenied: nope')).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Retain until' })).toBeNull();
      unmount();
      renderDetail({ status: failed, objectLockEnabled: false }, 'retention');
      expect(within(panel('retention')).getByText(/object lock is not enabled/i)).toBeInTheDocument();
    });
  });

  it('reports a tab change to the parent', async () => {
    const onTabChange = vi.fn();
    render(
      <BrixProviders language="en">
        <ObjectDetailView {...baseProps({ onTabChange })} />
      </BrixProviders>,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Versions' }));
    expect(onTabChange).toHaveBeenCalledWith('versions');
  });

  describe('details tab', () => {
    it('lists key, size, content type and ETag, with a copy button for the key', () => {
      renderDetail();
      const details = within(panel('details'));
      expect(details.getByText('über/Straße #1 & 2.csv')).toBeInTheDocument();
      expect(details.getByText('9.1 KB')).toBeInTheDocument();
      expect(details.getByText('text/csv')).toBeInTheDocument();
      expect(details.getByText('"9b2cf535f27731c974343645a3985328"')).toBeInTheDocument();
      expect(details.getByRole('button', { name: /copy key/i })).toBeInTheDocument();
    });

    it('runs download and copy URL', async () => {
      const { props } = renderDetail();
      await userEvent.click(screen.getByRole('button', { name: 'Download' }));
      await userEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
      expect(props.on.download).toHaveBeenCalledTimes(1);
      expect(props.on.copyUrl).toHaveBeenCalledTimes(1);
    });

    it('asks before making an object public, and only then toggles', async () => {
      const { props } = renderDetail();
      await userEvent.click(screen.getByRole('switch', { name: 'Public access' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Make this object publicly readable by anyone?');
      expect(props.on.togglePublic).not.toHaveBeenCalled();
      await userEvent.click(screen.getByRole('button', { name: 'Make public' }));
      expect(props.on.togglePublic).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('does not toggle when the public question is cancelled', async () => {
      const { props } = renderDetail();
      await userEvent.click(screen.getByRole('switch', { name: 'Public access' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(props.on.togglePublic).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('makes a public object private without asking', async () => {
      const { props } = renderDetail({ object: { ...OBJECT, public: true } });
      await userEvent.click(screen.getByRole('switch', { name: 'Public access' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(props.on.togglePublic).toHaveBeenCalledTimes(1);
    });

    it('shows unavailable and keeps the switch shut when visibility is unknown', async () => {
      const { props } = renderDetail({ object: { ...OBJECT, public: null } });
      const toggle = screen.getByRole('switch', { name: 'Public access' });
      expect(toggle).toHaveAttribute('aria-disabled', 'true');
      expect(within(panel('details')).getAllByText('unavailable').length).toBeGreaterThan(0);
      await userEvent.click(toggle);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(props.on.togglePublic).not.toHaveBeenCalled();
    });
  });

  describe('versions tab', () => {
    async function openMenu(versionId: string) {
      const row = within(panel('versions')).getByText(versionId).closest('tr')!;
      await userEvent.click(within(row).getByRole('button', { name: /actions for/i }));
    }

    it('keeps the size column whole and cuts the version id text instead', () => {
      renderDetail({}, 'versions');
      const table = within(panel('versions')).getByRole('table');
      const row = within(table).getByText('v-old').closest('tr')!;
      const sizeCell = within(row).getAllByRole('cell').find((cell) => cell.textContent === '7.8 KB')!;
      expect(sizeCell).toBeDefined();
      expect(sizeCell.querySelector('.truncate')).toBeNull();
      expect(sizeCell.className).not.toContain('max-w-0');
      expect(within(table).getByRole('columnheader', { name: 'Size' })).toBeInTheDocument();
      // the id text is the part that gives way, so the badges next to it stay whole
      expect(within(row).getByText('v-old').className).toContain('truncate');
    });

    it('marks the latest version and the delete marker', async () => {
      renderDetail({}, 'versions');
      const versions = within(panel('versions'));
      expect(versions.getByText('latest')).toBeInTheDocument();
      expect(versions.getByText('deleted')).toBeInTheDocument();
    });

    it('offers restore only for an older, non-marker version', async () => {
      const { props } = renderDetail({}, 'versions');
      await openMenu('v-latest');
      expect(screen.queryByRole('menuitem', { name: 'Restore' })).toBeNull();
      await userEvent.keyboard('{Escape}');
      await openMenu('v-marker');
      expect(screen.queryByRole('menuitem', { name: 'Restore' })).toBeNull();
      await userEvent.keyboard('{Escape}');
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
      expect(props.on.restoreVersion).toHaveBeenCalledWith('v-old');
    });

    it('deletes a version only after the confirm dialog is answered', async () => {
      const { props } = renderDetail({}, 'versions');
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveTextContent('Permanently delete this version? This cannot be undone.');
      expect(props.on.deleteVersion).not.toHaveBeenCalled();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Delete version' }));
      expect(props.on.deleteVersion).toHaveBeenCalledWith('v-old');
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('does not delete when the question is cancelled', async () => {
      const { props } = renderDetail({}, 'versions');
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(props.on.deleteVersion).not.toHaveBeenCalled();
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('removes a delete marker through its own question', async () => {
      const { props } = renderDetail({}, 'versions');
      await openMenu('v-marker');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Remove marker' }));
      expect(screen.getByRole('alertdialog')).toHaveTextContent(
        'Remove the delete marker and restore the previous version as current?',
      );
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove marker' }));
      expect(props.on.deleteVersion).toHaveBeenCalledWith('v-marker');
    });

    it('downloads a version, but offers no download for a delete marker', async () => {
      const { props } = renderDetail({}, 'versions');
      await openMenu('v-marker');
      expect(screen.queryByRole('menuitem', { name: 'Download' })).toBeNull();
      await userEvent.keyboard('{Escape}');
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Download' }));
      expect(props.on.downloadVersion).toHaveBeenCalledWith('v-old');
    });

    it('says so when there are no versions', () => {
      renderDetail({ versions: [] }, 'versions');
      expect(within(panel('versions')).getByText(/no versions found/i)).toBeInTheDocument();
    });
  });

  describe('permissions tab', () => {
    it('names well-known groups and keeps other grantees as given', () => {
      renderDetail({}, 'permissions');
      const permissions = within(panel('permissions'));
      const table = permissions.getByRole('table', { name: 'Permissions' });
      expect(within(table).getByText('Everyone (public)')).toBeInTheDocument();
      expect(within(table).getByText('owner-canonical-id')).toBeInTheDocument();
    });

    it('keeps a draft: removes a grant, adds one, and saves the result', async () => {
      const { props } = renderDetail({}, 'permissions');
      const permissions = within(panel('permissions'));
      expect(permissions.getByRole('button', { name: 'Save permissions' })).toBeDisabled();

      const table = () => within(permissions.getByRole('table', { name: 'Permissions' }));
      const row = table().getByText('Everyone (public)').closest('tr')!;
      await userEvent.click(within(row).getByRole('button', { name: /actions for/i }));
      await userEvent.click(screen.getByRole('menuitem', { name: 'Remove grant' }));
      expect(table().queryByText('Everyone (public)')).toBeNull();
      expect(props.on.saveGrants).not.toHaveBeenCalled();

      await userEvent.click(permissions.getByRole('button', { name: 'Add' }));
      expect(table().getByText('Everyone (public)')).toBeInTheDocument();

      await userEvent.click(permissions.getByRole('button', { name: 'Save permissions' }));
      expect(props.on.saveGrants).toHaveBeenCalledWith([OWNER, EVERYONE]);
    });

    it('adds a canonical grantee with an optional display name', async () => {
      const { props } = renderDetail({ grants: [OWNER] }, 'permissions');
      const permissions = within(panel('permissions'));
      await userEvent.click(permissions.getByRole('combobox', { name: 'Grantee type' }));
      await userEvent.click(screen.getByRole('option', { name: 'Canonical User' }));
      await userEvent.type(permissions.getByRole('textbox', { name: 'Canonical user ID' }), 'abc123');
      await userEvent.type(permissions.getByRole('textbox', { name: 'Display name' }), 'Mara');
      await userEvent.click(permissions.getByRole('button', { name: 'Add' }));
      expect(within(permissions.getByRole('table', { name: 'Permissions' })).getByText('Mara')).toBeInTheDocument();
      await userEvent.click(permissions.getByRole('button', { name: 'Save permissions' }));
      expect(props.on.saveGrants).toHaveBeenCalledWith([
        OWNER,
        { grantee: 'abc123', type: 'canonical', permission: 'READ', displayName: 'Mara' },
      ]);
    });

    it('adds an email grantee only when an address is typed', async () => {
      const { props } = renderDetail({ grants: [OWNER] }, 'permissions');
      const permissions = within(panel('permissions'));
      await userEvent.click(permissions.getByRole('combobox', { name: 'Grantee type' }));
      await userEvent.click(screen.getByRole('option', { name: 'Email' }));
      const add = permissions.getByRole('button', { name: 'Add' });
      expect(add).toBeDisabled();
      await userEvent.type(permissions.getByRole('textbox', { name: 'Grantee' }), 'mara@example.com');
      expect(add).toBeEnabled();
      await userEvent.click(add);
      await userEvent.click(permissions.getByRole('button', { name: 'Save permissions' }));
      expect(props.on.saveGrants).toHaveBeenCalledWith([
        OWNER,
        { grantee: 'mara@example.com', type: 'email', permission: 'READ' },
      ]);
    });
  });

  describe('metadata tab', () => {
    const keyField = (n: number) => within(panel('metadata')).getByRole('textbox', { name: `Name, row ${n}` });

    it('starts clean: save is off until something changes', () => {
      renderDetail({}, 'metadata');
      const metadata = within(panel('metadata'));
      expect(metadata.getByRole('textbox', { name: 'Content-Type' })).toHaveValue('text/csv');
      expect(metadata.getByRole('textbox', { name: 'Cache-Control' })).toHaveValue('max-age=60');
      expect(keyField(1)).toHaveValue('author');
      expect(metadata.getByRole('button', { name: 'Save metadata' })).toBeDisabled();
    });

    it('saves the edited draft with trimmed keys and without blank rows', async () => {
      const { props } = renderDetail({}, 'metadata');
      const metadata = within(panel('metadata'));
      const cache = metadata.getByRole('textbox', { name: 'Cache-Control' });
      await userEvent.clear(cache);
      await userEvent.type(cache, 'no-store');
      await userEvent.click(metadata.getByRole('button', { name: /add a row/i }));
      await userEvent.type(keyField(3), ' env ');
      await userEvent.type(metadata.getByRole('textbox', { name: 'Value, row 3' }), 'prod');
      await userEvent.click(metadata.getByRole('button', { name: /add a row/i }));
      await userEvent.click(metadata.getByRole('button', { name: 'Save metadata' }));
      expect(props.on.saveMetadata).toHaveBeenCalledWith({
        contentType: 'text/csv',
        cacheControl: 'no-store',
        contentDisposition: '',
        custom: [
          { key: 'author', value: 'Mara' },
          { key: 'team', value: 'ops' },
          { key: 'env', value: 'prod' },
        ],
      });
    });

    it('shows the duplicate-key error under the field and blocks save', async () => {
      const { props } = renderDetail({}, 'metadata');
      const metadata = within(panel('metadata'));
      await userEvent.click(metadata.getByRole('button', { name: /add a row/i }));
      await userEvent.type(keyField(3), 'author');
      await userEvent.type(metadata.getByRole('textbox', { name: 'Value, row 3' }), 'x');
      expect(metadata.getByText('Duplicate metadata key: author')).toBeInTheDocument();
      const save = metadata.getByRole('button', { name: 'Save metadata' });
      expect(save).toBeDisabled();
      await userEvent.click(save);
      expect(props.on.saveMetadata).not.toHaveBeenCalled();
    });

    it('treats keys that differ only by surrounding spaces as duplicates', async () => {
      renderDetail({}, 'metadata');
      const metadata = within(panel('metadata'));
      await userEvent.click(metadata.getByRole('button', { name: /add a row/i }));
      await userEvent.type(keyField(3), '  team  ');
      await userEvent.type(metadata.getByRole('textbox', { name: 'Value, row 3' }), 'x');
      expect(metadata.getByText('Duplicate metadata key: team')).toBeInTheDocument();
    });

    it('keeps the draft when switching tabs and back', async () => {
      renderDetail({}, 'metadata');
      const cache = within(panel('metadata')).getByRole('textbox', { name: 'Cache-Control' });
      await userEvent.clear(cache);
      await userEvent.type(cache, 'no-store');
      await userEvent.click(screen.getByRole('tab', { name: 'Versions' }));
      await userEvent.click(screen.getByRole('tab', { name: 'Metadata' }));
      expect(within(panel('metadata')).getByRole('textbox', { name: 'Cache-Control' })).toHaveValue('no-store');
    });

    it('drops the draft when another object is shown', async () => {
      const rest = baseData();
      const { rerender } = render(
        <BrixProviders language="en">
          <Harness {...rest} initial="metadata" />
        </BrixProviders>,
      );
      const cache = within(panel('metadata')).getByRole('textbox', { name: 'Cache-Control' });
      await userEvent.clear(cache);
      await userEvent.type(cache, 'no-store');
      rerender(
        <BrixProviders language="en">
          <Harness
            {...rest}
            initial="metadata"
            object={{ ...OBJECT, key: 'other.csv', name: 'other.csv' }}
            metadata={{ ...METADATA, cacheControl: 'max-age=5' }}
          />
        </BrixProviders>,
      );
      expect(within(panel('metadata')).getByRole('textbox', { name: 'Cache-Control' })).toHaveValue('max-age=5');
    });
  });

  describe('retention tab', () => {
    it('shows None for no retention and the legal hold state', () => {
      renderDetail({}, 'retention');
      const retention = within(panel('retention'));
      expect(retention.getByText('None')).toBeInTheDocument();
      expect(retention.getByRole('radio', { name: 'Off' })).toBeChecked();
    });

    it('shows unavailable and disables the legal hold when it is unknown', () => {
      renderDetail({ retention: { ...RETENTION, legalHold: null } }, 'retention');
      const retention = within(panel('retention'));
      expect(retention.getByText('unavailable')).toBeInTheDocument();
      expect(retention.getByRole('radio', { name: 'On' })).toBeDisabled();
    });

    it('toggles the legal hold when the other option is chosen', async () => {
      const { props } = renderDetail({}, 'retention');
      await userEvent.click(within(panel('retention')).getByRole('radio', { name: 'On' }));
      expect(props.on.toggleLegalHold).toHaveBeenCalledTimes(1);
    });

    it('does not offer a new date under COMPLIANCE retention', () => {
      renderDetail(
        { retention: { mode: 'COMPLIANCE', until: '2099-01-01T00:00:00.000Z', legalHold: false } },
        'retention',
      );
      const retention = within(panel('retention'));
      expect(retention.getByText(/COMPLIANCE until/)).toBeInTheDocument();
      expect(retention.queryByRole('button', { name: 'Apply' })).toBeNull();
      expect(retention.queryByRole('textbox', { name: 'Retain until' })).toBeNull();
    });

    it('asks with the date before applying, in UTC whatever the local zone', async () => {
      const { props } = renderDetail({}, 'retention');
      const retention = within(panel('retention'));
      const apply = retention.getByRole('button', { name: 'Apply' });
      expect(apply).toBeDisabled();
      const picker = retention.getByRole('textbox', { name: 'Retain until' });
      await userEvent.type(picker, '01.02.2099 13:30');
      await userEvent.tab();
      expect(apply).toBeEnabled();
      await userEvent.click(apply);
      const dialog = screen.getByRole('alertdialog');
      expect(dialog).toHaveTextContent('Lock this object from deletion until');
      expect(dialog).toHaveTextContent('2099-02-01 13:30 UTC');
      expect(props.on.applyRetention).not.toHaveBeenCalled();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Apply retention' }));
      expect(props.on.applyRetention).toHaveBeenCalledWith({ until: '2099-02-01T13:30:00.000Z' });
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    it('cancelling the lock question applies nothing', async () => {
      const { props } = renderDetail({}, 'retention');
      const retention = within(panel('retention'));
      await userEvent.type(retention.getByRole('textbox', { name: 'Retain until' }), '01.02.2099 13:30');
      await userEvent.tab();
      await userEvent.click(retention.getByRole('button', { name: 'Apply' }));
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
      expect(props.on.applyRetention).not.toHaveBeenCalled();
    });

    it('refuses a date that is not after the current retention', async () => {
      renderDetail(
        { retention: { mode: 'GOVERNANCE', until: '2099-06-01T00:00:00.000Z', legalHold: false } },
        'retention',
      );
      const retention = within(panel('retention'));
      await userEvent.type(retention.getByRole('textbox', { name: 'Retain until' }), '01.02.2099 13:30');
      await userEvent.tab();
      expect(retention.getByRole('button', { name: 'Apply' })).toBeDisabled();
    });
  });
});
