'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { ActivityIcon, EyeIcon } from '@/components/ui/icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  user_already_exists: 'Já existe uma conta com esse e-mail.',
  email_not_confirmed: 'Confirme seu e-mail antes de entrar.',
  weak_password: 'A senha é muito fraca. Use pelo menos 6 caracteres.',
  over_email_send_rate_limit: 'Muitas tentativas. Aguarde um momento e tente novamente.',
};

function translateAuthError(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  return 'Não foi possível concluir. Verifique seus dados e tente novamente.';
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const supabase = createSupabaseBrowserClient();
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage('Conta criada. Confirme seu e-mail se necessário, depois entre.');
        setMode('signin');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push('/');
        router.refresh();
      }
    } catch (error) {
      setMessage(translateAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  const fieldClass =
    'h-11 w-full rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-[var(--faint)] focus:border-[var(--accent)] focus:shadow-[0_0_0_3px_rgba(22,163,74,0.12)]';

  return (
    <main className="flex min-h-dvh bg-[var(--surface)]">
      {/* ===== Brand panel ===== */}
      <aside className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-[linear-gradient(160deg,#15803d,#16a34a_55%,#22c55e)] p-12 text-white lg:flex">
        <div className="flex items-center gap-3">
          <span className="grid h-[38px] w-[38px] place-items-center rounded-[11px] border border-white/25 bg-white/15">
            <ActivityIcon size={22} strokeWidth={2.6} />
          </span>
          <span className="text-2xl font-bold tracking-[-0.03em]">Pulso</span>
        </div>

        <div className="flex flex-col gap-4">
          <h2 className="max-w-[380px] text-[2.125rem] font-bold leading-[1.15] tracking-[-0.03em]">
            Seu plano de estudos que se adapta a cada dia.
          </h2>
          <p className="max-w-[400px] text-[0.95rem] leading-relaxed text-white/85">
            Repetição espaçada que prioriza o que você mais precisa revisar para a prova.
          </p>
        </div>

        <div className="flex gap-6">
          <div className="flex flex-col">
            <span className="tnum text-[1.625rem] font-bold">+2.400</span>
            <span className="text-[0.8125rem] text-white/80">assuntos no catálogo</span>
          </div>
          <div className="flex flex-col">
            <span className="tnum text-[1.625rem] font-bold">38 dias</span>
            <span className="text-[0.8125rem] text-white/80">ciclo completo médio</span>
          </div>
        </div>
      </aside>

      {/* ===== Form panel ===== */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="rise flex w-full max-w-sm flex-col gap-6">
          {/* Compact brand for narrow screens */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--accent)] text-white shadow-[0_2px_6px_rgba(22,163,74,0.3)]">
              <ActivityIcon size={18} strokeWidth={2.6} />
            </span>
            <span className="text-base font-bold tracking-[-0.03em]">Pulso</span>
          </div>

          <div className="flex flex-col gap-1.5">
            <h1 className="text-[1.75rem] font-bold tracking-[-0.02em]">
              {mode === 'signin' ? 'Bem-vindo de volta' : 'Crie sua conta'}
            </h1>
            <p className="text-sm text-[var(--muted)]">
              {mode === 'signin'
                ? 'Entre para retomar seu plano de estudos de hoje.'
                : 'Alguns segundos e montaremos seu primeiro dia.'}
            </p>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-[0.8125rem] font-semibold">
                E-mail
              </label>
              <input
                id="email"
                type="email"
                placeholder="voce@exemplo.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={fieldClass}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-[0.8125rem] font-semibold">
                Senha
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={`${fieldClass} pr-11`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-[8px] text-[var(--faint)] transition-colors hover:text-[var(--muted)]"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  <EyeIcon size={18} />
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="mt-1 flex h-12 w-full items-center justify-center rounded-[11px] bg-[var(--accent)] text-[0.95rem] font-semibold text-white shadow-[0_2px_6px_rgba(22,163,74,0.3)] transition-[background-color,transform] hover:bg-[var(--accent-hover)] active:translate-y-px disabled:opacity-50"
            >
              {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
            </button>
          </form>

          {message && <p className="text-sm text-[var(--danger)]">{message}</p>}

          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setMessage(null);
            }}
            className="text-center text-sm text-[var(--muted)] transition-colors hover:text-[var(--text)]"
          >
            {mode === 'signin' ? (
              <>
                Novo aqui? <span className="font-semibold text-[var(--accent-text)]">Crie uma conta</span>
              </>
            ) : (
              <>
                Já tem conta? <span className="font-semibold text-[var(--accent-text)]">Entre</span>
              </>
            )}
          </button>
        </div>
      </div>
    </main>
  );
}
