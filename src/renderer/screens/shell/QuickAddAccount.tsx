import { useState } from 'react';
import { AccountDialogView } from '../../views/accounts/AccountDialogView';
import type { AccountFormValue, TestState } from '../../views/types';
import { useCreateAccount, useTestConnection } from '../../hooks/useAccounts';
import { humanErrorMessage } from '../../lib/result';
import { notify } from '../../lib/notify';
import { toProviderId } from '../accounts/toAccountVM';
import type { Account } from '../../../main/storage/accountsRepo';
import type { CreateAccountInput, TestAccountInput } from '../../../main/ipc/channels';

function toCreateInput(value: AccountFormValue): CreateAccountInput {
  return {
    label: value.label,
    provider: toProviderId(value.provider),
    region: value.region,
    accessKeyId: value.accessKeyId,
    secretAccessKey: value.secretAccessKey,
    ...(value.provider === 'custom' ? { endpoint: value.endpoint, forcePathStyle: value.pathStyle } : {}),
  };
}

function toTestInput(value: AccountFormValue): TestAccountInput {
  const { secretAccessKey, ...rest } = toCreateInput(value);
  return { ...rest, ...(secretAccessKey.trim() !== '' ? { secretAccessKey } : {}) };
}

/** The shell's "Add account" dialog: tests the connection, creates the account and reports it. */
export function QuickAddAccount({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose(): void;
  onCreated(account: Account): void;
}) {
  const create = useCreateAccount();
  const test = useTestConnection();
  const [testState, setTestState] = useState<TestState>('idle');

  return (
    <AccountDialogView
      open={open}
      initial={{}}
      editing={false}
      testState={testState}
      onTest={(value) => {
        setTestState('testing');
        test.mutate(toTestInput(value), {
          onSuccess: () => setTestState('ok'),
          onError: (error) => setTestState({ error: humanErrorMessage(error) }),
        });
      }}
      onSave={(value) => {
        create.mutate(toCreateInput(value), {
          onSuccess: (account) => {
            setTestState('idle');
            onCreated(account);
            onClose();
          },
          onError: (error) => notify.error(humanErrorMessage(error)),
        });
      }}
      onClose={() => {
        setTestState('idle');
        onClose();
      }}
    />
  );
}
