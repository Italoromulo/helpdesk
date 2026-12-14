import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileDown,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Upload,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Table } from '../../components/ui/Table.jsx';
import { ROLE_LABELS, ROLE_VARIANTS } from '../../utils/labels.js';
import { isValidEmail } from '../auth/authUtils.js';

const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({
  value,
  label,
}));

const STATUS_FILTER_OPTIONS = [
  { value: 'true', label: 'Ativos' },
  { value: 'false', label: 'Inativos' },
];

const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'EMPLOYEE',
  departmentId: '',
};

export default function UsersPage() {
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [departments, setDepartments] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [lifecycleOpen, setLifecycleOpen] = useState(false);
  const [lifecycleType, setLifecycleType] = useState('ONBOARDING');
  const [lifecycleName, setLifecycleName] = useState('');
  const [lifecycleEmail, setLifecycleEmail] = useState('');
  const [lifecycleDept, setLifecycleDept] = useState('');
  const [lifecycleRunning, setLifecycleRunning] = useState(false);
  const [lifecycleResult, setLifecycleResult] = useState(null);
  const [anonTarget, setAnonTarget] = useState(null);
  const [anonymizing, setAnonymizing] = useState(false);

  // Create/Edit modal state
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formValues, setFormValues] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Status toggle confirmation modal state
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    async function loadDepartments() {
      try {
        const res = await apiClient.get('/departments?includeInactive=true');
        if (active) {
          setDepartments(res?.data || []);
        }
      } catch {
        // Non-blocking fallback
      }
    }
    loadDepartments();
    return () => {
      active = false;
    };
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('limit', '15');
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (roleFilter) params.set('role', roleFilter);
      if (activeFilter) params.set('active', activeFilter);

      const res = await apiClient.get(`/users?${params.toString()}`);
      setUsers(res?.data || []);
      setMeta(res?.meta || { page: 1, limit: 15, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os usuários.');
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roleFilter, activeFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const departmentOptions = useMemo(() => {
    const activeDepts = departments.filter(
      (dept) => dept.active || dept.id === editingUser?.departmentId
    );
    return activeDepts.map((dept) => ({
      value: dept.id,
      label: dept.active ? dept.name : `${dept.name} (Inativo)`,
    }));
  }, [departments, editingUser]);

  const hasActiveFilters = Boolean(debouncedSearch || roleFilter || activeFilter);

  function handleResetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setRoleFilter('');
    setActiveFilter('');
    setPage(1);
  }

  function openCreateModal() {
    setEditingUser(null);
    setFormValues(INITIAL_FORM);
    setFormError('');
    setFormModalOpen(true);
  }

  function openEditModal(user) {
    setEditingUser(user);
    setFormValues({
      name: user.name || '',
      email: user.email || '',
      password: '',
      role: user.role || 'EMPLOYEE',
      departmentId: user.departmentId || '',
    });
    setFormError('');
    setFormModalOpen(true);
  }

  function closeFormModal() {
    if (submitting) return;
    setFormModalOpen(false);
    setEditingUser(null);
    setFormError('');
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    setFormError('');

    const trimmedName = formValues.name.trim();
    const trimmedEmail = formValues.email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setFormError('O nome deve ter pelo menos 2 caracteres.');
      return;
    }

    if (!isValidEmail(trimmedEmail)) {
      setFormError('Informe um e-mail válido.');
      return;
    }

    if (!editingUser && formValues.password.length < 8) {
      setFormError('A senha inicial deve ter pelo menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        name: trimmedName,
        email: trimmedEmail,
        role: formValues.role,
        departmentId: formValues.departmentId || null,
      };

      if (editingUser) {
        await apiClient.patch(`/users/${editingUser.id}`, payload);
        setFeedback(`Usuário "${trimmedName}" atualizado com sucesso.`);
      } else {
        await apiClient.post('/users', {
          ...payload,
          password: formValues.password,
        });
        setFeedback(`Usuário "${trimmedName}" criado com sucesso.`);
      }

      setFormModalOpen(false);
      setEditingUser(null);
      await fetchUsers();
    } catch (err) {
      if (err?.code === 'EMAIL_IN_USE') {
        setFormError('Este e-mail já está em uso.');
      } else {
        setFormError(err?.message || 'Não foi possível salvar o usuário.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  function openStatusModal(user) {
    setStatusTarget(user);
    setStatusError('');
  }

  function closeStatusModal() {
    if (statusSubmitting) return;
    setStatusTarget(null);
    setStatusError('');
  }

  async function handleConfirmStatusToggle() {
    if (!statusTarget) return;
    setStatusSubmitting(true);
    setStatusError('');
    try {
      const nextActive = !statusTarget.active;
      await apiClient.patch(`/users/${statusTarget.id}/status`, { active: nextActive });
      setFeedback(
        nextActive
          ? `Usuário "${statusTarget.name}" reativado com sucesso.`
          : `Usuário "${statusTarget.name}" desativado com sucesso.`
      );
      setStatusTarget(null);
      await fetchUsers();
    } catch (err) {
      setStatusError(err?.message || 'Não foi possível alterar o status do usuário.');
    } finally {
      setStatusSubmitting(false);
    }
  }

  const columns = useMemo(
    () => [
      {
        key: 'name',
        header: 'Nome',
        render: (row) => (
          <div>
            <p className="font-medium text-[#14171A]">{row.name}</p>
            <p className="text-xs text-[#5A626A]">{row.email}</p>
          </div>
        ),
      },
      {
        key: 'role',
        header: 'Perfil',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (
          <Badge variant={ROLE_VARIANTS[row.role] || 'default'}>
            {ROLE_LABELS[row.role] || row.role}
          </Badge>
        ),
      },
      {
        key: 'department',
        header: 'Departamento',
        render: (row) => row.department?.name || '—',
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
              variant="ghost"
              size="sm"
              title="Exportar dados LGPD (JSON)"
              onClick={async () => {
                try {
                  const res = await apiClient.get(`/users/${row.id}/gdpr-export`);
                  const blob = new Blob([JSON.stringify(res?.data || {}, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `lgpd-${row.id.slice(0, 8)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                } catch (err) {
                  setError(err?.message || 'Não foi possível exportar os dados LGPD.');
                }
              }}
            >
              <FileDown className="h-3.5 w-3.5" />
              LGPD
            </Button>
            {!row.anonymizedAt ? (
              <Button
                variant="ghost"
                size="sm"
                title="Anonimizar dados pessoais (LGPD)"
                onClick={() => setAnonTarget(row)}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
              </Button>
            ) : null}
            <Button
              variant={row.active ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => openStatusModal(row)}
            >
              {row.active ? (
                <>
                  <UserX className="h-3.5 w-3.5" />
                  Desativar
                </>
              ) : (
                <>
                  <UserCheck className="h-3.5 w-3.5" />
                  Ativar
                </>
              )}
            </Button>
          </div>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14171A]">
            Gestão de Usuários
          </h1>
          <p className="mt-1 text-sm text-[#5A626A]">
            Cadastre colaboradores, técnicos e administradores, e controle o status de acesso.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setLifecycleResult(null);
              setLifecycleName('');
              setLifecycleEmail('');
              setLifecycleDept('');
              setLifecycleOpen(true);
            }}
          >
            <UserPlus className="h-4 w-4" />
            Onboarding / Offboarding
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setImportResult(null);
              setImportCsvText('');
              setImportOpen(true);
            }}
          >
            <Upload className="h-4 w-4" />
            Importar CSV
          </Button>
          <Button onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Novo Usuário
          </Button>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onClose={() => setFeedback('')}>
          {feedback}
        </Alert>
      )}

      {error && (
        <Alert variant="error" title="Erro ao carregar usuários">
          {error}
        </Alert>
      )}

      {/* Filters */}
      <div className="grid gap-3 rounded-lg border border-[#E4E5E1] bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative lg:col-span-2">
          <Input
            label="Buscar"
            aria-label="Buscar usuários"
            placeholder="Buscar por nome ou e-mail..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9"
          />
          <Search className="pointer-events-none absolute left-3 top-[34px] h-4 w-4 text-[#7C848D]" />
        </div>

        <Select
          label="Perfil"
          aria-label="Filtrar por perfil"
          placeholder="Todos os perfis"
          options={ROLE_OPTIONS}
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
        />

        <Select
          label="Status"
          aria-label="Filtrar por status"
          placeholder="Todos os status"
          options={STATUS_FILTER_OPTIONS}
          value={activeFilter}
          onChange={(e) => {
            setActiveFilter(e.target.value);
            setPage(1);
          }}
        />

        {hasActiveFilters && (
          <div className="flex items-end sm:col-span-2 lg:col-span-4">
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      <Table
        columns={columns}
        data={users}
        loading={loading}
        emptyState={
          <EmptyState
            icon={Users}
            title="Nenhum usuário encontrado"
            description={
              hasActiveFilters
                ? 'Tente ajustar os filtros de busca.'
                : 'Ainda não há usuários cadastrados.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Limpar filtros
                </Button>
              ) : (
                <Button size="sm" onClick={openCreateModal}>
                  Cadastrar usuário
                </Button>
              )
            }
          />
        }
      />

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        totalItems={meta.total}
        onPageChange={setPage}
      />

      {/* Create / Edit Modal */}
      <Modal
        open={formModalOpen}
        onClose={closeFormModal}
        title={editingUser ? 'Editar Usuário' : 'Novo Usuário'}
        description={
          editingUser
            ? 'Atualize os dados cadastrais e o perfil de acesso do usuário.'
            : 'Preencha os dados para cadastrar um novo usuário no sistema.'
        }
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && <Alert variant="error">{formError}</Alert>}

          <Input
            label="Nome completo"
            required
            placeholder="Ex.: Ana Silva"
            value={formValues.name}
            onChange={(e) => setFormValues((prev) => ({ ...prev, name: e.target.value }))}
          />

          <Input
            label="E-mail"
            type="email"
            required
            placeholder="usuario@empresa.com"
            value={formValues.email}
            onChange={(e) => setFormValues((prev) => ({ ...prev, email: e.target.value }))}
          />

          {!editingUser && (
            <Input
              label="Senha inicial"
              type="password"
              required
              minLength={8}
              placeholder="Mínimo de 8 caracteres"
              value={formValues.password}
              onChange={(e) => setFormValues((prev) => ({ ...prev, password: e.target.value }))}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Perfil"
              required
              options={ROLE_OPTIONS}
              value={formValues.role}
              onChange={(e) => setFormValues((prev) => ({ ...prev, role: e.target.value }))}
            />

            <Select
              label="Departamento"
              placeholder="Sem departamento"
              options={departmentOptions}
              value={formValues.departmentId}
              onChange={(e) =>
                setFormValues((prev) => ({ ...prev, departmentId: e.target.value }))
              }
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <Button variant="secondary" onClick={closeFormModal} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" loading={submitting}>
              {editingUser ? 'Salvar alterações' : 'Criar usuário'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Activate / Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(statusTarget)}
        onClose={closeStatusModal}
        title={statusTarget?.active ? 'Desativar Usuário' : 'Ativar Usuário'}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={closeStatusModal} disabled={statusSubmitting}>
              Cancelar
            </Button>
            <Button
              variant={statusTarget?.active ? 'danger' : 'primary'}
              onClick={handleConfirmStatusToggle}
              loading={statusSubmitting}
            >
              {statusTarget?.active ? 'Confirmar desativação' : 'Confirmar ativação'}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          {statusError && <Alert variant="error">{statusError}</Alert>}

          <p>
            {statusTarget?.active ? (
              <>
                Tem certeza que deseja desativar o acesso de{' '}
                <span className="font-semibold text-slate-900">{statusTarget?.name}</span> (
                {statusTarget?.email})?
              </>
            ) : (
              <>
                Deseja reativar o acesso de{' '}
                <span className="font-semibold text-slate-900">{statusTarget?.name}</span> (
                {statusTarget?.email})?
              </>
            )}
          </p>

          {statusTarget?.active && statusTarget?.role === 'TECHNICIAN' && (
            <Alert variant="warning" title="Atenção: impacto em chamados atribuídos">
              Ao desativar este técnico, suas sessões serão encerradas e todos os chamados em
              andamento ou aguardando usuário atribuídos a ele voltarão automaticamente para a fila{' '}
              <strong>Aberto</strong> sem técnico atribuído.
            </Alert>
          )}

          {statusTarget?.active && statusTarget?.role !== 'TECHNICIAN' && (
            <Alert variant="info">
              As sessões ativas do usuário serão revogadas e ele não poderá acessar o sistema até
              ser reativado.
            </Alert>
          )}
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importar Usuários em Massa (CSV)"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!importCsvText.trim()) return;
            setImporting(true);
            setImportResult(null);
            try {
              const res = await apiClient.post('/users/import', { csv: importCsvText });
              setImportResult(res?.data || null);
              await fetchUsers();
            } catch (err) {
              setImportResult({
                createdCount: 0,
                skippedCount: 0,
                errors: [{ row: '-', message: err?.message || 'Erro ao importar usuários.' }],
              });
            } finally {
              setImporting(false);
            }
          }}
          className="space-y-4"
        >
          <p className="text-xs text-[#5A626A]">
            Colunas esperadas:{' '}
            <code className="font-mono text-[#14171A]">
              name,email,password,role,department
            </code>
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                setImportCsvText(await file.text());
              }
            }}
            className="block w-full text-xs text-[#5A626A]"
          />
          <textarea
            rows={5}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder="name,email,password,role,department&#10;Maria Silva,maria@empresa.com,Senha@123,EMPLOYEE,TI"
            className="w-full rounded-md border border-[#D4D6D0] bg-white p-2.5 font-mono text-xs text-[#14171A] focus:border-[#0F5C4D] focus:outline-none"
          />
          {importResult ? (
            <Alert variant={importResult.createdCount > 0 ? 'success' : 'warning'}>
              <p>
                Importados: <strong>{importResult.createdCount}</strong> | Ignorados:{' '}
                <strong>{importResult.skippedCount}</strong>
              </p>
              {importResult.errors?.slice(0, 5).map((errItem, idx) => (
                <p key={idx} className="mt-1 text-xs">
                  Linha {errItem.row}: {errItem.message}
                </p>
              ))}
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setImportOpen(false)}>
              Fechar
            </Button>
            <Button type="submit" disabled={importing || !importCsvText.trim()}>
              {importing ? 'Importando...' : 'Importar CSV'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={lifecycleOpen}
        onClose={() => setLifecycleOpen(false)}
        title="Fluxo de Onboarding / Offboarding"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setLifecycleRunning(true);
            setLifecycleResult(null);
            try {
              const res = await apiClient.post('/tickets/lifecycle-batch', {
                type: lifecycleType,
                employeeName: lifecycleName.trim(),
                employeeEmail: lifecycleEmail.trim(),
                departmentName: lifecycleDept.trim() || undefined,
                items: ['EMAIL', 'ACCESS', 'HARDWARE'],
              });
              setLifecycleResult(res?.data || null);
            } catch (err) {
              setError(err?.message || 'Não foi possível gerar os chamados do fluxo.');
            } finally {
              setLifecycleRunning(false);
            }
          }}
          className="space-y-4"
        >
          <Select
            label="Tipo de fluxo"
            value={lifecycleType}
            onChange={(e) => setLifecycleType(e.target.value)}
            options={[
              { value: 'ONBOARDING', label: 'Onboarding (Novo colaborador)' },
              { value: 'OFFBOARDING', label: 'Offboarding (Desligamento)' },
            ]}
          />
          <Input
            label="Nome do colaborador"
            value={lifecycleName}
            onChange={(e) => setLifecycleName(e.target.value)}
            required
          />
          <Input
            label="E-mail corporativo"
            type="email"
            value={lifecycleEmail}
            onChange={(e) => setLifecycleEmail(e.target.value)}
            required
          />
          <Input
            label="Departamento (opcional)"
            value={lifecycleDept}
            onChange={(e) => setLifecycleDept(e.target.value)}
          />
          {lifecycleResult?.tickets ? (
            <Alert variant="success">
              <p className="font-semibold">
                {lifecycleResult.tickets.length} chamados vinculados gerados:
              </p>
              <ul className="mt-1 space-y-1 text-xs">
                {lifecycleResult.tickets.map((t) => (
                  <li key={t.id}>
                    <Link to={`/tickets/${t.id}`} className="font-mono underline">
                      {t.protocol}
                    </Link>{' '}
                    — {t.title}
                  </li>
                ))}
              </ul>
            </Alert>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setLifecycleOpen(false)}>
              Fechar
            </Button>
            <Button type="submit" disabled={lifecycleRunning}>
              {lifecycleRunning ? 'Gerando...' : 'Gerar chamados'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(anonTarget)}
        onClose={() => setAnonTarget(null)}
        title="Anonimizar Usuário (LGPD)"
        size="sm"
      >
        <div className="space-y-4 text-sm text-[#5A626A]">
          <p>
            Esta ação substituirá permanentemente o nome e e-mail de{' '}
            <strong className="text-[#14171A]">{anonTarget?.name}</strong> por um identificador
            anônimo, revogará sessões e desvinculará ativos, preservando o histórico de chamados.
          </p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAnonTarget(null)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              disabled={anonymizing}
              onClick={async () => {
                if (!anonTarget) return;
                setAnonymizing(true);
                try {
                  await apiClient.post(`/users/${anonTarget.id}/anonymize`, {});
                  setAnonTarget(null);
                  setFeedback('Dados pessoais do usuário anonimizados conforme LGPD.');
                  await fetchUsers();
                } catch (err) {
                  setError(err?.message || 'Não foi possível anonimizar o usuário.');
                } finally {
                  setAnonymizing(false);
                }
              }}
            >
              {anonymizing ? 'Anonimizando...' : 'Confirmar Anonimização'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
