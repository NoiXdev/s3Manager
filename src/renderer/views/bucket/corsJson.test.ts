import { describe, it, expect } from 'vitest';
import { parseCorsJson, serializeCorsRules } from './corsJson';
import type { CorsRuleVM } from '../types';

const FULL: CorsRuleVM = {
  allowedOrigins: ['https://a.example'],
  allowedMethods: ['GET', 'PUT'],
  allowedHeaders: ['*'],
  exposeHeaders: ['ETag'],
  maxAgeSeconds: 60,
};
const MINIMAL: CorsRuleVM = { allowedOrigins: ['*'], allowedMethods: ['GET'], allowedHeaders: [], exposeHeaders: [], maxAgeSeconds: null };

describe('corsJson', () => {
  it('round-trips rules', () => {
    expect(parseCorsJson(serializeCorsRules([FULL, MINIMAL]))).toEqual({ ok: true, rules: [FULL, MINIMAL] });
  });
  it('round-trips an empty array', () => {
    expect(serializeCorsRules([])).toBe('[]');
    expect(parseCorsJson('[]')).toEqual({ ok: true, rules: [] });
  });
  it('omits empty optional fields and defaults them when missing', () => {
    expect(JSON.parse(serializeCorsRules([MINIMAL]))).toEqual([{ AllowedMethods: ['GET'], AllowedOrigins: ['*'] }]);
    expect(parseCorsJson('[{"AllowedMethods":["GET"],"AllowedOrigins":["*"]}]')).toEqual({ ok: true, rules: [MINIMAL] });
  });
  it('reports invalid JSON and a non-array', () => {
    const bad = parseCorsJson('[');
    expect(bad.ok === false && bad.error.code).toBe('invalidJson');
    expect(parseCorsJson('{}')).toEqual({ ok: false, error: { code: 'notArray' } });
  });
  it('reports wrong types with the rule and field', () => {
    expect(parseCorsJson('[1]')).toEqual({ ok: false, error: { code: 'ruleObject', rule: 1 } });
    expect(parseCorsJson('[{"AllowedMethods":"GET","AllowedOrigins":[]}]')).toEqual({
      ok: false,
      error: { code: 'ruleField', rule: 1, field: 'AllowedMethods', expected: 'stringArray' },
    });
    expect(parseCorsJson('[{"AllowedMethods":[],"AllowedOrigins":[]},{"AllowedMethods":[],"AllowedOrigins":[],"MaxAgeSeconds":"x"}]')).toEqual({
      ok: false,
      error: { code: 'ruleField', rule: 2, field: 'MaxAgeSeconds', expected: 'number' },
    });
  });
});
