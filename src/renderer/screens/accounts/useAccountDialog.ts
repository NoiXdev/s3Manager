import { createElement, useCallback, useRef, useState, type ReactNode } from 'react';
import { AccountDialogView } from '../../views/accounts/AccountDialogView';
import type { AccountFormValue, TestState } from '../../views/types';
import { useAccounts, useCreateAccount, useTestConnection, useUpdateAccount } from '../../hooks/useAccounts';
import { humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import { toAccountVM, toProviderId } from './toAccountVM';
import type { Account } from '../../../main/storage/accountsRepo';
import type { CreateAccountInput, TestAccountInput, UpdateAccountInput } from '../../../main/ipc/channels';

function fields(value: AccountFormValue) {
  return {
    label: value.label,
    provider: toProviderId(value.provider),
    region: value.region,
    accessKeyId: value.accessKeyId,
    ...(value.provider === 'custom' ? { endpoint: value.endpoint, forcePathStyle: value.pathStyle } : {}),
  };
}

/** An empty secret is never sent: on edit it keeps the stored one. */
function secretOf(value: AccountFormValue) {
  return value.secretAccessKey.trim() !== '' ? { secretAccessKey: value.secretAccessKey } : {};
}

function toCreateInput(value: AccountFormValue): CreateAccountInput {
  return { ...fields(value), secretAccessKey: value.secretAccessKey };
}

function toUpdateInput(id: string, value: AccountFormValue): UpdateAccountInput {
  return { id, ...fields(value), ...secretOf(value) };
}

function toTestInput(id: string | undefined, value: AccountFormValue): TestAccountInput {
  return { ...(id !== undefined ? { id } : {}), ...fields(value), ...secretOf(value) };
}

/**
 * The add/edit account dialog and its wiring (Test, Save). `open()` adds, `open(id)` edits that account.
 * Results that land after the dialog was closed or reopened are dropped.
 */
export function useAccountDialog({ onSaved }: { onSaved?(account: Account): void } = {}): {
  open(id?: string): void;
  dialog: ReactNode;
} {
  const accounts = useAccounts();
  const create = useCreateAccount();
  const update = useUpdateAccount();
  const test = useTestConnection();
  const [target, setTarget] = useState<{ id?: string } | null>(null);
  const [testState, setTestState] = useState<TestState>('idle');
  const session = useRef(0);
  const testing = useRef(false);
  const saving = useRef(false);

  const editedId = target?.id;
  const edited = editedId !== undefined ? accounts.data?.find((a) => a.id === editedId) : undefined;
  const isOpen = target !== null && (editedId === undefined || edited !== undefined);

  const close = useCallback(() => {
    session.current += 1;
    testing.current = false;
    saving.current = false;
    setTestState('idle');
    setTarget(null);
  }, []);

  const accountList = accounts.data;
  const open = useCallback(
    (id?: string) => {
      // Editing needs the loaded account; an unknown id (removed meanwhile) opens nothing.
      if (id !== undefined && !accountList?.some((a) => a.id === id)) return;
      session.current += 1;
      testing.current = false;
      saving.current = false;
      setTestState('idle');
      setTarget({ id });
    },
    [accountList],
  );

  const onTest = (value: AccountFormValue) => {
    if (testing.current) return;
    testing.current = true;
    const mine = session.current;
    setTestState('testing');
    test.mutate(toTestInput(editedId, value), {
      onSuccess: () => {
        if (mine !== session.current) return;
        testing.current = false;
        setTestState('ok');
      },
      onError: (error) => {
        if (mine !== session.current) return;
        testing.current = false;
        setTestState({ error: humanErrorMessage(error) });
      },
    });
  };

  const onSave = (value: AccountFormValue) => {
    if (saving.current) return;
    saving.current = true;
    const mine = session.current;
    const done = (account: Account) => {
      onSaved?.(account);
      if (mine === session.current) close();
    };
    const failed = (error: unknown) => {
      if (mine !== session.current) return;
      saving.current = false;
      notify.error(humanErrorMessage(error));
    };
    if (editedId !== undefined) update.mutate(toUpdateInput(editedId, value), { onSuccess: done, onError: failed });
    else create.mutate(toCreateInput(value), { onSuccess: done, onError: failed });
  };

  const dialog = createElement(AccountDialogView, {
    open: isOpen,
    editing: edited !== undefined,
    initial: edited ? { ...toAccountVM(edited), accessKeyId: edited.accessKeyId, pathStyle: edited.forcePathStyle } : {},
    testState,
    onTest,
    onSave,
    onClose: close,
  });

  return { open, dialog };
}
