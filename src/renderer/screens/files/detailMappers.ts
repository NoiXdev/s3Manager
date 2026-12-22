import type { AclGrant, ObjectAcl } from '../../../main/s3/objectAcl';
import type { EditableMetadata } from '../../../main/s3/objectMetadata';
import type { ObjectMetadata } from '../../../main/s3/objects';
import type { ObjectRetention } from '../../../main/s3/objectRetention';
import type { ObjectVersion } from '../../../main/s3/objectVersions';
import { baseName } from '../../lib/keys';
import type { GrantVM, MetadataVM, ObjectVM, RetentionVM, VersionVM } from '../../views/types';

/** `unknown` (and anything not yet read) is `null`: the view shows it as unavailable. */
export function toObjectVM(key: string, head: ObjectMetadata, visibility: string | undefined): ObjectVM {
  return {
    key,
    name: baseName(key),
    kind: 'object',
    size: head.size,
    lastModified: head.lastModified,
    storageClass: head.storageClass ?? undefined,
    etag: head.etag ?? '',
    contentType: head.contentType ?? '',
    public: visibility === 'public' ? true : visibility === 'private' ? false : null,
  };
}

export function toVersionVMs(versions: ObjectVersion[]): VersionVM[] {
  return versions.map((v) => ({
    id: v.versionId,
    lastModified: v.lastModified ?? '',
    size: v.size ?? 0,
    latest: v.isLatest,
    deleteMarker: v.isDeleteMarker,
  }));
}

export function toGrantVMs(acl: ObjectAcl): GrantVM[] {
  return acl.grants.map((g): GrantVM => {
    if (g.granteeType === 'Group') return { grantee: g.uri ?? '', type: 'group', permission: g.permission };
    if (g.granteeType === 'AmazonCustomerByEmail') return { grantee: g.email ?? '', type: 'email', permission: g.permission };
    return {
      grantee: g.id ?? '',
      type: 'canonical',
      permission: g.permission,
      ...(g.displayName ? { displayName: g.displayName } : {}),
    };
  });
}

export function fromGrantVMs(grants: GrantVM[]): AclGrant[] {
  return grants.map((g): AclGrant => {
    const permission = g.permission as AclGrant['permission'];
    if (g.type === 'group') return { granteeType: 'Group', uri: g.grantee, permission };
    if (g.type === 'email') return { granteeType: 'AmazonCustomerByEmail', email: g.grantee, permission };
    return { granteeType: 'CanonicalUser', id: g.grantee, displayName: g.displayName, permission };
  });
}

export function toMetadataVM(editable: EditableMetadata): MetadataVM {
  return {
    contentType: editable.contentType ?? '',
    cacheControl: editable.cacheControl ?? '',
    contentDisposition: editable.contentDisposition ?? '',
    custom: Object.entries(editable.metadata).map(([key, value]) => ({ key, value })),
  };
}

/** Blank headers are cleared (`null`), as the old dialog did; the view already trimmed the custom keys. */
export function fromMetadataVM(metadata: MetadataVM): EditableMetadata {
  return {
    contentType: metadata.contentType.trim() || null,
    cacheControl: metadata.cacheControl.trim() || null,
    contentDisposition: metadata.contentDisposition.trim() || null,
    metadata: Object.fromEntries(metadata.custom.map((row) => [row.key, row.value])),
  };
}

/** `legalHold` is `null` until it was read: an unreadable state stays unknown. */
export function toRetentionVM(retention: ObjectRetention | undefined, legalHold: string | undefined): RetentionVM {
  return {
    mode: retention?.mode ?? null,
    until: retention?.retainUntil ?? null,
    legalHold: legalHold === undefined ? null : legalHold === 'ON',
  };
}
