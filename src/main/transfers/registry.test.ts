import { describe, it, expect } from 'vitest';
import { TransferRegistry } from './registry';

describe('TransferRegistry', () => {
  it('cancel aborts the signal of a started task and returns true', () => {
    const r = new TransferRegistry();
    const signal = r.start('a');
    expect(signal.aborted).toBe(false);
    expect(r.cancel('a')).toBe(true);
    expect(signal.aborted).toBe(true);
  });

  it('cancel of an unknown id returns false', () => {
    expect(new TransferRegistry().cancel('missing')).toBe(false);
  });

  it('finish removes the task', () => {
    const r = new TransferRegistry();
    r.start('a');
    expect(r.has('a')).toBe(true);
    r.finish('a');
    expect(r.has('a')).toBe(false);
    expect(r.cancel('a')).toBe(false);
  });

  it('start with an id that is already running throws', () => {
    const r = new TransferRegistry();
    r.start('a');
    expect(() => r.start('a')).toThrow();
  });

  it('allows reusing an id after finish', () => {
    const r = new TransferRegistry();
    r.start('a');
    r.finish('a');
    expect(r.start('a').aborted).toBe(false);
  });
});

describe('TransferRegistry.tryStart', () => {
  it('returns the signal for a new id and TransferAlreadyRunning for a running one', () => {
    const r = new TransferRegistry();
    const first = r.tryStart('t1');
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.data.aborted).toBe(false);
    expect(r.tryStart('t1')).toEqual({
      ok: false,
      error: { code: 'TransferAlreadyRunning', message: 'A transfer with id t1 is already running' },
    });
    r.finish('t1');
    expect(r.tryStart('t1').ok).toBe(true);
  });
});
