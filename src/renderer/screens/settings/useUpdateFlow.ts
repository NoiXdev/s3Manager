import { useDownloadUpdate } from '../../hooks/useDownloadUpdate';
import { useUpdateCheck } from '../../hooks/useUpdateCheck';
import type { UpdateVM } from '../../views/types';

/**
 * The manual update flow: check, then optionally download and open the installer. State lives in the
 * two mutations, so a result that lands after the screen was left writes nothing; the outcome is
 * shown inline only, never as a toast.
 */
export function useUpdateFlow(): {
  update: UpdateVM;
  checkUpdate(): void;
  installUpdate(): void;
  openRelease(): void;
} {
  const check = useUpdateCheck();
  const download = useDownloadUpdate();

  const found = check.data?.updateAvailable ? check.data : null;
  const version = found?.latestVersion ?? undefined;
  const hasInstaller = found?.installer != null;

  let update: UpdateVM;
  if (check.isPending) update = { state: 'checking' };
  else if (check.isError) update = { state: 'checkFailed' };
  else if (!check.isSuccess) update = { state: 'idle' };
  else if (found === null) update = { state: 'upToDate' };
  else if (download.isPending) update = { state: 'downloading', version, hasInstaller };
  else if (download.isSuccess) update = { state: 'installerOpened', version, hasInstaller };
  else if (download.isError) update = { state: 'failed', version, hasInstaller };
  else update = { state: 'available', version, hasInstaller };

  return {
    update,
    checkUpdate() {
      if (check.isPending || download.isPending) return;
      download.reset();
      check.mutate();
    },
    installUpdate() {
      const installer = found?.installer;
      if (!installer || download.isPending) return;
      download.mutate({ url: installer.downloadUrl, fileName: installer.name });
    },
    openRelease() {
      if (found) void window.s3.openExternal(found.releaseUrl);
    },
  };
}
