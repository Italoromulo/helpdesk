import { useEffect, useId } from 'react';
import { X } from 'lucide-react';

const SIZE_CLASSES = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  size = 'md',
  footer,
  children,
}) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        onClose?.();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14171A]/45 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        className={[
          'w-full rounded-lg border border-[#E4E5E1] bg-white shadow-panel',
          SIZE_CLASSES[size] || SIZE_CLASSES.md,
        ].join(' ')}
      >
        <div className="flex items-start justify-between border-b border-[#E4E5E1] px-5 py-4">
          <div>
            {title && (
              <h2 id={titleId} className="text-base font-semibold tracking-tight text-[#14171A]">
                {title}
              </h2>
            )}
            {description && <p className="mt-1 text-sm text-[#5A626A]">{description}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar modal"
              className="rounded-md p-1 text-[#7C848D] transition-colors hover:bg-[#F6F7F5] hover:text-[#14171A]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="px-5 py-4">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 rounded-b-lg border-t border-[#E4E5E1] bg-[#F6F7F5] px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
