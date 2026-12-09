import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { getAuthErrorMessage, isValidEmail } from './authUtils.js';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [apiError, setApiError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setApiError('');

    if (!email.trim()) {
      setFieldError('Informe seu e-mail.');
      return;
    }
    if (!isValidEmail(email)) {
      setFieldError('Informe um e-mail válido.');
      return;
    }

    setFieldError('');
    setSubmitting(true);
    try {
      await apiClient.post('/auth/forgot-password', { email: email.trim() });
      setSubmitted(true);
    } catch (err) {
      setApiError(
        getAuthErrorMessage(err, 'Não foi possível enviar o link de recuperação.')
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Recuperar senha"
      subtitle="Informe seu e-mail para receber um link de redefinição."
      footer={
        <Link to="/login" className="font-semibold text-[#0F5C4D] hover:text-[#0B463B]">
          Voltar para o login
        </Link>
      }
    >
      {submitted ? (
        <div className="space-y-4">
          <Alert variant="success" title="Solicitação enviada">
            Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha em
            alguns instantes.
          </Alert>
          <Link
            to="/login"
            className="inline-flex h-9 w-full items-center justify-center rounded-md border border-[#D5D7D2] bg-white px-4 text-sm font-medium text-[#14171A] shadow-xs transition-colors hover:bg-[#F6F7F5]"
          >
            Voltar para o login
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {apiError && <Alert variant="error">{apiError}</Alert>}

          <Input
            label="E-mail"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="voce@empresa.com"
            value={email}
            error={fieldError}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldError) setFieldError('');
            }}
          />

          <Button type="submit" loading={submitting} className="w-full">
            Enviar link de redefinição
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}

export default ForgotPasswordPage;
