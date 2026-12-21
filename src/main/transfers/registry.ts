/** Tracks running transfers by task id so they can be cancelled from another IPC call. */
export class TransferRegistry {
  private readonly tasks = new Map<string, AbortController>();

  /** Registers a task and returns its abort signal. Throws if the id is already running. */
  start(taskId: string): AbortSignal {
    if (this.tasks.has(taskId)) throw new Error(`Transfer ${taskId} is already running`);
    const controller = new AbortController();
    this.tasks.set(taskId, controller);
    return controller.signal;
  }

  /** Aborts a running task. Returns false when no such task is running. */
  cancel(taskId: string): boolean {
    const controller = this.tasks.get(taskId);
    if (!controller) return false;
    controller.abort();
    return true;
  }

  /** Removes a task (call when it ends, whatever the outcome). */
  finish(taskId: string): void {
    this.tasks.delete(taskId);
  }

  has(taskId: string): boolean {
    return this.tasks.has(taskId);
  }
}
