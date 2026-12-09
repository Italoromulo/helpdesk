import { Headset, ShieldCheck, Clock, Layers } from 'lucide-react';

/**
 * Asymmetric split-screen SaaS B2B shell shared across authentication pages.
 */
export function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className="min-h-screen bg-[#F6F7F5] lg:grid lg:grid-cols-12">
      {/* Left editorial/operational brand panel */}
      <aside className="hidden flex-col justify-between bg-[#14171A] p-10 text-white lg:col-span-5 lg:flex xl:p-14">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0F5C4D] text-white">
              <Headset className="h-5 w-5" />
            </div>
            <div>
              <span className="block text-base font-bold tracking-tight text-white">
                SupportDesk
              </span>
              <span className="block text-[11px] font-medium uppercase tracking-wider text-[#9AA2AC]">
                IT Service Management
              </span>
            </div>
          </div>

          <div className="mt-16 max-w-md">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
              Operações de suporte técnico sob controle.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#A3AAB4]">
              Centralize solicitações internas, acompanhe prioridades em tempo real e mantenha
              histórico auditável de ponta a ponta.
            </p>
          </div>
        </div>

        <div className="space-y-4 border-t border-white/10 pt-8">
          <div className="flex items-start gap-3">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#47B89C]" />
            <div>
              <p className="text-sm font-medium text-white">Protocolo único rastreável</p>
              <p className="text-xs text-[#9AA2AC]">
                Cada chamado recebe identificador sequencial e linha do tempo completa.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#47B89C]" />
            <div>
              <p className="text-sm font-medium text-white">Fluxo claro de atendimento</p>
              <p className="text-xs text-[#9AA2AC]">
                Triagem, atribuição técnica, notas internas e validação de resolução.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#47B89C]" />
            <div>
              <p className="text-sm font-medium text-white">Acesso por perfil e auditoria</p>
              <p className="text-xs text-[#9AA2AC]">
                Permissões aplicadas no servidor para colaboradores, técnicos e administradores.
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Right form panel */}
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mb-8 flex items-center gap-2.5 lg:hidden">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-[#0F5C4D] text-white">
            <Headset className="h-5 w-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[#14171A]">SupportDesk</span>
        </div>

        <div className="w-full max-w-[420px] rounded-lg border border-[#E4E5E1] bg-white p-6 shadow-panel sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold tracking-tight text-[#14171A]">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-[#5A626A]">{subtitle}</p>}
          </div>

          {children}

          {footer && (
            <div className="mt-6 border-t border-[#E4E5E1] pt-5 text-center text-sm text-[#5A626A]">
              {footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
