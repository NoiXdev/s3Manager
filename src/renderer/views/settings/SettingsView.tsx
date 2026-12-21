import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AppearancePicker,
  Button,
  Callout,
  DataTable,
  DescriptionList,
  EmptyState,
  PageHeader,
  ProgressBar,
  SearchField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingsBlock,
  SettingsCard,
  SettingsRow,
  Switch,
  type DataTableColumn,
} from '@noix-dev/brix-react';
import type { ThemePreference } from '@noix-dev/brix-core';
import { APPEARANCE_KEY } from '../../appearance';
import type { LanguagePreference, LicenseVM, LinkExpiry, UpdateVM } from '../types';

export type { LanguagePreference, LicenseVM, LinkExpiry, UpdateVM } from '../types';

export interface SettingsViewProps {
  mode: ThemePreference;
  onModeChange(mode: ThemePreference): void;
  language: LanguagePreference;
  onLanguageChange(language: LanguagePreference): void;
  linkExpiry: LinkExpiry;
  onLinkExpiryChange(seconds: LinkExpiry): void;
  autoCheck: boolean;
  onAutoCheckChange(autoCheck: boolean): void;
  version: string;
  /** Whether secrets can be encrypted at rest on this machine. */
  encryption: boolean;
  accountCount: number;
  update: UpdateVM;
  onCheckUpdate(): void;
  onInstallUpdate(): void;
  onOpenRelease(): void;
  licenses: LicenseVM[];
  /** Opens a package's repository; without it package names are plain text. */
  onOpenLink?(url: string): void;
}

const LANGUAGES: { value: LanguagePreference; label?: string }[] = [
  { value: 'system' },
  { value: 'en', label: 'English' },
  { value: 'de', label: 'Deutsch' },
  { value: 'fr', label: 'Français' },
  { value: 'pl', label: 'Polski' },
  { value: 'nl', label: 'Nederlands' },
  { value: 'ro', label: 'Română' },
];

const EXPIRIES: { value: LinkExpiry; key: string }[] = [
  { value: 3600, key: 'settings.expiry1h' },
  { value: 86400, key: 'settings.expiry24h' },
  { value: 604800, key: 'settings.expiry7d' },
];

/** The update status line(s) for one update state, composed from Callout, Button and ProgressBar. */
function UpdateStatus({ update, onInstall, onOpenRelease }: { update: UpdateVM; onInstall(): void; onOpenRelease(): void }) {
  const { t } = useTranslation();
  const releaseButton = (
    <Button size="sm" variant="outline" onClick={onOpenRelease}>
      {t('settings.updateDownload')}
    </Button>
  );
  switch (update.state) {
    case 'idle':
      return null;
    case 'checking':
      return <p className="text-muted-foreground text-sm" role="status">{t('settings.checkingUpdates')}</p>;
    case 'upToDate':
      return (
        <Callout tone="success" role="status">
          {t('settings.upToDate')}
        </Callout>
      );
    case 'checkFailed':
      return (
        <Callout tone="danger" role="alert">
          {t('settings.updateCheckFailed')}
        </Callout>
      );
    case 'available':
      return (
        <Callout
          tone="info"
          title={t('settings.updateAvailable', { version: update.version })}
          actions={
            <>
              {update.hasInstaller && (
                <Button size="sm" onClick={onInstall}>
                  {t('settings.updateInstall')}
                </Button>
              )}
              {releaseButton}
            </>
          }
        />
      );
    case 'downloading':
      return (
        <div className="flex flex-col gap-2">
          <ProgressBar label={t('settings.updateDownloading')} readoutPosition="none" />
        </div>
      );
    case 'installerOpened':
      return (
        <Callout tone="success" role="status">
          {t('settings.updateInstallerOpened')}
        </Callout>
      );
    case 'failed':
      return (
        <Callout tone="danger" role="alert" actions={releaseButton}>
          {t('settings.updateInstallFailed')}
        </Callout>
      );
  }
}

/** The preferences, update and about screen. Every change is reported; nothing is stored here. */
/** Sections sit on the page without a frame of their own: only a hairline between them. */
const FLAT_SECTION = 'rounded-none bg-transparent py-4 ring-0';
/** The picker draws its own card in the rows layout; on the flat page it takes none. */
const FLAT_PICKER = 'rounded-none bg-transparent ring-0';

