import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import DashboardPage from './DashboardPage.jsx';

const mockGet = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
  },
}));

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    ResponsiveContainer: ({ children }) => (
      <div data-testid="recharts-responsive-container">
        {React.isValidElement(children)
          ? React.cloneElement(children, { width: 500, height: 260 })
          : children}
      </div>
    ),
  };
});

const sampleSummary = {
  total: 42,
  open: 10,
  inProgress: 8,
  resolved: 20,
  avgResolutionHours: 14.5,
  byPriority: [
    { priority: 'LOW', count: 5 },
    { priority: 'MEDIUM', count: 15 },
    { priority: 'HIGH', count: 14 },
    { priority: 'CRITICAL', count: 8 },
  ],
  byCategory: [
    { categoryId: 'cat-1', categoryName: 'Rede e VPN', count: 18 },
    { categoryId: 'cat-2', categoryName: 'Hardware', count: 12 },
  ],
  technicianPerformance: [
    {
      technicianId: 'tech-1',
      name: 'Carlos Técnico',
      email: 'carlos@empresa.com',
      assignedCount: 16,
      resolvedCount: 12,
      avgResolutionHours: 9.25,
    },
    {
      technicianId: 'tech-2',
      name: 'Mariana Lima',
      email: 'mariana@empresa.com',
      assignedCount: 8,
      resolvedCount: 5,
      avgResolutionHours: 11.5,
    },
  ],
};

describe('DashboardPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders KPI cards and charts from GET /api/dashboard/summary', async () => {
    mockGet.mockResolvedValueOnce(sampleSummary);

    render(<DashboardPage />);

    const kpiRegion = await screen.findByRole('region', { name: /indicadores principais/i });
    const kpis = within(kpiRegion);

    expect(kpis.getByText('Total de Chamados')).toBeInTheDocument();
    expect(kpis.getByText('42')).toBeInTheDocument();

    expect(kpis.getByText('Abertos')).toBeInTheDocument();
    expect(kpis.getByText('10')).toBeInTheDocument();

    expect(kpis.getByText('Em Atendimento')).toBeInTheDocument();
    expect(kpis.getByText('8')).toBeInTheDocument();

    expect(kpis.getByText('Resolvidos')).toBeInTheDocument();
    expect(kpis.getByText('20')).toBeInTheDocument();

    expect(kpis.getByText(/Tempo Médio de Resolução/i)).toBeInTheDocument();
    expect(kpis.getByText(/14[.,]5\s*h/i)).toBeInTheDocument();

    expect(screen.getByText('Distribuição por Prioridade')).toBeInTheDocument();
    expect(screen.getByText('Distribuição por Categoria')).toBeInTheDocument();
    expect(mockGet).toHaveBeenCalledWith('/dashboard/summary');
  });

  it('renders technician performance table rows with assignedCount, resolvedCount, and avgResolutionHours', async () => {
    mockGet.mockResolvedValueOnce(sampleSummary);

    render(<DashboardPage />);

    expect(await screen.findByText('Desempenho dos Técnicos')).toBeInTheDocument();
    const table = screen.getByRole('table');
    const carlosRow = within(table).getByText('Carlos Técnico').closest('tr');
    expect(carlosRow).not.toBeNull();
    expect(within(carlosRow).getByText('16')).toBeInTheDocument();
    expect(within(carlosRow).getByText('12')).toBeInTheDocument();
    expect(within(carlosRow).getByText(/9[.,]25\s*h/i)).toBeInTheDocument();

    const marianaRow = within(table).getByText('Mariana Lima').closest('tr');
    expect(marianaRow).not.toBeNull();
    expect(within(marianaRow).getByText('8')).toBeInTheDocument();
    expect(within(marianaRow).getByText('5')).toBeInTheDocument();
    expect(within(marianaRow).getByText(/11[.,]5\s*h/i)).toBeInTheDocument();
  });

  it('shows error alert if API call fails', async () => {
    mockGet.mockRejectedValueOnce(new Error('Falha ao carregar indicadores.'));

    render(<DashboardPage />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Falha ao carregar indicadores.');
  });
});
