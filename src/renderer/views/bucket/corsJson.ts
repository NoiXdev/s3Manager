import type { CorsRuleVM } from '../types';

/** The AWS shape of one CORS rule, as shown in the JSON editor. */
interface AwsCorsRule {
  ID?: string;
  AllowedMethods: string[];
  AllowedOrigins: string[];
  AllowedHeaders?: string[];
  ExposeHeaders?: string[];
  MaxAgeSeconds?: number;
}

export function serializeCorsRules(rules: CorsRuleVM[]): string {
  const out = rules.map((r) => {
    const rule: AwsCorsRule = { AllowedMethods: r.allowedMethods, AllowedOrigins: r.allowedOrigins };
    if (r.id) rule.ID = r.id;
    if (r.allowedHeaders.length > 0) rule.AllowedHeaders = r.allowedHeaders;
    if (r.exposeHeaders.length > 0) rule.ExposeHeaders = r.exposeHeaders;
    if (r.maxAgeSeconds !== null) rule.MaxAgeSeconds = r.maxAgeSeconds;
    return rule;
  });
  return JSON.stringify(out, null, 2);
}

/** A parse failure as a code plus parameters; the view translates it (`cors.jsonError.*`). */
export type CorsJsonError =
  | { code: 'invalidJson'; detail: string }
  | { code: 'notArray' }
  | { code: 'ruleObject'; rule: number }
  | { code: 'ruleField'; rule: number; field: string; expected: 'stringArray' | 'number' | 'string' };

export type CorsParseResult = { ok: true; rules: CorsRuleVM[] } | { ok: false; error: CorsJsonError };

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Parses and shape-checks CORS JSON. For the parent (mocks, phase 2); the view itself parses nothing. */
export function parseCorsJson(text: string): CorsParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: { code: 'invalidJson', detail: (e as Error).message } };
  }
  if (!Array.isArray(data)) return { ok: false, error: { code: 'notArray' } };
  const rules: CorsRuleVM[] = [];
  for (const [i, element] of data.entries()) {
    const rule = i + 1;
    const bad = (field: string, expected: 'stringArray' | 'number' | 'string'): CorsParseResult => ({
      ok: false,
      error: { code: 'ruleField', rule, field, expected },
    });
    if (typeof element !== 'object' || element === null) return { ok: false, error: { code: 'ruleObject', rule } };
    const raw = element as Record<string, unknown>;
    if (!isStrings(raw.AllowedMethods)) return bad('AllowedMethods', 'stringArray');
    if (!isStrings(raw.AllowedOrigins)) return bad('AllowedOrigins', 'stringArray');
    if (raw.AllowedHeaders !== undefined && !isStrings(raw.AllowedHeaders)) return bad('AllowedHeaders', 'stringArray');
    if (raw.ExposeHeaders !== undefined && !isStrings(raw.ExposeHeaders)) return bad('ExposeHeaders', 'stringArray');
    if (raw.ID !== undefined && typeof raw.ID !== 'string') return bad('ID', 'string');
    if (raw.MaxAgeSeconds !== undefined && typeof raw.MaxAgeSeconds !== 'number') return bad('MaxAgeSeconds', 'number');
    rules.push({
      allowedMethods: raw.AllowedMethods,
      allowedOrigins: raw.AllowedOrigins,
      allowedHeaders: raw.AllowedHeaders ?? [],
      exposeHeaders: raw.ExposeHeaders ?? [],
      maxAgeSeconds: raw.MaxAgeSeconds ?? null,
      ...(raw.ID !== undefined ? { id: raw.ID } : {}),
    });
  }
  return { ok: true, rules };
}