export function SettingsView(props: SettingsViewProps) {
  const { t } = useTranslation();
  const { update } = props;
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? props.licenses.filter((l) => l.name.toLowerCase().includes(q)) : props.licenses;
  }, [props.licenses, filter]);

  const columns = useMemo<DataTableColumn[]>(
    () => [
      { key: 'name', label: t('settings.licensePackage'), alwaysVisible: true, truncate: true },
      { key: 'version', label: t('settings.licenseVersion'), width: '9rem' },
      { key: 'license', label: t('settings.licenseType'), width: '12rem' },
    ],
    [t],
  );

  const { onOpenLink } = props;
  const cells: Record<string, (state: { row: LicenseVM }) => ReactNode> = {
    name: ({ row }) =>
      onOpenLink && row.repository ? (
        <Button variant="link" size="sm" onClick={() => onOpenLink(row.repository as string)}>
          {row.name}
        </Button>
      ) : (
        row.name
      ),
    version: ({ row }) => row.version,
    license: ({ row }) => row.license,
  };

  const busy = update.state === 'checking' || update.state === 'downloading';

  return (
    <div className="h-full overflow-auto">
      <PageHeader title={t('settings.title')} />
      <div className="divide-border mx-auto flex max-w-3xl flex-col divide-y px-6 pb-6">
        <SettingsCard className={FLAT_SECTION} title={t('settings.appearance')} description={t('settings.appearanceHelp')}>
          <SettingsBlock className="flex flex-col gap-3">
            <AppearancePicker
              themes={['noix']}
              storagePrefix={APPEARANCE_KEY}
              layout="rows"
              className={FLAT_PICKER}
              groups={['mode']}
              theme="noix"
              mode={props.mode}
              onModeChange={props.onModeChange}
            />
          </SettingsBlock>
        </SettingsCard>

        <SettingsCard className={FLAT_SECTION} title={t('settings.general')}>
          <SettingsRow label={t('settings.language')} hint={t('settings.languageHelp')}>
            {(field) => (
              <Select value={props.language} onValueChange={(v) => props.onLanguageChange(v as LanguagePreference)}>
                <SelectTrigger className="w-full" {...field.attrs}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.value} value={l.value}>
                      {l.label ?? t('settings.languageSystem')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </SettingsRow>
          <SettingsRow label={t('settings.defaultLinkExpiry')} hint={t('settings.linkExpiryHelp')}>
            {(field) => (
              <Select
                value={String(props.linkExpiry)}
                onValueChange={(v) => props.onLinkExpiryChange(Number(v) as LinkExpiry)}
              >
                <SelectTrigger className="w-full" {...field.attrs}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EXPIRIES.map((e) => (
                    <SelectItem key={e.value} value={String(e.value)}>
                      {t(e.key)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </SettingsRow>
        </SettingsCard>

        <SettingsCard className={FLAT_SECTION} title={t('settings.updates')}>
          <SettingsRow label={t('settings.autoCheck')} hint={t('settings.autoCheckHelp')} align="end">
            {(field) => (
              <Switch {...field.attrs} value={props.autoCheck} onValueChange={props.onAutoCheckChange} />
            )}
          </SettingsRow>
          <SettingsBlock className="flex flex-col gap-3">
            <div>
              <Button variant="outline" size="sm" disabled={busy} onClick={props.onCheckUpdate}>
                {t('settings.checkUpdates')}
              </Button>
            </div>
            <UpdateStatus update={update} onInstall={props.onInstallUpdate} onOpenRelease={props.onOpenRelease} />
          </SettingsBlock>
        </SettingsCard>

        <SettingsCard className={FLAT_SECTION} title={t('settings.about')}>
          <SettingsBlock>
            <DescriptionList
              layout="columns"
              items={[
                { label: t('settings.version'), value: props.version },
                {
                  label: t('settings.secretsEncryption'),
                  value: props.encryption ? t('settings.encryptionEnabled') : t('settings.encryptionUnavailable'),
                },
                { label: t('settings.accounts'), value: String(props.accountCount) },
              ]}
            />
          </SettingsBlock>
        </SettingsCard>

        <SettingsCard className={FLAT_SECTION} title={t('settings.licenses')}>
          <SettingsBlock className="flex flex-col gap-3">
            <SearchField
              label={t('settings.filterPackages')}
              placeholder={t('settings.filterPackagesPlaceholder')}
              value={filter}
              onValueChange={setFilter}
            />
            <DataTable<LicenseVM>
              columnMenu={false}
              aria-label={t('settings.licenses')}
              columns={columns}
              rows={filtered}
              rowKey={(l) => `${l.name}@${l.version}`}
              rowLabel={(l) => l.name}
              cells={cells}
              sort={null}
              virtual
              virtualHeight="20rem"
              empty={<EmptyState size="block" title={t('settings.noPackagesMatch')} />}
            />
          </SettingsBlock>
        </SettingsCard>
      </div>
    </div>
  );
}
