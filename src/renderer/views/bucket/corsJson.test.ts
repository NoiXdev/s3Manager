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
  it('round-trips a rule ID and leaves it out of the JSON when absent', () => {
    const withId: CorsRuleVM = { ...FULL, id: 'rule-1' };
    expect(JSON.parse(serializeCorsRules([withId]))[0].ID).toBe('rule-1');
    expect(JSON.parse(serializeCorsRules([{ ...FULL, id: null }, MINIMAL]))).toEqual([
      expect.not.objectContaining({ ID: expect.anything() }),
      expect.not.objectContaining({ ID: expect.anything() }),
    ]);
    expect(parseCorsJson(serializeCorsRules([withId, MINIMAL]))).toEqual({ ok: true, rules: [withId, MINIMAL] });
  });
  it('rejects a non-string ID', () => {
    const r = parseCorsJson('[{"AllowedMethods":["GET"],"AllowedOrigins":["*"],"ID":3}]');
    expect(r).toEqual({ ok: false, error: { code: 'ruleField', rule: 1, field: 'ID', expected: 'string' } });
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
