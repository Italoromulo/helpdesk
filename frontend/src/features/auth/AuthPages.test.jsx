import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import RegisterPage from './RegisterPage.jsx';
import ForgotPasswordPage from './ForgotPasswordPage.jsx';
import ResetPasswordPage from './ResetPasswordPage.jsx';

const mockGet = vi.fn();
const mockPost = vi.fn();

vi.mock('../../api/client.js', () => ({
  apiClient: {
    get: (...args) => mockGet(...args),
    post: (...args) => mockPost(...args),
  },
}));

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    isAuthenticated: false,
  }),
}));

describe('Auth Pages (Register, ForgotPassword, ResetPassword)', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockPost.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('RegisterPage loads departments, validates fields, and posts /auth/register', async () => {
    mockGet.mockResolvedValueOnce({
      data: [{ id: '11111111-1111-1111-1111-111111111111', name: 'TI' }],
    });
    mockPost.mockResolvedValueOnce({ user: { id: 'u1', email: 'maria@empresa.com' } });

    render(
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<div>Tela de Login</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('option', { name: 'TI' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/nome completo/i), {
      target: { value: 'Maria Oliveira' },
    });
    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'maria@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/departamento/i), {
      target: { value: '11111111-1111-1111-1111-111111111111' },
    });
    fireEvent.change(screen.getByLabelText(/^senha$/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar senha/i), {
      target: { value: 'Diferente123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    expect(await screen.findByText(/as senhas não conferem/i)).toBeInTheDocument();
    expect(mockPost).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/confirmar senha/i), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/auth/register', {
        name: 'Maria Oliveira',
        email: 'maria@empresa.com',
        password: 'SenhaForte123',
        departmentId: '11111111-1111-1111-1111-111111111111',
      });
    });

    expect(await screen.findByText('Tela de Login')).toBeInTheDocument();
  });

  it('ForgotPasswordPage submits email and displays confirmation alert', async () => {
    mockPost.mockResolvedValueOnce({ message: 'Sent' });

    render(
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/login" element={<div>Tela de Login</div>} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'ana@empresa.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar link/i }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/auth/forgot-password', {
        email: 'ana@empresa.com',
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(/solicitação enviada/i);
  });

  it('ResetPasswordPage shows error when token is missing and submits when token is present', async () => {
    render(
      <MemoryRouter initialEntries={['/reset-password']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/link inválido/i);
    cleanup();

    mockPost.mockResolvedValueOnce({ message: 'Reset ok' });

    render(
      <MemoryRouter initialEntries={['/reset-password?token=tok-xyz']}>
        <Routes>
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText(/^nova senha$/i), {
      target: { value: 'NovaSenha123' },
    });
    fireEvent.change(screen.getByLabelText(/confirmar nova senha/i), {
      target: { value: 'NovaSenha123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Redefinir senha' }));

    await waitFor(() => {
      expect(mockPost).toHaveBeenCalledWith('/auth/reset-password', {
        token: 'tok-xyz',
        password: 'NovaSenha123',
      });
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(/senha redefinida/i);
  });
});
