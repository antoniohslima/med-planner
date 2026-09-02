'use client';

import { useRouter } from 'next/navigation';
import { Suspense, useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { ActivityIcon, EyeIcon } from '@/components/ui/icons';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_taken: 'Já existe uma conta com esse e-mail.',
  weak_password: 'A senha é muito fraca. Use pelo menos 8 caracteres.',
  validation: 'Verifique os dados e tente novamente.',
};

function messageForCode(code: string | undefined): string {
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  return 'Não foi possível concluir. Verifique seus dados e tente novamente.';
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);

    if (mode === 'signup' && password !== confirmPassword) {
      setMessage('As senhas não coincidem.');
      return;
    }

    setBusy(true);
    try {
      const path = mode === 'signup' ? '/api/v1/auth/register' : '/api/v1/auth/login';
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setMessage(messageForCode(body?.error));
        return;
      }

      router.push('/');
      router.refresh();
    } catch {
      setMessage('Não foi possível concluir. Verifique sua conexão e tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh bg-[var(--surface)]">
      {/* ===== Brand panel ===== */}
      <aside
        className="relative isolate hidden w-[46%] flex-col justify-between overflow-hidden p-12 text-white lg:flex"
        style={{
          background:
            'linear-gradient(140deg, #14532d 0%, #15803d 30%, #16a34a 60%, #22c55e 100%)',
          backgroundSize: '200% 200%',
          animation: 'gradient-drift 22s ease-in-out infinite',
        }}
      >
        {/* Soft light bloom — depth without decoration. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{
            background:
              'radial-gradient(60% 45% at 20% 20%, rgba(255,255,255,0.35), transparent 60%), radial-gradient(50% 50% at 90% 100%, rgba(0,0,0,0.25), transparent 60%)',
          }}
        />

        <div className="flex items-center gap-3">
          <span className="grid h-[38px] w-[38px] place-items-center rounded-[11px] border border-white/25 bg-white/15 backdrop-blur-sm">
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

        <div className="flex">
        </div>
      </aside>

      {/* ===== Form panel ===== */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="rise flex w-full max-w-sm flex-col gap-6">
          {/* Compact brand for narrow screens */}
          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-[var(--accent)] text-white shadow-[var(--shadow-accent)]">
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
              <Input
                id="email"
                type="email"
                placeholder="voce@exemplo.com"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-[0.8125rem] font-semibold">
                Senha
              </label>
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="grid h-9 w-9 place-items-center rounded-full text-[var(--faint)] cursor-pointer transition-[background-color,color] duration-[var(--duration-fast)] ease-[var(--ease-out)] hover:bg-[var(--surface-2)] hover:text-[var(--muted)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                    aria-pressed={showPassword}
                  >
                    <EyeIcon size={18} />
                  </button>
                }
              />
            </div>

            {mode === 'signup' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="confirmPassword" className="text-[0.8125rem] font-semibold">
                  Confirmar senha
                </label>
                <Input
                  id="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              block
              disabled={busy}
              className="mt-1 font-semibold"
            >
              {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
            </Button>
          </form>

          {message && (
            <p className="rise-sm text-sm text-[var(--danger)]" role="alert">
              {message}
            </p>
          )}

          <button
            type="button"
            onClick={() => {
              setMode(mode === 'signin' ? 'signup' : 'signin');
              setMessage(null);
              setConfirmPassword('');
            }}
            className="group text-center text-sm text-[var(--muted)] transition-colors duration-[var(--duration-fast)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:text-[var(--text)]"
          >
            {mode === 'signin' ? (
              <>
                Novo aqui?{' '}
                <span className="link-underline font-semibold text-[var(--accent-text)]">
                  Crie uma conta
                </span>
              </>
            ) : (
              <>
                Já tem conta?{' '}
                <span className="link-underline font-semibold text-[var(--accent-text)]">
                  Entre
                </span>
              </>
            )}
          </button>
        </div>
      </div>
    </main>
  );
}
