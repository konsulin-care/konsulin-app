'use client';

import { PageHeading } from '@/components/app-bar';
import { LoadingSpinnerIcon } from '@/components/icons';
import ServiceCard from '@/components/practitioner/service-card';
import { Badge } from '@/components/ui/badge';
import { useTranslations } from '@/i18n';
import { useDetailPractitioner } from '@/services/clinic-practitioners';
import { generateAvatarSvgDataUrl } from '@/utils/gradientAvatar';
import { generateAvatarPlaceholder } from '@/utils/helper';
import type { HealthcareService } from 'fhir/r4';
import type { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';

type Props = {
  readonly practitionerRoleId: string;
};

/**
 * Format an address as a single-line string.
 */
function formatAddress(address: {
  line?: string[];
  district?: string;
  city?: string;
  postalCode?: string;
}): string {
  const parts: string[] = [];
  if (address.line) parts.push(...address.line);
  if (address.district) parts.push(address.district);
  if (address.city) parts.push(address.city);
  if (address.postalCode) parts.push(address.postalCode);
  return parts.join(', ');
}

/** Practitioner identity section with avatar, name, and specialty badges. */
function PractitionerIdentity({
  practitionerId,
  name,
  specialties,
  photoUrl
}: {
  readonly practitionerId: string;
  readonly name: string;
  readonly specialties: string[];
  readonly photoUrl?: string;
}) {
  const maxVisibleBadges = 3;
  const overflowCount =
    specialties.length > maxVisibleBadges
      ? specialties.length - maxVisibleBadges
      : 0;
  const visibleBadges =
    overflowCount > 0 ? specialties.slice(0, maxVisibleBadges) : specialties;
  const overflowLabel = `(${overflowCount}+)`;

  const [imgError, setImgError] = useState(false);

  const { initials, seed } = useMemo(
    () => generateAvatarPlaceholder({ id: practitionerId, name }),
    [practitionerId, name]
  );

  const gradientUrl = useMemo(
    () => (seed ? generateAvatarSvgDataUrl(seed, initials ?? '') : null),
    [seed, initials]
  );

  let avatar: ReactNode;
  if (photoUrl && !imgError) {
    avatar = (
      <Image
        src={photoUrl}
        alt={name}
        width={48}
        height={48}
        className='rounded-full object-cover'
        unoptimized
        onError={() => {
          setImgError(true);
        }}
      />
    );
  } else if (gradientUrl) {
    avatar = (
      <Image
        src={gradientUrl}
        alt={name}
        width={48}
        height={48}
        className='object-cover'
        unoptimized
      />
    );
  } else {
    avatar = (
      <div className='bg-turquoise-deep text-primary-foreground flex h-full w-full items-center justify-center rounded-full text-sm font-bold'>
        {initials}
      </div>
    );
  }

  return (
    <div className='flex items-center gap-3'>
      <div className='h-12 w-12 shrink-0 overflow-hidden rounded-full'>
        {avatar}
      </div>
      <div className='min-w-0 flex-1'>
        <PageHeading>{name}</PageHeading>
        {specialties.length > 0 && (
          <div className='mt-1 flex flex-wrap items-center gap-1'>
            {visibleBadges.map(s => (
              <Badge
                key={s}
                className='bg-muted text-charcoal-700 px-2 py-[2px] text-xs font-normal'
              >
                {s}
              </Badge>
            ))}
            {overflowCount > 0 && (
              <span className='text-muted-foreground text-xs'>
                {overflowLabel}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Clinic location block — renders name and address from a Location or Organization. */
function ClinicLocationSection({
  orgOrLocation,
  address
}: {
  readonly orgOrLocation:
    | {
        name?: string;
        address?: Array<{
          line?: string[];
          district?: string;
          city?: string;
          postalCode?: string;
        }>;
      }
    | undefined;
  readonly address:
    | { line?: string[]; district?: string; city?: string; postalCode?: string }
    | undefined;
}) {
  const t = useTranslations('common');
  if (!orgOrLocation) return null;
  return (
    <div>
      <div className='text-muted-foreground text-sm'>
        {t('practitioner.location_label')}
      </div>
      <div className='text-foreground text-sm font-medium'>
        {orgOrLocation.name}
      </div>
      {address && (
        <div className='text-muted-foreground mt-1 text-xs'>
          {formatAddress(address)}
        </div>
      )}
    </div>
  );
}

/** Healthcare service cards with fee and details. */
function HealthcareServicesSection({
  services,
  practitionerRoleId,
  onNavigate
}: {
  readonly services: HealthcareService[];
  readonly practitionerRoleId: string;
  readonly onNavigate: (url: string) => void;
}) {
  const activeServices = useMemo(
    () => services.filter((svc: HealthcareService) => svc.active !== false),
    [services]
  );

  const t = useTranslations('common');
  return (
    <div>
      <div className='text-foreground mb-2 text-sm font-bold'>
        {t('practitioner.healthcare_services')}
      </div>
      {activeServices.length > 0 ? (
        <div className='flex flex-col gap-2'>
          {activeServices.map((svc: HealthcareService) => (
            <ServiceCard
              key={svc.id}
              service={svc}
              onClick={() => {
                onNavigate(
                  `/practitioner/availability?id=${practitionerRoleId}&service=${svc.id}`
                );
              }}
            />
          ))}
        </div>
      ) : (
        <div className='text-muted-foreground text-sm'>
          {t('practitioner.no_services_listed')}
        </div>
      )}
    </div>
  );
}

/**
 * Extract practitioner name from detail:
 * 1. Prefer included Practitioner resource name[0].text
 * 2. Construct from name[0].given + family
 * 3. Use PractitionerRole's practitioner.display
 * 4. Fallback to the caller-provided default name
 */
function getPractitionerName(
  detail: import('@/services/clinic-practitioners').DetailPractitionerData,
  fallbackName: string
): string {
  const name = detail.practitioner?.name?.[0];
  if (name?.text) return name.text;
  if (name?.given?.length || name?.family) {
    return [...(name.given ?? []), name.family].filter(Boolean).join(' ');
  }
  return detail.resource.practitioner?.display ?? fallbackName;
}

/**
 * Patient-facing practitioner detail page.
 *
 * Shows avatar, name, specialty badges, full clinic location (name + address),
 * and healthcare service cards with fees, duration, and booking navigation.
 */
export default function PatientDetail({ practitionerRoleId }: Props) {
  const { newData: detail, isLoading } =
    useDetailPractitioner(practitionerRoleId);
  const router = useRouter();

  if (isLoading) {
    return (
      <div className='flex min-h-[40vh] items-center justify-center'>
        <LoadingSpinnerIcon
          width={56}
          height={56}
          className='w-full animate-spin'
        />
      </div>
    );
  }

  if (!detail) return null;

  return (
    <PatientDetailBody
      detail={detail}
      practitionerRoleId={practitionerRoleId}
      router={router}
    />
  );
}

/** Renders the main body of the patient detail page. */
function PatientDetailBody({
  detail,
  practitionerRoleId,
  router
}: {
  readonly detail: import('@/services/clinic-practitioners').DetailPractitionerData;
  readonly practitionerRoleId: string;
  readonly router: AppRouterInstance;
}) {
  const t = useTranslations('common');
  const services = detail.healthcareServices ?? [];
  const practitionerName = getPractitionerName(
    detail,
    t('practitioner.default_practitioner')
  );
  const specialties = (detail.resource.specialty ?? []).map(s => s.text);
  const practitionerId = detail.practitioner?.id ?? detail.resource.id ?? '';
  const displayOrg = detail.location ?? detail.organization;
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- FHIR detail is any-typed
  const firstAddr =
    detail.location?.address?.[0] ?? detail.organization?.address?.[0];
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- FHIR address is any-typed
  const displayAddress = firstAddr;
  const photoUrl = detail.practitioner?.photo?.[0]?.url;

  /** Navigate to the given URL using router. */
  const handleNavigate = (url: string) => {
    router.push(url);
  };

  return (
    <div className='flex flex-col gap-4'>
      <PractitionerIdentity
        practitionerId={practitionerId}
        name={practitionerName}
        specialties={specialties}
        photoUrl={photoUrl}
      />
      <ClinicLocationSection
        orgOrLocation={
          displayOrg as {
            name?: string;
            address?: Array<{
              line?: string[];
              district?: string;
              city?: string;
              postalCode?: string;
            }>;
          }
        }
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- FHIR address is any-typed
        address={displayAddress}
      />
      <HealthcareServicesSection
        services={services}
        practitionerRoleId={practitionerRoleId}
        onNavigate={handleNavigate}
      />
    </div>
  );
}
