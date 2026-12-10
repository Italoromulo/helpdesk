import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import KnowledgeBasePage from './KnowledgeBasePage.jsx';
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

describe('KnowledgeBasePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists articles for EMPLOYEE without showing creation button and opens reader modal', async () => {
    useAuth.mockReturnValue({
      user: { id: 'emp-1', name: 'Carlos', role: 'EMPLOYEE' },
    });

    apiClient.get.mockImplementation((url) => {
      if (url === '/categories') {
        return Promise.resolve({ data: [{ id: 'cat-1', name: 'Rede e Internet', active: true }] });
      }
      if (url.startsWith('/kb/articles?')) {
        return Promise.resolve({
          data: [
            {
              id: 'art-1',
              title: 'Como conectar à VPN',
              summary: 'Guia rápido de VPN.',
              visibility: 'PUBLIC',
              status: 'PUBLISHED',
              tags: ['vpn'],
              viewCount: 12,
              category: { id: 'cat-1', name: 'Rede e Internet' },
            },
          ],
          meta: { page: 1, totalPages: 1, total: 1 },
        });
      }
      if (url === '/kb/articles/art-1') {
        return Promise.resolve({
          data: {
            id: 'art-1',
            title: 'Como conectar à VPN',
            summary: 'Guia rápido de VPN.',
            content: 'Passo 1: Abra o cliente VPN corporativo.',
            visibility: 'PUBLIC',
            status: 'PUBLISHED',
            viewCount: 13,
            updatedAt: '2026-12-10T10:00:00Z',
            author: { name: 'Ana Admin' },
            category: { id: 'cat-1', name: 'Rede e Internet' },
          },
        });
      }
      return Promise.resolve({ data: [] });
    });

    render(
      <MemoryRouter>
        <KnowledgeBasePage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Como conectar à VPN')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Novo artigo/i })).not.toBeInTheDocument();

    const readerBtn = await screen.findByRole('button', { name: /Ler artigo/i });
    fireEvent.click(readerBtn);

    expect(await screen.findByText(/Passo 1: Abra o cliente VPN corporativo/i)).toBeInTheDocument();
  });

  it('allows TECHNICIAN to open create article modal and submit', async () => {
    useAuth.mockReturnValue({
      user: { id: 'tech-1', name: 'Bruno', role: 'TECHNICIAN' },
    });

    apiClient.get.mockImplementation((url) => {
      if (url === '/categories') {
        return Promise.resolve({ data: [{ id: 'cat-1', name: 'E-mail', active: true }] });
      }
      return Promise.resolve({
        data: [],
        meta: { page: 1, totalPages: 1, total: 0 },
      });
    });

    apiClient.post.mockResolvedValue({ data: { id: 'art-new' } });

    render(
      <MemoryRouter>
        <KnowledgeBasePage />
      </MemoryRouter>
    );

    const newBtn = await screen.findByRole('button', { name: /Novo artigo/i });
    fireEvent.click(newBtn);

    fireEvent.change(screen.getByPlaceholderText(/Como configurar o e-mail/i), {
      target: { value: 'Configurar assinatura' },
    });
    fireEvent.change(screen.getByPlaceholderText(/Escreva o passo a passo completo/i), {
      target: {
        value: 'Acesse configurações do Outlook e adicione a assinatura oficial da empresa.',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Criar artigo/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/kb/articles',
        expect.objectContaining({
          title: 'Configurar assinatura',
          visibility: 'PUBLIC',
          status: 'PUBLISHED',
        })
      );
    });
  });
});
