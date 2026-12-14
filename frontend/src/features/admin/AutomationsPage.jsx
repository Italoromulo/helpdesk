import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import {
  AUTOMATION_ACTION_LABELS,
  AUTOMATION_TRIGGER_LABELS,
  PRIORITY_LABELS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

const EMPTY_FORM = {
  name: '',
  description: '',
  trigger: 'TICKET_CREATED',
  conditionCategoryId: '',
  conditionPriority: '',
  conditionKeyword: '',
  actionType: 'ASSIGN_TECHNICIAN',
  actionTechnicianId: '',
  actionPriority: 'HIGH',
  priorityOrder: 100,
};

export default function AutomationsPage() {
  const [rules, setRules] = useState([]);
  const [executions, setExecutions] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [retryingId, setRetryingId] = useState(null);
  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whFormat, setWhFormat] = useState('JSON');
  const [testingWhId, setTestingWhId] = useState(null);
  const [whTestMsg, setWhTestMsg] = useState('');
  const [emailFrom, setEmailFrom] = useState('colaborador@supportdesk.local');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [emailResult, setEmailResult] = useState('');
  const [categories, setCategories] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sweepNotice, setSweepNotice] = useState('');
  const [sweeping, setSweeping] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rulesRes, execRes, catRes, usersRes, whRes, delivRes] = await Promise.all([
        apiClient.get('/automations'),
        apiClient.get('/automations/executions?limit=25'),
        apiClient.get('/categories'),
        apiClient.get('/users?limit=100'),
        apiClient.get('/webhooks').catch(() => ({ data: [] })),
        apiClient.get('/webhooks/deliveries?limit=15').catch(() => ({ data: [] })),
      ]);
      setRules(rulesRes?.data || []);
      setExecutions(execRes?.data || []);
      setWebhooks(whRes?.data || []);
      setDeliveries(delivRes?.data || []);
      setCategories((catRes?.data || []).filter((c) => c.active !== false));
      setTechnicians(
        (usersRes?.data || []).filter(
          (u) => u.active !== false && u.role === 'TECHNICIAN'
        )
      );
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as automações.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleActive = async (rule) => {
    try {
      await apiClient.patch(`/automations/${rule.id}`, { active: !rule.active });
      await loadData();
    } catch (err) {
      setError(err?.message || 'Não foi possível alterar o status da regra.');
    }
  };

  const handleDelete = async (ruleId) => {
    try {
      await apiClient.delete(`/automations/${ruleId}`);
      await loadData();
    } catch (err) {
      setError(err?.message || 'Não foi possível remover a regra.');
    }
  };

  const handleRunSlaSweep = async () => {
    setSweeping(true);
    setSweepNotice('');
    setError('');
    try {
      const res = await apiClient.post('/automations/run-sla-check', {});
      setSweepNotice(
        `Verificação concluída: ${res?.checkedCount ?? 0} chamado(s) analisado(s), ${res?.executedCount ?? 0} ação(ões) executada(s).`
      );
      await loadData();
    } catch (err) {
      setError(err?.message || 'Não foi possível executar a verificação de SLA.');
    } finally {
      setSweeping(false);
    }
  };

  const handleCreateRule = async (event) => {
    event.preventDefault();
    setFormError('');
    if (form.name.trim().length < 3) {
      setFormError('Informe um nome com pelo menos 3 caracteres.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      trigger: form.trigger,
      conditionCategoryId: form.conditionCategoryId || null,
      conditionPriority: form.conditionPriority || null,
      conditionKeyword: form.conditionKeyword.trim() || null,
      actionType: form.actionType,
      actionTechnicianId:
        form.actionType === 'ASSIGN_TECHNICIAN' ? form.actionTechnicianId || null : null,
      actionPriority:
        form.actionType === 'SET_PRIORITY' ? form.actionPriority || 'HIGH' : null,
      priorityOrder: Number(form.priorityOrder) || 100,
    };

    setSaving(true);
    try {
      await apiClient.post('/automations', payload);
      setModalOpen(false);
      setForm(EMPTY_FORM);
      await loadData();
    } catch (err) {
      setFormError(err?.message || 'Não foi possível criar a regra.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#E4E5E1] bg-white p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#14171A]">
              Regras de Automação e Escalonamento
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              Automatize atribuições, alterações de prioridade e alertas de SLA com proteção contra execuções duplicadas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={sweeping}
              onClick={handleRunSlaSweep}
            >
              <Play className="h-4 w-4" />
              {sweeping ? 'Verificando...' : 'Verificar SLA agora'}
            </Button>
            <Button type="button" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Nova regra
            </Button>
          </div>
        </div>
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}
      {sweepNotice ? <Alert variant="success">{sweepNotice}</Alert> : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-lg border border-[#E4E5E1] bg-white" />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={Zap}
          title="Nenhuma regra configurada"
          description="Crie regras para atribuir chamados automaticamente ou escalonar SLAs violados."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E4E5E1] text-sm">
              <thead className="bg-[#F6F7F5] text-left text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                <tr>
                  <th className="px-4 py-3">Regra</th>
                  <th className="px-4 py-3">Gatilho</th>
                  <th className="px-4 py-3">Condições</th>
                  <th className="px-4 py-3">Ação</th>
                  <th className="px-4 py-3">Execuções</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E5E1]">
                {rules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-[#F6F7F5]/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#14171A]">{rule.name}</p>
                      {rule.description ? (
                        <p className="text-xs text-[#6E7781]">{rule.description}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant="neutral">
                        {AUTOMATION_TRIGGER_LABELS[rule.trigger] || rule.trigger}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#57606A]">
                      {[
                        rule.conditionCategory?.name && `Cat: ${rule.conditionCategory.name}`,
                        rule.conditionPriority &&
                          `Prio: ${PRIORITY_LABELS[rule.conditionPriority] || rule.conditionPriority}`,
                        rule.conditionKeyword && `Texto: "${rule.conditionKeyword}"`,
                      ]
                        .filter(Boolean)
                        .join(' • ') || 'Todos os chamados'}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#14171A]">
                      <span className="font-medium">
                        {AUTOMATION_ACTION_LABELS[rule.actionType] || rule.actionType}
                      </span>
                      {rule.actionTechnician?.name ? (
                        <span className="block text-[#6E7781]">
                          → {rule.actionTechnician.name}
                        </span>
                      ) : rule.actionType === 'ASSIGN_TECHNICIAN' ? (
                        <span className="block text-[#6E7781]">
                          → Balanceamento automático
                        </span>
                      ) : null}
                      {rule.actionPriority ? (
                        <span className="block text-[#6E7781]">
                          → {PRIORITY_LABELS[rule.actionPriority] || rule.actionPriority}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#57606A]">
                      {rule._count?.executions || 0}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={rule.active ? 'success' : 'default'}>
                        {rule.active ? 'Ativa' : 'Inativa'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => handleToggleActive(rule)}
                        >
                          {rule.active ? 'Pausar' : 'Ativar'}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Remover ${rule.name}`}
                          onClick={() => handleDelete(rule.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[#B42318]" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <section className="rounded-lg border border-[#E4E5E1] bg-white p-5">
        <h3 className="text-sm font-semibold text-[#14171A]">
          Histórico recente de execuções
        </h3>
        {executions.length === 0 ? (
          <p className="mt-2 text-xs text-[#6E7781]">
            Nenhuma execução automática registrada até o momento.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[#E4E5E1]">
            {executions.map((log) => (
              <li
                key={log.id}
                className="flex flex-col gap-1 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <span className="font-semibold text-[#14171A]">
                    {log.rule?.name || 'Regra'}
                  </span>{' '}
                  •{' '}
                  {log.ticket ? (
                    <Link
                      to={`/tickets/${log.ticket.id}`}
                      className="font-mono text-[#0F5C4D] hover:underline"
                    >
                      {log.ticket.protocol}
                    </Link>
                  ) : null}
                  {log.details ? (
                    <p className="mt-0.5 text-[#57606A]">{log.details}</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={log.status === 'EXECUTED' ? 'success' : 'neutral'}>
                    {log.status === 'EXECUTED' ? 'Executada' : 'Ignorada'}
                  </Badge>
                  <span className="text-[#6E7781]">{formatDateTime(log.executedAt)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-lg border border-[#E2E4DF] bg-white p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#11161A]">
            Webhooks de Saída (JSON / Slack / Discord / Teams)
          </h3>
          {whTestMsg ? <Alert variant="info">{whTestMsg}</Alert> : null}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!whName.trim() || !whUrl.trim()) return;
              try {
                await apiClient.post('/webhooks', {
                  name: whName.trim(),
                  url: whUrl.trim(),
                  format: whFormat,
                  events: ['TICKET_CREATED', 'SLA_BREACHED'],
                });
                setWhName('');
                setWhUrl('');
                setWhFormat('JSON');
                await loadData();
              } catch (err) {
                setError(err?.message || 'Não foi possível cadastrar o webhook.');
              }
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-12"
          >
            <input
              type="text"
              value={whName}
              onChange={(e) => setWhName(e.target.value)}
              placeholder="Nome (ex.: Canal TI)"
              className="rounded-md border border-[#D4D6D0] px-2.5 py-1.5 text-xs sm:col-span-3"
            />
            <select
              value={whFormat}
              onChange={(e) => setWhFormat(e.target.value)}
              className="rounded-md border border-[#D4D6D0] bg-white px-2 py-1.5 text-xs sm:col-span-2"
            >
              <option value="JSON">JSON</option>
              <option value="SLACK">Slack</option>
              <option value="DISCORD">Discord</option>
              <option value="TEAMS">Teams</option>
            </select>
            <input
              type="url"
              value={whUrl}
              onChange={(e) => setWhUrl(e.target.value)}
              placeholder="https://hooks.slack.com/..."
              className="rounded-md border border-[#D4D6D0] px-2.5 py-1.5 text-xs sm:col-span-5"
            />
            <Button type="submit" size="sm" className="sm:col-span-2">
              Salvar
            </Button>
          </form>
          {webhooks.length === 0 ? (
            <p className="text-xs text-[#6E7781]">Nenhum webhook configurado.</p>
          ) : (
            <ul className="divide-y divide-[#E2E4DF] text-xs">
              {webhooks.map((wh) => (
                <li key={wh.id} className="flex items-center justify-between gap-2 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-medium text-[#11161A]">{wh.name}</p>
                      <Badge variant="default">{wh.format || 'JSON'}</Badge>
                    </div>
                    <p className="truncate font-mono text-[11px] text-[#6E7781]">{wh.url}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={testingWhId === wh.id}
                      onClick={async () => {
                        setTestingWhId(wh.id);
                        setWhTestMsg('');
                        try {
                          const res = await apiClient.post(`/webhooks/${wh.id}/test`, {});
                          const d = res?.data;
                          setWhTestMsg(
                            d?.success
                              ? `Teste "${wh.name}" enviado com sucesso (HTTP ${d.statusCode || 200}).`
                              : `Falha ao testar "${wh.name}": ${d?.errorMessage || 'erro'}`
                          );
                          await loadData();
                        } catch (err) {
                          setError(err?.message || 'Não foi possível testar o webhook.');
                        } finally {
                          setTestingWhId(null);
                        }
                      }}
                    >
                      {testingWhId === wh.id ? 'Testando...' : 'Testar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await apiClient.delete(`/webhooks/${wh.id}`);
                        await loadData();
                      }}
                    >
                      Remover
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {deliveries.length > 0 ? (
            <div className="border-t border-[#E2E4DF] pt-3 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                Entregas recentes de webhooks
              </h4>
              <ul className="max-h-48 divide-y divide-[#E2E4DF] overflow-y-auto text-xs">
                {deliveries.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant={d.success ? 'success' : 'danger'}>
                          {d.success ? `OK (${d.statusCode || 200})` : `Falha (${d.statusCode || 'erro'})`}
                        </Badge>
                        <span className="font-mono text-[11px] text-[#11161A]">{d.event}</span>
                        <span className="text-[11px] text-[#6E7781]">
                          • {d.attempts} tentativa(s)
                        </span>
                      </div>
                      {d.errorMessage ? (
                        <p className="mt-0.5 truncate text-[11px] text-[#B42318]">
                          {d.errorMessage}
                        </p>
                      ) : null}
                    </div>
                    {!d.success ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={retryingId === d.id}
                        onClick={async () => {
                          setRetryingId(d.id);
                          try {
                            await apiClient.post(`/webhooks/deliveries/${d.id}/retry`, {});
                            await loadData();
                          } catch (err) {
                            setError(err?.message || 'Não foi possível reenviar o webhook.');
                          } finally {
                            setRetryingId(null);
                          }
                        }}
                      >
                        {retryingId === d.id ? 'Reenviando...' : 'Reenviar'}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="rounded-lg border border-[#E2E4DF] bg-white p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#11161A]">
            Simulador Email-to-Ticket (Inbound)
          </h3>
          {emailResult ? <Alert variant="success">{emailResult}</Alert> : null}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setEmailResult('');
              try {
                const res = await apiClient.post('/integrations/inbound-email', {
                  fromEmail: emailFrom.trim(),
                  subject: emailSubject.trim(),
                  body: emailBody.trim(),
                });
                setEmailResult(
                  res.mode === 'comment_added'
                    ? 'Comentário adicionado ao chamado existente via protocolo!'
                    : `Novo chamado criado: ${res.ticket?.protocol}`
                );
                setEmailSubject('');
                setEmailBody('');
              } catch (err) {
                setError(err?.message || 'Erro ao processar e-mail.');
              }
            }}
            className="space-y-2.5"
          >
            <Input
              label="Remetente (e-mail cadastrado)"
              type="email"
              value={emailFrom}
              onChange={(e) => setEmailFrom(e.target.value)}
              required
            />
            <Input
              label="Assunto (use [SD-YYYY-NNNNN] para responder chamado)"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              placeholder="Ex.: Sem acesso ao sistema financeiro"
              required
            />
            <textarea
              rows={2}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              placeholder="Corpo do e-mail..."
              className="w-full rounded-md border border-[#D4D6D0] p-2 text-xs"
              required
            />
            <Button type="submit" size="sm" variant="secondary">
              Processar e-mail recebido
            </Button>
          </form>
        </section>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nova regra de automação"
        size="lg"
      >
        <form onSubmit={handleCreateRule} className="space-y-4">
          {formError ? <Alert variant="danger">{formError}</Alert> : null}

          <Input
            label="Nome da regra"
            value={form.name}
            onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Ex.: Atribuir chamados de Rede automaticamente"
            required
          />

          <Input
            label="Descrição (opcional)"
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Gatilho"
              value={form.trigger}
              onChange={(e) => setForm((p) => ({ ...p, trigger: e.target.value }))}
            >
              {Object.entries(AUTOMATION_TRIGGER_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>

            <Select
              label="Ação"
              value={form.actionType}
              onChange={(e) => setForm((p) => ({ ...p, actionType: e.target.value }))}
            >
              {Object.entries(AUTOMATION_ACTION_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Condição: Categoria"
              value={form.conditionCategoryId}
              onChange={(e) =>
                setForm((p) => ({ ...p, conditionCategoryId: e.target.value }))
              }
            >
              <option value="">Qualquer categoria</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>

            <Select
              label="Condição: Prioridade"
              value={form.conditionPriority}
              onChange={(e) =>
                setForm((p) => ({ ...p, conditionPriority: e.target.value }))
              }
            >
              <option value="">Qualquer prioridade</option>
              {Object.entries(PRIORITY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>

            <Input
              label="Palavra-chave (opcional)"
              value={form.conditionKeyword}
              onChange={(e) =>
                setForm((p) => ({ ...p, conditionKeyword: e.target.value }))
              }
              placeholder="Ex.: servidor, vpn"
            />
          </div>

          {form.actionType === 'ASSIGN_TECHNICIAN' ? (
            <Select
              label="Técnico destino"
              value={form.actionTechnicianId}
              onChange={(e) =>
                setForm((p) => ({ ...p, actionTechnicianId: e.target.value }))
              }
            >
              <option value="">Balanceamento automático (menor carga)</option>
              {technicians.map((tech) => (
                <option key={tech.id} value={tech.id}>
                  {tech.name} ({tech.email})
                </option>
              ))}
            </Select>
          ) : null}

          {form.actionType === 'SET_PRIORITY' ? (
            <Select
              label="Nova prioridade"
              value={form.actionPriority}
              onChange={(e) =>
                setForm((p) => ({ ...p, actionPriority: e.target.value }))
              }
            >
              {Object.entries(PRIORITY_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          ) : null}

          <div className="flex justify-end gap-2 border-t border-[#E4E5E1] pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Criar regra'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
