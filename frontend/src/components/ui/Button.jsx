import { forwardRef } from 'react';

const VARIANT_CLASSES = {
  primary:
    'bg-[#0F5C4D] text-white border-[#0F5C4D] hover:bg-[#0B463B] hover:border-[#0B463B] focus-visible:ring-[#0F5C4D] shadow-xs',
  secondary:
    'bg-white text-[#14171A] border-[#D5D7D2] hover:bg-[#F6F7F5] hover:border-[#C2C5BE] focus-visible:ring-[#0F5C4D] shadow-xs',
  danger:
    'bg-[#B42318] text-white border-[#B42318] hover:bg-[#912018] hover:border-[#912018] focus-visible:ring-[#B42318] shadow-xs',
  ghost:
    'bg-transparent text-[#5A626A] border-transparent hover:bg-[#EFECE6]/80 hover:text-[#14171A] focus-visible:ring-[#0F5C4D]',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
  lg: 'h-10 px-5 text-sm',
};

export const Button = forwardRef(function Button(
  {
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading = false,
    disabled = false,
    className = '',
    children,
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-md border font-medium transition-colors duration-150',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F6F7F5]',
        'disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
        SIZE_CLASSES[size] || SIZE_CLASSES.md,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {loading && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
        />
      )}
      {children}
    </button>
  );
});
