import { forwardRef, useId } from 'react';

export const Select = forwardRef(function Select(
  {
    label,
    error,
    hint,
    options = [],
    placeholder,
    id,
    className = '',
    containerClassName = '',
    children,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const selectId = id || generatedId;

  return (
    <div className={['flex flex-col gap-1.5', containerClassName].filter(Boolean).join(' ')}>
      {label && (
        <label htmlFor={selectId} className="text-[13px] font-medium text-[#14171A]">
          {label}
        </label>
      )}
      <select
        ref={ref}
        id={selectId}
        aria-invalid={error ? 'true' : undefined}
        className={[
          'h-9 w-full rounded-md border bg-white px-3 text-sm text-[#14171A]',
          'transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-0',
          error
            ? 'border-[#FDA29B] focus:border-[#B42318] focus:ring-[#B42318]/15'
            : 'border-[#D5D7D2] hover:border-[#B8BBB4] focus:border-[#0F5C4D] focus:ring-[#0F5C4D]/15',
          'disabled:cursor-not-allowed disabled:bg-[#F6F7F5] disabled:text-[#7C848D]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...props}
      >
        {placeholder && (
          <option value="" disabled={props.required}>
            {placeholder}
          </option>
        )}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
        {children}
      </select>
      {error && <p className="text-xs font-medium text-[#B42318]">{error}</p>}
      {!error && hint && <p className="text-xs text-[#5A626A]">{hint}</p>}
    </div>
  );
});
