import { Inbox } from 'lucide-react';

export function EmptyState({
  icon: Icon = Inbox,
  title = 'Nenhum registro encontrado',
  description,
  action,
  className = '',
}) {
  return (
    <div
      className={[
        'flex flex-col items-center justify-center rounded-lg border border-dashed border-[#D5D7D2] bg-white px-6 py-12 text-center',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4E5E1] bg-[#F6F7F5] text-[#5A626A]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#14171A]">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-[#5A626A]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
