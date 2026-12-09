import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { TicketRatingPanel } from './TicketRatingPanel.jsx';

const mockPost = vi.fn();

vi.mock('../../../api/client.js', () => ({
  apiClient: {
    post: (...args) => mockPost(...args),
  },
}));

describe('TicketRatingPanel', () => {
  beforeEach(() => {
    mockPost.mockReset();
    mockPost.mockResolvedValue({ data: { id: 'r-1', score: 4, resolutionCycle: 1 } });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('allows requester to submit a 1-5 rating on a RESOLVED ticket', async () => {
    const onRated = vi.fn();
    render(
      <TicketRatingPanel
        ticket={{ id: 't-1', status: 'RESOLVED', resolutionCycle: 1, ratings: [] }}
        isRequester={true}
        onRated={onRated}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: /4 estrelas/i }));
    fireEvent.change(screen.getByPlaceholderText(/comentário opcional/i), {
      target: { value: 'Atendimento rápido!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar avaliação/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/tickets/t-1/rating', {
        score: 4,
        comment: 'Atendimento rápido!',
      });
      expect(onRated).toHaveBeenCalled();
    });
  });

  it('renders submitted rating read-only without form', () => {
    render(
      <TicketRatingPanel
        ticket={{
          id: 't-1',
          status: 'CLOSED',
          resolutionCycle: 1,
          ratings: [
            {
              id: 'r-1',
              score: 5,
              comment: 'Excelente!',
              resolutionCycle: 1,
              createdAt: '2026-12-09T12:00:00.000Z',
            },
          ],
        }}
        isRequester={true}
      />
    );

    expect(screen.getByText('5/5')).toBeInTheDocument();
    expect(screen.getByText('Excelente!')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /enviar avaliação/i })).not.toBeInTheDocument();
  });
});
