import { useReducer } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProviders } from '../../AppProviders';
import { initialNav, navReducer, type NavAction, type NavState } from '../../navigation';
import { FilesScreen } from './FilesScreen';

Element.prototype.scrollIntoView ??= () => undefined;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => undefined;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const file = (key: string, size = 1) => ({
  name: key.slice(key.lastIndexOf('/') + 1),
  key,
  size,
  lastModified: null,
  storageClass: null,
  etag: null,
});

let listObjects: ReturnType<typeof vi.fn>;
let actions: NavAction[];

beforeEach(() => {
  actions = [];
  listObjects = vi.fn(async ({ prefix }: { prefix: string }) => ({
    ok: true,
    data:
      prefix === ''
        ? { folders: [{ name: 'img/', prefix: 'img/' }], files: [file('a.txt'), file('b.txt')], nextToken: null }
        : { folders: [], files: [file(`${prefix}c.png`)], nextToken: null },
  }));
  (window as unknown as { s3: unknown }).s3 = {
    listObjects,
    onUploadProgress: vi.fn(() => () => {}),
    onDownloadProgress: vi.fn(() => () => {}),
    onSyncProgress: vi.fn(() => () => {}),
  };
});

/** The reducer the app uses, with every dispatched action recorded. */
function Harness({ start }: { start?: Partial<NavState> }) {
  const [nav, dispatch] = useReducer(
    (state: NavState, action: NavAction) => {
      actions.push(action);
      return navReducer(state, action);
    },
    { ...initialNav, accountId: 'a', bucket: 'assets', ...start },
  );
  return <FilesScreen nav={nav} dispatch={dispatch} detail={nav.openKey ? <p>detail of {nav.openKey}</p> : undefined} />;
}

function renderScreen(start?: Partial<NavState>) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProviders>
        <Harness start={start} />
      </AppProviders>
    </QueryClientProvider>,
  );
}

describe('FilesScreen', () => {
  it('shows the listing rows and asks to select a bucket without one', async () => {
    const { unmount } = renderScreen();
    expect(await screen.findByText('a.txt')).toBeInTheDocument();
    expect(screen.getByText('img/')).toBeInTheDocument();
    expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a', bucket: 'assets', prefix: '' }));
    unmount();
    listObjects.mockClear();
    renderScreen({ bucket: null });
    expect(await screen.findByText('Select a bucket')).toBeInTheDocument();
    expect(listObjects).not.toHaveBeenCalled();
  });

  it('opens a folder row as a prefix change', async () => {
    renderScreen();
    await userEvent.click(await screen.findByText('img/'));
    expect(actions).toContainEqual({ type: 'prefix', prefix: 'img/' });
    expect(await screen.findByText('c.png')).toBeInTheDocument();
  });

  it('dispatches the selection and opens an object row', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select a.txt' }));
    expect(actions).toContainEqual({ type: 'select', keys: ['a.txt'] });
    await userEvent.click(screen.getByText('b.txt'));
    expect(actions).toContainEqual({ type: 'open', key: 'b.txt' });
    expect(await screen.findByText('detail of b.txt')).toBeInTheDocument();
  });

  it('drops the selection when the breadcrumb changes the prefix', async () => {
    renderScreen({ prefix: 'img/' });
    await screen.findByText('c.png');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Select c.png' }));
    const bar = await screen.findByRole('group', { name: 'Selection actions' });
    expect(bar).toBeInTheDocument();
    const trail = screen.getByRole('navigation', { name: 'Breadcrumb' });
    await userEvent.click(within(trail).getByRole('link', { name: 'assets' }));
    expect(await screen.findByText('a.txt')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Selection actions' })).not.toBeInTheDocument();
  });

  it('opens the bucket settings for the current bucket', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    await userEvent.click(screen.getByRole('button', { name: 'Bucket settings' }));
    expect(actions).toContainEqual({ type: 'openBucketSettings', bucket: 'assets' });
  });

  it('lists again from the first page on Refresh', async () => {
    renderScreen();
    await screen.findByText('a.txt');
    listObjects.mockClear();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(listObjects).toHaveBeenCalledTimes(1));
    expect(listObjects).toHaveBeenCalledWith(expect.objectContaining({ continuationToken: undefined, prefix: '' }));
  });
});
