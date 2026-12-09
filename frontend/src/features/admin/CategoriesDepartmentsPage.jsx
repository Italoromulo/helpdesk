import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, FolderTree, Pencil, Plus, Power } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Table } from '../../components/ui/Table.jsx';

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
};

export default function CategoriesDepartmentsPage() {
  const [activeTab, setActiveTab] = useState('categories');
  const [itemsByTab, setItemsByTab] = useState({ categories: [], departments: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  const currentConfig = RESOURCE_CONFIG[activeTab];
  const currentItems = itemsByTab[activeTab] || [];

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [catRes, deptRes] = await Promise.all([
        apiClient.get('/categories?includeInactive=true'),
        apiClient.get('/departments?includeInactive=true'),
      ]);
      setItemsByTab({
        categories: catRes?.data || [],
        departments: deptRes?.data || [],
      });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar categorias e departamentos.');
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
    setFormError('');
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditingItem(item);
    setName(item.name || '');
    setDescription(item.description || '');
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
      const payload = {
        name: trimmedName,
        description: trimmedDescription || null,
      };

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
        await apiClient.patch(`${currentConfig.endpoint}/${item.id}`, { active: nextActive });
        setFeedback(
          nextActive
            ? `${currentConfig.singular} "${item.name}" ativad${currentConfig.suffix} com sucesso.`
            : `${currentConfig.singular} "${item.name}" desativad${currentConfig.suffix} com sucesso.`
        );
        await fetchAll();
      } catch (err) {
        setError(err?.message || 'Não foi possível alterar o status do registro.');
      } finally {
        setTogglingId(null);
      }
    },
    [currentConfig, fetchAll]
  );

  const columns = useMemo(
    () => [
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
    ],
    [handleToggleActive, togglingId]
  );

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

        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          {currentConfig.createLabel}
        </Button>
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
            label="Nome"
            required
            placeholder={`Nome d${currentConfig.article} ${currentConfig.singular.toLowerCase()}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="flex flex-col gap-1.5">
            <label htmlFor="entity-description" className="text-[13px] font-medium text-[#14171A]">
              Descrição
            </label>
            <textarea
              id="entity-description"
              rows={3}
              maxLength={500}
              placeholder="Descrição opcional..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-md border border-[#D5D7D2] bg-white px-3 py-2 text-sm text-[#14171A] placeholder:text-[#7C848D] transition-colors hover:border-[#B8BBB4] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </div>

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
