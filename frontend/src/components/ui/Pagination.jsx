import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './Button.jsx';

export function Pagination({
  page = 1,
  totalPages = 1,
  totalItems,
  onPageChange,
  className = '',
}) {
  if (totalPages <= 1 && !totalItems) return null;

  const canPrev = page > 1;
  const canNext = page < totalPages;

  return (
    <div
      className={[
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E4E5E1] bg-white px-4 py-2.5 text-sm text-[#5A626A] shadow-xs',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="tabular-nums">
        Página <span className="font-semibold text-[#14171A]">{page}</span> de{' '}
        <span className="font-semibold text-[#14171A]">{Math.max(1, totalPages)}</span>
        {typeof totalItems === 'number' && (
          <span className="ml-2 text-[#7C848D]">({totalItems} registros)</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={!canPrev}
          onClick={() => onPageChange?.(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
          Anterior
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={!canNext}
          onClick={() => onPageChange?.(page + 1)}
        >
          Próxima
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
