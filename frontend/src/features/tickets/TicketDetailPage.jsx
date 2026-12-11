import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Laptop, Lock, MessageSquare, Send, ShieldCheck, UserCheck } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  APPROVAL_STATUS_LABELS,
  APPROVAL_STATUS_VARIANTS,
  ASSET_STATUS_LABELS,
  ASSET_STATUS_VARIANTS,
  ASSET_TYPE_LABELS,
  PRIORITY_LABELS,
  PRIORITY_VARIANTS,
  ROLE_LABELS,
  STATUS_LABELS,
  STATUS_VARIANTS,
} from '../../utils/labels.js';
import { TicketAttachments } from './components/TicketAttachments.jsx';
import { TicketTimeline } from './components/TicketTimeline.jsx';
import { TicketSlaPanel } from './components/TicketSlaPanel.jsx';
import { TicketRatingPanel } from './components/TicketRatingPanel.jsx';
import { TicketArticlesPanel } from './components/TicketArticlesPanel.jsx';
import { TicketRelationsPanel } from './components/TicketRelationsPanel.jsx';
import { TicketTasksPanel } from './components/TicketTasksPanel.jsx';
import { QuickReplyPicker } from './components/QuickReplyPicker.jsx';
import { formatDateTime, PRIORITY_OPTIONS } from './ticketUtils.js';

