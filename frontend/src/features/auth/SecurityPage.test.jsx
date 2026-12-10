import { describe, expect, it, vi, beforeEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SecurityPage from './SecurityPage.jsx';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';

vi.mock('../../api/client.js', () => ({
  apiClient: {
    post: vi.fn(),
  },
}));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: vi.fn(),
}));

describe('SecurityPage (2FA TOTP)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('starts 2FA setup and verifies 6-digit TOTP code', async () => {
    const refreshSession = vi.fn();
    useAuth.mockReturnValue({
      user: { id: 'u-1', email: 'admin@test.local', totpEnabled: false },
      refreshSession,
    });

    apiClient.post.mockImplementation((url) => {
      if (url === '/auth/2fa/setup') {
        return Promise.resolve({
          secret: 'JBSWY3DPEHPK3PXP',
          otpauthUrl: 'otpauth://totp/SupportDesk:admin@test.local?secret=JBSWY3DPEHPK3PXP',
        });
      }
      return Promise.resolve({ totpEnabled: true });
    });

    render(<SecurityPage />);

    fireEvent.click(screen.getByRole('button', { name: /Configurar 2FA/i }));
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('000000'), {
      target: { value: '123456' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Ativar 2FA/i }));

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith('/auth/2fa/verify', { code: '123456' });
      expect(refreshSession).toHaveBeenCalled();
    });
  });
});
