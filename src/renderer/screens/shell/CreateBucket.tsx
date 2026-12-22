import { CreateBucketDialogView } from '../../views/buckets/CreateBucketDialogView';
import { useTranslation } from 'react-i18next';
import { useCreateBucket } from '../../hooks/useCreateBucket';
import { notify } from '../../lib/notify';

/** The shell's "Create bucket" dialog; mount it only while an account is chosen. */
export function CreateBucket({
  accountId,
  open,
  onClose,
  onCreated,
}: {
  accountId: string;
  open: boolean;
  onClose(): void;
  onCreated(bucket: string): void;
}) {
  const { t } = useTranslation();
  const create = useCreateBucket(accountId);
  return (
    <CreateBucketDialogView
      open={open}
      creating={create.isPending}
      error={create.error ? create.error.message : null}
      onCreate={(value) =>
        create.mutate(
          { bucket: value.name, objectLock: value.objectLock, versioning: value.versioning },
          {
            onSuccess: () => {
              notify.success(t('buckets.created'));
              onCreated(value.name);
              onClose();
            },
          },
        )
      }
      onClose={() => {
        create.reset();
        onClose();
      }}
    />
  );
}
