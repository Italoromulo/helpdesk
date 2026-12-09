const BADGE_VARIANTS = {
  default: 'bg-[#F2F4F7] text-[#344054] border-[#E4E7EC]',
  neutral: 'bg-[#F2F4F7] text-[#475467] border-[#E4E7EC]',
  info: 'bg-[#EBF5F2] text-[#0B463B] border-[#BBE0D6]',
  success: 'bg-[#ECFDF3] text-[#067647] border-[#ABEFC6]',
  warning: 'bg-[#FFFAEB] text-[#B54708] border-[#FEDF89]',
  danger: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
};

const DOT_COLORS = {
  default: 'bg-[#667085]',
  neutral: 'bg-[#667085]',
  info: 'bg-[#0F5C4D]',
  success: 'bg-[#12B76A]',
  warning: 'bg-[#F79009]',
  danger: 'bg-[#F04438]',
};

export function Badge({ variant = 'default', dot = false, className = '', children }) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={['h-1.5 w-1.5 rounded-full', DOT_COLORS[variant] || DOT_COLORS.default].join(' ')}
        />
      )}
      {children}
    </span>
  );
}
