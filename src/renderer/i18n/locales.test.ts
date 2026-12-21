import { describe, it, expect } from 'vitest';
import { SUPPORTED_LOCALES } from './index';
import en from './locales/en.json';
import de from './locales/de.json';
import fr from './locales/fr.json';
import pl from './locales/pl.json';
import nl from './locales/nl.json';
import ro from './locales/ro.json';

type Tree = { [key: string]: string | Tree };

const CATALOGUES: Record<(typeof SUPPORTED_LOCALES)[number], Tree> = { en, de, fr, pl, nl, ro };
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flatten(tree: Tree, prefix = ''): string[] {
  return Object.entries(tree).flatMap(([key, value]) =>
    typeof value === 'string' ? [prefix + key] : flatten(value, `${prefix}${key}.`),
  );
}

/** Plural forms collapse to their base key; the `_other` form must exist for the base to count. */
function normalise(keys: string[]): { plain: Set<string>; pluralBases: Set<string> } {
  const plain = new Set<string>();
  const pluralBases = new Set<string>();
  const withOther = new Set(keys.filter((k) => k.endsWith('_other')).map((k) => k.replace(PLURAL_SUFFIX, '')));
  for (const key of keys) {
    const base = key.replace(PLURAL_SUFFIX, '');
    if (base !== key && withOther.has(base)) pluralBases.add(base);
    else plain.add(key);
  }
  return { plain, pluralBases };
}

describe('locale parity', () => {
  const reference = normalise(flatten(en));

  for (const locale of SUPPORTED_LOCALES) {
    if (locale === 'en') continue;
    it(`${locale} has exactly the key set of en`, () => {
      const actual = normalise(flatten(CATALOGUES[locale]));
      const missing = [
        ...[...reference.plain].filter((k) => !actual.plain.has(k)),
        ...[...reference.pluralBases].filter((k) => !actual.pluralBases.has(k)).map((k) => `${k}_other`),
      ];
      const extra = [
        ...[...actual.plain].filter((k) => !reference.plain.has(k)),
        ...[...actual.pluralBases].filter((k) => !reference.pluralBases.has(k)),
      ];
      expect({ missing, extra }, `${locale}: ${missing.length} missing, ${extra.length} extra`).toEqual({
        missing: [],
        extra: [],
      });
    });
  }
});
