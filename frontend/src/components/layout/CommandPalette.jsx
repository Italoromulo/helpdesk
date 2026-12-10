import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Laptop, Search, Ticket, X } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { STATUS_LABELS } from '../../utils/labels.js';

export function CommandPalette({ open, onClose }) {
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ tickets: [], articles: [], assets: [] });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults({ tickets: [], articles: [], assets: [] });
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults({ tickets: [], articles: [], assets: [] });
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await apiClient.get(`/search?q=${encodeURIComponent(trimmed)}`);
        if (!active) return;
        setResults({
          tickets: res?.tickets || [],
          articles: res?.articles || [],
          assets: res?.assets || [],
        });
      } catch {
        if (!active) return;
        setResults({ tickets: [], articles: [], assets: [] });
      } finally {
        if (active) setLoading(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, open]);

  if (!open) return null;

  const hasResults =
    results.tickets.length > 0 ||
    results.articles.length > 0 ||
    results.assets.length > 0;

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#11161A]/45 px-4 pt-20 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Busca rápida"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#E2E4DF] bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#E2E4DF] px-4 py-3">
          <Search className="h-4 w-4 text-[#6E7781]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Buscar chamados (SD-...), artigos da base ou ativos..."
            className="w-full bg-transparent text-sm text-[#11161A] placeholder:text-[#8C959F] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#6E7781] hover:bg-[#F4F5F2] hover:text-[#11161A]"
            aria-label="Fechar busca"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <p className="px-3 py-6 text-center text-xs text-[#6E7781]">
              Digite pelo menos 2 caracteres para buscar em Chamados, Base de Conhecimento e Ativos.
            </p>
          ) : loading ? (
            <p className="px-3 py-6 text-center text-xs text-[#6E7781]">Buscando...</p>
          ) : !hasResults ? (
            <p className="px-3 py-6 text-center text-xs text-[#6E7781]">
              Nenhum resultado encontrado para "{query.trim()}".
            </p>
          ) : (
            <div className="space-y-3 p-1">
              {results.tickets.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E7781]">
                    Chamados
                  </p>
                  <ul className="space-y-0.5">
                    {results.tickets.map((t) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => go(`/tickets/${t.id}`)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#F4F5F2]"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <Ticket className="h-4 w-4 shrink-0 text-[#0D5245]" />
                            <span className="font-mono text-xs font-semibold text-[#0D5245]">
                              {t.protocol}
                            </span>
                            <span className="truncate text-[#11161A]">{t.title}</span>
                          </span>
                          <span className="shrink-0 text-xs text-[#6E7781]">
                            {STATUS_LABELS[t.status] || t.status}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.articles.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E7781]">
                    Base de Conhecimento
                  </p>
                  <ul className="space-y-0.5">
                    {results.articles.map((art) => (
                      <li key={art.id}>
                        <button
                          type="button"
                          onClick={() => go('/kb')}
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#F4F5F2]"
                        >
                          <BookOpen className="h-4 w-4 shrink-0 text-[#0D5245]" />
                          <span className="truncate text-[#11161A]">{art.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {results.assets.length > 0 && (
                <div>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[#6E7781]">
                    Ativos de TI
                  </p>
                  <ul className="space-y-0.5">
                    {results.assets.map((asset) => (
                      <li key={asset.id}>
                        <button
                          type="button"
                          onClick={() => go('/assets')}
                          className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm hover:bg-[#F4F5F2]"
                        >
                          <Laptop className="h-4 w-4 shrink-0 text-[#0D5245]" />
                          <span className="font-mono text-xs font-semibold text-[#0D5245]">
                            {asset.assetTag}
                          </span>
                          <span className="truncate text-[#11161A]">{asset.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
