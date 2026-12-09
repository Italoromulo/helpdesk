import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { getAuthErrorMessage } from './authUtils.js';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') || '').trim();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function validate() {
    const errors = {};
    if (password.length < 8) {
      errors.password = 'A senha deve ter no mínimo 8 caracteres.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'As senhas não conferem.';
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
      await apiClient.post('/auth/reset-password', { token, password });
      setCompleted(true);
    } catch (err) {
      setApiError(getAuthErrorMessage(err, 'Não foi possível redefinir a senha.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Redefinir senha"
      subtitle="Defina uma nova senha de acesso para sua conta."
      footer={
        <Link to="/login" className="font-semibold text-[#0F5C4D] hover:text-[#0B463B]">
          Voltar para o login
        </Link>
      }
    >
      {!token ? (
        <div className="space-y-4">
          <Alert variant="error" title="Link inválido">
            O token de redefinição está ausente ou inválido. Solicite um novo link para
            continuar.
          </Alert>
          <Link
            to="/forgot-password"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#0F5C4D] px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B463B]"
          >
            Solicitar novo link
          </Link>
        </div>
      ) : completed ? (
        <div className="space-y-4">
          <Alert variant="success" title="Senha redefinida">
            Sua senha foi alterada com sucesso. Você já pode acessar sua conta.
          </Alert>
          <Link
            to="/login"
            className="inline-flex h-9 w-full items-center justify-center rounded-md bg-[#0F5C4D] px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#0B463B]"
          >
            Ir para o login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {apiError && <Alert variant="error">{apiError}</Alert>}

          <Input
            label="Nova senha"
            type="password"
            name="password"
            autoComplete="new-password"
            placeholder="••••••••"
            hint="Mínimo de 8 caracteres"
            value={password}
            error={fieldErrors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) {
                setFieldErrors((prev) => ({ ...prev, password: undefined }));
              }
            }}
          />

          <Input
            label="Confirmar nova senha"
            type="password"
            name="confirmPassword"
            autoComplete="new-password"
            placeholder="••••••••"
            value={confirmPassword}
            error={fieldErrors.confirmPassword}
            onChange={(e) => {
              setConfirmPassword(e.target.value);
              if (fieldErrors.confirmPassword) {
                setFieldErrors((prev) => ({ ...prev, confirmPassword: undefined }));
              }
            }}
          />

          <Button type="submit" loading={submitting} className="w-full">
            Redefinir senha
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default ResetPasswordPage;
