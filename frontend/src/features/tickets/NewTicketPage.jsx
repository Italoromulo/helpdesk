import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, Paperclip, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatFileSize,
  MAX_ATTACHMENT_FILES,
  PRIORITY_OPTIONS,
  validateAttachmentSelection,
} from './ticketUtils.js';

export default function NewTicketPage() {
  const navigate = useNavigate();

  const [categories, setCategories] = useState([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [assetId, setAssetId] = useState('');
  const [assets, setAssets] = useState([]);
  const [degradedServices, setDegradedServices] = useState([]);
  const [customFields, setCustomFields] = useState({});
  const [description, setDescription] = useState('');

  const selectedCategory = categories.find((cat) => cat.id === categoryId) || null;
  const dynamicSchema = Array.isArray(selectedCategory?.formSchema)
    ? selectedCategory.formSchema
    : [];
  const [files, setFiles] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [fileError, setFileError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [suggestedArticles, setSuggestedArticles] = useState([]);
  const [previewArticle, setPreviewArticle] = useState(null);

  useEffect(() => {
    const query = title.trim();
    if (query.length < 3) {
      setSuggestedArticles([]);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          search: query,
          visibility: 'PUBLIC',
          status: 'PUBLISHED',
          limit: '4',
        });
        const res = await apiClient.get(`/kb/articles?${params.toString()}`);
        if (!active) return;
        setSuggestedArticles(res?.data || []);
      } catch {
        if (!active) return;
        setSuggestedArticles([]);
      }
    }, 300);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [title]);

  const handlePreviewArticle = async (articleId) => {
    try {
      const res = await apiClient.get(`/kb/articles/${articleId}`);
      setPreviewArticle(res?.data || null);
    } catch {
      // ignore preview error
    }
  };

  useEffect(() => {
    let active = true;

    async function loadCategories() {
      try {
        const res = await apiClient.get('/categories');
        if (!active) return;
        const activeCategories = (res?.data || []).filter((cat) => cat.active !== false);
        setCategories(activeCategories);
      } catch (err) {
        if (!active) return;
        setSubmitError(err?.message || 'Não foi possível carregar as categorias.');
      } finally {
        if (active) {
          setLoadingCategories(false);
        }
      }
    }

    loadCategories();
    apiClient
      .get('/assets?limit=50')
      .then((res) => {
        if (!active) return;
        setAssets(res?.data || []);
      })
      .catch(() => {
        // non-critical
      });
    apiClient
      .get('/services')
      .then((res) => {
        if (!active) return;
        setDegradedServices((res?.data || []).filter((s) => s.status !== 'OPERATIONAL'));
      })
      .catch(() => {
        // non-critical
      });
    return () => {
      active = false;
    };
  }, []);

  function handleFileChange(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (selected.length === 0) return;

    const merged = [...files, ...selected];
    const validation = validateAttachmentSelection(merged);
    if (!validation.valid) {
      setFileError(validation.error);
      return;
    }

    setFileError('');
    setFiles(merged);
  }

  function handleRemoveFile(index) {
    setFiles((prev) => prev.filter((_, idx) => idx !== index));
    setFileError('');
  }

  function validateForm() {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedDescription = description.trim();

    if (trimmedTitle.length < 3) {
      errors.title = 'O título deve ter pelo menos 3 caracteres.';
    } else if (trimmedTitle.length > 200) {
      errors.title = 'O título pode ter no máximo 200 caracteres.';
    }

    if (!categoryId) {
      errors.categoryId = 'Selecione uma categoria.';
    }

    if (!trimmedDescription) {
      errors.description = 'Descreva o problema ou solicitação.';
    }

    for (const field of dynamicSchema) {
      const val = customFields[field.key];
      if (field.required && (val === undefined || val === null || String(val).trim() === '')) {
        errors[`cf_${field.key}`] = `Preencha o campo obrigatório "${field.label}".`;
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError('');

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const res = await apiClient.post('/tickets', {
        title: title.trim(),
        categoryId,
        priority,
        description: description.trim(),
        ...(assetId ? { assetId } : {}),
        ...(Object.keys(customFields).length > 0 ? { customFields } : {}),
      });

      const createdTicket = res?.ticket;
      if (!createdTicket?.id) {
        throw new Error('Resposta inesperada ao criar chamado.');
      }

      if (files.length > 0) {
        try {
          const formData = new FormData();
          for (const file of files) {
            formData.append('files', file);
          }
          await apiClient.upload(`/tickets/${createdTicket.id}/attachments`, formData);
        } catch (uploadErr) {
          navigate(`/tickets/${createdTicket.id}`, {
            state: {
              attachmentWarning:
                uploadErr?.message ||
                'O chamado foi criado, mas houve erro ao enviar os anexos.',
            },
          });
          return;
        }
      }

      navigate(`/tickets/${createdTicket.id}`);
    } catch (err) {
      setSubmitError(err?.message || 'Não foi possível abrir o chamado.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A626A] transition-colors hover:text-[#14171A]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para chamados
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#14171A]">Novo Chamado</h1>
        <p className="mt-1 text-sm text-[#5A626A]">
          Descreva sua solicitação com clareza para agilizar a triagem e o atendimento técnico.
        </p>
      </div>

      {degradedServices.length > 0 && (
        <Alert variant="warning" title="Instabilidade conhecida nos serviços">
          <div className="space-y-1">
            <p>
              Os seguintes serviços estão com alerta ativo:{' '}
              <strong>{degradedServices.map((s) => s.name).join(', ')}</strong>.
            </p>
            <Link to="/status" className="inline-block font-semibold underline">
              Ver Status dos Serviços
            </Link>
          </div>
        </Alert>
      )}

      {submitError && (
        <Alert variant="error" title="Erro ao abrir chamado" onClose={() => setSubmitError('')}>
          {submitError}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 rounded-lg border border-[#E4E5E1] bg-white p-6 shadow-xs lg:col-span-8"
        >
        <Input
          label="Título"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex.: Sem acesso ao sistema financeiro"
          error={fieldErrors.title}
          required
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            label="Categoria"
            name="categoryId"
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setCustomFields({});
            }}
            placeholder={loadingCategories ? 'Carregando categorias...' : 'Selecione uma categoria'}
            options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
            disabled={loadingCategories}
            error={fieldErrors.categoryId}
            required
          />

          <Select
            label="Prioridade"
            name="priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={PRIORITY_OPTIONS}
          />
        </div>

        {assets.length > 0 && (
          <Select
            label="Equipamento / Ativo relacionado (opcional)"
            name="assetId"
            value={assetId}
            onChange={(e) => setAssetId(e.target.value)}
            placeholder="Nenhum equipamento selecionado"
            options={assets.map((asset) => ({
              value: asset.id,
              label: `${asset.assetTag} — ${asset.name}`,
            }))}
          />
        )}

        {selectedCategory?.requiresApproval && (
          <Alert variant="info">
            Esta categoria exige <strong>aprovação administrativa</strong> antes do atendimento técnico.
          </Alert>
        )}

        {dynamicSchema.length > 0 && (
          <div className="space-y-4 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#57606A]">
              Informações específicas — {selectedCategory?.name}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {dynamicSchema.map((field) => {
                const value = customFields[field.key] ?? '';
                const errorMsg = fieldErrors[`cf_${field.key}`];

                if (field.type === 'select') {
                  return (
                    <Select
                      key={field.key}
                      label={field.label}
                      required={field.required}
                      value={value}
                      error={errorMsg}
                      placeholder="Selecione uma opção"
                      options={(field.options || []).map((opt) => ({
                        value: opt,
                        label: opt,
                      }))}
                      onChange={(e) =>
                        setCustomFields((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                    />
                  );
                }

                if (field.type === 'textarea') {
                  return (
                    <div key={field.key} className="flex flex-col gap-1.5 sm:col-span-2">
                      <label className="text-[13px] font-medium text-[#14171A]">
                        {field.label}
                        {field.required ? ' *' : ''}
                      </label>
                      <textarea
                        rows={3}
                        value={value}
                        onChange={(e) =>
                          setCustomFields((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-md border border-[#D5D7D2] bg-white px-3 py-2 text-sm text-[#14171A] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
                      />
                      {errorMsg && <span className="text-xs text-[#B42318]">{errorMsg}</span>}
                    </div>
                  );
                }

                return (
                  <Input
                    key={field.key}
                    type={field.type === 'number' ? 'number' : 'text'}
                    label={field.label}
                    required={field.required}
                    placeholder={field.placeholder || ''}
                    value={value}
                    error={errorMsg}
                    onChange={(e) =>
                      setCustomFields((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                  />
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-description" className="text-[13px] font-medium text-[#14171A]">
            Descrição
          </label>
          <textarea
            id="ticket-description"
            name="description"
            rows={6}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descreva o ocorrido, mensagens de erro e passos para reproduzir..."
            aria-invalid={fieldErrors.description ? 'true' : undefined}
            className={[
              'w-full rounded-md border bg-white px-3 py-2 text-sm text-[#14171A] placeholder:text-[#7C848D]',
              'transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0',
              fieldErrors.description
                ? 'border-[#FDA29B] focus:border-[#B42318] focus:ring-[#B42318]/15'
                : 'border-[#D5D7D2] hover:border-[#B8BBB4] focus:border-[#0F5C4D] focus:ring-[#0F5C4D]/15',
            ].join(' ')}
          />
          {fieldErrors.description && (
            <p className="text-xs font-medium text-[#B42318]">{fieldErrors.description}</p>
          )}
        </div>

        <div className="space-y-2 border-t border-[#E4E5E1] pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-medium text-[#14171A]">Anexos (opcional)</p>
              <p className="text-xs text-[#5A626A]">
                Até {MAX_ATTACHMENT_FILES} arquivos de até 5 MB cada (PNG, JPG, WEBP, PDF, TXT, LOG, CSV, DOCX, XLSX).
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#D5D7D2] bg-white px-3 py-1.5 text-xs font-medium text-[#14171A] shadow-xs transition-colors hover:bg-[#F6F7F5]">
              <Upload className="h-3.5 w-3.5" />
              Selecionar arquivos
              <input
                type="file"
                multiple
                accept={ATTACHMENT_ACCEPT_ATTR}
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {fileError && (
            <Alert variant="error" onClose={() => setFileError('')}>
              {fileError}
            </Alert>
          )}

          {files.length > 0 && (
            <ul className="divide-y divide-[#E4E5E1] rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Paperclip className="h-4 w-4 shrink-0 text-[#7C848D]" />
                    <span className="truncate font-medium text-[#14171A]">{file.name}</span>
                    <span className="shrink-0 text-xs text-[#5A626A] tabular-nums">
                      ({formatFileSize(file.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(index)}
                    aria-label={`Remover ${file.name}`}
                    className="rounded p-1 text-[#7C848D] transition-colors hover:bg-[#E4E5E1]/60 hover:text-[#B42318]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-[#E4E5E1] pt-4">
          <Link
            to="/tickets"
            className="inline-flex h-9 items-center justify-center rounded-md border border-[#D5D7D2] bg-white px-4 text-sm font-medium text-[#14171A] shadow-xs transition-colors hover:bg-[#F6F7F5]"
          >
            Cancelar
          </Link>
          <Button type="submit" loading={submitting}>
            Abrir Chamado
          </Button>
        </div>
      </form>

      <aside className="space-y-4 lg:col-span-4">
        {suggestedArticles.length > 0 && (
          <div className="rounded-lg border border-[#0F5C4D]/25 bg-[#F4F8F6] p-5 shadow-xs">
            <div className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#0F5C4D]" />
              <h2 className="text-sm font-semibold text-[#14171A]">
                Artigos que podem ajudar
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#5A626A]">
              Confira se uma destas soluções resolve seu problema antes de abrir o chamado:
            </p>
            <ul className="mt-3 space-y-2">
              {suggestedArticles.map((article) => (
                <li key={article.id}>
                  <button
                    type="button"
                    onClick={() => handlePreviewArticle(article.id)}
                    className="w-full rounded-md border border-[#E4E5E1] bg-white px-3 py-2 text-left transition-colors hover:border-[#0F5C4D]"
                  >
                    <p className="text-xs font-semibold text-[#0F5C4D]">{article.title}</p>
                    {article.summary && (
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-[#5A626A]">
                        {article.summary}
                      </p>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
          <h2 className="text-sm font-semibold text-[#14171A]">Guia rápido de abertura</h2>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#5A626A]">
            <li>
              <span className="font-semibold text-[#14171A]">Título objetivo:</span> informe o sistema ou equipamento afetado e o sintoma principal.
            </li>
            <li>
              <span className="font-semibold text-[#14171A]">Prioridade adequada:</span> reserve <span className="font-medium text-[#B42318]">Crítica</span> para paradas totais de operação.
            </li>
            <li>
              <span className="font-semibold text-[#14171A]">Evidências:</span> anexe capturas de tela ou logs de erro para acelerar o diagnóstico.
            </li>
          </ul>
        </div>
      </aside>
      </div>

      <Modal
        open={Boolean(previewArticle)}
        onClose={() => setPreviewArticle(null)}
        title={previewArticle?.title || 'Artigo'}
        size="lg"
      >
        {previewArticle && (
          <div className="space-y-3">
            {previewArticle.summary && (
              <p className="rounded-md bg-[#F6F7F5] p-3 text-sm font-medium text-[#14171A]">
                {previewArticle.summary}
              </p>
            )}
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-[#14171A]">
              {previewArticle.content}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
