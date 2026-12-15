'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { AuthBrandPanel } from '@/components/ui/AuthBrandPanel';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EyeIcon } from '@/components/ui/icons';
import { SUPPORT_LINKS } from '@/lib/support-links';

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_taken: 'Já existe uma conta com esse e-mail.',
  weak_password: 'A senha é muito fraca. Use pelo menos 8 caracteres.',
  validation: 'Verifique os dados e tente novamente.',
  forbidden: 'Não foi possível confirmar a origem do pedido. Atualize a página e tente de novo.',
};

function messageForCode(code: string | undefined): string {
  if (code && AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  return 'Não foi possível concluir. Verifique seus dados e tente novamente.';
}

export function LoginForm({ initialMode }: { initialMode: 'signin' | 'signup' }) {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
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
    <main className="flex min-h-dvh flex-col bg-[var(--surface)] lg:flex-row">
      <AuthBrandPanel />

      <div className="flex flex-1 items-center justify-center px-6 py-10 lg:py-12">
        <div className="rise flex w-full max-w-sm flex-col">
          <h1 className="font-display text-[1.625rem] font-extrabold tracking-[-0.02em]">
            {mode === 'signin' ? 'Entre na sua conta' : 'Crie sua conta'}
          </h1>

          <form onSubmit={submit} className="mt-6 flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="email" className="text-[0.8125rem] font-semibold">
                E-mail
              </label>
              <Input
                id="email"
                type="email"
                placeholder="seu@email.com"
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

            {mode === 'signin' && (
              <p className="text-right">
                <Link
                  href="/esqueci-senha"
                  className="text-[0.8125rem] font-bold text-[var(--accent-text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                >
                  Esqueceu sua senha?
                </Link>
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              block
              disabled={busy}
              className="mt-1 rounded-full font-extrabold"
            >
              {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
            </Button>
          </form>

          {message && (
            <p className="rise-sm mt-4 text-sm text-[var(--danger)]" role="alert">
              {message}
            </p>
          )}

          <div className="mt-7 flex flex-col gap-1 border-t border-[var(--border)] pt-5 text-center text-sm leading-relaxed text-[var(--muted)]">
            {mode === 'signin' ? (
              <p>
                Não tem uma conta?{' '}
                <Link
                  href="/bem-vindo#plano"
                  className="font-extrabold text-[var(--accent-text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                >
                  Conheça o plano
                </Link>
              </p>
            ) : (
              <p>
                Já tem uma conta?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setMessage(null);
                    setConfirmPassword('');
                  }}
                  className="font-extrabold text-[var(--accent-text)] cursor-pointer focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
                >
                  Entrar
                </button>
              </p>
            )}
            <p>
              Problemas ao logar?{' '}
              <a
                href={`mailto:${SUPPORT_LINKS.email}`}
                className="font-extrabold text-[var(--accent-text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              >
                Falar com a equipe
              </a>
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}
