import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { TicketRelationsPanel } from './TicketRelationsPanel.jsx';
import { apiClient } from '../../../api/client.js';

vi.mock('../../../api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('TicketRelationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders related and duplicate tickets and allows TECHNICIAN to link a new relation', async () => {
    const onUpdated = vi.fn();
    const ticket = {
      id: 't-1',
      outgoingRelations: [
        {
          id: 'rel-1',
          type: 'DUPLICATE_OF',
          targetTicket: {
            id: 't-main',
            protocol: 'SD-2026-00001',
            title: 'Queda geral VPN',
            status: 'IN_PROGRESS',
          },
        },
      ],
      incomingRelations: [],
    };

    apiClient.get.mockResolvedValue({
      data: [
        {
          id: 't-2',
          protocol: 'SD-2026-00002',
          title: 'Erro DNS matriz',
          status: 'OPEN',
        },
      ],
    });
    apiClient.post.mockResolvedValue({ data: { id: 'rel-2' } });

    render(
      <MemoryRouter>
        <TicketRelationsPanel
          ticket={ticket}
          user={{ id: 'tech-1', role: 'TECHNICIAN' }}
          onUpdated={onUpdated}
        />
      </MemoryRouter>
    );

    expect(screen.getByText(/SD-2026-00001/)).toBeInTheDocument();
    expect(screen.getByText('Duplicado de')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Vincular/i }));
    expect(await screen.findByText(/Erro DNS matriz/)).toBeInTheDocument();

    const modalLinkButtons = screen.getAllByRole('button', { name: 'Vincular' });
    fireEvent.click(modalLinkButtons[modalLinkButtons.length - 1]);

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/tickets/t-1/relations', {
        targetTicketId: 't-2',
        type: 'RELATED',
      });
      expect(onUpdated).toHaveBeenCalled();
    });
  });
});
