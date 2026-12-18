'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import { RotateCw } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

/**
 *
 */
export default function Notfound() {
  const t = useTranslations('common');
  const router = useRouter();

  return (
    <div className='container flex flex-col items-center'>
      <Image
        className='mt-32'
        width={250}
        height={250}
        alt={t('media.offline_alt')}
        src='/images/Fast-Internet.svg'
      />
      <h2 className='text-page-title mt-2 text-center'>
        {t('not_found.title')}
      </h2>
      <p className='text-sm opacity-50'>{t('not_found.description')}</p>

      <Button
        className='mt-8 gap-2'
        type='button'
        onClick={() => router.push('/')}
      >
        {t('unauthorized.go_home')}
        <RotateCw width={21} height={21} />
      </Button>
    </div>
  );
}
