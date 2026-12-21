import { useState } from 'react';
import {
  BucketSettingsView,
  type BucketSettingsTab,
} from '../src/renderer/views/bucket/BucketSettingsView';
import { parseCorsJson, serializeCorsRules } from '../src/renderer/views/bucket/corsJson';
import type { CorsRuleVM } from '../src/renderer/views/types';
import { corsRulesOf, objectLockOf } from './fixtures';
import type { SectionProps } from './placeholders';

interface CorsDraft {
  rules: CorsRuleVM[];
  mode: 'form' | 'json';
  json: string;
}

function BucketSettingsMock({ bucket, setSection, boot }: SectionProps & { bucket: NonNullable<SectionProps['bucket']> }) {
  const [tab, setTab] = useState<BucketSettingsTab>(boot?.bucketTab ?? 'cors');
  const [draft, setDraft] = useState<CorsDraft>(() => {
    const rules = corsRulesOf(bucket.name);
    return { rules, mode: boot?.corsMode ?? 'form', json: serializeCorsRules(rules) };
  });
  const [versioning, setVersioning] = useState(bucket.versioning);
  const [lock, setLock] = useState(() => objectLockOf(bucket.name));

  // The parent computes the error; while in JSON mode it also keeps `rules` in step with valid JSON.
  const parsed = draft.mode === 'json' ? parseCorsJson(draft.json) : null;
  const jsonError = parsed && !parsed.ok ? parsed.error : null;

  return (
    <BucketSettingsView
      bucket={{ ...bucket, versioning }}
      tab={tab}
      onTabChange={setTab}
      onBack={() => setSection('files')}
      cors={{ ...draft, jsonError }}
      onCorsChange={(next) => {
        const result = next.mode === 'json' ? parseCorsJson(next.json) : null;
        setDraft({ ...next, rules: result?.ok ? result.rules : next.rules });
      }}
      onCorsSave={() => console.info('[mock] cors save', draft.rules)}
      onCorsClear={() => setDraft({ rules: [], mode: 'form', json: '[]' })}
      onVersioningChange={setVersioning}
      objectLock={lock}
      onObjectLockSave={(v) => {
        setLock(v);
        console.info('[mock] object lock save', v);
      }}
      onObjectLockRemove={() => setLock({ mode: null, period: null, unit: 'Days' })}
    />
  );
}

/** Starts each bucket fresh: its fixture rules, versioning and lock default. */
export function BucketSettingsSection(props: SectionProps) {
  if (props.bucket === null) return <p className="text-muted-foreground p-6 text-sm">-</p>;
  return <BucketSettingsMock key={props.bucket.name} {...props} bucket={props.bucket} />;
}
