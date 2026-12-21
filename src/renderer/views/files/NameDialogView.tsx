import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Callout, Dialog, FormField, Input } from '@noix-dev/brix-react';
import { submitOnEnter } from '../shared/submitOnEnter';

export interface NameDialogViewProps {
  open: boolean;
  mode: 'newFolder' | 'rename';
  /** The current name when renaming; usually empty for a new folder. */
  initial: string;
  busy: boolean;
  error: string | null;
  /** The trimmed name: not empty, no `/`, and changed when renaming. */
  onSubmit(name: string): void;
  onClose(): void;
}

/** Mounted fresh each time `open` turns true, so the draft re-seeds from `initial`. */
export function NameDialogView({ open, ...rest }: NameDialogViewProps) {
  return open ? <NameDialogBody {...rest} /> : null;
}

function NameDialogBody({ mode, initial, busy, error, onSubmit, onClose }: Omit<NameDialogViewProps, 'open'>) {
  const { t } = useTranslation();
  const formId = useId();
  const [value, setValue] = useState(initial);
  const trimmed = value.trim();
  const valid = trimmed !== '' && !trimmed.includes('/') && (mode !== 'rename' || trimmed !== initial.trim());
  const submit = () => {
    if (valid && !busy) onSubmit(trimmed);
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={mode === 'rename' ? t('files.renameTitle', { name: initial }) : t('files.newFolder')}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={!valid} loading={busy}>
            {mode === 'rename' ? t('files.rename') : t('files.create')}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
        onKeyDown={submitOnEnter(submit)}
      >
        <FormField label={t('transfer.name')}>
          {({ attrs }) => <Input {...attrs} autoFocus value={value} onValueChange={setValue} />}
        </FormField>
        {error !== null && <Callout tone="danger">{error}</Callout>}
      </form>
    </Dialog>
  );
}
