import type { TFunction } from 'i18next';
import { notify } from '../../lib/notify';

/** One warning for the files of a drop or a pick that could not be read: the count, and the first name if any. */
export function warnUnreadable(paths: string[], t: TFunction): void {
  if (paths.length === 0) return;
  notify.warning(t('files.unreadable', { count: paths.length }), paths.find((path) => path !== ''));
}
