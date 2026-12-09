import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

const ALERT_STYLES = {
  info: {
    wrapper: 'border-[#BBE0D6] bg-[#EBF5F2] text-[#0B463B]',
    icon: Info,
  },
  success: {
    wrapper: 'border-[#ABEFC6] bg-[#ECFDF3] text-[#067647]',
    icon: CheckCircle2,
  },
  warning: {
    wrapper: 'border-[#FEDF89] bg-[#FFFAEB] text-[#B54708]',
    icon: AlertTriangle,
  },
  error: {
    wrapper: 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
    icon: AlertCircle,
  },
};

export function Alert({ variant = 'info', title, onClose, className = '', children }) {
  const style = ALERT_STYLES[variant] || ALERT_STYLES.info;
  const Icon = style.icon;

  return (
    <div
      role="alert"
      className={[
        'flex items-start gap-3 rounded-md border px-4 py-3 text-sm',
        style.wrapper,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar alerta"
          className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
