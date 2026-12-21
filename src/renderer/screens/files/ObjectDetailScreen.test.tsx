import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProviders } from '../../AppProviders';
import { notify } from '../../lib/notify';
import type { DetailTab } from '../../views/files/ObjectDetailView';
import { ObjectDetailScreen } from './ObjectDetailScreen';

vi.mock('../../lib/notify', () => ({
  notify: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), fromError: vi.fn() },
}));

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const ok = <T,>(data: T) => ({ ok: true, data });
const ALL_USERS = 'http://acs.amazonaws.com/groups/global/AllUsers';

let s3: Record<string, ReturnType<typeof vi.fn>>;
let writeText: ReturnType<typeof vi.fn>;
let onClose: ReturnType<typeof vi.fn<() => void>>;
let client: QueryClient;

beforeEach(() => {
  vi.mocked(notify.success).mockClear();
  vi.mocked(notify.fromError).mockClear();
  onClose = vi.fn<() => void>();
  writeText = vi.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  s3 = {
    headObject: vi.fn().mockResolvedValue(
      ok({
        size: 2048,
        contentType: 'text/plain',
        lastModified: '2026-01-15T09:32:00.000Z',
        storageClass: 'STANDARD',
        etag: '"abc"',
        metadata: { author: 'Mara' },
      }),
    ),
    objectVisibility: vi.fn().mockResolvedValue(ok('private')),
    setObjectVisibility: vi.fn().mockResolvedValue(ok(true)),
    getObjectAcl: vi.fn().mockResolvedValue(
      ok({
        owner: { id: 'owner-id', displayName: 'Owner' },
        grants: [{ granteeType: 'CanonicalUser', id: 'owner-id', displayName: 'Owner', permission: 'FULL_CONTROL' }],
      }),
    ),
    putObjectAcl: vi.fn().mockResolvedValue(ok(true)),
    getEditableMetadata: vi.fn().mockResolvedValue(
      ok({ contentType: 'text/plain', cacheControl: 'max-age=60', contentDisposition: null, metadata: { author: 'Mara' } }),
    ),
    updateObjectMetadata: vi.fn().mockResolvedValue(ok(true)),
    getObjectRetention: vi.fn().mockResolvedValue(ok({ mode: null, retainUntil: null })),
    getObjectLegalHold: vi.fn().mockResolvedValue(ok('OFF')),
    putObjectRetention: vi.fn().mockResolvedValue(ok(true)),
    putObjectLegalHold: vi.fn().mockResolvedValue(ok(true)),
    getObjectLockConfig: vi.fn().mockResolvedValue(ok({ enabled: false, defaultRetention: null })),
    listObjectVersions: vi.fn().mockResolvedValue(
      ok([
        { versionId: 'v-new', isLatest: true, isDeleteMarker: false, lastModified: '2026-01-15T09:32:00.000Z', size: 2048, etag: null },
        { versionId: 'v-marker', isLatest: false, isDeleteMarker: true, lastModified: '2026-01-14T09:32:00.000Z', size: null, etag: null },
        { versionId: 'v-old', isLatest: false, isDeleteMarker: false, lastModified: '2026-01-13T09:32:00.000Z', size: 1024, etag: null },
      ]),
    ),
    restoreObjectVersion: vi.fn().mockResolvedValue(ok(true)),
    deleteObjectVersion: vi.fn().mockResolvedValue(ok(true)),
    removeDeleteMarker: vi.fn().mockResolvedValue(ok(true)),
    getSettings: vi.fn().mockResolvedValue(ok({ presignExpirySeconds: 86400 })),
    presignGet: vi.fn().mockResolvedValue(ok('https://signed/get')),
    downloadObject: vi.fn(() => new Promise(() => {})),
    transferCancel: vi.fn().mockResolvedValue(ok({ cancelled: true })),
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
    onSyncProgress: vi.fn(() => () => {}),
  };
  (window as unknown as { s3: unknown }).s3 = s3;
});

function Screen({ initial = 'details', objectKey = 'docs/a.txt' }: { initial?: DetailTab; objectKey?: string }) {
  const [tab, setTab] = useState<DetailTab>(initial);
  return (
    <ObjectDetailScreen accountId="acc" bucket="assets" objectKey={objectKey} tab={tab} onTabChange={setTab} onClose={onClose} />
  );
}

