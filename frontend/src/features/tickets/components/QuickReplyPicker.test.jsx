import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { QuickReplyPicker } from './QuickReplyPicker.jsx';

const mockGet = vi.fn();

vi.mock('../../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
  },
}));

describe('QuickReplyPicker', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockResolvedValue({
      data: [
        {
          id: 'qr-1',
          title: 'Solicitação de captura de tela',
          content: 'Por favor, envie um print do erro.',
          isInternal: false,
          category: { id: 'cat-1', name: 'Software' },
        },
        {
          id: 'qr-2',
          title: 'Checklist interno de VPN',
          content: 'Validar logs do servidor RADIUS.',
          isInternal: true,
          category: null,
        },
      ],
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('loads quick replies when opened, filters by search, and invokes onSelect', async () => {
    const onSelect = vi.fn();
    render(<QuickReplyPicker categoryId="cat-1" onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: /respostas rápidas/i }));

    expect(await screen.findByText('Solicitação de captura de tela')).toBeInTheDocument();
    expect(screen.getByText('Checklist interno de VPN')).toBeInTheDocument();
    await waitFor(() => {
      expect(mockGet).toHaveBeenCalledWith('/quick-replies?categoryId=cat-1');
    });

    fireEvent.change(screen.getByLabelText(/pesquisar resposta rápida/i), {
      target: { value: 'VPN' },
    });

    expect(screen.queryByText('Solicitação de captura de tela')).not.toBeInTheDocument();
    expect(screen.getByText('Checklist interno de VPN')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Checklist interno de VPN'));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'qr-2', isInternal: true })
    );
  });
});
