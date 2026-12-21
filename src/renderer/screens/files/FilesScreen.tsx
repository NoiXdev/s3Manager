import { useState, type Dispatch, type ReactNode } from 'react';
import type { TableSort } from '@noix-dev/brix-core';
import type { NavAction, NavState } from '../../navigation';
import { FilesView, type FilesAction } from '../../views/files/FilesView';
import { useListing } from './useListing';

export interface FilesScreenProps {
  nav: NavState;
  dispatch: Dispatch<NavAction>;
  /** The detail panel; shown next to the table while set. */
  detail?: ReactNode;
}

export function FilesScreen({ nav, dispatch, detail }: FilesScreenProps) {
  const [sort, setSort] = useState<TableSort>(null);
  const listing = useListing(nav.accountId, nav.bucket, nav.prefix, sort);

  const onAction = (action: FilesAction) => {
    switch (action) {
      case 'refresh':
        listing.refresh();
        break;
      case 'bucketSettings':
        if (nav.bucket !== null) dispatch({ type: 'openBucketSettings', bucket: nav.bucket });
        break;
      default:
        // upload, folders, links, download, rename, move and delete arrive with the file actions.
        break;
    }
  };

  return (
    <FilesView
      bucket={nav.bucket}
      prefix={nav.prefix}
      entries={listing.entries}
      state={listing.state}
      hasMore={listing.hasMore}
      loadingMore={listing.loadingMore}
      onEndReached={listing.loadMore}
      sort={sort}
      onSortChange={setSort}
      selectedKeys={nav.selectedKeys}
      onSelectedKeysChange={(keys) => dispatch({ type: 'select', keys })}
      onOpen={(entry) => dispatch({ type: 'open', key: entry.key })}
      onNavigate={(prefix) => dispatch({ type: 'prefix', prefix })}
      onDropFiles={() => undefined}
      onMove={() => undefined}
      onAction={onAction}
      detail={detail}
    />
  );
}
