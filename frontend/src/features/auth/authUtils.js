const EMAIL_PATTERN = /^\S+@\S+\.\S+$/;

const AUTH_ERROR_MESSAGES = {
  INVALID_CREDENTIALS: 'E-mail ou senha inválidos.',
  ACCOUNT_INACTIVE: 'Sua conta está inativa. Contate o administrador.',
  EMAIL_IN_USE: 'Este e-mail já está em uso.',
  INVALID_DEPARTMENT: 'O departamento selecionado é inválido.',
  INVALID_RESET_TOKEN: 'Link de redefinição inválido ou expirado. Solicite um novo.',
  RATE_LIMITED: 'Muitas tentativas realizadas. Aguarde alguns minutos e tente novamente.',
};

/**
 * Validate basic email syntax for client-side auth forms.
 */
export function isValidEmail(value) {
  return EMAIL_PATTERN.test(String(value || '').trim());
}

/**
 * Resolve the default home route for an authenticated user based on role.
 */
export function getHomeRouteForUser(user) {
  return user?.role === 'ADMIN' ? '/admin/dashboard' : '/tickets';
}

/**
 * Translate known API auth error codes to Portuguese (PT-BR) while preserving custom messages.
 */
export function getAuthErrorMessage(err, fallback = 'Ocorreu um erro. Tente novamente.') {
  if (err?.code && AUTH_ERROR_MESSAGES[err.code]) {
    return AUTH_ERROR_MESSAGES[err.code];
  }
  return err?.message || fallback;
}
