import type { AppearanceMode } from '../src/renderer/appearance';
import type { SupportedLocale } from '../src/renderer/i18n';
import type { AccountVM, BucketVM, MockState, Section } from '../src/renderer/views/types';
import type { MockBoot } from './urlState';

/** State the mock app owns and hands to every section. */
export interface SectionProps {
  mockState: MockState;
  account: AccountVM | null;
  bucket: BucketVM | null;
  prefix: string;
  selection: string[];
  setSection: (section: Section) => void;
  setAccountId: (id: string) => void;
  setBucketName: (name: string | null) => void;
  setPrefix: (prefix: string) => void;
  setSelection: (keys: string[]) => void;
  /** The dev bar's colour mode and app language; changing them here moves the whole mock. */
  mode: AppearanceMode;
  setMode: (mode: AppearanceMode) => void;
  language: SupportedLocale;
  setLanguage: (language: SupportedLocale) => void;
  /**
   * The state the page's URL asked for, until the first render is committed; a section reads it
   * once, when it mounts, so moving around the mock afterwards starts each screen fresh.
   */
  boot: MockBoot | null;
}
