import type enAdmin from '@/messages/en/admin.json';
import type enAssessment from '@/messages/en/assessment.json';
import type enAuth from '@/messages/en/auth.json';
import type enCommon from '@/messages/en/common.json';
import type enHome from '@/messages/en/home.json';
import type enInterpretation from '@/messages/en/interpretation.json';
import type enInterview from '@/messages/en/interview.json';
import type enPageHeader from '@/messages/en/page-header.json';
import type enProfile from '@/messages/en/profile.json';
import type enResearch from '@/messages/en/research.json';
import type enToast from '@/messages/en/toast.json';

/**
 * Widens a namespace catalog just enough for call sites that still pass a
 * runtime-composed key. The known catalog keys stay accessible, while the
 * open index lets those dynamic keys through until their copy is migrated.
 */
type LooseNamespace<Catalog extends object> = {
  [Key in keyof Catalog]: Catalog[Key] extends object
    ? LooseNamespace<Catalog[Key]>
    : Catalog[Key];
} & {
  /**
   * @type {*} Open index for runtime-composed keys pending migration.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamic keys migrate in later tasks
  [key: string]: any;
};

declare module 'next-intl' {
  /**
   * Binds next-intl's global config to this app: the supported locales and
   * the message shape of every namespace. An unknown key or namespace in a
   * t() call or useTranslations() argument becomes a compile error.
   */
  interface AppConfig {
    Locale: 'en' | 'id';
    Messages: {
      admin: typeof enAdmin;
      assessment: LooseNamespace<typeof enAssessment>;
      auth: typeof enAuth;
      common: LooseNamespace<typeof enCommon>;
      home: typeof enHome;
      interpretation: LooseNamespace<typeof enInterpretation>;
      interview: typeof enInterview;
      'page-header': LooseNamespace<typeof enPageHeader>;
      profile: LooseNamespace<typeof enProfile>;
      research: LooseNamespace<typeof enResearch>;
      toast: typeof enToast;
    };
  }
}
