import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DataTableColumn } from '@noix-dev/brix-core';
import { Button, DataTable, EmptyState, FormField, Input, SelectField, type RowMenuAction } from '@noix-dev/brix-react';
import type { GrantVM } from '../../types';
import { useDraft } from './useDraft';

const PERMISSIONS = ['FULL_CONTROL', 'WRITE', 'WRITE_ACP', 'READ', 'READ_ACP'] as const;
const GROUP_URIS = {
  allUsers: 'http://acs.amazonaws.com/groups/global/AllUsers',
  authenticatedUsers: 'http://acs.amazonaws.com/groups/global/AuthenticatedUsers',
  logDelivery: 'http://acs.amazonaws.com/groups/s3/LogDelivery',
} as const;

interface Row {
  grant: GrantVM;
  index: number;
}

interface Props {
  grants: GrantVM[];
  onSave(grants: GrantVM[]): void;
}

export function PermissionsTab({ grants, onSave }: Props) {
  const { t } = useTranslation();
  const { draft, setDraft, dirty } = useDraft(grants);
  const [addType, setAddType] = useState<GrantVM['type']>('group');
  const [addGroup, setAddGroup] = useState<string>(GROUP_URIS.allUsers);
  const [addValue, setAddValue] = useState('');
  const [addName, setAddName] = useState('');
  const [addPermission, setAddPermission] = useState('READ');

  const groups = useMemo(
    () => [
      { value: GROUP_URIS.allUsers, label: t('files.permissions.everyonePublic') },
      { value: GROUP_URIS.authenticatedUsers, label: t('files.permissions.authenticatedUsers') },
      { value: GROUP_URIS.logDelivery, label: t('files.permissions.logDelivery') },
    ],
    [t],
  );
  const permissionOptions = PERMISSIONS.map((p) => ({ value: p, label: p }));
  const granteeLabel = (grant: GrantVM): string =>
    grant.type === 'group'
      ? (groups.find((g) => g.value === grant.grantee)?.label ?? grant.grantee)
      : grant.displayName || grant.grantee;

  const columns = useMemo<DataTableColumn[]>(
    () => [
      { key: 'grantee', label: t('files.detail.columnGrantee'), alwaysVisible: true, truncate: true },
      { key: 'permission', label: t('files.detail.columnPermission'), width: '10rem' },
    ],
    [t],
  );

  const rows: Row[] = draft.map((grant, index) => ({ grant, index }));

  const cells = {
    grantee: ({ row }: { row: Row }) => granteeLabel(row.grant),
    permission: ({ row }: { row: Row }) => (
      <SelectField
        size="sm"
        aria-label={t('files.permissions.permissionForAria', { grantee: granteeLabel(row.grant) })}
        options={permissionOptions}
        value={row.grant.permission}
        onValueChange={(permission) => setDraft((prev) => prev.map((g, i) => (i === row.index ? { ...g, permission } : g)))}
      />
    ),
  };

  const rowActions = (row: Row): RowMenuAction[] => [
    {
      label: t('files.detail.removeGrant'),
      handler: () => setDraft((prev) => prev.filter((_, i) => i !== row.index)),
      danger: true,
      testid: 'grant-remove',
    },
  ];

  const typeOptions = [
    { value: 'group', label: t('files.permissions.group') },
    { value: 'email', label: t('files.permissions.email') },
    { value: 'canonical', label: t('files.permissions.canonicalUserOption') },
  ];
  const canAdd = addType === 'group' || addValue.trim() !== '';

  const add = () => {
    const grantee = addType === 'group' ? addGroup : addValue.trim();
    const displayName = addType === 'canonical' ? addName.trim() : '';
    setDraft((prev) => [
      ...prev,
      { grantee, type: addType, permission: addPermission, ...(displayName ? { displayName } : {}) },
    ]);
    setAddValue('');
    setAddName('');
  };

  return (
    <div className="flex flex-col gap-4 pt-3">
      <DataTable<Row>
        columnMenu={false}
        aria-label={t('files.permissions.title')}
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.index)}
        rowLabel={(row) => granteeLabel(row.grant)}
        cells={cells}
        sort={null}
        rowActions={rowActions}
        empty={<EmptyState title={t('files.permissions.noGrants')} />}
      />

      <div className="flex flex-col gap-3">
        <FormField label={t('files.permissions.granteeTypeAria')}>
          {({ attrs }) => (
            <SelectField {...attrs} options={typeOptions} value={addType} onValueChange={(next) => setAddType(next as GrantVM['type'])} />
          )}
        </FormField>
        {addType === 'group' ? (
          <FormField label={t('files.permissions.groupAria')}>
            {({ attrs }) => <SelectField {...attrs} options={groups} value={addGroup} onValueChange={setAddGroup} />}
          </FormField>
        ) : (
          <FormField label={addType === 'email' ? t('files.detail.columnGrantee') : t('files.permissions.canonicalUserIdAria')}>
            {({ attrs }) => <Input {...attrs} value={addValue} onValueChange={setAddValue} />}
          </FormField>
        )}
        {addType === 'canonical' && (
          <FormField label={t('files.permissions.displayNameAria')}>
            {({ attrs }) => (
              <Input {...attrs} placeholder={t('files.permissions.displayNamePlaceholder')} value={addName} onValueChange={setAddName} />
            )}
          </FormField>
        )}
        <FormField label={t('files.permissions.newGrantPermissionAria')}>
          {({ attrs }) => (
            <SelectField {...attrs} options={permissionOptions} value={addPermission} onValueChange={setAddPermission} />
          )}
        </FormField>
        <Button size="sm" variant="outline" className="self-start" disabled={!canAdd} onClick={add}>
          {t('files.permissions.add')}
        </Button>
      </div>

      <Button className="self-end" disabled={!dirty} onClick={() => onSave(draft)}>
        {t('files.permissions.save')}
      </Button>
    </div>
  );
}
