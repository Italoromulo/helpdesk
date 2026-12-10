import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Edit3,
  Eye,
  Lock,
  Plus,
  Search,
  Tag,
} from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  ARTICLE_STATUS_LABELS,
  ARTICLE_STATUS_VARIANTS,
  ARTICLE_VISIBILITY_LABELS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

const EMPTY_FORM = {
  title: '',
  summary: '',
  content: '',
  categoryId: '',
  tagsText: '',
  visibility: 'PUBLIC',
  status: 'PUBLISHED',
};

export default function KnowledgeBasePage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [visibilityFilter, setVisibilityFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });

  const [selectedArticle, setSelectedArticle] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadCategories = useCallback(async () => {
    try {
      const res = await apiClient.get('/categories');
      setCategories((res?.data || []).filter((cat) => cat.active !== false));
    } catch {
      // ignore non-critical category load failure
    }
  }, []);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '12');
      if (search.trim()) params.set('search', search.trim());
      if (categoryId) params.set('categoryId', categoryId);
      if (isStaff) {
        if (statusFilter) {
          params.set('status', statusFilter);
        } else {
          params.set('includeDrafts', 'true');
        }
        if (visibilityFilter) params.set('visibility', visibilityFilter);
      }

      const res = await apiClient.get(`/kb/articles?${params.toString()}`);
      setArticles(res?.data || []);
      setMeta(res?.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar a base de conhecimento.');
    } finally {
      setLoading(false);
    }
  }, [page, search, categoryId, statusFilter, visibilityFilter, isStaff]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    loadArticles();
  }, [loadArticles]);

  const openReader = async (articleId) => {
    setLoadingDetail(true);
    setError('');
    try {
      const res = await apiClient.get(`/kb/articles/${articleId}`);
      setSelectedArticle(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Não foi possível abrir o artigo.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (article) => {
    setEditingId(article.id);
    setForm({
      title: article.title || '',
      summary: article.summary || '',
      content: article.content || '',
      categoryId: article.categoryId || article.category?.id || '',
      tagsText: Array.isArray(article.tags) ? article.tags.join(', ') : '',
      visibility: article.visibility || 'PUBLIC',
      status: article.status || 'DRAFT',
    });
    setFormError('');
    setEditorOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setFormError('');

    if (form.title.trim().length < 5) {
      setFormError('O título deve ter pelo menos 5 caracteres.');
      return;
    }
    if (form.content.trim().length < 20) {
      setFormError('O conteúdo deve ter pelo menos 20 caracteres.');
      return;
    }

    const tags = form.tagsText
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

    const payload = {
      title: form.title.trim(),
      summary: form.summary.trim() || null,
      content: form.content.trim(),
      categoryId: form.categoryId || null,
      tags,
      visibility: form.visibility,
      status: form.status,
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiClient.patch(`/kb/articles/${editingId}`, payload);
      } else {
        await apiClient.post('/kb/articles', payload);
      }
      setEditorOpen(false);
      setSelectedArticle(null);
      await loadArticles();
    } catch (err) {
      setFormError(err?.message || 'Não foi possível salvar o artigo.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (articleId, nextStatus) => {
    try {
      const res = await apiClient.patch(`/kb/articles/${articleId}/status`, {
        status: nextStatus,
      });
      if (selectedArticle?.id === articleId) {
        setSelectedArticle(res?.data || null);
      }
      await loadArticles();
    } catch (err) {
      setError(err?.message || 'Não foi possível atualizar o status do artigo.');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#E4E5E1] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#14171A]">
              Artigos e tutoriais de suporte
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              {isStaff
                ? 'Consulte guias públicos e runbooks internos da equipe de TI.'
                : 'Encontre instruções e soluções rápidas antes de abrir um chamado.'}
            </p>
          </div>
          {isStaff ? (
            <Button type="button" onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              Novo artigo
            </Button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className={isStaff ? 'md:col-span-5' : 'md:col-span-8'}>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7781]" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por título, conteúdo ou tag..."
                className="w-full rounded-md border border-[#D4D6D0] bg-white py-2 pl-9 pr-3 text-sm text-[#14171A] placeholder:text-[#8C959F] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
              />
            </div>
          </div>

          <div className={isStaff ? 'md:col-span-3' : 'md:col-span-4'}>
            <Select
              aria-label="Filtrar por categoria"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          </div>

          {isStaff ? (
            <>
              <div className="md:col-span-2">
                <Select
                  aria-label="Filtrar por status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Todos os status</option>
                  <option value="PUBLISHED">Publicados</option>
                  <option value="DRAFT">Rascunhos</option>
                  <option value="ARCHIVED">Arquivados</option>
                </Select>
              </div>
              <div className="md:col-span-2">
                <Select
                  aria-label="Filtrar por visibilidade"
                  value={visibilityFilter}
                  onChange={(e) => {
                    setVisibilityFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  <option value="">Toda visibilidade</option>
                  <option value="PUBLIC">Público</option>
                  <option value="INTERNAL">Interno TI</option>
                </Select>
              </div>
            </>
          ) : null}
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-44 animate-pulse rounded-lg border border-[#E4E5E1] bg-white p-5"
            />
          ))}
        </div>
      ) : articles.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Nenhum artigo encontrado"
          description="Tente ajustar os filtros de busca ou crie um novo artigo."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {articles.map((article) => (
            <article
              key={article.id}
              className="flex flex-col justify-between rounded-lg border border-[#E4E5E1] bg-white p-5 transition-colors hover:border-[#C7CBC4]"
            >
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {article.category?.name ? (
                    <Badge variant="neutral">{article.category.name}</Badge>
                  ) : null}
                  {isStaff ? (
                    <Badge variant={ARTICLE_STATUS_VARIANTS[article.status] || 'default'}>
                      {ARTICLE_STATUS_LABELS[article.status] || article.status}
                    </Badge>
                  ) : null}
                  {article.visibility === 'INTERNAL' ? (
                    <Badge variant="warning">
                      <Lock className="mr-1 inline h-3 w-3" />
                      {ARTICLE_VISIBILITY_LABELS.INTERNAL}
                    </Badge>
                  ) : null}
                </div>

                <h3 className="mt-3 text-base font-semibold text-[#14171A] line-clamp-2">
                  {article.title}
                </h3>
                {article.summary ? (
                  <p className="mt-1.5 text-sm text-[#57606A] line-clamp-3">
                    {article.summary}
                  </p>
                ) : null}

                {article.tags?.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {article.tags.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded bg-[#F6F7F5] px-2 py-0.5 font-mono text-[11px] text-[#57606A]"
                      >
                        <Tag className="h-3 w-3" />
                        {tag}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#E4E5E1] pt-3">
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[#6E7781]">
                  <Eye className="h-3.5 w-3.5" />
                  {article.viewCount || 0}
                </span>

                <div className="flex items-center gap-2">
                  {isStaff ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditModal(article)}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => openReader(article.id)}
                  >
                    Ler artigo
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {meta.totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-lg border border-[#E4E5E1] bg-white px-4 py-3 text-sm text-[#57606A]">
          <span>
            Página {meta.page} de {meta.totalPages} ({meta.total} artigos)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
            >
              Anterior
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((prev) => prev + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(selectedArticle) || loadingDetail}
        onClose={() => setSelectedArticle(null)}
        title={selectedArticle?.title || 'Carregando artigo...'}
        size="lg"
      >
        {loadingDetail ? (
          <p className="text-sm text-[#57606A]">Carregando conteúdo...</p>
        ) : selectedArticle ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#57606A]">
              {selectedArticle.category?.name ? (
                <Badge variant="neutral">{selectedArticle.category.name}</Badge>
              ) : null}
              <Badge variant={ARTICLE_STATUS_VARIANTS[selectedArticle.status] || 'default'}>
                {ARTICLE_STATUS_LABELS[selectedArticle.status] || selectedArticle.status}
              </Badge>
              {selectedArticle.visibility === 'INTERNAL' ? (
                <Badge variant="warning">Interno TI</Badge>
              ) : null}
              <span>Por {selectedArticle.author?.name || 'Equipe TI'}</span>
              <span>•</span>
              <span>{formatDateTime(selectedArticle.updatedAt)}</span>
              <span>•</span>
              <span>{selectedArticle.viewCount} visualizações</span>
            </div>

            {selectedArticle.summary ? (
              <p className="rounded-md bg-[#F6F7F5] p-3 text-sm font-medium text-[#14171A]">
                {selectedArticle.summary}
              </p>
            ) : null}

            <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#14171A]">
              {selectedArticle.content}
            </div>

            {isStaff ? (
              <div className="flex flex-wrap justify-end gap-2 border-t border-[#E4E5E1] pt-4">
                {selectedArticle.status !== 'PUBLISHED' ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => handleStatusChange(selectedArticle.id, 'PUBLISHED')}
                  >
                    Publicar
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => handleStatusChange(selectedArticle.id, 'ARCHIVED')}
                  >
                    Arquivar
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const current = selectedArticle;
                    setSelectedArticle(null);
                    openEditModal(current);
                  }}
                >
                  Editar artigo
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Editar artigo' : 'Novo artigo da base de conhecimento'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <Alert variant="danger">{formError}</Alert> : null}

          <Input
            label="Título"
            value={form.title}
            onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
            placeholder="Ex.: Como configurar o e-mail corporativo"
            required
          />

          <Input
            label="Resumo (opcional)"
            value={form.summary}
            onChange={(e) => setForm((prev) => ({ ...prev, summary: e.target.value }))}
            placeholder="Breve descrição exibida nos resultados de busca"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Categoria"
              value={form.categoryId}
              onChange={(e) => setForm((prev) => ({ ...prev, categoryId: e.target.value }))}
            >
              <option value="">Geral</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <Select
              label="Visibilidade"
              value={form.visibility}
              onChange={(e) => setForm((prev) => ({ ...prev, visibility: e.target.value }))}
            >
              <option value="PUBLIC">Público (todos)</option>
              <option value="INTERNAL">Interno TI</option>
            </Select>

            <Select
              label="Status"
              value={form.status}
              onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            >
              <option value="PUBLISHED">Publicado</option>
              <option value="DRAFT">Rascunho</option>
              <option value="ARCHIVED">Arquivado</option>
            </Select>
          </div>

          <Input
            label="Tags (separadas por vírgula)"
            value={form.tagsText}
            onChange={(e) => setForm((prev) => ({ ...prev, tagsText: e.target.value }))}
            placeholder="vpn, rede, outlook"
          />

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57606A]">
              Conteúdo
            </label>
            <textarea
              rows={8}
              value={form.content}
              onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
              placeholder="Escreva o passo a passo completo..."
              className="w-full rounded-md border border-[#D4D6D0] bg-white p-3 text-sm text-[#14171A] placeholder:text-[#8C959F] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
              required
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E4E5E1] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditorOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Criar artigo'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
