import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { FiTrash2 } from 'react-icons/fi';
import { Button, Checkbox, ConfirmDialog, FormField, Input, SegmentedChoice, TagInput } from '@noix-dev/brix-react';
import { CodeEditor } from '@noix-dev/brix-react/code-editor';
import { json } from '@codemirror/lang-json';
import type { CorsRuleVM } from '../types';
import { serializeCorsRules, type CorsJsonError } from './corsJson';

export interface CorsDraft {
  rules: CorsRuleVM[];
  mode: 'form' | 'json';
  json: string;
  /** Computed by the parent; the view parses nothing and only translates it. */
  jsonError: CorsJsonError | null;
}

interface Props {
  cors: CorsDraft;
  /**
   * The parent owns the draft. While `mode` is `'json'` the parent keeps `rules` in step with a
   * valid `json`, so that switching back to the form shows what was typed.
   */
  onChange(next: { rules: CorsRuleVM[]; mode: 'form' | 'json'; json: string }): void;
  onSave(): void;
  onClear(): void;
}

const METHODS = ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'] as const;
const NEW_RULE: CorsRuleVM = { allowedOrigins: ['*'], allowedMethods: ['GET'], allowedHeaders: [], exposeHeaders: [], maxAgeSeconds: null, id: null };
/** Held at module scope: the editor reads its extensions once. */
const JSON_GRAMMAR = [json()];

function describeError(t: TFunction, e: CorsJsonError): string {
  if (e.code === 'invalidJson') return t('cors.jsonError.invalidJson', { detail: e.detail });
  if (e.code === 'notArray') return t('cors.jsonError.notArray');
  if (e.code === 'ruleObject') return t('cors.jsonError.ruleObject', { rule: e.rule });
  return t('cors.jsonError.ruleField', { rule: e.rule, field: e.field, expected: t(`cors.jsonError.${e.expected}`) });
}

/** A whole number of seconds, or null for anything else (empty, `-`, `1.5`). */
function parseMaxAge(text: string): number | null {
  const n = Number(text);
  return text.trim() === '' || !Number.isInteger(n) || n < 0 ? null : n;
}

/**
 * Keeps what is typed as text, so `-` or a half-typed value stays visible while the parent only
 * ever sees the parsed number. The text follows the prop only when the two parse differently.
 */
function MaxAgeInput({ value, onChange, ...attrs }: { value: number | null; onChange(next: number | null): void } & Omit<React.ComponentProps<typeof Input>, 'value' | 'onValueChange' | 'onChange'>) {
  const [text, setText] = useState(value === null ? '' : String(value));
  if (parseMaxAge(text) !== value) setText(value === null ? '' : String(value));
  return (
    <Input
      {...attrs}
      inputMode="numeric"
      value={text}
      onValueChange={(next) => {
        setText(next);
        onChange(parseMaxAge(next));
      }}
    />
  );
}

