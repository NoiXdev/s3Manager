export type Settled<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string } };

/** A rejected IPC call is reported like a failed `Result`. */
export async function settle<T>(call: () => Promise<Settled<T>>): Promise<Settled<T>> {
  try {
    return await call();
  } catch (e) {
    return { ok: false, error: { code: 'Error', message: e instanceof Error ? e.message : String(e) } };
  }
}
