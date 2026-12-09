import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TicketListPage from './TicketListPage.jsx';

const mockGet = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
  },
}));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => mockUseAuth(),
}));

const sampleTicketsResponse = {
  data: [
    {
      id: 'ticket-1',
      protocol: 'SUP-2026-0001',
      title: 'Sem acesso à VPN corporativa',
      status: 'OPEN',
      priority: 'HIGH',
      category: { id: 'cat-1', name: 'Rede e VPN' },
      requester: { id: 'emp-1', name: 'Ana Silva' },
      technician: null,
      createdAt: '2026-12-09T10:00:00.000Z',
      updatedAt: '2026-12-09T10:30:00.000Z',
    },
    {
      id: 'ticket-2',
      protocol: 'SUP-2026-0002',
      title: 'Monitor piscando na mesa 12',
      status: 'IN_PROGRESS',
      priority: 'MEDIUM',
      category: { id: 'cat-2', name: 'Hardware' },
      requester: { id: 'emp-2', name: 'Bruno Costa' },
      technician: { id: 'tech-1', name: 'Carlos Técnico' },
      createdAt: '2026-12-08T09:00:00.000Z',
      updatedAt: '2026-12-09T11:00:00.000Z',
    },
  ],
  meta: {
    page: 1,
    limit: 15,
    total: 20,
    totalPages: 2,
  },
};

const sampleCategories = {
  data: [
    { id: 'cat-1', name: 'Rede e VPN', active: true },
    { id: 'cat-2', name: 'Hardware', active: true },
  ],
};

const sampleTechnicians = {
  data: [
    { id: 'tech-1', name: 'Carlos Técnico', email: 'carlos@empresa.com' },
  ],
};

function setupApiMock() {
  mockGet.mockImplementation((path) => {
    if (path.startsWith('/tickets')) {
      return Promise.resolve(sampleTicketsResponse);
    }
    if (path.startsWith('/categories')) {
      return Promise.resolve(sampleCategories);
    }
    if (path.startsWith('/users/technicians')) {
      return Promise.resolve(sampleTechnicians);
    }
    return Promise.resolve({ data: [] });
  });
}

function renderTicketList() {
  return render(
    <MemoryRouter>
      <TicketListPage />
    </MemoryRouter>
  );
}

describe('TicketListPage', () => {
  beforeEach(() => {
    mockGet.mockReset();
    setupApiMock();
    mockUseAuth.mockReturnValue({
      user: { id: 'emp-1', name: 'Ana Silva', role: 'EMPLOYEE' },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  it('renders ticket list with protocol, title, status badge, priority badge, and pagination', async () => {
    renderTicketList();

    expect(await screen.findByText('SUP-2026-0001')).toBeInTheDocument();
    expect(screen.getByText('Sem acesso à VPN corporativa')).toBeInTheDocument();
    expect(screen.getByText('SUP-2026-0002')).toBeInTheDocument();
    expect(screen.getByText('Monitor piscando na mesa 12')).toBeInTheDocument();

    expect(screen.getAllByText('Aberto').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Em Atendimento').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Alta').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Média').length).toBeGreaterThanOrEqual(1);

    expect(screen.getByText(/20 registros/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /próxima/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /\+ novo chamado/i })).toHaveAttribute('href', '/tickets/new');
  });

  it('triggers GET /tickets with updated query params on debounced search and status filter change', async () => {
    renderTicketList();

    await screen.findByText('SUP-2026-0001');

    const statusSelect = screen.getByLabelText(/filtrar por status/i);
    fireEvent.change(statusSelect, { target: { value: 'OPEN' } });

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith(expect.stringContaining('status=OPEN'));
    });

    vi.useFakeTimers();
    const searchInput = screen.getByLabelText(/buscar chamados/i);
    fireEvent.change(searchInput, { target: { value: 'VPN' } });

    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    expect(mockGet).toHaveBeenCalledWith(expect.stringContaining('search=VPN'));
  });

  it('shows role-appropriate filter controls for EMPLOYEE vs TECHNICIAN vs ADMIN', async () => {
    const { rerender } = renderTicketList();
    await screen.findByText('SUP-2026-0001');

    expect(screen.queryByLabelText(/filtrar por técnico/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/apenas não atribuídos/i)).not.toBeInTheDocument();

    mockUseAuth.mockReturnValue({
      user: { id: 'tech-1', name: 'Carlos Técnico', role: 'TECHNICIAN' },
    });
    rerender(
      <MemoryRouter>
        <TicketListPage />
      </MemoryRouter>
    );

    expect(await screen.findByLabelText(/apenas não atribuídos/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/filtrar por técnico/i)).not.toBeInTheDocument();

    mockUseAuth.mockReturnValue({
      user: { id: 'admin-1', name: 'Admin', role: 'ADMIN' },
    });
    rerender(
      <MemoryRouter>
        <TicketListPage />
      </MemoryRouter>
    );

    expect(await screen.findByLabelText(/filtrar por técnico/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/apenas não atribuídos/i)).toBeInTheDocument();
  });
});
