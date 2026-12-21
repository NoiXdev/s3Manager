import type { CorsRuleVM } from '../types';

/** The AWS shape of one CORS rule, as shown in the JSON editor. */
interface AwsCorsRule {
  AllowedMethods: string[];
  AllowedOrigins: string[];
  AllowedHeaders?: string[];
  ExposeHeaders?: string[];
  MaxAgeSeconds?: number;
}

export function serializeCorsRules(rules: CorsRuleVM[]): string {
  const out = rules.map((r) => {
    const rule: AwsCorsRule = { AllowedMethods: r.allowedMethods, AllowedOrigins: r.allowedOrigins };
    if (r.allowedHeaders.length > 0) rule.AllowedHeaders = r.allowedHeaders;
    if (r.exposeHeaders.length > 0) rule.ExposeHeaders = r.exposeHeaders;
    if (r.maxAgeSeconds !== null) rule.MaxAgeSeconds = r.maxAgeSeconds;
    return rule;
  });
  return JSON.stringify(out, null, 2);
}

export type CorsParseResult = { ok: true; rules: CorsRuleVM[] } | { ok: false; error: string };

const isStrings = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** Parses and shape-checks CORS JSON. For the parent (mocks, phase 2); the view itself parses nothing. */
export function parseCorsJson(text: string): CorsParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${(e as Error).message}` };
  }
  if (!Array.isArray(data)) return { ok: false, error: 'CORS config must be a JSON array of rules.' };
  const rules: CorsRuleVM[] = [];
  for (const [i, element] of data.entries()) {
    const label = `Rule ${i + 1}`;
    if (typeof element !== 'object' || element === null) return { ok: false, error: `${label}: each rule must be an object.` };
    const raw = element as Record<string, unknown>;
    if (!isStrings(raw.AllowedMethods)) return { ok: false, error: `${label}: AllowedMethods must be an array of strings.` };
    if (!isStrings(raw.AllowedOrigins)) return { ok: false, error: `${label}: AllowedOrigins must be an array of strings.` };
    if (raw.AllowedHeaders !== undefined && !isStrings(raw.AllowedHeaders)) return { ok: false, error: `${label}: AllowedHeaders must be an array of strings.` };
    if (raw.ExposeHeaders !== undefined && !isStrings(raw.ExposeHeaders)) return { ok: false, error: `${label}: ExposeHeaders must be an array of strings.` };
    if (raw.MaxAgeSeconds !== undefined && typeof raw.MaxAgeSeconds !== 'number') return { ok: false, error: `${label}: MaxAgeSeconds must be a number.` };
    rules.push({
      allowedMethods: raw.AllowedMethods,
      allowedOrigins: raw.AllowedOrigins,
      allowedHeaders: raw.AllowedHeaders ?? [],
      exposeHeaders: raw.ExposeHeaders ?? [],
      maxAgeSeconds: raw.MaxAgeSeconds ?? null,
    });
  }
  return { ok: true, rules };
}
