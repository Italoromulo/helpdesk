import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Search, Zap, X } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Badge } from '../../../components/ui/Badge.jsx';

export function QuickReplyPicker({ categoryId, onSelect }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [loadedOnce, setLoadedOnce] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [open]);

  useEffect(() => {
    if (!open || loadedOnce) return;

    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (categoryId) params.set('categoryId', categoryId);
        const res = await apiClient.get(`/quick-replies?${params.toString()}`);
        if (active) {
          setItems(res?.data || []);
          setLoadedOnce(true);
        }
      } catch (err) {
        if (active) {
          setError(err?.message || 'Não foi possível carregar os modelos.');
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      active = false;
    };
  }, [open, loadedOnce, categoryId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.content.toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#D5D7D2] bg-white px-2.5 text-xs font-medium text-[#14171A] shadow-xs transition-colors hover:bg-[#F6F7F5]"
      >
        <Zap className="h-3.5 w-3.5 text-[#0F5C4D]" />
        Respostas rápidas
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Selecionar resposta rápida"
          className="absolute bottom-full left-0 z-30 mb-2 w-80 rounded-lg border border-[#E4E5E1] bg-white shadow-panel sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-[#E4E5E1] px-3 py-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5A626A]">
              Modelos de resposta
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar modelos"
              className="rounded p-0.5 text-[#7C848D] hover:bg-[#F6F7F5] hover:text-[#14171A]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="border-b border-[#E4E5E1] p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#7C848D]" />
              <input
                type="text"
                aria-label="Pesquisar resposta rápida"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Pesquisar modelo por nome..."
                className="h-8 w-full rounded-md border border-[#D5D7D2] bg-white pl-8 pr-2.5 text-xs text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
              />
            </div>
          </div>

          <div className="max-h-64 overflow-y-auto p-1.5">
            {loading ? (
              <p className="px-3 py-4 text-center text-xs text-[#5A626A]">
                Carregando modelos...
              </p>
            ) : error ? (
              <p className="px-3 py-4 text-center text-xs text-[#B42318]">{error}</p>
            ) : filtered.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[#5A626A]">
                Nenhum modelo encontrado.
              </p>
            ) : (
              <ul className="space-y-1">
                {filtered.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect?.(item);
                        setOpen(false);
                      }}
                      className="w-full rounded-md px-2.5 py-2 text-left transition-colors hover:bg-[#F6F7F5]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold text-[#14171A]">
                          {item.title}
                        </span>
                        <div className="flex items-center gap-1">
                          {item.category?.name && (
                            <Badge variant="default">{item.category.name}</Badge>
                          )}
                          {item.isInternal && (
                            <Badge variant="warning" className="gap-1">
                              <Lock className="h-2.5 w-2.5" />
                              Interna
                            </Badge>
                          )}
                        </div>
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-[#5A626A]">
                        {item.content}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
