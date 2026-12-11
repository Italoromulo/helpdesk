import { useState } from 'react';
import { Type } from 'lucide-react';
import { applyFontScale, getInitialFontScale } from '../../utils/theme.js';

const FONT_OPTIONS = [
  { key: 'normal', label: 'Padrão (100%)' },
  { key: 'large', label: 'Grande (110%)' },
  { key: 'xlarge', label: 'Extra grande (120%)' },
];

export function FontScaleSettings() {
  const [scale, setScale] = useState(() => getInitialFontScale());

  const handleChange = (next) => {
    setScale(next);
    applyFontScale(next);
  };

  return (
    <section className="rounded-lg border border-[#E2E4DF] bg-white p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#EBF3F0] text-[#0D5245]">
            <Type className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#11161A]">Tamanho da fonte</h3>
            <p className="mt-0.5 text-xs text-[#57606A]">
              Ajuste a escala de leitura da interface conforme sua preferência.
            </p>
          </div>
        </div>
        <div className="inline-flex flex-wrap gap-1.5 rounded-md border border-[#E2E4DF] bg-[#F4F5F2] p-1">
          {FONT_OPTIONS.map((opt) => {
            const active = scale === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => handleChange(opt.key)}
                aria-pressed={active}
                className={[
                  'rounded px-3 py-1.5 text-xs font-medium transition-colors',
                  active
                    ? 'bg-white text-[#11161A] shadow-xs'
                    : 'text-[#57606A] hover:text-[#11161A]',
                ].join(' ')}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
