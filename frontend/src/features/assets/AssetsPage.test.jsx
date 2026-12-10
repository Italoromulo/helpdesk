import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AssetsPage from './AssetsPage.jsx';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

describe('AssetsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists assigned assets for EMPLOYEE without create button and opens detail modal', async () => {
    useAuth.mockReturnValue({
      user: { id: 'emp-1', name: 'Carlos', role: 'EMPLOYEE' },
    });

    apiClient.get.mockImplementation((url) => {
      if (url.startsWith('/assets?')) {
        return Promise.resolve({
          data: [
            {
              id: 'asset-1',
              assetTag: 'PAT-0001',
              name: 'Notebook Dell Latitude 5440',
              type: 'NOTEBOOK',
              status: 'IN_USE',
              manufacturer: 'Dell',
              model: 'Latitude 5440',
              assignedTo: { id: 'emp-1', name: 'Carlos' },
              department: { id: 'dept-1', name: 'Operações' },
            },
          ],
          meta: { page: 1, totalPages: 1, total: 1 },
        });
      }
      if (url === '/assets/asset-1') {
        return Promise.resolve({
          data: {
            id: 'asset-1',
            assetTag: 'PAT-0001',
            name: 'Notebook Dell Latitude 5440',
            type: 'NOTEBOOK',
            status: 'IN_USE',
            serialNumber: 'SN-123',
            assignedTo: { id: 'emp-1', name: 'Carlos' },
            department: { id: 'dept-1', name: 'Operações' },
            tickets: [],
            movements: [
              {
                id: 'mov-1',
                type: 'CREATED',
                description: 'Ativo cadastrado',
                createdAt: '2026-12-10T10:00:00Z',
                actor: { name: 'Admin' },
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <AssetsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('PAT-0001')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Novo ativo/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Detalhes/i }));
    expect(await screen.findByText('SN-123')).toBeInTheDocument();
  });

  it('allows ADMIN to create a new asset', async () => {
    useAuth.mockReturnValue({
      user: { id: 'admin-1', name: 'Ana', role: 'ADMIN' },
    });

    apiClient.get.mockImplementation((url) => {
      if (url === '/departments') return Promise.resolve({ data: [] });
      if (url.startsWith('/users')) return Promise.resolve({ data: [] });
      return Promise.resolve({ data: [], meta: { page: 1, totalPages: 1, total: 0 } });
    });
    apiClient.post.mockResolvedValue({ data: { id: 'asset-new' } });

    render(
      <MemoryRouter>
        <AssetsPage />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: /Novo ativo/i }));
    fireEvent.change(screen.getByPlaceholderText(/Notebook Dell Latitude/i), {
      target: { value: 'Monitor Dell 27' },
    });
    fireEvent.change(screen.getByPlaceholderText(/PAT-0042/i), {
      target: { value: 'PAT-0099' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar ativo/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/assets',
        expect.objectContaining({
          name: 'Monitor Dell 27',
          assetTag: 'PAT-0099',
        })
      );
    });
  });
});
