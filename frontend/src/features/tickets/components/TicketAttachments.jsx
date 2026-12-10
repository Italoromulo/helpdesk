import { useEffect, useState } from 'react';
import { Download, Eye, Paperclip, Upload } from 'lucide-react';
import { apiClient } from '../../../api/client.js';
import { Alert } from '../../../components/ui/Alert.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Modal } from '../../../components/ui/Modal.jsx';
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
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (preview?.url) {
        window.URL.revokeObjectURL(preview.url);
      }
    };
  }, [preview]);

  const canPreview = (mime) =>
    Boolean(mime && (mime.startsWith('image/') || mime === 'application/pdf'));

  async function handlePreview(attachment) {
    setError('');
    try {
      const token = apiClient.getAccessToken();
      const baseUrl = apiClient.getBaseUrl();
      const res = await fetch(`${baseUrl}/attachments/${attachment.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Não foi possível visualizar o anexo.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      setPreview({
        url,
        name: attachment.originalName,
        mimeType: attachment.mimeType,
      });
    } catch (err) {
      setError(err?.message || 'Não foi possível visualizar o anexo.');
    }
  }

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
    <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
            <Paperclip className="h-4 w-4 text-[#7C848D]" />
            Anexos ({attachments.length})
          </h2>
          {canUpload && (
            <p className="mt-0.5 text-xs text-[#5A626A]">
              Até {MAX_ATTACHMENT_FILES} arquivos por envio, máximo 5 MB cada.
            </p>
          )}
        </div>

        {canUpload && (
          <label
            className={[
              'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#D5D7D2] bg-white px-3 text-xs font-medium text-[#14171A] shadow-xs transition-colors hover:bg-[#F6F7F5]',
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
        <p className="mt-3 text-sm text-[#5A626A]">Nenhum anexo enviado até o momento.</p>
      ) : (
        <ul className="mt-3 divide-y divide-[#E4E5E1] rounded-md border border-[#E4E5E1]">
          {attachments.map((att) => (
            <li
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-sm transition-colors hover:bg-[#F6F7F5]/60"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-[#14171A]">{att.originalName}</p>
                <p className="mt-0.5 text-xs text-[#5A626A] tabular-nums">
                  {formatFileSize(att.sizeBytes)}
                  {att.uploadedBy?.name ? ` • Enviado por ${att.uploadedBy.name}` : ''}
                  {att.createdAt ? ` • ${formatDateTime(att.createdAt)}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {canPreview(att.mimeType) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handlePreview(att)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Visualizar
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  loading={downloadingId === att.id}
                  onClick={() => handleDownload(att)}
                >
                  <Download className="h-3.5 w-3.5" />
                  Baixar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title={preview?.name || 'Pré-visualização'}
        size="lg"
      >
        {preview ? (
          preview.mimeType === 'application/pdf' ? (
            <iframe
              src={preview.url}
              title={preview.name}
              className="h-[70vh] w-full rounded border border-[#E2E4DF]"
            />
          ) : (
            <img
              src={preview.url}
              alt={preview.name}
              className="mx-auto max-h-[70vh] rounded border border-[#E2E4DF] object-contain"
            />
          )
        ) : null}
      </Modal>
    </div>
  );
}
