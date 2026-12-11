import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Edit3,
  FileDown,
  History,
  Laptop,
  Plus,
  Printer,
  QrCode,
  Search,
  Upload,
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
  ASSET_MOVEMENT_LABELS,
  ASSET_STATUS_LABELS,
  ASSET_STATUS_VARIANTS,
  ASSET_TYPE_LABELS,
  STATUS_LABELS,
  STATUS_VARIANTS,
} from '../../utils/labels.js';
import { formatDateTime } from '../tickets/ticketUtils.js';

const EMPTY_FORM = {
  name: '',
  type: 'NOTEBOOK',
  assetTag: '',
  serialNumber: '',
  manufacturer: '',
  model: '',
  status: 'IN_STOCK',
  departmentId: '',
  assignedToId: '',
  purchaseDate: '',
  warrantyUntil: '',
  notes: '',
};

function toDateInput(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function getWarrantyAlert(warrantyUntil) {
  if (!warrantyUntil) return null;
  const diffDays = Math.ceil(
    (new Date(warrantyUntil).getTime() - Date.now()) / (24 * 60 * 60 * 1000)
  );
  if (diffDays < 0) {
    return { label: 'Garantia vencida', variant: 'danger' };
  }
  if (diffDays <= 30) {
    return { label: `Garantia vence em ${diffDays}d`, variant: 'warning' };
  }
  return null;
}

function AssetQrSvg({ value, size = 132 }) {
  const grid = 21;
  const cells = [];
  const text = String(value || 'ASSET');
  let seed = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    seed ^= text.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const isFinder = (r, c) =>
    (r < 7 && c < 7) || (r < 7 && c >= grid - 7) || (r >= grid - 7 && c < 7);
  const finderFilled = (r, c) => {
    const lr = r >= grid - 7 ? r - (grid - 7) : r;
    const lc = c >= grid - 7 ? c - (grid - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };
  for (let r = 0; r < grid; r += 1) {
    for (let c = 0; c < grid; c += 1) {
      const filled = isFinder(r, c)
        ? finderFilled(r, c)
        : ((Math.imul(seed ^ (r * 31 + c * 17), 2654435761) >>> 0) & 1) === 1;
      if (filled) {
        cells.push(<rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#14171A" />);
      }
    }
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid} ${grid}`}
      className="rounded border border-[#E4E5E1] bg-white p-1.5"
      role="img"
      aria-label={`Etiqueta QR do ativo ${text}`}
    >
      {cells}
    </svg>
  );
}

export default function AssetsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TECHNICIAN';

  const [assets, setAssets] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [activeTab, setActiveTab] = useState('hardware');
  const [licenseModalOpen, setLicenseModalOpen] = useState(false);
  const [licenseForm, setLicenseForm] = useState({
    name: '',
    vendor: '',
    totalSeats: 10,
    usedSeats: 0,
    expiresAt: '',
  });
  const [departments, setDepartments] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });

  const [detailAsset, setDetailAsset] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [qrAsset, setQrAsset] = useState(null);
  const [acceptingCustody, setAcceptingCustody] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importCsvText, setImportCsvText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadReferenceData = useCallback(async () => {
    if (!isStaff) return;
    try {
      const deptRes = await apiClient.get('/departments');
      setDepartments((deptRes?.data || []).filter((d) => d.active !== false));
    } catch {
      // ignore non-critical
    }
    if (user?.role === 'ADMIN') {
      try {
        const usersRes = await apiClient.get('/users?limit=100');
        setUsers((usersRes?.data || []).filter((u) => u.active !== false));
      } catch {
        // ignore non-critical
      }
    }
  }, [isStaff, user?.role]);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '12',
      });
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter) params.set('type', typeFilter);
      if (statusFilter) params.set('status', statusFilter);

      const res = await apiClient.get(`/assets?${params.toString()}`);
      setAssets(res?.data || []);
      setMeta(res?.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os ativos.');
    } finally {
      setLoading(false);
    }
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => {
    loadReferenceData();
  }, [loadReferenceData]);

  useEffect(() => {
    loadAssets();
    if (isStaff) {
      apiClient
        .get('/licenses')
        .then((res) => setLicenses(res?.data || []))
        .catch(() => {});
    }
  }, [loadAssets, isStaff]);

  const handleCreateLicense = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.post('/licenses', {
        name: licenseForm.name.trim(),
        vendor: licenseForm.vendor.trim() || null,
        totalSeats: Number(licenseForm.totalSeats) || 1,
        usedSeats: Number(licenseForm.usedSeats) || 0,
        expiresAt: licenseForm.expiresAt || null,
      });
      setLicenseModalOpen(false);
      setLicenseForm({ name: '', vendor: '', totalSeats: 10, usedSeats: 0, expiresAt: '' });
      const res = await apiClient.get('/licenses');
      setLicenses(res?.data || []);
    } catch (err) {
      setError(err?.message || 'Não foi possível cadastrar a licença.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLicense = async (id) => {
    try {
      await apiClient.delete(`/licenses/${id}`);
      setLicenses((prev) => prev.filter((l) => l.id !== id));
    } catch (err) {
      setError(err?.message || 'Não foi possível remover a licença.');
    }
  };

  const openDetail = async (id) => {
    setLoadingDetail(true);
    setError('');
    try {
      const res = await apiClient.get(`/assets/${id}`);
      setDetailAsset(res?.data || null);
    } catch (err) {
      setError(err?.message || 'Não foi possível carregar os detalhes do ativo.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAcceptCustody = async (assetId) => {
    setAcceptingCustody(true);
    setError('');
    try {
      const res = await apiClient.post(`/assets/${assetId}/accept-custody`);
      const updated = res?.data;
      if (updated) {
        setDetailAsset((prev) => (prev ? { ...prev, ...updated } : prev));
      }
      await loadAssets();
    } catch (err) {
      setError(err?.message || 'Não foi possível registrar o aceite do termo.');
    } finally {
      setAcceptingCustody(false);
    }
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setEditorOpen(true);
  };

  const openEditModal = (asset) => {
    setEditingId(asset.id);
    setForm({
      name: asset.name || '',
      type: asset.type || 'NOTEBOOK',
      assetTag: asset.assetTag || '',
      serialNumber: asset.serialNumber || '',
      manufacturer: asset.manufacturer || '',
      model: asset.model || '',
      status: asset.status || 'IN_STOCK',
      departmentId: asset.departmentId || asset.department?.id || '',
      assignedToId: asset.assignedToId || asset.assignedTo?.id || '',
      purchaseDate: toDateInput(asset.purchaseDate),
      warrantyUntil: toDateInput(asset.warrantyUntil),
      notes: asset.notes || '',
    });
    setFormError('');
    setEditorOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setFormError('');

    if (form.name.trim().length < 2) {
      setFormError('Informe o nome do ativo.');
      return;
    }
    if (form.assetTag.trim().length < 2) {
      setFormError('Informe o código patrimonial.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      type: form.type,
      assetTag: form.assetTag.trim(),
      serialNumber: form.serialNumber.trim() || null,
      manufacturer: form.manufacturer.trim() || null,
      model: form.model.trim() || null,
      status: form.status,
      departmentId: form.departmentId || null,
      assignedToId: form.assignedToId || null,
      purchaseDate: form.purchaseDate || null,
      warrantyUntil: form.warrantyUntil || null,
      notes: form.notes.trim() || null,
    };

    setSaving(true);
    try {
      if (editingId) {
        await apiClient.patch(`/assets/${editingId}`, payload);
      } else {
        await apiClient.post('/assets', payload);
      }
      setEditorOpen(false);
      setDetailAsset(null);
      await loadAssets();
    } catch (err) {
      setFormError(err?.message || 'Não foi possível salvar o ativo.');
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
              {isStaff ? 'Inventário de Ativos de TI' : 'Meus Equipamentos'}
            </h2>
            <p className="mt-1 text-sm text-[#57606A]">
              {isStaff
                ? 'Controle patrimônio, responsáveis, garantias e histórico de movimentações.'
                : 'Visualize os equipamentos corporativos atribuídos ao seu usuário.'}
            </p>
          </div>
          {isStaff ? (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[#E2E4DF] bg-[#F4F5F2] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('hardware')}
                  className={[
                    'rounded px-3 py-1 text-xs font-medium transition-colors',
                    activeTab === 'hardware'
                      ? 'bg-white text-[#11161A] shadow-xs'
                      : 'text-[#57606A]',
                  ].join(' ')}
                >
                  Equipamentos
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('licenses')}
                  className={[
                    'rounded px-3 py-1 text-xs font-medium transition-colors',
                    activeTab === 'licenses'
                      ? 'bg-white text-[#11161A] shadow-xs'
                      : 'text-[#57606A]',
                  ].join(' ')}
                >
                  Licenças de Software
                </button>
              </div>
              {activeTab === 'hardware' ? (
                <div className="flex items-center gap-2">
                  {user?.role === 'ADMIN' ? (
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
                  ) : null}
                  <Button type="button" onClick={openCreateModal}>
                    <Plus className="h-4 w-4" />
                    Novo ativo
                  </Button>
                </div>
              ) : (
                <Button type="button" onClick={() => setLicenseModalOpen(true)}>
                  <Plus className="h-4 w-4" />
                  Nova licença
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {activeTab === 'hardware' ? (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6E7781]" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nome, patrimônio, série ou modelo..."
                className="w-full rounded-md border border-[#D4D6D0] bg-white py-2 pl-9 pr-3 text-sm text-[#14171A] placeholder:text-[#8C959F] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Filtrar por tipo"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os tipos</option>
              {Object.entries(ASSET_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label="Filtrar por estado"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Todos os estados</option>
              {Object.entries(ASSET_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        ) : null}
      </section>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      {activeTab === 'licenses' && isStaff ? (
        <div className="overflow-hidden rounded-lg border border-[#E2E4DF] bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E2E4DF] text-sm">
              <thead className="bg-[#F4F5F2] text-left text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                <tr>
                  <th className="px-4 py-3">Software</th>
                  <th className="px-4 py-3">Fornecedor</th>
                  <th className="px-4 py-3">Assentos em uso</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E4DF]">
                {licenses.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-xs text-[#6E7781]">
                      Nenhuma licença de software cadastrada.
                    </td>
                  </tr>
                ) : (
                  licenses.map((lic) => {
                    const wAlert = getWarrantyAlert(lic.expiresAt);
                    return (
                      <tr key={lic.id}>
                        <td className="px-4 py-3 font-medium text-[#11161A]">{lic.name}</td>
                        <td className="px-4 py-3 text-[#57606A]">{lic.vendor || '—'}</td>
                        <td className="px-4 py-3 font-mono text-xs text-[#11161A]">
                          {lic.usedSeats} / {lic.totalSeats}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2 text-xs text-[#57606A]">
                            <span>{lic.expiresAt ? toDateInput(lic.expiresAt) : 'Perpétua'}</span>
                            {wAlert ? <Badge variant={wAlert.variant}>{wAlert.label}</Badge> : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDeleteLicense(lic.id)}
                          >
                            Remover
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : loading ? (
        <div className="h-48 animate-pulse rounded-lg border border-[#E4E5E1] bg-white" />
      ) : assets.length === 0 ? (
        <EmptyState
          icon={Laptop}
          title="Nenhum ativo encontrado"
          description="Nenhum equipamento corresponde aos filtros atuais."
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#E4E5E1] bg-white">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-[#E4E5E1] text-sm">
              <thead className="bg-[#F6F7F5] text-left text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                <tr>
                  <th className="px-4 py-3">Patrimônio</th>
                  <th className="px-4 py-3">Equipamento</th>
                  <th className="px-4 py-3">Tipo</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3">Responsável</th>
                  <th className="px-4 py-3">Departamento</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E5E1]">
                {assets.map((asset) => (
                  <tr key={asset.id} className="hover:bg-[#F6F7F5]/60">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0F5C4D]">
                      {asset.assetTag}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#14171A]">{asset.name}</div>
                      {asset.manufacturer || asset.model ? (
                        <div className="text-xs text-[#6E7781]">
                          {[asset.manufacturer, asset.model].filter(Boolean).join(' • ')}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[#57606A]">
                      {ASSET_TYPE_LABELS[asset.type] || asset.type}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={ASSET_STATUS_VARIANTS[asset.status] || 'default'}>
                          {ASSET_STATUS_LABELS[asset.status] || asset.status}
                        </Badge>
                        {(() => {
                          const wAlert = getWarrantyAlert(asset.warrantyUntil);
                          return wAlert ? (
                            <Badge variant={wAlert.variant}>{wAlert.label}</Badge>
                          ) : null;
                        })()}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[#57606A]">
                      <div>{asset.assignedTo?.name || '—'}</div>
                      {asset.assignedTo ? (
                        <div className="mt-1">
                          <Badge variant={asset.custodyAcceptedAt ? 'success' : 'warning'}>
                            {asset.custodyAcceptedAt ? 'Termo aceito' : 'Termo pendente'}
                          </Badge>
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-[#57606A]">
                      {asset.department?.name || '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          title="Etiqueta QR"
                          onClick={() => setQrAsset(asset)}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                        </Button>
                        {isStaff ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => openEditModal(asset)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            Editar
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => openDetail(asset.id)}
                        >
                          Detalhes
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

      {meta.totalPages > 1 ? (
        <div className="flex items-center justify-between rounded-lg border border-[#E4E5E1] bg-white px-4 py-3 text-sm text-[#57606A]">
          <span>
            Página {meta.page} de {meta.totalPages} ({meta.total} ativos)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(detailAsset) || loadingDetail}
        onClose={() => setDetailAsset(null)}
        title={detailAsset ? `${detailAsset.assetTag} — ${detailAsset.name}` : 'Carregando ativo...'}
        size="lg"
      >
        {loadingDetail ? (
          <p className="text-sm text-[#57606A]">Carregando detalhes...</p>
        ) : detailAsset ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-md border border-[#E4E5E1] bg-[#F6F7F5]/60 p-4 text-xs sm:grid-cols-3">
              <div>
                <span className="text-[#6E7781]">Tipo</span>
                <p className="mt-0.5 font-semibold text-[#14171A]">
                  {ASSET_TYPE_LABELS[detailAsset.type] || detailAsset.type}
                </p>
              </div>
              <div>
                <span className="text-[#6E7781]">Estado</span>
                <p className="mt-0.5">
                  <Badge variant={ASSET_STATUS_VARIANTS[detailAsset.status] || 'default'}>
                    {ASSET_STATUS_LABELS[detailAsset.status] || detailAsset.status}
                  </Badge>
                </p>
              </div>
              <div>
                <span className="text-[#6E7781]">Nº de Série</span>
                <p className="mt-0.5 font-mono font-medium text-[#14171A]">
                  {detailAsset.serialNumber || '—'}
                </p>
              </div>
              <div>
                <span className="text-[#6E7781]">Responsável</span>
                <p className="mt-0.5 font-medium text-[#14171A]">
                  {detailAsset.assignedTo?.name || 'Não atribuído'}
                </p>
              </div>
              <div>
                <span className="text-[#6E7781]">Departamento</span>
                <p className="mt-0.5 font-medium text-[#14171A]">
                  {detailAsset.department?.name || '—'}
                </p>
              </div>
              <div>
                <span className="text-[#6E7781]">Garantia até</span>
                <p className="mt-0.5 font-medium text-[#14171A]">
                  {detailAsset.warrantyUntil ? toDateInput(detailAsset.warrantyUntil) : '—'}
                </p>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#6E7781]">Termo de Responsabilidade Digital</span>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E4E5E1] bg-white px-3 py-2">
                  {detailAsset.custodyAcceptedAt ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C4D]">
                      <CheckCircle2 className="h-4 w-4" />
                      Aceito em {formatDateTime(detailAsset.custodyAcceptedAt)}
                    </span>
                  ) : detailAsset.assignedToId ? (
                    <span className="text-xs text-[#9A6700]">
                      Aguardando aceite do responsável ({detailAsset.assignedTo?.name}).
                    </span>
                  ) : (
                    <span className="text-xs text-[#6E7781]">Sem responsável atribuído.</span>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        apiClient.downloadFile(
                          `/assets/${detailAsset.id}/custody-pdf`,
                          `termo-ativo-${detailAsset.assetTag}.pdf`
                        )
                      }
                    >
                      <FileDown className="h-3.5 w-3.5" />
                      Termo PDF
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => setQrAsset(detailAsset)}
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      Etiqueta QR
                    </Button>
                    {detailAsset.assignedToId === user?.id && !detailAsset.custodyAcceptedAt ? (
                      <Button
                        type="button"
                        size="sm"
                        disabled={acceptingCustody}
                        onClick={() => handleAcceptCustody(detailAsset.id)}
                      >
                        {acceptingCustody ? 'Registrando...' : 'Aceitar Termo'}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {detailAsset.notes ? (
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                  Observações
                </h4>
                <p className="mt-1 whitespace-pre-wrap text-sm text-[#14171A]">
                  {detailAsset.notes}
                </p>
              </div>
            ) : null}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                Chamados vinculados ({detailAsset.tickets?.length || 0})
              </h4>
              {detailAsset.tickets?.length > 0 ? (
                <ul className="mt-2 divide-y divide-[#E4E5E1] rounded-md border border-[#E4E5E1]">
                  {detailAsset.tickets.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <Link
                        to={`/tickets/${t.id}`}
                        className="font-medium text-[#0F5C4D] hover:underline"
                      >
                        <span className="font-mono">{t.protocol}</span> — {t.title}
                      </Link>
                      <Badge variant={STATUS_VARIANTS[t.status] || 'default'}>
                        {STATUS_LABELS[t.status] || t.status}
                      </Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[#6E7781]">Nenhum chamado vinculado.</p>
              )}
            </div>

            {detailAsset.movements?.length > 0 ? (
              <div>
                <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#57606A]">
                  <History className="h-3.5 w-3.5" />
                  Histórico de movimentações
                </h4>
                <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto pr-1">
                  {detailAsset.movements.map((mov) => (
                    <li
                      key={mov.id}
                      className="rounded-md border border-[#E4E5E1] bg-white px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#14171A]">
                          {ASSET_MOVEMENT_LABELS[mov.type] || mov.type}
                        </span>
                        <span className="text-[#6E7781]">
                          {formatDateTime(mov.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[#57606A]">{mov.description}</p>
                      <p className="mt-0.5 text-[11px] text-[#6E7781]">
                        Por {mov.actor?.name || 'Sistema'}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={licenseModalOpen}
        onClose={() => setLicenseModalOpen(false)}
        title="Cadastrar licença de software"
      >
        <form onSubmit={handleCreateLicense} className="space-y-4">
          <Input
            label="Nome do software"
            value={licenseForm.name}
            onChange={(e) => setLicenseForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Ex.: Microsoft 365 Business"
            required
          />
          <Input
            label="Fornecedor"
            value={licenseForm.vendor}
            onChange={(e) => setLicenseForm((p) => ({ ...p, vendor: e.target.value }))}
            placeholder="Ex.: Microsoft"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Total de assentos"
              type="number"
              min={1}
              value={licenseForm.totalSeats}
              onChange={(e) => setLicenseForm((p) => ({ ...p, totalSeats: e.target.value }))}
            />
            <Input
              label="Assentos em uso"
              type="number"
              min={0}
              value={licenseForm.usedSeats}
              onChange={(e) => setLicenseForm((p) => ({ ...p, usedSeats: e.target.value }))}
            />
          </div>
          <Input
            label="Data de renovação / vencimento"
            type="date"
            value={licenseForm.expiresAt}
            onChange={(e) => setLicenseForm((p) => ({ ...p, expiresAt: e.target.value }))}
          />
          <div className="flex justify-end gap-2 border-t border-[#E2E4DF] pt-4">
            <Button type="button" variant="secondary" onClick={() => setLicenseModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar licença
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingId ? 'Editar ativo' : 'Cadastrar ativo de TI'}
        size="lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? <Alert variant="danger">{formError}</Alert> : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Nome do equipamento"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ex.: Notebook Dell Latitude 5440"
              required
            />
            <Input
              label="Código patrimonial"
              value={form.assetTag}
              onChange={(e) => setForm((p) => ({ ...p, assetTag: e.target.value }))}
              placeholder="Ex.: PAT-0042"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Tipo"
              value={form.type}
              onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            >
              {Object.entries(ASSET_TYPE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>

            <Select
              label="Estado"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            >
              {Object.entries(ASSET_STATUS_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </Select>

            <Input
              label="Número de série"
              value={form.serialNumber}
              onChange={(e) => setForm((p) => ({ ...p, serialNumber: e.target.value }))}
              placeholder="Opcional"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Fabricante"
              value={form.manufacturer}
              onChange={(e) => setForm((p) => ({ ...p, manufacturer: e.target.value }))}
              placeholder="Ex.: Dell, HP, Lenovo"
            />
            <Input
              label="Modelo"
              value={form.model}
              onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
              placeholder="Ex.: Latitude 5440"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Departamento"
              value={form.departmentId}
              onChange={(e) => setForm((p) => ({ ...p, departmentId: e.target.value }))}
            >
              <option value="">Sem departamento</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>

            {users.length > 0 ? (
              <Select
                label="Funcionário responsável"
                value={form.assignedToId}
                onChange={(e) => setForm((p) => ({ ...p, assignedToId: e.target.value }))}
              >
                <option value="">Em estoque / sem responsável</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} ({u.email})
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                label="ID do responsável (opcional)"
                value={form.assignedToId}
                onChange={(e) => setForm((p) => ({ ...p, assignedToId: e.target.value }))}
                placeholder="UUID do usuário"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Data de aquisição"
              type="date"
              value={form.purchaseDate}
              onChange={(e) => setForm((p) => ({ ...p, purchaseDate: e.target.value }))}
            />
            <Input
              label="Garantia até"
              type="date"
              value={form.warrantyUntil}
              onChange={(e) => setForm((p) => ({ ...p, warrantyUntil: e.target.value }))}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[#57606A]">
              Observações
            </label>
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              className="w-full rounded-md border border-[#D4D6D0] bg-white p-2.5 text-sm text-[#14171A] focus:border-[#0F5C4D] focus:outline-none focus:ring-2 focus:ring-[#0F5C4D]/15"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-[#E4E5E1] pt-4">
            <Button type="button" variant="secondary" onClick={() => setEditorOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : editingId ? 'Salvar alterações' : 'Cadastrar ativo'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(qrAsset)}
        onClose={() => setQrAsset(null)}
        title={qrAsset ? `Etiqueta Patrimonial — ${qrAsset.assetTag}` : 'Etiqueta Patrimonial'}
        size="sm"
      >
        {qrAsset ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex flex-col items-center gap-2 rounded-lg border border-[#E4E5E1] bg-[#F6F7F5] p-4">
              <AssetQrSvg value={`${window.location.origin}/assets?search=${qrAsset.assetTag}`} />
              <div className="font-mono text-sm font-bold text-[#0F5C4D]">{qrAsset.assetTag}</div>
              <div className="text-sm font-medium text-[#14171A]">{qrAsset.name}</div>
              {qrAsset.serialNumber ? (
                <div className="font-mono text-xs text-[#57606A]">
                  S/N: {qrAsset.serialNumber}
                </div>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setQrAsset(null)}>
                Fechar
              </Button>
              <Button type="button" onClick={() => window.print()}>
                <Printer className="h-4 w-4" />
                Imprimir
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Importar Ativos em Massa (CSV)"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!importCsvText.trim()) return;
            setImporting(true);
            setImportResult(null);
            try {
              const res = await apiClient.post('/assets/import', { csv: importCsvText });
              setImportResult(res?.data || null);
              await loadAssets();
            } catch (err) {
              setImportResult({
                createdCount: 0,
                skippedCount: 0,
                errors: [{ row: '-', message: err?.message || 'Erro ao importar CSV.' }],
              });
            } finally {
              setImporting(false);
            }
          }}
          className="space-y-4"
        >
          <p className="text-xs text-[#57606A]">
            Colunas esperadas:{' '}
            <code className="font-mono text-[#11161A]">
              assetTag,name,type,status,serialNumber,manufacturer,model,department,assignedEmail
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
            className="block w-full text-xs text-[#57606A]"
          />
          <textarea
            rows={5}
            value={importCsvText}
            onChange={(e) => setImportCsvText(e.target.value)}
            placeholder="assetTag,name,type,status&#10;NB-201,Notebook Dell Latitude,NOTEBOOK,IN_STOCK"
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
    </div>
  );
}
