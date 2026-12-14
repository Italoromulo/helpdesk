import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Clock, FolderTree, Lock, Pencil, Plus, Power, Type, Zap } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { FontScaleSettings } from '../../components/ui/FontScaleSettings.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Table } from '../../components/ui/Table.jsx';
import { SlaSettingsPanel } from './SlaSettingsPanel.jsx';

const RESOURCE_CONFIG = {
  categories: {
    key: 'categories',
    tabLabel: 'Categorias',
    singular: 'Categoria',
    article: 'a',
    suffix: 'a',
    createLabel: 'Nova Categoria',
    endpoint: '/categories',
    existsCode: 'CATEGORY_EXISTS',
    duplicateMessage: 'Já existe uma categoria com este nome.',
    emptyTitle: 'Nenhuma categoria cadastrada',
    emptyDescription: 'Crie categorias para classificar os chamados abertos pelos usuários.',
    icon: FolderTree,
  },
  departments: {
    key: 'departments',
    tabLabel: 'Departamentos',
    singular: 'Departamento',
    article: 'o',
    suffix: 'o',
    createLabel: 'Novo Departamento',
    endpoint: '/departments',
    existsCode: 'DEPARTMENT_EXISTS',
    duplicateMessage: 'Já existe um departamento com este nome.',
    emptyTitle: 'Nenhum departamento cadastrado',
    emptyDescription: 'Crie departamentos para organizar os colaboradores da empresa.',
    icon: Building2,
  },
  quickReplies: {
    key: 'quickReplies',
    tabLabel: 'Respostas Rápidas',
    singular: 'Resposta Rápida',
    article: 'a',
    suffix: 'a',
    createLabel: 'Nova Resposta Rápida',
    endpoint: '/quick-replies',
    existsCode: 'QUICK_REPLY_EXISTS',
    duplicateMessage: 'Já existe uma resposta rápida com este título.',
    emptyTitle: 'Nenhuma resposta rápida cadastrada',
    emptyDescription: 'Crie modelos de resposta para agilizar o atendimento dos técnicos.',
    icon: Zap,
  },
  sla: {
    key: 'sla',
    tabLabel: 'Políticas de SLA',
    singular: 'Política de SLA',
    article: 'a',
    suffix: 'a',
    createLabel: '',
    endpoint: '/sla',
    icon: Clock,
  },
  appearance: {
    key: 'appearance',
    tabLabel: 'Aparência',
    singular: 'Aparência',
    article: 'a',
    suffix: 'a',
    createLabel: '',
    endpoint: '',
    icon: Type,
  },
};

