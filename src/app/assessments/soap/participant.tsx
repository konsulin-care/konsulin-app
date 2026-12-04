import { LoadingSpinnerIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  DropdownMenu as Dropdown,
  DropdownMenuContent as DropdownContent,
  DropdownMenuItem as DropdownItem,
  DropdownMenuTrigger as DropdownTrigger
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useTranslations } from '@/i18n';
import {
  checkEmailExists,
  createProfile,
  signupByEmail
} from '@/services/profile';
import { Patient } from 'fhir/r4';
import { Check, ChevronDown, Plus, UsersIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

type DropdownOption = {
  patientId: string;
  patientName: string;
};

type DropdownProps = {
  list: DropdownOption[];
  value: string;
  placeholder: string;
  loading?: boolean;
  disabled?: boolean;
  onSelect: (value: DropdownOption) => void;
};

/** Button content for the dropdown trigger — shows selected patient and chevron. */
function TriggerContent({ label }: { readonly label: React.ReactNode }) {
  return (
    <div className='flex w-full items-center justify-between'>
      <span className='text-foreground text-sm font-normal'>{label}</span>
      <ChevronDown className='text-turquoise-deep ml-2 h-4 w-4 shrink-0 opacity-50' />
    </div>
  );
}

/** Dropdown item for creating a new patient. */
function NewPatientItem({ onClick }: { readonly onClick: () => void }) {
  const t = useTranslations('assessment');
  return (
    <DropdownItem className='w-full cursor-pointer' onSelect={onClick}>
      <div className='flex w-full items-center justify-start p-1'>
        <Plus color='hsla(220,9%,19%,0.4)' className='mr-[10px]' />
        {t('new_patient')}
      </div>
    </DropdownItem>
  );
}

/** Dropdown item for a single patient option. */
function PatientOptionItem({
  item,
  selected,
  onSelect
}: {
  readonly item: DropdownOption;
  readonly selected: boolean;
  readonly onSelect: (item: DropdownOption) => void;
}) {
  return (
    <DropdownItem
      onSelect={() => onSelect(item)}
      className={`w-full cursor-pointer ${
        selected ? 'bg-accent text-accent-foreground' : ''
      }`}
    >
      <div className='flex w-full items-center justify-start p-1'>
        <UsersIcon color='hsla(220,9%,19%,0.4)' className='mr-[10px]' />
        <span>{item.patientName}</span>
        {selected && <Check className='ml-2 h-4 w-4' />}
      </div>
    </DropdownItem>
  );
}

/** Patient-selector dropdown with in-dialog patient creation by email. */
export default function Participant({
  list,
  value,
  onSelect,
  placeholder,
  loading,
  disabled
}: DropdownProps) {
  const t = useTranslations('assessment');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [triggerWidth, setTriggerWidth] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [options, setOptions] = useState<DropdownOption[]>(list);

  useEffect(() => {
    if (triggerRef.current) {
      setTriggerWidth(triggerRef.current.offsetWidth);
    }
  }, [triggerRef.current?.offsetWidth]);

  useEffect(() => {
    setOptions(prev => {
      const listIds = new Set(list.map(o => o.patientId));
      const localOnly = prev.filter(o => !listIds.has(o.patientId));
      return [...list, ...localOnly];
    });
  }, [list]);

  /** Validate email format, sets error state on failure. */
  const handleEmailValidation = () => {
    if (!email.includes('@') || !email.includes('.', email.indexOf('@'))) {
      setError('Email address is invalid');
      return false;
    }
    setError('');
    return true;
  };

  /** Derive display name from FHIR Patient resource, falling back to email. */
  const derivePatientName = (
    patient: Patient | null,
    fallbackEmail: string
  ) => {
    const name = patient?.name?.[0];
    if (!name) return fallbackEmail;
    if (name.text && name.text.trim() !== '') return name.text;
    const given = name.given?.join(' ').trim();
    const family = name.family?.trim();
    const combined = [given, family].filter(Boolean).join(' ').trim();
    return combined || fallbackEmail;
  };

  /** Create or retrieve a patient by email, update local options, and select. */
  const handleCreatePatient = async () => {
    const isValid = handleEmailValidation();
    if (!isValid) return;

    setIsSubmitting(true);
    try {
      const check = await checkEmailExists(email.trim());
      let patientId = '';
      let patientName = email.trim();

      if (check.exists && check.patientIds.length > 0) {
        patientId = check.patientIds[0];
      } else {
        const patient = (await createProfile({
          userId: null,
          email: email.trim(),
          phoneNumber: '',
          type: 'Patient'
        })) as Patient;

        if (!patient?.id) {
          throw new Error('Failed to create patient');
        }
        await signupByEmail(email.trim());
        patientId = patient.id;
        patientName = derivePatientName(patient, email.trim());
      }

      const newOption = { patientId, patientName };
      setOptions(prev => {
        const exists = prev.some(opt => opt.patientId === newOption.patientId);
        return exists ? prev : [...prev, newOption];
      });
      onSelect(newOption);
      setIsOpen(false);
      setEmail('');
      setError('');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to create new patient resource'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const dialogContent = (
    <div className='space-y-4'>
      <div className='flex flex-col gap-2'>
        <Input
          type='email'
          placeholder={t('email_placeholder')}
          className='w-full rounded border p-2'
          value={email}
          onChange={e => setEmail(e.target.value)}
          disabled={isSubmitting}
        />
        {error && <div className='text-danger text-sm'>{error}</div>}
      </div>
      <Button
        className='bg-primary text-primary-foreground w-full'
        onClick={() => {
          handleCreatePatient().catch(console.error);
        }}
        disabled={isSubmitting}
      >
        {isSubmitting ? (
          <LoadingSpinnerIcon
            width={20}
            height={20}
            className='w-full animate-spin'
          />
        ) : (
          t('register_patient')
        )}
      </Button>
    </div>
  );

  const renderDialogContent = (
    <>
      <DialogHeader>
        {/* eslint-disable-next-line react/jsx-max-depth */}
        <DialogTitle className='text-muted-foreground'>
          {t('create_patient_profile')}
        </DialogTitle>
        {/* eslint-disable-next-line react/jsx-max-depth */}
        <DialogDescription />
      </DialogHeader>
      {dialogContent}
      <DialogFooter>
        {/* eslint-disable-next-line react/jsx-max-depth */}
        <DialogClose asChild />
      </DialogFooter>
    </>
  );

  const triggerLabel = loading ? (
    <LoadingSpinnerIcon
      width={20}
      height={20}
      className='w-full animate-spin'
    />
  ) : (
    (options.length > 0 &&
      options.find(option => option.patientId === value)?.patientName) ||
    placeholder
  );

  const dropdownItems =
    options.length > 0 ? (
      options.map(item => (
        <PatientOptionItem
          key={item.patientId}
          item={item}
          selected={value === item.patientId}
          onSelect={onSelect}
        />
      ))
    ) : (
      <div className='text-muted-foreground px-4 py-2 text-sm'>
        {t('no_patient_today')}
      </div>
    );

  return (
    // skipcq: JS-0415 — nesting inherent to component structure
    <>
      <div className='w-full'>
        <Dropdown>
          <DropdownTrigger asChild>
            <Button
              ref={triggerRef}
              variant='outline'
              className='bg-popover h-[56px] w-full justify-start'
              disabled={loading || disabled}
            >
              {/* eslint-disable-next-line react/jsx-max-depth */}
              <UsersIcon color='hsla(220,9%,19%,0.4)' className='mr-[10px]' />
              {/* eslint-disable-next-line react/jsx-max-depth */}
              <TriggerContent label={triggerLabel} />
            </Button>
          </DropdownTrigger>
          <DropdownContent
            style={{ minWidth: triggerWidth }}
            className='max-h-60 overflow-y-auto'
          >
            <NewPatientItem onClick={() => setIsOpen(true)} />
            {dropdownItems}
          </DropdownContent>
        </Dropdown>
      </div>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>{renderDialogContent}</DialogContent>
      </Dialog>
    </>
  );
}
