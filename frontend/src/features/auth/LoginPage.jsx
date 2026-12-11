import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { ThemeSwitcher } from '../../components/ui/ThemeSwitcher.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { getAuthErrorMessage, getHomeRouteForUser, isValidEmail } from './authUtils.js';

export function LoginPage() {
  const { login, login2fa, isAuthenticated, user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fromPath = location.state?.from?.pathname;
  const successMessage = location.state?.successMessage;

  if (!loading && isAuthenticated && user) {
    const target = fromPath && fromPath !== '/login' ? fromPath : getHomeRouteForUser(user);
    return <Navigate to={target} replace />;
  }

  function validate() {
    const errors = {};
    if (!email.trim()) {
      errors.email = 'Informe seu e-mail.';
    } else if (!isValidEmail(email)) {
      errors.email = 'Informe um e-mail válido.';
    }
    if (!password) {
      errors.password = 'Informe sua senha.';
    }
    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError('');

    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const data = await login({ email: email.trim(), password });
      if (data?.mfaRequired && data?.mfaToken) {
        setMfaToken(data.mfaToken);
        setMfaCode('');
        return;
      }
      const target =
        fromPath && fromPath !== '/login'
          ? fromPath
          : getHomeRouteForUser(data?.user || user);
      navigate(target, { replace: true });
    } catch (err) {
      setApiError(
        getAuthErrorMessage(err, 'Não foi possível entrar. Verifique suas credenciais.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMfaSubmit(event) {
    event.preventDefault();
    setApiError('');
    setSubmitting(true);
    try {
      const data = await login2fa({ mfaToken, code: mfaCode.trim() });
      const target =
        fromPath && fromPath !== '/login'
          ? fromPath
          : getHomeRouteForUser(data?.user || user);
      navigate(target, { replace: true });
    } catch (err) {
      setApiError(getAuthErrorMessage(err, 'Código 2FA inválido.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={mfaToken ? 'Verificação em duas etapas' : 'Entrar na sua conta'}
      subtitle={
        mfaToken
          ? 'Digite o código de 6 dígitos do seu aplicativo autenticador.'
          : 'Acesse o portal de chamados da sua equipe.'
      }
      footer={
        <span>
          Não tem uma conta?{' '}
          <Link to="/register" className="font-semibold text-[#0F5C4D] hover:text-[#0B463B]">
            Criar conta
          </Link>
        </span>
      }
    >
      <div className="mb-4 flex justify-end">
        <ThemeSwitcher />
      </div>
      {mfaToken ? (
        <form onSubmit={handleMfaSubmit} className="space-y-4">
          {apiError && <Alert variant="error">{apiError}</Alert>}
          <Input
            label="Código 2FA (6 dígitos)"
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value)}
            placeholder="000000"
            maxLength={6}
            required
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="secondary"
              className="flex-1"
              onClick={() => {
                setMfaToken('');
                setApiError('');
              }}
            >
              Voltar
            </Button>
            <Button type="submit" loading={submitting} className="flex-1">
              Verificar
            </Button>
          </div>
        </form>
      ) : (
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {successMessage && !apiError && (
          <Alert variant="success">{successMessage}</Alert>
        )}

        {apiError && <Alert variant="error">{apiError}</Alert>}

        <Input
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          placeholder="voce@empresa.com"
          value={email}
          error={fieldErrors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-[13px] font-medium text-[#14171A]">
              Senha
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#0F5C4D] hover:text-[#0B463B]"
            >
              Esqueci minha senha
            </Link>
          </div>
          <Input
            id="login-password"
            type="password"
            name="password"
            autoComplete="current-password"
            placeholder="••••••••"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
          />
        </div>

        <Button type="submit" loading={submitting} className="w-full">
          Entrar
        </Button>
      </form>
      )}
    </AuthLayout>
  );
}

export default LoginPage;
