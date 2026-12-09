import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import LoginPage from './LoginPage.jsx';

const mockLogin = vi.fn();
const mockUseAuth = vi.fn();

vi.mock('../../contexts/AuthContext.jsx', () => ({
  useAuth: () => mockUseAuth(),
}));

function renderLoginPage(initialEntries = ['/login']) {
  return render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/tickets" element={<div>Lista de Chamados</div>} />
        <Route path="/admin/dashboard" element={<div>Painel Administrativo</div>} />
        <Route path="/register" element={<div>Cadastro</div>} />
        <Route path="/forgot-password" element={<div>Recuperar Senha</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockUseAuth.mockReturnValue({
      user: null,
      loading: false,
      isAuthenticated: false,
      login: mockLogin,
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders email/password inputs and submit button ("Entrar")', () => {
    renderLoginPage();

    expect(screen.getByLabelText(/e-mail/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/senha/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('shows client-side validation error when submitting empty or invalid fields', async () => {
    renderLoginPage();

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(/informe seu e-mail/i)).toBeInTheDocument();
    expect(screen.getByText(/informe sua senha/i)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'email-invalido' },
    });
    fireEvent.change(screen.getByLabelText(/senha/i), {
      target: { value: '12345678' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText(/informe um e-mail válido/i)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('calls login({ email, password }) and shows API error alert when login rejects', async () => {
    mockLogin.mockRejectedValueOnce(new Error('Credenciais inválidas'));
    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'ana@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/senha/i), {
      target: { value: 'SenhaSegura123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith({
        email: 'ana@empresa.com',
        password: 'SenhaSegura123',
      });
    });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Credenciais inválidas');
  });

  it('redirects to role home after successful login', async () => {
    mockLogin.mockResolvedValueOnce({
      accessToken: 'token-123',
      user: { id: 'u1', name: 'Carlos', role: 'ADMIN' },
    });
    renderLoginPage();

    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'carlos@empresa.com' },
    });
    fireEvent.change(screen.getByLabelText(/senha/i), {
      target: { value: 'SenhaSegura123' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByText('Painel Administrativo')).toBeInTheDocument();
  });
});