function getAllowedStatusTransitions(ticket, user) {
  if (!ticket || !user) return [];
  const { status, technicianId, requesterId } = ticket;
  const isAdmin = user.role === 'ADMIN';
  const isAssignedTech = user.role === 'TECHNICIAN' && technicianId === user.id;
  const isOwner = requesterId === user.id;

  const transitions = [];

  if (status === 'OPEN') {
    if ((isAdmin && technicianId) || isAssignedTech) {
      transitions.push('IN_PROGRESS');
    }
    if (isAdmin || isOwner) {
      transitions.push('CANCELLED');
    }
  } else if (status === 'IN_PROGRESS') {
    if (isAdmin || isAssignedTech) {
      transitions.push('WAITING_USER', 'RESOLVED');
    }
  } else if (status === 'WAITING_USER') {
    if (isAdmin || isAssignedTech) {
      transitions.push('IN_PROGRESS', 'RESOLVED');
    }
  } else if (status === 'RESOLVED') {
    if (isAdmin || isOwner) {
      transitions.push('CLOSED', 'IN_PROGRESS');
    }
  } else if (status === 'CLOSED') {
    if (isAdmin) {
      transitions.push('IN_PROGRESS');
    }
  }

  return transitions;
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { user } = useAuth();

  const [ticket, setTicket] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [warning, setWarning] = useState(location.state?.attachmentWarning || '');

  const [commentContent, setCommentContent] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [submittingComment, setSubmittingComment] = useState(false);

  const [actionLoading, setActionLoading] = useState('');
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const loadTicket = useCallback(async () => {
    setError('');
    try {
      const res = await apiClient.get(`/tickets/${id}`);
      setTicket(res?.ticket || null);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar o chamado.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    loadTicket();
    const onTicketUpdated = (event) => {
      if (!event?.detail?.ticketId || event.detail.ticketId === id) {
        loadTicket();
      }
    };
    window.addEventListener('supportdesk:ticket_updated', onTicketUpdated);
    return () => {
      window.removeEventListener('supportdesk:ticket_updated', onTicketUpdated);
    };
  }, [loadTicket, id]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    async function loadTechnicians() {
      try {
        const res = await apiClient.get('/users/technicians');
        if (active) {
          setTechnicians(res?.data || []);
        }
      } catch {
        // Non-blocking
      }
    }

    loadTechnicians();
    return () => {
      active = false;
    };
  }, [isAdmin]);

  const isClosedOrCancelled =
    ticket?.status === 'CLOSED' || ticket?.status === 'CANCELLED';

  const canInteract = useMemo(() => {
    if (!ticket || !user || isClosedOrCancelled) return false;
    if (user.role === 'ADMIN') return true;
    if (user.role === 'EMPLOYEE') return ticket.requesterId === user.id;
    if (user.role === 'TECHNICIAN') {
      return ticket.technicianId === user.id || ticket.requesterId === user.id;
    }
    return false;
  }, [ticket, user, isClosedOrCancelled]);

  const allowedTransitions = useMemo(
    () => getAllowedStatusTransitions(ticket, user),
    [ticket, user]
  );

  const canClaim =
    user?.role === 'TECHNICIAN' && ticket?.status === 'OPEN' && !ticket?.technicianId;

  const canEditPriority =
    !isClosedOrCancelled &&
    (isAdmin || (user?.role === 'TECHNICIAN' && ticket?.technicianId === user?.id));

  const isRequester = ticket?.requesterId === user?.id;

  async function runTicketAction(key, fn) {
    setActionError('');
    setActionLoading(key);
    try {
      await fn();
      await loadTicket();
    } catch (err) {
      setActionError(err?.message || 'Não foi possível executar a ação.');
    } finally {
      setActionLoading('');
    }
  }

  async function handleClaim() {
    await runTicketAction('claim', () => apiClient.post(`/tickets/${id}/claim`));
  }

  async function handleStatusChange(newStatus) {
    if (!newStatus || newStatus === ticket?.status) return;
    await runTicketAction('status', () =>
      apiClient.patch(`/tickets/${id}/status`, { status: newStatus })
    );
  }

  async function handlePriorityChange(newPriority) {
    if (!newPriority || newPriority === ticket?.priority) return;
    await runTicketAction('priority', () =>
      apiClient.patch(`/tickets/${id}/priority`, { priority: newPriority })
    );
  }

  async function handleAssignChange(technicianId) {
    await runTicketAction('assign', () =>
      apiClient.patch(`/tickets/${id}/assign`, {
        technicianId: technicianId || null,
      })
    );
  }

  async function handleConfirmCancel() {
    setCancelModalOpen(false);
    await handleStatusChange('CANCELLED');
  }

  async function handleSubmitComment(event) {
    event.preventDefault();
    const trimmed = commentContent.trim();
    if (!trimmed) return;

    setActionError('');
    setSubmittingComment(true);
    try {
      await apiClient.post(`/tickets/${id}/comments`, {
        content: trimmed,
        isInternal: isStaff ? isInternal : false,
      });
      setCommentContent('');
      setIsInternal(false);
      await loadTicket();
    } catch (err) {
      setActionError(err?.message || 'Não foi possível enviar o comentário.');
    } finally {
      setSubmittingComment(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Carregando detalhes do chamado...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="space-y-4">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para chamados
        </Link>
        <Alert variant="error" title="Chamado indisponível">
          {error || 'Chamado não encontrado.'}
        </Alert>
      </div>
    );
  }

  const comments = ticket.comments || [];
  const attachments = ticket.attachments || [];
  const history = ticket.history || [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5A626A] transition-colors hover:text-[#14171A]"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para chamados
        </Link>
      </div>

      {warning && (
        <Alert variant="warning" title="Atenção" onClose={() => setWarning('')}>
          {warning}
        </Alert>
      )}

      {actionError && (
        <Alert variant="error" title="Erro na operação" onClose={() => setActionError('')}>
          {actionError}
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main Column */}
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-lg border border-[#E4E5E1] bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded border border-[#E4E5E1] bg-[#F6F7F5] px-2 py-0.5 font-mono text-xs font-semibold text-[#14171A]">
                  {ticket.protocol}
                </span>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#14171A]">
                  {ticket.title}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge dot variant={STATUS_VARIANTS[ticket.status] || 'default'}>
                  {STATUS_LABELS[ticket.status] || ticket.status}
                </Badge>
                <Badge dot variant={PRIORITY_VARIANTS[ticket.priority] || 'default'}>
                  {PRIORITY_LABELS[ticket.priority] || ticket.priority}
                </Badge>
                {ticket.approvalStatus ? (
                  <Badge variant={APPROVAL_STATUS_VARIANTS[ticket.approvalStatus] || 'default'}>
                    {APPROVAL_STATUS_LABELS[ticket.approvalStatus] || ticket.approvalStatus}
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="mt-4 border-t border-[#E4E5E1] pt-4">
              <h2 className="text-[11px] font-semibold uppercase tracking-wider text-[#7C848D]">
                Descrição
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#14171A]">
                {ticket.description}
              </p>
            </div>

            {ticket.customFields && Object.keys(ticket.customFields).length > 0 ? (
              <div className="mt-4 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#57606A]">
                  Dados da Solicitação (Catálogo)
                </h3>
                <dl className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                  {Object.entries(ticket.customFields).map(([key, val]) => {
                    const def = Array.isArray(ticket.category?.formSchema)
                      ? ticket.category.formSchema.find((f) => f.key === key)
                      : null;
                    return (
                      <div key={key}>
                        <dt className="text-[#6E7781]">{def?.label || key}</dt>
                        <dd className="font-medium text-[#14171A]">{String(val)}</dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            ) : null}
          </div>

          <TicketAttachments
            ticketId={ticket.id}
            attachments={attachments}
            canUpload={canInteract}
            onUploaded={loadTicket}
          />

          <TicketRatingPanel
            ticket={ticket}
            isRequester={isRequester}
            onRated={loadTicket}
          />

          <TicketTasksPanel
            ticket={ticket}
            user={user}
            onUpdated={loadTicket}
          />

          {/* Comments & Internal Notes */}
          <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 shadow-xs">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
              <MessageSquare className="h-4 w-4 text-[#7C848D]" />
              Comentários ({comments.length})
            </h2>

            {comments.length === 0 ? (
              <p className="mt-3 text-sm text-[#5A626A]">
                Nenhum comentário registrado neste chamado.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {comments.map((comment) => (
                  <div
                    key={comment.id}
                    className={[
                      'rounded-md border p-3.5',
                      comment.isInternal
                        ? 'border-[#FEDF89] border-l-2 border-l-[#F79009] bg-[#FFFAEB]/75'
                        : 'border-[#E4E5E1] bg-[#F6F7F5]/60',
                    ].join(' ')}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#14171A]">
                          {comment.author?.name || 'Usuário'}
                        </span>
                        {comment.author?.role && (
                          <span className="text-xs text-[#5A626A]">
                            ({ROLE_LABELS[comment.author.role] || comment.author.role})
                          </span>
                        )}
                        {comment.isInternal && (
                          <Badge variant="warning" className="gap-1">
                            <Lock className="h-3 w-3" />
                            Nota Interna
                          </Badge>
                        )}
                      </div>
                      <time className="text-xs text-[#7C848D] tabular-nums">
                        {formatDateTime(comment.createdAt)}
                      </time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#14171A]">
                      {comment.content}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 border-t border-[#E4E5E1] pt-4">
              {canInteract ? (
                <form onSubmit={handleSubmitComment} className="space-y-3">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="comment-content"
                      className="text-[13px] font-medium text-[#14171A]"
                    >
                      Adicionar comentário
                    </label>
                    <textarea
                      id="comment-content"
                      rows={3}
                      value={commentContent}
                      onChange={(e) => setCommentContent(e.target.value)}
                      placeholder={
                        isInternal
                          ? 'Escreva uma nota interna visível apenas para técnicos e administradores...'
                          : 'Escreva uma resposta ou atualização...'
                      }
                      className="w-full rounded-md border border-[#D5D7D2] bg-white px-3 py-2 text-sm text-[#14171A] placeholder:text-[#7C848D] transition-colors hover:border-[#B8BBB4] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {isAdmin || ticket?.technicianId === user?.id ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <QuickReplyPicker
                          categoryId={ticket?.categoryId}
                          onSelect={(template) => {
                            setCommentContent((prev) =>
                              prev.trim() ? `${prev.trimEnd()}\n\n${template.content}` : template.content
                            );
                            if (template.isInternal) {
                              setIsInternal(true);
                            }
                          }}
                        />
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={isInternal}
                            onChange={(e) => setIsInternal(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                          />
                          <Lock className="h-3.5 w-3.5 text-amber-600" />
                          Nota interna (oculta para o solicitante)
                        </label>
                      </div>
                    ) : (
                      <span />
                    )}

                    <Button
                      type="submit"
                      loading={submittingComment}
                      disabled={!commentContent.trim()}
                    >
                      <Send className="h-3.5 w-3.5" />
                      {isInternal ? 'Enviar Nota Interna' : 'Enviar Comentário'}
                    </Button>
                  </div>
                </form>
              ) : (
                <p className="text-sm text-slate-500">
                  {isClosedOrCancelled
                    ? 'Este chamado está encerrado e não aceita novos comentários ou anexos.'
                    : user?.role === 'TECHNICIAN' && ticket.technicianId !== user.id
                    ? 'Assuma o chamado para poder comentar ou enviar anexos.'
                    : 'Você não tem permissão para comentar neste chamado.'}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Right Metadata & Actions Sidebar */}
        <div className="space-y-5">
          <div className="rounded-lg border border-[#E4E5E1] bg-white p-5 space-y-4 shadow-xs">
            <h2 className="text-sm font-semibold text-slate-900">Detalhes</h2>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Protocolo</dt>
                <dd className="font-mono text-xs font-medium text-slate-900">{ticket.protocol}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Status</dt>
                <dd>
                  <Badge variant={STATUS_VARIANTS[ticket.status] || 'default'}>
                    {STATUS_LABELS[ticket.status] || ticket.status}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Prioridade</dt>
                <dd>
                  <Badge variant={PRIORITY_VARIANTS[ticket.priority] || 'default'}>
                    {PRIORITY_LABELS[ticket.priority] || ticket.priority}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Categoria</dt>
                <dd className="font-medium text-slate-900">{ticket.category?.name || '—'}</dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-500">Solicitante</dt>
                <dd className="text-right">
                  <p className="font-medium text-slate-900">{ticket.requester?.name || '—'}</p>
                  {ticket.requester?.email && (
                    <p className="text-xs text-slate-500">{ticket.requester.email}</p>
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-2">
                <dt className="text-slate-500">Técnico</dt>
                <dd className="text-right font-medium text-slate-900">
                  {ticket.technician?.name || (
                    <span className="font-normal text-slate-400">Não atribuído</span>
                  )}
                </dd>
              </div>
              <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2">
                <dt className="text-slate-500">Criado em</dt>
                <dd className="text-xs text-slate-700">{formatDateTime(ticket.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-slate-500">Atualizado em</dt>
                <dd className="text-xs text-slate-700">{formatDateTime(ticket.updatedAt)}</dd>
              </div>
              {ticket.resolvedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Resolvido em</dt>
                  <dd className="text-xs text-slate-700">{formatDateTime(ticket.resolvedAt)}</dd>
                </div>
              )}
              {ticket.closedAt && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Fechado em</dt>
                  <dd className="text-xs text-slate-700">{formatDateTime(ticket.closedAt)}</dd>
                </div>
              )}
            </dl>

            {/* Role-Appropriate Actions */}
            {(canClaim ||
              isAdmin ||
              canEditPriority ||
              (isStaff && allowedTransitions.length > 0) ||
              (isRequester && (ticket.status === 'OPEN' || ticket.status === 'RESOLVED'))) && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Ações
                </h3>

                {canClaim && ticket.approvalStatus !== 'PENDING' && ticket.approvalStatus !== 'REJECTED' && (
                  <Button
                    className="w-full"
                    loading={actionLoading === 'claim'}
                    onClick={handleClaim}
                  >
                    <UserCheck className="h-4 w-4" />
                    Assumir Chamado
                  </Button>
                )}

                {canClaim && ticket.approvalStatus === 'PENDING' && (
                  <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Este chamado aguarda aprovação administrativa antes de ser assumido.
                  </p>
                )}

                {isAdmin && (
                  <Select
                    label="Atribuir Técnico"
                    value={ticket.technicianId || ''}
                    onChange={(e) => handleAssignChange(e.target.value)}
                    disabled={actionLoading === 'assign' || isClosedOrCancelled}
                    placeholder="Sem técnico atribuído"
                    options={technicians.map((tech) => ({
                      value: tech.id,
                      label: tech.name,
                    }))}
                  />
                )}

                {isStaff && allowedTransitions.length > 0 && (
                  <Select
                    label="Alterar Status"
                    value=""
                    onChange={(e) => handleStatusChange(e.target.value)}
                    disabled={actionLoading === 'status'}
                    placeholder="Selecionar novo status..."
                    options={allowedTransitions.map((st) => ({
                      value: st,
                      label: STATUS_LABELS[st] || st,
                    }))}
                  />
                )}

                {canEditPriority && (
                  <Select
                    label="Alterar Prioridade"
                    value={ticket.priority}
                    onChange={(e) => handlePriorityChange(e.target.value)}
                    disabled={actionLoading === 'priority'}
                    options={PRIORITY_OPTIONS}
                  />
                )}

                {isRequester && ticket.status === 'OPEN' && (
                  <Button
                    variant="danger"
                    className="w-full"
                    loading={actionLoading === 'status'}
                    onClick={() => setCancelModalOpen(true)}
                  >
                    Cancelar Chamado
                  </Button>
                )}

                {isRequester && ticket.status === 'RESOLVED' && (
                  <div className="space-y-2">
                    <Button
                      className="w-full"
                      loading={actionLoading === 'status'}
                      onClick={() => handleStatusChange('CLOSED')}
                    >
                      Confirmar Resolução (Fechar)
                    </Button>
                    <Button
                      variant="secondary"
                      className="w-full"
                      loading={actionLoading === 'status'}
                      onClick={() => handleStatusChange('IN_PROGRESS')}
                    >
                      Reabrir Chamado
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {ticket.approvalStatus ? (
            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0F5C4D]" />
                  <h3 className="text-sm font-semibold text-[#14171A]">
                    Aprovação da Solicitação
                  </h3>
                </div>
                <Badge variant={APPROVAL_STATUS_VARIANTS[ticket.approvalStatus] || 'default'}>
                  {APPROVAL_STATUS_LABELS[ticket.approvalStatus] || ticket.approvalStatus}
                </Badge>
              </div>

              {ticket.approval?.decidedBy ? (
                <p className="mt-2 text-xs text-[#57606A]">
                  Decidido por <strong>{ticket.approval.decidedBy.name}</strong>
                  {ticket.approval.decisionNote ? `: "${ticket.approval.decisionNote}"` : '.'}
                </p>
              ) : null}

              {(isAdmin || (user?.id && ticket.requester?.department?.approverId === user.id)) &&
              ticket.approvalStatus === 'PENDING' ? (
                <div className="mt-3 space-y-2 border-t border-[#E4E5E1] pt-3">
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      loading={actionLoading === 'approval'}
                      onClick={async () => {
                        setActionLoading('approval');
                        try {
                          await apiClient.post(`/tickets/${ticket.id}/approval`, {
                            decision: 'APPROVED',
                          });
                          await loadTicket();
                        } catch (err) {
                          setActionError(err?.message || 'Erro ao aprovar.');
                        } finally {
                          setActionLoading('');
                        }
                      }}
                    >
                      Aprovar
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      className="flex-1"
                      loading={actionLoading === 'approval'}
                      onClick={async () => {
                        setActionLoading('approval');
                        try {
                          await apiClient.post(`/tickets/${ticket.id}/approval`, {
                            decision: 'REJECTED',
                          });
                          await loadTicket();
                        } catch (err) {
                          setActionError(err?.message || 'Erro ao rejeitar.');
                        } finally {
                          setActionLoading('');
                        }
                      }}
                    >
                      Rejeitar
                    </Button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {ticket.asset ? (
            <div className="rounded-lg border border-[#E4E5E1] bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Laptop className="h-4 w-4 text-[#0F5C4D]" />
                  <h3 className="text-sm font-semibold text-[#14171A]">Ativo Associado</h3>
                </div>
                <Badge variant={ASSET_STATUS_VARIANTS[ticket.asset.status] || 'default'}>
                  {ASSET_STATUS_LABELS[ticket.asset.status] || ticket.asset.status}
                </Badge>
              </div>
              <div className="mt-3 space-y-1.5 text-xs">
                <p className="font-mono font-semibold text-[#0F5C4D]">
                  {ticket.asset.assetTag}
                </p>
                <p className="font-medium text-[#14171A]">{ticket.asset.name}</p>
                <p className="text-[#57606A]">
                  {ASSET_TYPE_LABELS[ticket.asset.type] || ticket.asset.type}
                  {ticket.asset.manufacturer || ticket.asset.model
                    ? ` • ${[ticket.asset.manufacturer, ticket.asset.model]
                        .filter(Boolean)
                        .join(' ')}`
                    : ''}
                </p>
                {ticket.asset.serialNumber ? (
                  <p className="font-mono text-[#6E7781]">
                    Série: {ticket.asset.serialNumber}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}

          <TicketSlaPanel ticket={ticket} />

          <TicketArticlesPanel ticket={ticket} user={user} onUpdated={loadTicket} />

          <TicketRelationsPanel ticket={ticket} user={user} onUpdated={loadTicket} />

          <TicketTimeline history={history} />
        </div>
      </div>

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancelar Chamado"
        description="Tem certeza que deseja cancelar este chamado? Essa ação não poderá ser desfeita."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelModalOpen(false)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={handleConfirmCancel}>
              Confirmar Cancelamento
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          O chamado <span className="font-mono font-medium">{ticket.protocol}</span> será marcado
          como cancelado.
        </p>
      </Modal>
    </div>
  );
}
