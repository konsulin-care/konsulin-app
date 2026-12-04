import { useTranslations } from '@/i18n';

/**
 * Renders the site footer with the localized copyright line.
 *
 * @returns The footer element.
 */
export default function SiteFooter() {
  const t = useTranslations('common');
  const year = new Date().getFullYear();

  return (
    <footer className='container mt-20 flex h-14 flex-col-reverse items-center justify-between md:flex-row'>
      <p className='text-muted-foreground text-center text-xs leading-loose text-balance md:text-left md:text-sm'>
        {t('footer.copyright', { year })}
      </p>
    </footer>
  );
}
