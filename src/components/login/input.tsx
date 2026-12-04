import Image from 'next/image';

/**
 *
 */
type InputProps = {
  outline?: boolean;
  prefixIcon?: string;
  suffixIcon?: string;
  className?: string;
  onShow?: () => void;
} & React.InputHTMLAttributes<HTMLInputElement>;

/** No-operation function for optional callback defaults. */
const noop = (): void => undefined;

/** Empty alt marks the icon as decorative so screen readers skip it. */
const DECORATIVE_ALT = '';

/**
 *
 */
export default function Input({
  outline,
  prefixIcon,
  suffixIcon = '',
  className,
  onShow = noop,
  ...props
}: Readonly<InputProps>) {
  return (
    <div className={className}>
      {prefixIcon && (
        <Image
          width={16}
          height={18}
          src={prefixIcon}
          alt={DECORATIVE_ALT}
          aria-hidden='true'
        />
      )}
      <input
        className={
          outline
            ? 'w-full'
            : 'text-foreground placeholder:text-foreground w-full text-sm font-normal opacity-40 outline-none'
        }
        {...props}
      />
      {suffixIcon && (
        <button type='button' className='focus:outline-none' onClick={onShow}>
          <Image
            width={19}
            height={14}
            src={suffixIcon}
            alt={DECORATIVE_ALT}
            aria-hidden='true'
          />
        </button>
      )}
    </div>
  );
}
