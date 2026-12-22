import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation();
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

  const { reset: resetCreate } = create;
  const { reset: resetUpdate } = update;
  const { reset: resetTest } = test;
  // Mutation observers keep their last input (the secret); drop it whenever a dialog opens, closes or a call settles.
  const forget = useCallback(() => {
    resetCreate();
    resetUpdate();
    resetTest();
  }, [resetCreate, resetUpdate, resetTest]);

  const close = useCallback(() => {
    session.current += 1;
    testing.current = false;
    setTestState('idle');
    setTarget(null);
    forget();
  }, [forget]);

  const accountList = accounts.data;
  const open = useCallback(
    (id?: string) => {
      // Editing needs the loaded account; an unknown id (removed meanwhile) opens nothing.
      if (id !== undefined && !accountList?.some((a) => a.id === id)) return;
      session.current += 1;
      testing.current = false;
      setTestState('idle');
      setTarget({ id });
      forget();
    },
    [accountList, forget],
  );

  const onTest = async (value: AccountFormValue) => {
    if (testing.current) return;
    testing.current = true;
    const mine = session.current;
    setTestState('testing');
    try {
      await test.mutateAsync(toTestInput(editedId, value));
      if (mine === session.current) setTestState('ok');
    } catch (error) {
      if (mine === session.current) setTestState({ error: humanErrorMessage(error) });
    } finally {
      if (mine === session.current) testing.current = false;
      resetTest();
    }
  };

  // `saving` follows the request, not the dialog: a reopened dialog cannot start a second save while one is in flight.
  const onSave = async (value: AccountFormValue) => {
    if (saving.current) return;
    saving.current = true;
    const mine = session.current;
    try {
      const account =
        editedId !== undefined
          ? await update.mutateAsync(toUpdateInput(editedId, value))
          : await create.mutateAsync(toCreateInput(value));
      if (mine === session.current) {
        onSaved?.(account);
        close();
      } else {
        // The user has moved on: tell them the account exists, but change no app state.
        notify.success(t('accounts.saved'));
      }
    } catch (error) {
      if (mine === session.current) notify.error(humanErrorMessage(error));
    } finally {
      saving.current = false;
      resetCreate();
      resetUpdate();
    }
  };

  const dialog = createElement(AccountDialogView, {
    open: isOpen,
    editing: edited !== undefined,
    initial: edited ? { ...toAccountVM(edited), accessKeyId: edited.accessKeyId, pathStyle: edited.forcePathStyle } : {},
    testState,
    onTest: (value: AccountFormValue) => void onTest(value),
    onSave: (value: AccountFormValue) => void onSave(value),
    onClose: close,
  });

  return { open, dialog };
}
