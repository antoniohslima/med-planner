'use client';

import Link from 'next/link';
import { useState } from 'react';

import { AuthBrandPanel } from '@/components/ui/AuthBrandPanel';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const res = await fetch('/api/v1/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        setMessage('Verifique o e-mail e tente novamente.');
        return;
      }
      setSent(true);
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
            Esqueceu sua senha?
          </h1>

          {sent ? (
            <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]" role="status">
              Se existir uma conta com esse e-mail, enviamos um link pra você criar uma senha nova.
              Confira sua caixa de entrada e a pasta de spam.
            </p>
          ) : (
            <>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                Sem problema. Digite o e-mail da sua conta que a gente envia um link pra você
                criar uma senha nova.
              </p>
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
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  block
                  disabled={busy}
                  className="mt-1 rounded-full font-extrabold"
                >
                  {busy ? 'Aguarde…' : 'Enviar link de recuperação'}
                </Button>
              </form>
              {message && (
                <p className="rise-sm mt-4 text-sm text-[var(--danger)]" role="alert">
                  {message}
                </p>
              )}
            </>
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
