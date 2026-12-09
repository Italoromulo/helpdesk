import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { AuthLayout } from './AuthLayout.jsx';
import { getAuthErrorMessage, getHomeRouteForUser, isValidEmail } from './authUtils.js';

export function RegisterPage() {
  const { isAuthenticated, user, loading } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [departments, setDepartments] = useState([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDepartments() {
      try {
        const res = await apiClient.get('/departments');
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setDepartments(list.map((dept) => ({ value: dept.id, label: dept.name })));
      } catch {
        if (!active) return;
        setDepartments([]);
      } finally {
        if (active) {
          setDepartmentsLoading(false);
        }
      }
    }

    loadDepartments();
    return () => {
      active = false;
    };
  }, []);

  if (!loading && isAuthenticated && user) {
    return <Navigate to={getHomeRouteForUser(user)} replace />;
  }

  function validate() {
    const errors = {};
    if (name.trim().length < 2) {
      errors.name = 'Informe seu nome completo (mínimo de 2 caracteres).';
    }
    if (!email.trim()) {
      errors.email = 'Informe seu e-mail.';
    } else if (!isValidEmail(email)) {
      errors.email = 'Informe um e-mail válido.';
    }
    if (password.length < 8) {
      errors.password = 'A senha deve ter no mínimo 8 caracteres.';
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = 'As senhas não conferem.';
    }
    return errors;
  }

  function clearFieldError(field) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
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
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
      };
      if (departmentId) {
        payload.departmentId = departmentId;
      }

      await apiClient.post('/auth/register', payload);
      navigate('/login', {
        replace: true,
        state: {
          successMessage: 'Conta criada com sucesso! Faça login para continuar.',
        },
      });
    } catch (err) {
      setApiError(getAuthErrorMessage(err, 'Não foi possível criar a conta.'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Criar conta"
      subtitle="Cadastre-se para abrir e acompanhar seus chamados."
      footer={
        <span>
          Já tem uma conta?{' '}
          <Link to="/login" className="font-semibold text-[#0F5C4D] hover:text-[#0B463B]">
            Entrar
          </Link>
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {apiError && <Alert variant="error">{apiError}</Alert>}

        <Input
          label="Nome completo"
          type="text"
          name="name"
          autoComplete="name"
          placeholder="Maria Oliveira"
          value={name}
          error={fieldErrors.name}
          onChange={(e) => {
            setName(e.target.value);
            clearFieldError('name');
          }}
        />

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
            clearFieldError('email');
          }}
        />

        <Select
          label="Departamento (opcional)"
          name="departmentId"
          value={departmentId}
          disabled={departmentsLoading}
          placeholder={
            departmentsLoading
              ? 'Carregando departamentos...'
              : 'Selecione um departamento (opcional)'
          }
          options={departments}
          onChange={(e) => setDepartmentId(e.target.value)}
        />

        <Input
          label="Senha"
          type="password"
          name="password"
          autoComplete="new-password"
          placeholder="••••••••"
          hint="Mínimo de 8 caracteres"
          value={password}
          error={fieldErrors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearFieldError('password');
          }}
        />

        <Input
          label="Confirmar senha"
          type="password"
          name="confirmPassword"
          autoComplete="new-password"
          placeholder="••••••••"
          value={confirmPassword}
          error={fieldErrors.confirmPassword}
          onChange={(e) => {
            setConfirmPassword(e.target.value);
            clearFieldError('confirmPassword');
          }}
        />

        <Button type="submit" loading={submitting} className="w-full">
          Criar conta
        </Button>
      </form>
    </AuthLayout>
  );
}

export default RegisterPage;
