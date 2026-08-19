'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CalendarIcon } from '@/components/ui/icons';
import { createSupabaseBrowserClient } from '@/lib/supabase-browser';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      setMessage(error instanceof Error ? error.message : 'Falha na autenticação');
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'h-11 w-full rounded-[--radius-md] border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm outline-none placeholder:text-[var(--faint)] focus:border-[var(--accent)]';

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="rise">
        {/* Brand */}
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-[--radius-sm] bg-[var(--accent)]">
            <CalendarIcon size={16} className="text-white" />
          </span>
          <span className="text-base font-semibold tracking-[-0.02em]">Med Planner</span>
        </div>

        {/* Heading outside card — more breathing room */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold tracking-[-0.03em]">
            {mode === 'signin' ? 'Bem-vindo de volta' : 'Crie sua conta'}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--muted)]">
            {mode === 'signin'
              ? 'Entre para retomar o plano de hoje.'
              : 'Alguns segundos e montaremos seu primeiro dia.'}
          </p>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            type="email"
            placeholder="E-mail"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className={inputClass}
          />
          <input
            type="password"
            placeholder="Senha"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className={inputClass}
          />
          <Button type="submit" block size="lg" disabled={busy}>
            {busy ? 'Aguarde…' : mode === 'signin' ? 'Entrar' : 'Criar conta'}
          </Button>
        </form>

        {message && <p className="mt-3 text-sm text-[var(--danger)]">{message}</p>}

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setMessage(null);
          }}
          className="mt-5 w-full text-center text-sm text-[var(--muted)] transition-colors hover:text-[var(--text)]"
        >
          {mode === 'signin'
            ? 'Novo aqui? Crie uma conta'
            : 'Já tem conta? Entre'}
        </button>
      </div>
    </main>
  );
}
