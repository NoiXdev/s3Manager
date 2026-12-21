import { describe, it, expect, beforeEach } from 'vitest';
import { APPEARANCE_KEY, applyMode, bootMode } from './appearance';

const isDark = () => document.documentElement.classList.contains('dark');

beforeEach(() => {
  localStorage.clear();
  document.documentElement.classList.remove('dark');
});

describe('appearance', () => {
  it('applyMode("dark") adds the dark class and remembers the choice', () => {
    applyMode('dark');
    expect(isDark()).toBe(true);
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('dark');
  });

  it('applyMode("light") removes the dark class', () => {
    applyMode('dark');
    applyMode('light');
    expect(isDark()).toBe(false);
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('light');
  });

  it('remembers "system" itself, not the resolved colour', () => {
    applyMode('system');
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe('system');
  });

  it('bootMode applies a stored "dark" without any React render', () => {
    localStorage.setItem(APPEARANCE_KEY, 'dark');
    bootMode();
    expect(isDark()).toBe(true);
  });

  it('bootMode with nothing stored follows the OS (light in the jsdom shim)', () => {
    bootMode();
    expect(isDark()).toBe(false);
  });
});