function tree(props?: Parameters<typeof Screen>[0]) {
  return (
    <QueryClientProvider client={client}>
      <AppProviders>
        <Screen {...props} />
      </AppProviders>
    </QueryClientProvider>
  );
}

function renderScreen(props?: Parameters<typeof Screen>[0]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(tree(props));
}

const panel = (name: string) => screen.getByTestId(`tabpanel-${name}`);

async function loaded(name = 'a.txt') {
  await screen.findByRole('heading', { name });
}

describe('ObjectDetailScreen', () => {
  it('shows the object read from the head request and its visibility', async () => {
    renderScreen();
    await loaded();
    expect(s3.headObject).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt' });
    const details = within(panel('details'));
    expect(await details.findByText('2.0 KB')).toBeInTheDocument();
    expect(details.getByText('text/plain')).toBeInTheDocument();
    expect(details.getByText('"abc"')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Public access' })).not.toHaveAttribute('aria-disabled', 'true'));
  });

  it('closes when the object is gone (head answers NotFound)', async () => {
    s3.headObject.mockResolvedValue({ ok: false, error: { code: 'NotFound', message: 'gone' } });
    renderScreen();
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });

  it('does not close a reopened object on the NotFound cached from before it was created again', async () => {
    const first = renderScreen();
    await loaded();
    s3.headObject.mockResolvedValue({ ok: false, error: { code: 'NotFound', message: 'gone' } });
    await client.invalidateQueries({ queryKey: ['objectMetadata', 'acc', 'assets', 'docs/a.txt'] });
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    first.unmount();
    // The object is uploaded again and opened: the cached NotFound must not close the new panel.
    s3.headObject.mockResolvedValue(ok({ size: 4096, contentType: 'text/plain', lastModified: null, storageClass: null, etag: '"new"', metadata: {} }));
    render(tree());
    await loaded();
    expect(await within(panel('details')).findByText('"new"')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the panel and reports the error when the head request fails otherwise', async () => {
    s3.headObject.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
    renderScreen();
    expect(await screen.findByText(/AccessDenied: nope/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('closes through the close button', async () => {
    renderScreen();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('downloads the object through the task store', async () => {
    renderScreen();
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    await waitFor(() =>
      expect(s3.downloadObject).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt' })),
    );
  });

  describe('copy URL', () => {
    it('signs with the expiry from the settings, copies, and says so', async () => {
      renderScreen();
      await loaded();
      await waitFor(() => expect(s3.getSettings).toHaveBeenCalled());
      await userEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://signed/get'));
      expect(s3.presignGet).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', expiresIn: 86400 });
      expect(notify.success).toHaveBeenCalledWith('Signed URL copied');
    });

    it('reports a failed signing and copies nothing', async () => {
      s3.presignGet.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
      renderScreen();
      await loaded();
      await userEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
      await waitFor(() => expect(notify.fromError).toHaveBeenCalled());
      expect(writeText).not.toHaveBeenCalled();
    });
  });

  describe('visibility', () => {
    it('makes a private object public after the question', async () => {
      renderScreen();
      await loaded();
      const toggle = screen.getByRole('switch', { name: 'Public access' });
      await waitFor(() => expect(toggle).not.toHaveAttribute('aria-disabled', 'true'));
      await userEvent.click(toggle);
      await userEvent.click(await screen.findByRole('button', { name: 'Make public' }));
      await waitFor(() =>
        expect(s3.setObjectVisibility).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', visibility: 'public' }),
      );
      expect(notify.success).toHaveBeenCalledWith('Made public');
    });

    it('makes a public object private at once', async () => {
      s3.objectVisibility.mockResolvedValue(ok('public'));
      renderScreen();
      await loaded();
      const toggle = screen.getByRole('switch', { name: 'Public access' });
      await waitFor(() => expect(toggle).toBeChecked());
      await userEvent.click(toggle);
      await waitFor(() =>
        expect(s3.setObjectVisibility).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', visibility: 'private' }),
      );
      expect(notify.success).toHaveBeenCalledWith('Made private');
    });

    it('leaves the switch shut when the visibility is unknown', async () => {
      s3.objectVisibility.mockResolvedValue(ok('unknown'));
      renderScreen();
      await loaded();
      await waitFor(() => expect(within(panel('details')).getAllByText('unavailable').length).toBeGreaterThan(0));
      expect(screen.getByRole('switch', { name: 'Public access' })).toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('versions', () => {
    async function openMenu(versionId: string) {
      await userEvent.click(screen.getByRole('tab', { name: 'Versions' }));
      const row = (await within(panel('versions')).findByText(versionId)).closest('tr')!;
      await userEvent.click(within(row).getByRole('button', { name: /actions for/i }));
    }

    it('restores an older version', async () => {
      renderScreen();
      await loaded();
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
      await waitFor(() =>
        expect(s3.restoreObjectVersion).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', versionId: 'v-old' }),
      );
      expect(notify.success).toHaveBeenCalledWith('Version restored');
    });

    it('shows the restored version in Details', async () => {
      renderScreen();
      await loaded();
      expect(await within(panel('details')).findByText('"abc"')).toBeInTheDocument();
      s3.headObject.mockResolvedValue(
        ok({ size: 1024, contentType: 'text/plain', lastModified: null, storageClass: 'STANDARD', etag: '"restored"', metadata: {} }),
      );
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
      await userEvent.click(screen.getByRole('tab', { name: 'Details' }));
      expect(await within(panel('details')).findByText('"restored"')).toBeInTheDocument();
      expect(within(panel('details')).getByText('1.0 KB')).toBeInTheDocument();
    });

    it('restores once when Restore is chosen again while the first restore runs', async () => {
      let release!: (v: unknown) => void;
      s3.restoreObjectVersion.mockImplementationOnce(() => new Promise((r) => { release = r; }));
      renderScreen();
      await loaded();
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Restore' }));
      expect(s3.restoreObjectVersion).toHaveBeenCalledTimes(1);
      release(ok(true));
      await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Version restored'));
      expect(notify.success).toHaveBeenCalledTimes(1);
    });

    it('closes the panel when the deleted version was the last one', async () => {
      s3.listObjectVersions.mockResolvedValue(
        ok([{ versionId: 'v-only', isLatest: true, isDeleteMarker: false, lastModified: '2026-01-15T09:32:00.000Z', size: 2048, etag: null }]),
      );
      renderScreen();
      await loaded();
      s3.headObject.mockResolvedValue({ ok: false, error: { code: 'NotFound', message: 'gone' } });
      await openMenu('v-only');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete version' }));
      await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    });

    it('deletes a version after the question', async () => {
      renderScreen();
      await loaded();
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete version' }));
      await waitFor(() =>
        expect(s3.deleteObjectVersion).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', versionId: 'v-old' }),
      );
      expect(s3.removeDeleteMarker).not.toHaveBeenCalled();
      expect(notify.success).toHaveBeenCalledWith('Version deleted');
    });

    it('removes a delete marker through its own call', async () => {
      renderScreen();
      await loaded();
      await openMenu('v-marker');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Remove marker' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Remove marker' }));
      await waitFor(() =>
        expect(s3.removeDeleteMarker).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', versionId: 'v-marker' }),
      );
      expect(s3.deleteObjectVersion).not.toHaveBeenCalled();
      expect(notify.success).toHaveBeenCalledWith('Delete marker removed');
    });

    it('downloads one version', async () => {
      renderScreen();
      await loaded();
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Download' }));
      await waitFor(() =>
        expect(s3.downloadObject).toHaveBeenCalledWith(
          expect.objectContaining({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', versionId: 'v-old' }),
        ),
      );
    });

    it('reports a failed delete', async () => {
      s3.deleteObjectVersion.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
      renderScreen();
      await loaded();
      await openMenu('v-old');
      await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete version' }));
      await waitFor(() => expect(notify.fromError).toHaveBeenCalled());
    });
  });

  describe('permissions', () => {
    it('shows the grants and saves a changed list with the owner', async () => {
      renderScreen({ initial: 'permissions' });
      await loaded();
      const permissions = within(panel('permissions'));
      expect(await permissions.findByText('Owner')).toBeInTheDocument();
      await userEvent.click(permissions.getByRole('button', { name: 'Add' }));
      await userEvent.click(permissions.getByRole('button', { name: 'Save permissions' }));
      await waitFor(() =>
        expect(s3.putObjectAcl).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          key: 'docs/a.txt',
          acl: {
            owner: { id: 'owner-id', displayName: 'Owner' },
            grants: [
              { granteeType: 'CanonicalUser', id: 'owner-id', displayName: 'Owner', permission: 'FULL_CONTROL' },
              { granteeType: 'Group', uri: ALL_USERS, permission: 'READ' },
            ],
          },
        }),
      );
      expect(notify.success).toHaveBeenCalledWith('Permissions saved');
    });

    it('keeps an unsaved grant when the screen renders again with unchanged data', async () => {
      const { rerender } = renderScreen({ initial: 'permissions' });
      await loaded();
      const permissions = within(panel('permissions'));
      await permissions.findByText('Owner');
      await userEvent.click(permissions.getByRole('button', { name: 'Add' }));
      const grantsTable = () => within(within(panel('permissions')).getByRole('table', { name: 'Permissions' }));
      expect(grantsTable().getByText('Everyone (public)')).toBeInTheDocument();
      rerender(tree({ initial: 'permissions' }));
      rerender(tree({ initial: 'permissions' }));
      expect(grantsTable().getByText('Everyone (public)')).toBeInTheDocument();
    });
  });

  describe('metadata', () => {
    const field = (name: string) => within(panel('metadata')).getByRole('textbox', { name });

    it('keeps a typed draft when the screen renders again with unchanged data', async () => {
      const { rerender } = renderScreen({ initial: 'metadata' });
      await loaded();
      await waitFor(() => expect(field('Cache-Control')).toHaveValue('max-age=60'));
      await userEvent.clear(field('Cache-Control'));
      await userEvent.type(field('Cache-Control'), 'no-store');
      rerender(tree({ initial: 'metadata' }));
      rerender(tree({ initial: 'metadata' }));
      expect(field('Cache-Control')).toHaveValue('no-store');
    });

    it('saves the edit, refreshes the listing and says so', async () => {
      renderScreen({ initial: 'metadata' });
      await loaded();
      await waitFor(() => expect(field('Cache-Control')).toHaveValue('max-age=60'));
      const invalidate = vi.spyOn(client, 'invalidateQueries');
      await userEvent.clear(field('Cache-Control'));
      await userEvent.type(field('Cache-Control'), 'no-store');
      await userEvent.click(within(panel('metadata')).getByRole('button', { name: 'Save metadata' }));
      await waitFor(() =>
        expect(s3.updateObjectMetadata).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          key: 'docs/a.txt',
          contentType: 'text/plain',
          cacheControl: 'no-store',
          contentDisposition: null,
          metadata: { author: 'Mara' },
        }),
      );
      expect(notify.success).toHaveBeenCalledWith('Metadata saved');
      await waitFor(() => expect(invalidate).toHaveBeenCalledWith({ queryKey: ['objects', 'acc', 'assets'] }));
    });

    it('saves once when Save is pressed again while the first save runs', async () => {
      let release!: (v: unknown) => void;
      s3.updateObjectMetadata.mockImplementationOnce(() => new Promise((r) => { release = r; }));
      renderScreen({ initial: 'metadata' });
      await loaded();
      await waitFor(() => expect(field('Cache-Control')).toHaveValue('max-age=60'));
      await userEvent.clear(field('Cache-Control'));
      await userEvent.type(field('Cache-Control'), 'no-store');
      const save = within(panel('metadata')).getByRole('button', { name: 'Save metadata' });
      await userEvent.dblClick(save);
      expect(s3.updateObjectMetadata).toHaveBeenCalledTimes(1);
      release(ok(true));
      await waitFor(() => expect(notify.success).toHaveBeenCalledWith('Metadata saved'));
      expect(s3.updateObjectMetadata).toHaveBeenCalledTimes(1);
    });

    it('reports a failed save and keeps the draft', async () => {
      s3.updateObjectMetadata.mockResolvedValue({ ok: false, error: { code: 'AccessDenied', message: 'nope' } });
      renderScreen({ initial: 'metadata' });
      await loaded();
      await waitFor(() => expect(field('Cache-Control')).toHaveValue('max-age=60'));
      await userEvent.clear(field('Cache-Control'));
      await userEvent.type(field('Cache-Control'), 'no-store');
      await userEvent.click(within(panel('metadata')).getByRole('button', { name: 'Save metadata' }));
      await waitFor(() => expect(notify.fromError).toHaveBeenCalled());
      expect(field('Cache-Control')).toHaveValue('no-store');
    });
  });

  describe('data that is not read', () => {
    const never = () => new Promise(() => {});
    const denied = { ok: false, error: { code: 'AccessDenied', message: 'nope' } };

    it('offers no metadata form while the metadata loads', async () => {
      s3.getEditableMetadata.mockImplementation(never);
      renderScreen({ initial: 'metadata' });
      await loaded();
      expect(within(panel('metadata')).getByText('Loading…')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save metadata' })).toBeNull();
    });

    it('shows the metadata error and can save nothing', async () => {
      s3.getEditableMetadata.mockResolvedValue(denied);
      renderScreen({ initial: 'metadata' });
      await loaded();
      expect(await within(panel('metadata')).findByText(/AccessDenied: nope/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save metadata' })).toBeNull();
      expect(s3.updateObjectMetadata).not.toHaveBeenCalled();
    });

    it('shows the ACL error and offers no grant save', async () => {
      s3.getObjectAcl.mockResolvedValue(denied);
      renderScreen({ initial: 'permissions' });
      await loaded();
      expect(await within(panel('permissions')).findByText(/AccessDenied: nope/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save permissions' })).toBeNull();
      expect(s3.putObjectAcl).not.toHaveBeenCalled();
    });

    it('shows the versions error, not the empty state', async () => {
      s3.listObjectVersions.mockResolvedValue(denied);
      renderScreen({ initial: 'versions' });
      await loaded();
      expect(await within(panel('versions')).findByText(/AccessDenied: nope/)).toBeInTheDocument();
      expect(within(panel('versions')).queryByText(/no versions found/i)).toBeNull();
    });

    it('shows the retention error and no Apply picker', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: true, defaultRetention: null }));
      s3.getObjectRetention.mockResolvedValue(denied);
      renderScreen({ initial: 'retention' });
      await loaded();
      expect(await within(panel('retention')).findByText(/AccessDenied: nope/)).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Retain until' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Apply' })).toBeNull();
    });
  });

  describe('retention', () => {
    it('is inert with a note while object lock is off', async () => {
      renderScreen({ initial: 'retention' });
      await loaded();
      expect(await within(panel('retention')).findByText(/object lock is not enabled/i)).toBeInTheDocument();
      expect(within(panel('retention')).queryByRole('radio')).toBeNull();
    });

    it('turns the legal hold on', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: true, defaultRetention: null }));
      renderScreen({ initial: 'retention' });
      await loaded();
      const on = await within(panel('retention')).findByRole('radio', { name: 'On' });
      await waitFor(() => expect(on).toBeEnabled());
      await userEvent.click(on);
      await waitFor(() =>
        expect(s3.putObjectLegalHold).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', status: 'ON' }),
      );
      expect(notify.success).toHaveBeenCalledWith('Legal hold on');
    });

    it('turns the legal hold off when it is on', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: true, defaultRetention: null }));
      s3.getObjectLegalHold.mockResolvedValue(ok('ON'));
      renderScreen({ initial: 'retention' });
      await loaded();
      const off = await within(panel('retention')).findByRole('radio', { name: 'Off' });
      await waitFor(() => expect(within(panel('retention')).getByRole('radio', { name: 'On' })).toBeChecked());
      await userEvent.click(off);
      await waitFor(() =>
        expect(s3.putObjectLegalHold).toHaveBeenCalledWith({ accountId: 'acc', bucket: 'assets', key: 'docs/a.txt', status: 'OFF' }),
      );
      expect(notify.success).toHaveBeenCalledWith('Legal hold off');
    });

    it('applies a new retention date after the lock question', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: true, defaultRetention: null }));
      renderScreen({ initial: 'retention' });
      await loaded();
      const retention = within(panel('retention'));
      await userEvent.type(await retention.findByRole('textbox', { name: 'Retain until' }), '01.02.2099 13:30');
      await userEvent.tab();
      await userEvent.click(retention.getByRole('button', { name: 'Apply' }));
      await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Apply retention' }));
      await waitFor(() =>
        expect(s3.putObjectRetention).toHaveBeenCalledWith({
          accountId: 'acc',
          bucket: 'assets',
          key: 'docs/a.txt',
          retainUntil: '2099-02-01T13:30:00.000Z',
        }),
      );
      expect(notify.success).toHaveBeenCalledWith('Retention updated');
    });

    it('shows the current retention', async () => {
      s3.getObjectLockConfig.mockResolvedValue(ok({ enabled: true, defaultRetention: null }));
      s3.getObjectRetention.mockResolvedValue(ok({ mode: 'COMPLIANCE', retainUntil: '2099-01-01T00:00:00.000Z' }));
      renderScreen({ initial: 'retention' });
      await loaded();
      expect(await within(panel('retention')).findByText(/COMPLIANCE until/)).toBeInTheDocument();
    });
  });
});
