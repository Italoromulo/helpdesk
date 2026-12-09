import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import UsersPage from './UsersPage.jsx';
import CategoriesDepartmentsPage from './CategoriesDepartmentsPage.jsx';
import AuditLogsPage from './AuditLogsPage.jsx';

const mockGet = vi.fn();
const mockPost = vi.fn();
const mockPatch = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
    patch: (...args) => mockPatch(...args),
  },
}));

describe('Admin Management Pages', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
    mockPatch.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('UsersPage lists users and shows technician warning note when deactivating a TECHNICIAN', async () => {
    mockGet.mockImplementation((path) => {
      if (path.startsWith('/departments')) {
        return Promise.resolve({
          data: [{ id: 'dept-1', name: 'TI', active: true }],
        });
      }
      if (path.startsWith('/users')) {
        return Promise.resolve({
          data: [
            {
              id: 'tech-1',
              name: 'Carlos Técnico',
              email: 'carlos@empresa.com',
              role: 'TECHNICIAN',
              departmentId: 'dept-1',
              department: { id: 'dept-1', name: 'TI' },
              active: true,
            },
          ],
          meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
        });
      }
      return Promise.resolve({ data: [] });
    });
    mockPatch.mockResolvedValueOnce({ user: { id: 'tech-1', active: false } });

    render(<UsersPage />);

    expect(await screen.findByText('Carlos Técnico')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /desativar/i }));

    expect(await screen.findByText(/impacto em chamados atribuídos/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirmar desativação/i }));

    await waitFor(() => {
      expect(mockPatch).toHaveBeenCalledWith('/users/tech-1/status', { active: false });
    });
  });

  it('CategoriesDepartmentsPage switches tabs and toggles active status', async () => {
    mockGet.mockImplementation((path) => {
      if (path.startsWith('/categories')) {
        return Promise.resolve({
          data: [{ id: 'cat-1', name: 'Hardware', description: 'Equipamentos', active: true }],
        });
      }
      if (path.startsWith('/departments')) {
        return Promise.resolve({
          data: [{ id: 'dept-1', name: 'Financeiro', description: null, active: true }],
        });
      }
      return Promise.resolve({ data: [] });
    });
    mockPatch.mockResolvedValueOnce({ department: { id: 'dept-1', active: false } });

    render(<CategoriesDepartmentsPage />);

    expect(await screen.findByText('Hardware')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /departamentos/i }));

    expect(await screen.findByText('Financeiro')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /desativar/i }));

    await waitFor(() => {
      expect(mockPatch).toHaveBeenCalledWith('/departments/dept-1', { active: false });
    });
  });

  it('AuditLogsPage renders logs and applies action filter', async () => {
    mockGet.mockResolvedValue({
      data: [
        {
          id: 'log-1',
          action: 'USER_CREATED',
          entityType: 'User',
          entityId: '12345678-1234-1234-1234-123456789012',
          actor: { id: 'admin-1', name: 'Admin', email: 'admin@empresa.com', role: 'ADMIN' },
          ipAddress: '127.0.0.1',
          details: { role: 'TECHNICIAN' },
          createdAt: '2026-12-09T12:00:00.000Z',
        },
      ],
      meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
    });

    render(<AuditLogsPage />);

    expect(await screen.findByText('Admin')).toBeInTheDocument();
    expect(screen.getAllByText('Usuário criado').length).toBeGreaterThanOrEqual(1);

    fireEvent.change(screen.getByLabelText(/filtrar por ação/i), {
      target: { value: 'AUTH_LOGIN_SUCCESS' },
    });

    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith(expect.stringContaining('action=AUTH_LOGIN_SUCCESS'));
    });
  });
});
