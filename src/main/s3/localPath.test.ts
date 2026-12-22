import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { safeLocalPath, isPortableSegment } from './localPath';

describe('isPortableSegment', () => {
  it.each(['CON', 'prn', 'Aux', 'nul', 'COM1', 'com9', 'LPT1', 'lpt9', 'con.txt', 'NUL.tar.gz', 'Com3.log'])(
    'rejects the Windows-reserved name %s',
    (name) => expect(isPortableSegment(name)).toBe(false),
  );
  it.each(['trailing.', 'trailing ', 'a:b', 'C:', '.', '..'])('rejects %j', (name) =>
    expect(isPortableSegment(name)).toBe(false),
  );
  it.each(['CONSOLE', 'COM10', 'COM0', 'LPT', 'auxiliary.txt', 'my con.txt', '.env', 'ä+b.txt', 'my file (1).txt'])(
    'accepts %j',
    (name) => expect(isPortableSegment(name)).toBe(true),
  );
});

describe('safeLocalPath portability rules', () => {
  it('rejects keys with a reserved, dot-/space-terminated or colon segment on any platform', () => {
    expect(safeLocalPath('/d', '', 'docs/CON')).toBeNull();
    expect(safeLocalPath('/d', '', 'docs/aux.txt')).toBeNull();
    expect(safeLocalPath('/d', '', 'dir./x.txt')).toBeNull();
    expect(safeLocalPath('/d', '', 'dir /x.txt')).toBeNull();
    expect(safeLocalPath('/d', '', 'a:b.txt')).toBeNull();
    expect(safeLocalPath('/d', '', 'a/./b.txt')).toBeNull();
  });
  it('still maps ordinary keys', () => {
    expect(safeLocalPath('/d', 'a/', 'a/b/c.txt')).toBe('/d/b/c.txt');
  });
});

describe('safeLocalPath with win32 path semantics', () => {
  const w = path.win32;
  it('maps a key under destDir', () => {
    expect(safeLocalPath('C:\\dl', 'a/', 'a/b/c.txt', w)).toBe('C:\\dl\\b\\c.txt');
  });
  it('rejects backslash traversal, drive letters and UNC-like keys', () => {
    expect(safeLocalPath('C:\\dl', '', '..\\..\\Windows\\x.dll', w)).toBeNull();
    expect(safeLocalPath('C:\\dl', '', 'a\\..\\..\\x', w)).toBeNull();
    expect(safeLocalPath('C:\\dl', '', 'D:\\x', w)).toBeNull();
    expect(safeLocalPath('C:\\dl', '', '\\\\server\\share\\x', w)).toBeNull();
  });
  it('rejects reserved names and trailing dots or spaces in backslash-separated segments', () => {
    expect(safeLocalPath('C:\\dl', '', 'a\\nul.txt', w)).toBeNull();
    expect(safeLocalPath('C:\\dl', '', 'a.\\b.txt', w)).toBeNull();
  });
});
