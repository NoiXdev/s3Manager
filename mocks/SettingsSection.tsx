import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SettingsView,
  type LanguagePreference,
  type LicenseVM,
  type LinkExpiry,
  type UpdateVM,
} from '../src/renderer/views/settings/SettingsView';
import licensesData from '../src/renderer/components/settings/licenses.generated.json';
import { accounts } from './fixtures';
import type { SectionProps } from './placeholders';

const LICENSES = licensesData as unknown as LicenseVM[];
const CHECK_MS = 1200;
const DOWNLOAD_MS = 4000;

/** Each check takes the next outcome, so every state is reachable by clicking "Check for updates" repeatedly. */
const CHECK_OUTCOMES: UpdateVM[] = [
  { state: 'available', version: '1.5.0', hasInstaller: true },
  { state: 'checkFailed' },
  { state: 'available', version: '1.6.0', hasInstaller: false },
  { state: 'upToDate' },
];

/**
 * Owns the preference values and fakes the update flow with timers. Mode and language go through
 * the dev bar's state, so the whole mock follows. Installs alternate between finishing and failing.
 */
export function SettingsSection({ mockState, mode, setMode, language, setLanguage }: SectionProps) {
  const [languagePref, setLanguagePref] = useState<LanguagePreference>('system');
  const [linkExpiry, setLinkExpiry] = useState<LinkExpiry>(3600);
  const [autoCheck, setAutoCheck] = useState(true);
  const [update, setUpdate] = useState<UpdateVM>({ state: 'idle' });

  const checks = useRef(0);
  const installs = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const later = useCallback((ms: number, fn: () => void) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // The dev bar can change the language too: show it unless "system" (which resolves to English) is still what is in force.
  const shownLanguage: LanguagePreference = languagePref === 'system' && language === 'en' ? 'system' : language;

  const checkUpdate = () => {
    setUpdate({ state: 'checking' });
    later(CHECK_MS, () => setUpdate(CHECK_OUTCOMES[checks.current++ % CHECK_OUTCOMES.length]));
  };
  const installUpdate = () => {
    const { version } = update;
    setUpdate({ state: 'downloading', version, hasInstaller: true });
    later(DOWNLOAD_MS, () =>
      setUpdate(installs.current++ % 2 === 0 ? { state: 'installerOpened', version } : { state: 'failed', version, hasInstaller: true }),
    );
  };

  return (
    <SettingsView
      mode={mode}
      onModeChange={setMode}
      language={shownLanguage}
      onLanguageChange={(next) => {
        setLanguagePref(next);
        setLanguage(next === 'system' ? 'en' : next);
      }}
      linkExpiry={linkExpiry}
      onLinkExpiryChange={setLinkExpiry}
      autoCheck={autoCheck}
      onAutoCheckChange={setAutoCheck}
      version="1.4.2"
      encryption={mockState !== 'error'}
      accountCount={mockState === 'empty' ? 0 : accounts.length}
      update={update}
      onCheckUpdate={checkUpdate}
      onInstallUpdate={installUpdate}
      onOpenRelease={() => console.info('[mock] open release page')}
      licenses={mockState === 'empty' ? [] : LICENSES}
      onOpenLink={(url) => console.info('[mock] open', url)}
    />
  );
}
