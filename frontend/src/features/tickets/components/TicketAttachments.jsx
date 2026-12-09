import { useState } from 'react';
import { Download, Paperclip, Upload } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import {
  ATTACHMENT_ACCEPT_ATTR,
  formatDateTime,
  formatFileSize,
  MAX_ATTACHMENT_FILES,
  validateAttachmentSelection,
} from '../ticketUtils.js';

export function TicketAttachments({ ticketId, attachments = [], canUpload = false, onUploaded }) {
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [error, setError] = useState('');

  async function handleFileSelect(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = '';
    if (selected.length === 0) return;

    const validation = validateAttachmentSelection(selected, attachments.length);
    if (!validation.valid) {
      setError(validation.error);
      return;
    }

    setError('');
    setUploading(true);
    try {
      const formData = new FormData();
      for (const file of selected) {
        formData.append('files', file);
      }
      await apiClient.upload(`/tickets/${ticketId}/attachments`, formData);
      await onUploaded?.();
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar os anexos.');
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(attachment) {
    setError('');
    setDownloadingId(attachment.id);
    try {
      await apiClient.downloadFile(
        `/attachments/${attachment.id}/download`,
        attachment.originalName || 'anexo'
      );
    } catch (err) {
      setError(err?.message || 'Não foi possível baixar o anexo.');
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Paperclip className="h-4 w-4 text-slate-400" />
            Anexos ({attachments.length})
          </h2>
          {canUpload && (
            <p className="mt-0.5 text-xs text-slate-500">
              Até {MAX_ATTACHMENT_FILES} arquivos por envio, máximo 5 MB cada.
            </p>
          )}
        </div>

        {canUpload && (
          <label
            className={[
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50',
              uploading ? 'pointer-events-none opacity-50' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Enviando...' : 'Anexar arquivos'}
            <input
              type="file"
              multiple
              accept={ATTACHMENT_ACCEPT_ATTR}
              onChange={handleFileSelect}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        )}
      </div>

      {error && (
        <Alert variant="error" className="mt-3" onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      {attachments.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">Nenhum anexo enviado até o momento.</p>
      ) : (
        <ul className="mt-3 divide-y divide-slate-100 rounded-md border border-slate-200">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-slate-800">{att.originalName}</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {formatFileSize(att.sizeBytes)}
                  {att.uploadedBy?.name ? ` • Enviado por ${att.uploadedBy.name}` : ''}
                  {att.createdAt ? ` • ${formatDateTime(att.createdAt)}` : ''}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                loading={downloadingId === att.id}
                onClick={() => handleDownload(att)}
              >
                <Download className="h-3.5 w-3.5" />
                Baixar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