export default function CategoriesDepartmentsPage() {
  const [activeTab, setActiveTab] = useState('categories');
  const [itemsByTab, setItemsByTab] = useState({
    categories: [],
    departments: [],
    quickReplies: [],
  });
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [qrCategoryId, setQrCategoryId] = useState('');
  const [qrIsInternal, setQrIsInternal] = useState(false);
  const [catRequiresApproval, setCatRequiresApproval] = useState(false);
  const [catFormFields, setCatFormFields] = useState([]);
  const [catDefaultTasksText, setCatDefaultTasksText] = useState('');
  const [deptApproverId, setDeptApproverId] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const currentConfig = RESOURCE_CONFIG[activeTab];
  const currentItems = itemsByTab[activeTab] || [];

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catRes, deptRes, qrRes, usersRes] = await Promise.all([
        apiClient.get('/categories?includeInactive=true'),
        apiClient.get('/departments?includeInactive=true'),
        apiClient.get('/quick-replies?includeInactive=true').catch(() => ({ data: [] })),
        apiClient.get('/users?limit=100').catch(() => ({ data: [] })),
      ]);
      setItemsByTab({
        categories: catRes?.data || [],
        departments: deptRes?.data || [],
        quickReplies: qrRes?.data || [],
      });
      setUsers((usersRes?.data || []).filter((u) => u.active !== false));
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar as configurações.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  function openCreateModal() {
    setEditingItem(null);
    setName('');
    setDescription('');
    setQrCategoryId('');
    setQrIsInternal(false);
    setCatRequiresApproval(false);
    setCatFormFields([]);
    setCatDefaultTasksText('');
    setDeptApproverId('');
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditingItem(item);
    setName(activeTab === 'quickReplies' ? item.title || '' : item.name || '');
    setDescription(activeTab === 'quickReplies' ? item.content || '' : item.description || '');
    setQrCategoryId(item.categoryId || '');
    setQrIsInternal(Boolean(item.isInternal));
    setCatRequiresApproval(Boolean(item.requiresApproval));
    setCatDefaultTasksText(Array.isArray(item.defaultTasks) ? item.defaultTasks.join('\n') : '');
    setDeptApproverId(item.approverId || item.approver?.id || '');
    setCatFormFields(
      Array.isArray(item.formSchema)
        ? item.formSchema.map((f) => ({
            key: f.key || '',
            label: f.label || '',
            type: f.type || 'text',
            required: Boolean(f.required),
            optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
          }))
        : []
    );
    setFormError('');
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setModalOpen(false);
    setEditingItem(null);
    setFormError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');

    const trimmedName = name.trim();
    const trimmedDescription = description.trim();

    if (trimmedName.length < 2) {
      setFormError('O nome deve ter pelo menos 2 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const sanitizedFields =
        activeTab === 'categories'
          ? catFormFields
              .filter((f) => f.label.trim())
              .map((f, idx) => ({
                key:
                  f.key.trim().replace(/[^a-zA-Z0-9_]/g, '_') ||
                  `campo_${idx + 1}`,
                label: f.label.trim(),
                type: f.type || 'text',
                required: Boolean(f.required),
                ...(f.type === 'select'
                  ? {
                      options: f.optionsText
                        .split(',')
                        .map((o) => o.trim())
                        .filter(Boolean),
                    }
                  : {}),
              }))
          : null;

      const payload =
        activeTab === 'quickReplies'
          ? {
              title: trimmedName,
              content: trimmedDescription,
              categoryId: qrCategoryId || null,
              isInternal: qrIsInternal,
            }
          : activeTab === 'categories'
          ? {
              name: trimmedName,
              description: trimmedDescription || null,
              requiresApproval: catRequiresApproval,
              formSchema: sanitizedFields.length > 0 ? sanitizedFields : null,
              defaultTasks: catDefaultTasksText
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            }
          : {
              name: trimmedName,
              description: trimmedDescription || null,
              approverId: deptApproverId || null,
            };

      if (activeTab === 'quickReplies' && trimmedDescription.length < 3) {
        setFormError('O conteúdo do modelo deve ter pelo menos 3 caracteres.');
        setSubmitting(false);
        return;
      }

      if (editingItem) {
        await apiClient.patch(`${currentConfig.endpoint}/${editingItem.id}`, payload);
        setFeedback(
          `${currentConfig.singular} "${trimmedName}" atualizad${currentConfig.suffix} com sucesso.`
        );
      } else {
        await apiClient.post(currentConfig.endpoint, payload);
        setFeedback(
          `${currentConfig.singular} "${trimmedName}" criad${currentConfig.suffix} com sucesso.`
        );
      }

      setModalOpen(false);
      setEditingItem(null);
      await fetchAll();
    } catch (err) {
      if (err?.code === currentConfig.existsCode || err?.status === 409) {
        setFormError(currentConfig.duplicateMessage);
      } else {
        setFormError(err?.message || `Não foi possível salvar ${currentConfig.singular.toLowerCase()}.`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  const handleToggleActive = useCallback(
    async (item) => {
      setTogglingId(item.id);
      setError('');
      setFeedback('');
      try {
        const nextActive = !item.active;
        const label = activeTab === 'quickReplies' ? item.title : item.name;
        if (activeTab === 'quickReplies') {
          await apiClient.patch(`/quick-replies/${item.id}/status`, { active: nextActive });
        } else {
          await apiClient.patch(`${currentConfig.endpoint}/${item.id}`, { active: nextActive });
        }
        setFeedback(
          nextActive
            ? `${currentConfig.singular} "${label}" ativad${currentConfig.suffix} com sucesso.`
            : `${currentConfig.singular} "${label}" desativad${currentConfig.suffix} com sucesso.`
        );
        await fetchAll();
      } catch (err) {
        setError(err?.message || 'Não foi possível alterar o status do registro.');
      } finally {
        setTogglingId(null);
      }
    },
    [activeTab, currentConfig, fetchAll]
  );

  const columns = useMemo(() => {
    if (activeTab === 'quickReplies') {
      return [
        {
          key: 'title',
          header: 'Modelo',
          render: (row) => (
            <div className="max-w-md">
              <p className="font-medium text-[#14171A]">{row.title}</p>
              <p className="mt-0.5 line-clamp-1 text-xs text-[#5A626A]">{row.content}</p>
            </div>
          ),
        },
        {
          key: 'category',
          header: 'Categoria',
          cellClassName: 'whitespace-nowrap text-[#5A626A]',
          render: (row) => row.category?.name || 'Todas',
        },
        {
          key: 'isInternal',
          header: 'Visibilidade',
          cellClassName: 'whitespace-nowrap',
          render: (row) =>
            row.isInternal ? (
              <Badge variant="warning" className="gap-1">
                <Lock className="h-3 w-3" />
                Nota Interna
              </Badge>
            ) : (
              <Badge variant="info">Pública</Badge>
            ),
        },
        {
          key: 'active',
          header: 'Status',
          cellClassName: 'whitespace-nowrap',
          render: (row) => (
            <Badge dot variant={row.active ? 'success' : 'neutral'}>
              {row.active ? 'Ativo' : 'Inativo'}
            </Badge>
          ),
        },
        {
          key: 'actions',
          header: 'Ações',
          headerClassName: 'text-right',
          cellClassName: 'whitespace-nowrap text-right',
          render: (row) => (
            <div className="inline-flex items-center justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => openEditModal(row)}>
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </Button>
              <Button
                variant={row.active ? 'secondary' : 'primary'}
                size="sm"
                loading={togglingId === row.id}
                onClick={() => handleToggleActive(row)}
              >
                <Power className="h-3.5 w-3.5" />
                {row.active ? 'Desativar' : 'Ativar'}
              </Button>
            </div>
          ),
        },
      ];
    }

    return [
      {
        key: 'name',
        header: 'Nome',
        cellClassName: 'font-medium text-[#14171A]',
        render: (row) => row.name,
      },
      {
        key: 'description',
        header: 'Descrição',
        cellClassName: 'max-w-md text-[#5A626A]',
        render: (row) => row.description || '—',
      },
      {
        key: 'active',
        header: 'Status',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <Badge dot variant={row.active ? 'success' : 'neutral'}>
            {row.active ? 'Ativo' : 'Inativo'}
          </Badge>
        ),
      },
      {
        key: 'actions',
        header: 'Ações',
        headerClassName: 'text-right',
        cellClassName: 'whitespace-nowrap text-right',
        render: (row) => (
          <div className="inline-flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => openEditModal(row)}>
              <Pencil className="h-3.5 w-3.5" />
              Editar
            </Button>
            <Button
              variant={row.active ? 'secondary' : 'primary'}
              size="sm"
              loading={togglingId === row.id}
              onClick={() => handleToggleActive(row)}
            >
              <Power className="h-3.5 w-3.5" />
              {row.active ? 'Desativar' : 'Ativar'}
            </Button>
          </div>
        ),
      },
    ];
  }, [activeTab, handleToggleActive, togglingId]);

  const EmptyIcon = currentConfig.icon;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">
            Categorias e Departamentos
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Gerencie as categorias de chamados e os departamentos organizacionais.
          </p>
        </div>

        {activeTab !== 'sla' && activeTab !== 'appearance' && (
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            {currentConfig.createLabel}
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-[#E4E5E1]">
        <nav
          role="tablist"
          className="-mb-px flex gap-6"
          aria-label="Configurações administrativas"
        >
          {Object.values(RESOURCE_CONFIG).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            const count = itemsByTab[tab.key]?.length ?? 0;

            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setActiveTab(tab.key);
                  setFeedback('');
                }}
                className={[
                  'inline-flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-medium transition-colors',
                  isActive
                    ? 'border-[#0F5C4D] text-[#0B463B]'
                    : 'border-transparent text-[#5A626A] hover:border-[#D5D7D2] hover:text-[#14171A]',
                ].join(' ')}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.tabLabel}</span>
                {tab.key !== 'sla' && tab.key !== 'appearance' && (
                  <span
                    className={[
                      'rounded-full px-2 py-0.5 text-xs tabular-nums',
                      isActive
                        ? 'bg-[#EBF5F2] text-[#0B463B]'
                        : 'bg-[#F2F4F7] text-[#475467]',
                    ].join(' ')}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}

      {error && (
        <Alert variant="error" title="Erro ao carregar configurações">
          {error}
        </Alert>
      )}

      {activeTab === 'sla' ? (
        <SlaSettingsPanel />
      ) : activeTab === 'appearance' ? (
        <FontScaleSettings />
      ) : (
        <Table
          columns={columns}
          data={currentItems}
          loading={loading}
          emptyState={
            <EmptyState
              icon={EmptyIcon}
              title={currentConfig.emptyTitle}
              description={currentConfig.emptyDescription}
              action={
                <Button size="sm" onClick={openCreateModal}>
                  {currentConfig.createLabel}
                </Button>
              }
            />
          }
        />
      )}

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={
          editingItem
            ? `Editar ${currentConfig.singular}`
            : currentConfig.createLabel
        }
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          <Input
            label={activeTab === 'quickReplies' ? 'Título' : 'Nome'}
            required
            placeholder={
              activeTab === 'quickReplies'
                ? 'Ex.: Solicitação de captura de tela'
                : `Nome d${currentConfig.article} ${currentConfig.singular.toLowerCase()}`
            }
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {activeTab === 'quickReplies' && (
            <Select
              label="Categoria (opcional)"
              placeholder="Todas as categorias"
              options={(itemsByTab.categories || [])
                .filter((cat) => cat.active !== false)
                .map((cat) => ({ value: cat.id, label: cat.name }))}
              value={qrCategoryId}
              onChange={(e) => setQrCategoryId(e.target.value)}
            />
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor="entity-description" className="text-[13px] font-medium text-[#14171A]">
              {activeTab === 'quickReplies' ? 'Conteúdo do modelo' : 'Descrição'}
            </label>
            <textarea
              id="entity-description"
              rows={activeTab === 'quickReplies' ? 4 : 3}
              maxLength={activeTab === 'quickReplies' ? 4000 : 500}
              required={activeTab === 'quickReplies'}
              placeholder={
                activeTab === 'quickReplies'
                  ? 'Texto padrão que será inserido na resposta do técnico...'
                  : 'Descrição opcional...'
              }
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[#D5D7D2] bg-white px-3 py-2 text-sm text-[#14171A] placeholder:text-[#7C848D] transition-colors hover:border-[#B8BBB4] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </div>

          {activeTab === 'quickReplies' && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#14171A]">
              <input
                type="checkbox"
                checked={qrIsInternal}
                onChange={(e) => setQrIsInternal(e.target.checked)}
                className="h-4 w-4 rounded border-[#D5D7D2] text-[#B54708] focus:ring-[#B54708]"
              />
              <Lock className="h-3.5 w-3.5 text-[#B54708]" />
              Modelo de nota interna (visível apenas para equipe de TI)
            </label>
          )}

          {activeTab === 'departments' && (
            <Select
              label="Aprovador do Departamento (opcional)"
              placeholder="Apenas administradores"
              options={users.map((u) => ({
                value: u.id,
                label: `${u.name} (${u.email})`,
              }))}
              value={deptApproverId}
              onChange={(e) => setDeptApproverId(e.target.value)}
            />
          )}

          {activeTab === 'categories' && (
            <div className="space-y-3 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[#14171A]">
                <input
                  type="checkbox"
                  checked={catRequiresApproval}
                  onChange={(e) => setCatRequiresApproval(e.target.checked)}
                  className="h-4 w-4 rounded border-[#D5D7D2] text-[#0F5C4D] focus:ring-[#0F5C4D]"
                />
                Exigir aprovação administrativa antes do atendimento
              </label>

              <div className="space-y-1.5 border-t border-[#E4E5E1] pt-3">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                  Checklist automático ao abrir chamado (1 tarefa por linha)
                </label>
                <textarea
                  rows={3}
                  value={catDefaultTasksText}
                  onChange={(e) => setCatDefaultTasksText(e.target.value)}
                  placeholder="Ex.:&#10;Formatar imagem corporativa&#10;Instalar antivírus e VPN&#10;Vincular ativo e termo digital"
                  className="w-full rounded-md border border-[#D5D7D2] bg-white px-2.5 py-2 text-xs text-[#14171A] focus:border-[#0F5C4D] focus:outline-none"
                />
              </div>

              <div className="space-y-2 border-t border-[#E4E5E1] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                    Campos personalizados do catálogo
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      setCatFormFields((prev) => [
                        ...prev,
                        {
                          key: `campo_${prev.length + 1}`,
                          label: '',
                          type: 'text',
                          required: false,
                          optionsText: '',
                        },
                      ])
                    }
                  >
                    + Campo
                  </Button>
                </div>

                {catFormFields.map((field, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded border border-[#E4E5E1] bg-white p-2.5 sm:grid-cols-12"
                  >
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCatFormFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, label: val } : item
                          )
                        );
                      }}
                      placeholder="Rótulo do campo"
                      className="rounded border border-[#D4D6D0] px-2 py-1 text-xs sm:col-span-5"
                    />
                    <select
                      value={field.type}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCatFormFields((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, type: val } : item
                          )
                        );
                      }}
                      className="rounded border border-[#D4D6D0] px-2 py-1 text-xs sm:col-span-3"
                    >
                      <option value="text">Texto curto</option>
                      <option value="textarea">Texto longo</option>
                      <option value="number">Número</option>
                      <option value="select">Lista de opções</option>
                    </select>
                    <label className="flex items-center gap-1 text-xs text-[#57606A] sm:col-span-3">
                      <input
                        type="checkbox"
                        checked={field.required}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setCatFormFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, required: checked } : item
                            )
                          );
                        }}
                      />
                      Obrigatório
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setCatFormFields((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-xs font-medium text-[#B42318] hover:underline sm:col-span-1"
                    >
                      ×
                    </button>
                    {field.type === 'select' && (
                      <input
                        type="text"
                        value={field.optionsText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCatFormFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, optionsText: val } : item
                            )
                          );
                        }}
                        placeholder="Opções separadas por vírgula (ex.: Leitura, Edição)"
                        className="rounded border border-[#D4D6D0] px-2 py-1 text-xs sm:col-span-12"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#E4E5E1] pt-4">
            <Button variant="secondary" onClick={closeModal} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" loading={submitting}>
              {editingItem ? 'Salvar alterações' : 'Criar'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
