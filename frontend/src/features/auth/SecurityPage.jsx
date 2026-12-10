import { useState } from 'react';
import { KeyRound, ShieldCheck, ShieldOff } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';

export default function SecurityPage() {
  const { user, refreshSession } = useAuth();
  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleStartSetup = async () => {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const data = await apiClient.post('/auth/2fa/setup', {});
      setSetupData(data);
      setCode('');
    } catch (err) {
      setError(err?.message || 'Não foi possível iniciar a configuração do 2FA.');
    } finally {
      setBusy(false);
    }
  };

  const handleEnable = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/auth/2fa/verify', { code: code.trim() });
      setSetupData(null);
      setCode('');
      setSuccess('Autenticação em dois fatores (2FA) ativada com sucesso.');
      await refreshSession();
    } catch (err) {
      setError(err?.message || 'Código 2FA inválido.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/auth/2fa/disable', { code: disableCode.trim() });
      setDisableCode('');
      setSuccess('Autenticação em dois fatores (2FA) desativada.');
      await refreshSession();
    } catch (err) {
      setError(err?.message || 'Não foi possível desativar o 2FA.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="rounded-lg border border-[#E2E4DF] bg-white p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#0D5245]/10 text-[#0D5245]">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#11161A]">
                Autenticação em Dois Fatores (2FA / TOTP)
              </h2>
              <p className="mt-1 text-sm text-[#57606A]">
                Proteja sua conta com códigos temporários de 6 dígitos gerados por aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou Authy).
              </p>
            </div>
          </div>
          <Badge variant={user?.totpEnabled ? 'success' : 'neutral'}>
            {user?.totpEnabled ? 'Ativo' : 'Inativo'}
          </Badge>
        </div>

        {error ? <Alert variant="danger" className="mt-4">{error}</Alert> : null}
        {success ? <Alert variant="success" className="mt-4">{success}</Alert> : null}

        {!user?.totpEnabled ? (
          <div className="mt-6 border-t border-[#E2E4DF] pt-5">
            {!setupData ? (
              <Button type="button" loading={busy} onClick={handleStartSetup}>
                <ShieldCheck className="h-4 w-4" />
                Configurar 2FA
              </Button>
            ) : (
              <form onSubmit={handleEnable} className="space-y-4">
                <div className="rounded-md border border-[#E2E4DF] bg-[#F4F5F2] p-4 text-xs">
                  <p className="font-semibold text-[#11161A]">
                    1. Adicione esta chave secreta no seu aplicativo autenticador:
                  </p>
                  <p className="mt-2 select-all rounded border border-[#D4D6D0] bg-white px-3 py-2 font-mono text-sm font-semibold tracking-wider text-[#0D5245]">
                    {setupData.secret}
                  </p>
                  <p className="mt-2 break-all text-[11px] text-[#6E7781]">
                    URI otpauth: {setupData.otpauthUrl}
                  </p>
                </div>

                <Input
                  label="2. Digite o código de 6 dígitos gerado"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="000000"
                  maxLength={6}
                  required
                />

                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setSetupData(null)}
                  >
                    Cancelar
                  </Button>
                  <Button type="submit" loading={busy}>
                    Ativar 2FA
                  </Button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleDisable}
            className="mt-6 space-y-4 border-t border-[#E2E4DF] pt-5"
          >
            <Input
              label="Para desativar o 2FA, confirme com o código atual do autenticador"
              value={disableCode}
              onChange={(e) => setDisableCode(e.target.value)}
              placeholder="000000"
              maxLength={6}
              required
            />
            <Button type="submit" variant="danger" loading={busy}>
              <ShieldOff className="h-4 w-4" />
              Desativar 2FA
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