export function CorsTab({ cors, onChange, onSave, onClear }: Props) {
  const { t } = useTranslation();
  const [clearing, setClearing] = useState(false);
  const { rules, mode } = cors;
  const invalid = mode === 'json' && cors.jsonError !== null;

  const setRules = (next: CorsRuleVM[]) => onChange({ rules: next, mode, json: cors.json });
  const patch = (index: number, change: Partial<CorsRuleVM>) =>
    setRules(rules.map((rule, i) => (i === index ? { ...rule, ...change } : rule)));

  return (
    <div className="flex flex-col gap-4 pt-3">
      <SegmentedChoice
        className="self-start"
        groupLabel={t('cors.title')}
        value={mode}
        options={[
          { value: 'form', label: t('cors.modeForm'), disabled: invalid },
          { value: 'json', label: t('cors.modeJson') },
        ]}
        onValueChange={(next) => {
          if (next === mode) return;
          if (next === 'json') onChange({ rules, mode: 'json', json: serializeCorsRules(rules) });
          else if (cors.jsonError === null) onChange({ rules, mode: 'form', json: cors.json });
        }}
      />

      {mode === 'form' ? (
        <>
          {rules.length === 0 && <p className="text-muted-foreground text-sm">{t('cors.empty')}</p>}
          {rules.map((rule, index) => (
            <section
              key={index}
              aria-label={`${t('cors.rule.label')} ${index + 1}`}
              className="border-border flex flex-col gap-3 border-t pt-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{`${t('cors.rule.label')} ${index + 1}`}</h3>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('cors.rule.removeAria')}
                  onClick={() => setRules(rules.filter((_, i) => i !== index))}
                >
                  <FiTrash2 aria-hidden />
                </Button>
              </div>
                <FormField label={t('cors.rule.allowedOrigins')}>
                  {({ attrs }) => <TagInput {...attrs} value={rule.allowedOrigins} onValueChange={(v) => patch(index, { allowedOrigins: v })} commitOnBlur />}
                </FormField>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="text-sm font-medium">{t('cors.rule.allowedMethods')}</legend>
                  <div className="flex flex-wrap gap-4">
                    {METHODS.map((method) => (
                      <label key={method} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          aria-label={method}
                          value={rule.allowedMethods.includes(method)}
                          onValueChange={(on) =>
                            patch(index, {
                              allowedMethods: on
                                ? METHODS.filter((m) => m === method || rule.allowedMethods.includes(m))
                                : rule.allowedMethods.filter((m) => m !== method),
                            })
                          }
                        />
                        <span aria-hidden>{method}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <FormField label={t('cors.rule.allowedHeaders')}>
                  {({ attrs }) => <TagInput {...attrs} value={rule.allowedHeaders} onValueChange={(v) => patch(index, { allowedHeaders: v })} commitOnBlur />}
                </FormField>
                <FormField label={t('cors.rule.exposeHeaders')}>
                  {({ attrs }) => <TagInput {...attrs} value={rule.exposeHeaders} onValueChange={(v) => patch(index, { exposeHeaders: v })} commitOnBlur />}
                </FormField>
                <FormField label={t('cors.rule.maxAge')}>
                  {({ attrs }) => (
                    <MaxAgeInput {...attrs} value={rule.maxAgeSeconds} onChange={(v) => patch(index, { maxAgeSeconds: v })} />
                  )}
                </FormField>
            </section>
          ))}
          <Button size="sm" variant="outline" className="self-start" onClick={() => setRules([...rules, { ...NEW_RULE }])}>
            {t('cors.addRule')}
          </Button>
        </>
      ) : (
        <FormField label={t('cors.jsonAria')} labelHidden error={cors.jsonError ? describeError(t, cors.jsonError) : undefined}>
          {({ attrs }) => (
            <CodeEditor
              value={cors.json}
              onValueChange={(next) => onChange({ rules, mode: 'json', json: next })}
              extensions={JSON_GRAMMAR}
              minHeight="18rem"
              invalid={cors.jsonError !== null}
              contentAttributes={{
                ...(attrs.id ? { id: String(attrs.id) } : {}),
                'aria-label': t('cors.jsonAria'),
                ...(attrs['aria-describedby'] ? { 'aria-describedby': String(attrs['aria-describedby']) } : {}),
              }}
            />
          )}
        </FormField>
      )}

      <div className="flex gap-2">
        <Button size="sm" disabled={invalid} onClick={onSave}>
          {t('cors.save')}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setClearing(true)}>
          {t('cors.clearAll')}
        </Button>
      </div>

      <ConfirmDialog
        open={clearing}
        onOpenChange={setClearing}
        tone="danger"
        title={t('cors.clearConfirm')}
        confirmLabel={t('cors.clearConfirmLabel')}
        onConfirm={() => {
          setClearing(false);
          onClear();
        }}
      />
    </div>
  );
}
