import { toast } from '@noix-dev/brix-core';

export const notify = {
  success(title: string): void {
    toast.success(title);
  },
  error(title: string, message?: string): void {
    toast.error(title, message ?? null);
  },
  warning(title: string, message?: string): void {
    toast.warning(title, message ?? null);
  },
  /** A failed `Result`'s error or a thrown error: the caller's translated title, message `${code}: ${message}` (bare message without a code). */
  fromError(title: string, error: { code?: string; message: string }): void {
    toast.error(title, error.code ? `${error.code}: ${error.message}` : error.message);
  },
};
