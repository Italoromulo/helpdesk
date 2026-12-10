import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CommandPalette } from './CommandPalette.jsx';
import { apiClient } from '../../api/client.js';

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
  },
}));

describe('CommandPalette', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('searches tickets, KB articles, and assets when typing', async () => {
    apiClient.get.mockResolvedValue({
      tickets: [{ id: 't-1', protocol: 'SD-2026-00001', title: 'Erro VPN', status: 'OPEN' }],
      articles: [{ id: 'a-1', title: 'Guia VPN' }],
      assets: [{ id: 'as-1', assetTag: 'PAT-0001', name: 'Notebook Dell' }],
    });

    render(
      <MemoryRouter>
        <CommandPalette open onClose={vi.fn()} />
      </MemoryRouter>
    );

    const input = screen.getByPlaceholderText(/Buscar chamados/i);
    fireEvent.change(input, { target: { value: 'VPN' } });

    await waitFor(() => {
      expect(apiClient.get).toHaveBeenCalledWith('/search?q=VPN');
    });

    expect(await screen.findByText('SD-2026-00001')).toBeInTheDocument();
    expect(screen.getByText('Guia VPN')).toBeInTheDocument();
    expect(screen.getByText('PAT-0001')).toBeInTheDocument();
  });
});
