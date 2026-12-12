'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { AuthBrandPanel } from '@/components/ui/AuthBrandPanel';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { EyeIcon } from '@/components/ui/icons';

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);

    if (password !== confirmPassword) {
      setMessage('As senhas não coincidem.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setMessage(
          body?.error === 'invalid_token'
            ? 'Esse link expirou ou já foi usado. Peça um novo em "Esqueceu sua senha?".'
            : 'Verifique os dados e tente novamente. A senha precisa de pelo menos 8 caracteres.',
        );
        return;
      }
      router.push('/login');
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
            Criar senha nova
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            Escolha uma senha com pelo menos 8 caracteres.
          </p>

          <form onSubmit={submit} className="mt-6 flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-[0.8125rem] font-semibold">
                Nova senha
              </label>
              <Input
                id="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                autoComplete="new-password"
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

            <div className="flex flex-col gap-1.5">
              <label htmlFor="confirmPassword" className="text-[0.8125rem] font-semibold">
                Confirmar nova senha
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

            <Button
              type="submit"
              variant="primary"
              size="lg"
              block
              disabled={busy || !token}
              className="mt-1 rounded-full font-extrabold"
            >
              {busy ? 'Aguarde…' : 'Salvar nova senha'}
            </Button>
          </form>

          {!token && (
            <p className="mt-4 text-sm text-[var(--danger)]" role="alert">
              Link incompleto. Peça um novo em &quot;Esqueceu sua senha?&quot;.
            </p>
          )}
          {message && (
            <p className="rise-sm mt-4 text-sm text-[var(--danger)]" role="alert">
              {message}
            </p>
          )}

          <p className="mt-7 border-t border-[var(--border)] pt-5 text-center text-sm text-[var(--muted)]">
            Lembrou a senha?{' '}
            <Link
              href="/login"
              className="font-extrabold text-[var(--accent-text)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
            >
              Voltar pro login
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
