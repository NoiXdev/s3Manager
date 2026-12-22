import { describe, it, expect } from 'vitest';
import type { TaskVM } from '../views/types';
import { taskReducer, outcomeOf } from './taskState';

const task = (over: Partial<TaskVM> = {}): TaskVM => ({
  id: 't1', kind: 'upload', label: 'a.txt', state: 'running', loaded: 0, total: null, ...over,
});

describe('taskReducer', () => {
  it('start appends the task', () => {
    expect(taskReducer([], { type: 'start', task: task() })).toEqual([task()]);
  });

  it('run moves a queued task to running', () => {
    expect(taskReducer([task({ state: 'queued' })], { type: 'run', id: 't1' })[0].state).toBe('running');
  });

  it('run leaves a task that is no longer queued alone', () => {
    const tasks = [task({ state: 'cancelled' })];
    expect(taskReducer(tasks, { type: 'run', id: 't1' })).toBe(tasks);
  });

  it('progress with a null total keeps it null and updates loaded', () => {
    const out = taskReducer([task()], { type: 'progress', id: 't1', loaded: 42, total: null });
    expect(out[0]).toMatchObject({ loaded: 42, total: null });
  });

  it('progress stores filesDone and filesTotal', () => {
    const out = taskReducer([task()], { type: 'progress', id: 't1', loaded: 1, total: 9, filesDone: 2, filesTotal: 5 });
    expect(out[0]).toMatchObject({ loaded: 1, total: 9, filesDone: 2, filesTotal: 5 });
  });

  it('progress for an unknown id returns the same array', () => {
    const tasks = [task()];
    expect(taskReducer(tasks, { type: 'progress', id: 'nope', loaded: 1, total: 2 })).toBe(tasks);
  });

  it('progress for a finished task returns the same array', () => {
    const tasks = [task({ state: 'done' })];
    expect(taskReducer(tasks, { type: 'progress', id: 't1', loaded: 1, total: 2 })).toBe(tasks);
  });

  it('finish done marks the task done', () => {
    expect(taskReducer([task()], { type: 'finish', id: 't1', outcome: 'done' })[0].state).toBe('done');
  });

  it('finish cancelled sets cancelled without an error', () => {
    const out = taskReducer([task()], { type: 'finish', id: 't1', outcome: 'cancelled' });
    expect(out[0].state).toBe('cancelled');
    expect(out[0].error).toBeUndefined();
  });

  it('finish with an error marks the task failed with the message', () => {
    const out = taskReducer([task()], { type: 'finish', id: 't1', outcome: { error: 'Boom: x' } });
    expect(out[0]).toMatchObject({ state: 'failed', error: 'Boom: x' });
  });

  it('remove drops the task', () => {
    expect(taskReducer([task()], { type: 'remove', id: 't1' })).toEqual([]);
  });

  it('clearFinished keeps queued and running, drops done, failed and cancelled', () => {
    const tasks = [
      task({ id: 'q', state: 'queued' }), task({ id: 'r', state: 'running' }),
      task({ id: 'd', state: 'done' }), task({ id: 'f', state: 'failed' }), task({ id: 'c', state: 'cancelled' }),
    ];
    expect(taskReducer(tasks, { type: 'clearFinished' }).map((t) => t.id)).toEqual(['q', 'r']);
  });
});

describe('outcomeOf', () => {
  it('maps ok to done', () => {
    expect(outcomeOf({ ok: true })).toBe('done');
  });
  it('maps Cancelled to cancelled, not an error', () => {
    expect(outcomeOf({ ok: false, error: { code: 'Cancelled', message: 'Upload cancelled' } })).toBe('cancelled');
  });
  it('maps other failures to code: message', () => {
    expect(outcomeOf({ ok: false, error: { code: 'AccessDenied', message: 'no' } })).toEqual({ error: 'AccessDenied: no' });
  });
});
