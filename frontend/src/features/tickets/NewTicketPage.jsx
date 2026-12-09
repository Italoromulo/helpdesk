import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Paperclip, Trash2, Upload } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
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
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState([]);

  const [fieldErrors, setFieldErrors] = useState({});
  const [fileError, setFileError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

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
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            to="/tickets"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para chamados
          </Link>
          <h1 className="mt-2 text-xl font-semibold text-slate-900">Novo Chamado</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Preencha os detalhes abaixo para registrar uma nova solicitação de suporte.
          </p>
        </div>
      </div>

      {submitError && (
        <Alert variant="error" title="Erro ao abrir chamado" onClose={() => setSubmitError('')}>
          {submitError}
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="space-y-5 rounded-lg border border-slate-200 bg-white p-6"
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
            onChange={(e) => setCategoryId(e.target.value)}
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

        <div className="flex flex-col gap-1.5">
          <label htmlFor="ticket-description" className="text-sm font-medium text-slate-700">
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
              'w-full rounded-md border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400',
              'transition-colors focus:outline-none focus:ring-2 focus:ring-offset-0',
              fieldErrors.description
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                : 'border-slate-200 focus:border-indigo-500 focus:ring-indigo-100',
            ].join(' ')}
          />
          {fieldErrors.description && (
            <p className="text-xs text-rose-600">{fieldErrors.description}</p>
          )}
        </div>

        <div className="space-y-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-slate-700">Anexos (opcional)</p>
              <p className="text-xs text-slate-500">
                Até {MAX_ATTACHMENT_FILES} arquivos de até 5 MB cada (PNG, JPG, WEBP, PDF, TXT, LOG, CSV, DOCX, XLSX).
              </p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50">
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
            <ul className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50/50">
              {files.map((file, index) => (
                <li
                  key={`${file.name}-${file.size}-${index}`}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Paperclip className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="truncate font-medium text-slate-700">{file.name}</span>
                    <span className="shrink-0 text-xs text-slate-500">
                      ({formatFileSize(file.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFile(index)}
                    aria-label={`Remover ${file.name}`}
                    className="rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
          <Link
            to="/tickets"
            className="inline-flex h-9 items-center justify-center rounded-md border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancelar
          </Link>
          <Button type="submit" loading={submitting}>
            Abrir Chamado
          </Button>
        </div>
      </form>
    </div>
  );
}
