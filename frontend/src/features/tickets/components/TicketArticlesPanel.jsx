import { useState } from 'react';
import { BookOpen, Link2, Lock, Unlink } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Badge } from '../../../components/ui/Badge.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';

export function TicketArticlesPanel({ ticket, user, onUpdated }) {
  const canManage =
    user?.role === 'ADMIN' ||
    (user?.role === 'TECHNICIAN' && ticket?.technicianId === user?.id);

  const linkedArticles = ticket?.linkedArticles || [];

  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [readingArticle, setReadingArticle] = useState(null);

  const fetchCandidates = async (term = '') => {
    setLoadingCandidates(true);
    setError('');
    try {
      const params = new URLSearchParams({
        status: 'PUBLISHED',
        limit: '10',
      });
      if (term.trim()) params.set('search', term.trim());
      const res = await apiClient.get(`/kb/articles?${params.toString()}`);
      const linkedIds = new Set(linkedArticles.map((l) => l.article?.id));
      setCandidates((res?.data || []).filter((art) => !linkedIds.has(art.id)));
    } catch (err) {
      setError(err?.message || 'Não foi possível buscar artigos.');
    } finally {
      setLoadingCandidates(false);
    }
  };

  const openLinkModal = () => {
    setLinkModalOpen(true);
    setSearch('');
    fetchCandidates('');
  };

  const handleLink = async (articleId) => {
    setBusyId(articleId);
    setError('');
    try {
      await apiClient.post(`/tickets/${ticket.id}/articles`, { articleId });
      setLinkModalOpen(false);
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(err?.message || 'Não foi possível vincular o artigo.');
    } finally {
      setBusyId('');
    }
  };

  const handleUnlink = async (articleId) => {
    setBusyId(articleId);
    setError('');
    try {
      await apiClient.delete(`/tickets/${ticket.id}/articles/${articleId}`);
      if (onUpdated) await onUpdated();
    } catch (err) {
      setError(err?.message || 'Não foi possível desvincular o artigo.');
    } finally {
      setBusyId('');
    }
  };

  const handleOpenArticle = async (articleId) => {
    try {
      const res = await apiClient.get(`/kb/articles/${articleId}`);
      setReadingArticle(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Não foi possível abrir o artigo.');
    }
  };

  return (
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#0F5C4D]" />
          <h3 className="text-sm font-semibold text-[#14171A]">
            Artigos Relacionados
          </h3>
        </div>
        {canManage ? (
          <Button type="button" size="sm" variant="secondary" onClick={openLinkModal}>
            <Link2 className="h-3.5 w-3.5" />
            Vincular
          </Button>
        ) : null}
      </div>

      {error ? (
        <div className="mt-3">
          <Alert variant="danger">{error}</Alert>
        </div>
      ) : null}

      {linkedArticles.length === 0 ? (
        <p className="mt-3 text-xs text-[#6E7781]">
          Nenhum artigo da base de conhecimento vinculado a este chamado.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {linkedArticles.map(({ id, article }) => {
            if (!article) return null;
            return (
              <li
                key={id}
                className="flex items-start justify-between gap-2 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-2.5"
              >
                <button
                  type="button"
                  onClick={() => handleOpenArticle(article.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-semibold text-[#0F5C4D] hover:underline">
                    {article.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {article.category?.name ? (
                      <Badge variant="neutral">{article.category.name}</Badge>
                    ) : null}
                    {article.visibility === 'INTERNAL' ? (
                      <Badge variant="warning">
                        <Lock className="mr-1 inline h-2.5 w-2.5" />
                        Interno TI
                      </Badge>
                    ) : null}
                  </div>
                </button>

                {canManage ? (
                  <button
                    type="button"
                    disabled={busyId === article.id}
                    onClick={() => handleUnlink(article.id)}
                    title="Desvincular artigo"
                    aria-label={`Desvincular ${article.title}`}
                    className="rounded p-1 text-[#6E7781] transition-colors hover:bg-[#E4E5E1] hover:text-[#B42318] disabled:opacity-50"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={linkModalOpen}
        onClose={() => setLinkModalOpen(false)}
        title="Vincular artigo da Base de Conhecimento"
        size="md"
      >
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                fetchCandidates(e.target.value);
              }}
              placeholder="Buscar artigo publicado..."
              className="w-full rounded-md border border-[#D4D6D0] bg-white px-3 py-2 text-sm text-[#14171A] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </div>

          {loadingCandidates ? (
            <p className="text-sm text-[#57606A]">Buscando artigos...</p>
          ) : candidates.length === 0 ? (
            <p className="text-sm text-[#6E7781]">
              Nenhum artigo publicado disponível para vínculo.
            </p>
          ) : (
            <ul className="max-h-72 divide-y divide-[#E4E5E1] overflow-y-auto rounded-md border border-[#E4E5E1]">
              {candidates.map((art) => (
                <li
                  key={art.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#14171A]">
                      {art.title}
                    </p>
                    <p className="text-xs text-[#6E7781]">
                      {art.category?.name || 'Geral'} •{' '}
                      {art.visibility === 'INTERNAL' ? 'Interno TI' : 'Público'}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === art.id}
                    onClick={() => handleLink(art.id)}
                  >
                    {busyId === art.id ? '...' : 'Vincular'}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(readingArticle)}
        onClose={() => setReadingArticle(null)}
        title={readingArticle?.title || 'Artigo'}
        size="lg"
      >
        {readingArticle ? (
          <div className="space-y-3">
            {readingArticle.summary ? (
              <p className="rounded-md bg-[#F6F7F5] p-3 text-sm font-medium text-[#14171A]">
                {readingArticle.summary}
              </p>
            ) : null}
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#14171A]">
              {readingArticle.content}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
