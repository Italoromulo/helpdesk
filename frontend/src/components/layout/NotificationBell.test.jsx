import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotificationBell } from './NotificationBell.jsx';

const mockGet = vi.fn();
const mockPatch = vi.fn();
const mockPost = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
    patch: (...args) => mockPatch(...args),
    post: (...args) => mockPost(...args),
  },
}));

describe('NotificationBell', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPatch.mockReset();
    mockPost.mockReset();

    mockGet.mockImplementation((path) => {
      if (path === '/notifications/unread-count') {
        return Promise.resolve({ unreadCount: 2 });
      }
      if (path.startsWith('/notifications?')) {
        return Promise.resolve({
          data: [
            {
              id: 'n-1',
              ticketId: 't-1',
              title: 'Novo comentário em SD-2026-00001',
              message: 'Técnico respondeu ao chamado.',
              readAt: null,
              createdAt: '2026-12-09T12:00:00.000Z',
            },
          ],
          meta: { unreadCount: 2 },
        });
      }
      return Promise.resolve({});
    });
    mockPatch.mockResolvedValue({ data: { id: 'n-1', readAt: '2026-12-09T12:05:00.000Z' } });
    mockPost.mockResolvedValue({ data: { updatedCount: 2 } });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('displays unread count badge, opens dropdown, and marks all as read', async () => {
    render(
      <MemoryRouter>
        <NotificationBell />
      </MemoryRouter>
    );

    expect(await screen.findByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /notificações/i }));

    expect(await screen.findByText('Novo comentário em SD-2026-00001')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /marcar todas como lidas/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/notifications/read-all');
    });
  });
});
