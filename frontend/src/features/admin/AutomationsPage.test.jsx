import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AutomationsPage from './AutomationsPage.jsx';
import { apiClient } from '../../api/client.js';

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('AutomationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists automation rules, creates a new rule, and runs SLA sweep', async () => {
    apiClient.get.mockImplementation((url) => {
      if (url === '/automations') {
        return Promise.resolve({
          data: [
            {
              id: 'rule-1',
              name: 'Alerta críticos',
              trigger: 'TICKET_CREATED',
              conditionPriority: 'CRITICAL',
              actionType: 'NOTIFY_ADMINS',
              active: true,
              _count: { executions: 3 },
            },
          ],
        });
      }
      if (url.startsWith('/automations/executions')) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });

    apiClient.post.mockImplementation((url) => {
      if (url === '/automations/run-sla-check') {
        return Promise.resolve({ checkedCount: 4, executedCount: 1 });
      }
      return Promise.resolve({ data: { id: 'rule-new' } });
    });

    render(
      <MemoryRouter>
        <AutomationsPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Alerta críticos')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Verificar SLA agora/i }));
    expect(
      await screen.findByText(/4 chamado\(s\) analisado\(s\), 1 ação\(ões\) executada\(s\)/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Nova regra/i }));
    fireEvent.change(screen.getByPlaceholderText(/Atribuir chamados de Rede/i), {
      target: { value: 'Auto-atribuir Rede' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Criar regra/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/automations',
        expect.objectContaining({
          name: 'Auto-atribuir Rede',
          trigger: 'TICKET_CREATED',
          actionType: 'ASSIGN_TECHNICIAN',
        })
      );
    });
  });
});
