import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EcgMonitor } from '@/components/ui/EcgMonitor';
import { BRAND_CORAL, PulsoHeart, PulsoLogo } from '@/components/ui/PulsoLogo';
import { ChartIcon, CheckIcon, NoteIcon } from '@/components/ui/icons';
import { PLAN } from '@/lib/plan';
import { SUPPORT_LINKS } from '@/lib/support-links';

export const metadata: Metadata = {
  title: 'Pulso — Questões certas, na hora certa',
  description:
    'Questões organizadas pela incidência da sua banca, com revisão espaçada automática para a residência médica.',
};

const COUNTERS = [
  { value: '955', label: 'assuntos mapeados por incidência' },
  { value: '40', label: 'especialidades no guia' },
  { value: '5', label: 'processos de residência cobertos' },
] as const;

const STEPS = [
  {
    title: 'Diga onde você quer passar',
    text: 'Especialidade e top 5 locais. O plano nasce da sua prova, não de uma média genérica.',
  },
  {
    title: 'Abra e estude',
    text: 'O dia já vem montado: questões novas e revisões, dentro do limite que você definir.',
  },
  {
    title: 'Não esqueça o que estudou',
    text: 'Cada questão volta no momento certo, conforme você errou, acertou ou chutou.',
  },
] as const;

const FEATURES: { title: string; text: string; icon: ReactNode }[] = [
  {
    title: 'Corações de incidência',
    text: 'Veja de relance o que mais cai na sua prova e priorize sem culpa.',
    icon: <PulsoHeart size={22} />,
  },
  {
    title: 'Suas anotações, no lugar certo',
    text: 'Notas e marca-texto salvos na questão, buscáveis quando você precisar.',
    icon: <NoteIcon size={20} />,
  },
  {
    title: 'Progresso que dá pra ver',
    text: 'Desempenho por assunto e por banca, sem achismo.',
    icon: <ChartIcon size={20} />,
  },
];

const FAQ = [
  {
    question: 'Como o plano do dia é montado?',
    answer:
      'A partir da sua especialidade, dos seus locais escolhidos e da incidência de cada assunto na banca da sua prova — separando questões novas e revisões no seu limite diário.',
  },
  {
    question: 'O Pulso tem flashcards?',
    answer:
      'Não. O Pulso é só questões, com revisão espaçada a partir dos seus acertos, erros e chutes.',
  },
  {
    question: 'Como funciona o pagamento?',
    answer: '(a definir)',
  },
  {
    question: 'Posso cancelar quando quiser?',
    answer: '(a definir)',
  },
] as const;

function Section({
  id,
  title,
  subtitle,
  children,
}: {
  id?: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mx-auto w-full max-w-3xl scroll-mt-20 px-5 py-10 sm:px-8">
      <h2 className="text-center font-display text-[1.625rem] font-extrabold tracking-[-0.02em] text-[var(--text)]">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-center text-[0.95rem] leading-relaxed text-[var(--muted)]">
        {subtitle}
      </p>
      <div className="mt-8">{children}</div>
    </section>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-[var(--surface)] text-[var(--text)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-3.5 sm:px-8">
          <PulsoLogo heartSize={32} pulsing />
          <Link
            href="/login"
            className="inline-flex h-10 items-center rounded-full border-[1.5px] border-[var(--border-strong)] px-5 text-sm font-bold text-[var(--text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            Entrar
          </Link>
        </div>
      </header>

      <main>
        <div className="mx-auto w-full max-w-3xl px-5 pb-4 pt-12 text-center sm:px-8 sm:pt-16">
          <p
            className="text-xs font-extrabold uppercase tracking-[0.18em]"
            style={{ color: BRAND_CORAL }}
          >
            Estude no ritmo da sua aprovação
          </p>
          <h1 className="mt-4 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.02em] sm:text-5xl">
            Questões certas,
            <br />
            na <span style={{ color: BRAND_CORAL }}>hora certa</span>
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)]">
            O Pulso organiza suas questões pela incidência da sua banca e agenda cada revisão no
            momento exato. Você estuda menos no escuro — e lembra mais na prova.
          </p>
          <EcgMonitor className="mx-auto mt-8 h-12 w-full max-w-lg" />
          <div className="mx-auto mt-6 flex max-w-md gap-3">
            <a
              href="#plano"
              className="inline-flex h-13 flex-1 items-center justify-center rounded-full px-5 py-3.5 text-[0.95rem] font-extrabold text-white shadow-[var(--shadow-accent)] transition-[background-color,transform] duration-[var(--duration-fast)] hover:-translate-y-px focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              style={{ backgroundColor: BRAND_CORAL }}
            >
              Conheça o plano
            </a>
            <Link
              href="/login"
              className="inline-flex flex-1 items-center justify-center rounded-full border-[1.5px] border-[var(--border-strong)] px-5 py-3.5 text-[0.95rem] font-extrabold text-[var(--text)] transition-colors duration-[var(--duration-fast)] hover:bg-[var(--surface-2)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
            >
              Entrar
            </Link>
          </div>

          <dl className="mx-auto mt-12 flex max-w-lg items-start justify-around gap-4">
            {COUNTERS.map((counter) => (
              <div key={counter.label} className="flex-1">
                <dd
                  className="font-display text-2xl font-extrabold"
                  style={{ color: BRAND_CORAL }}
                >
                  {counter.value}
                </dd>
                <dt className="mx-auto mt-1 max-w-[7.5rem] text-xs leading-snug text-[var(--muted)]">
                  {counter.label}
                </dt>
              </div>
            ))}
          </dl>
        </div>

        <Section title="Como funciona" subtitle="Método simples, sem planilha e sem achismo.">
          <ol className="mx-auto flex max-w-xl flex-col gap-6">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex items-start gap-4">
                <span
                  aria-hidden
                  className="grid h-9 w-9 flex-none place-items-center rounded-full font-display text-base font-extrabold text-white"
                  style={{ backgroundColor: BRAND_CORAL }}
                >
                  {index + 1}
                </span>
                <span>
                  <strong className="block text-base font-bold">{step.title}</strong>
                  <span className="mt-0.5 block text-sm leading-relaxed text-[var(--muted)]">
                    {step.text}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section
          title="Só questões. Do jeito certo."
          subtitle="Sem flashcard, sem distração — só o que faz você acertar na prova."
        >
          <div className="grid gap-3 sm:grid-cols-3">
            {FEATURES.map((feature) => (
              <article
                key={feature.title}
                className="rounded-2xl bg-[var(--surface-2)] p-5"
              >
                <span
                  className="grid h-10 w-10 place-items-center rounded-[10px]"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: BRAND_CORAL,
                  }}
                >
                  {feature.icon}
                </span>
                <h3 className="mt-3.5 text-[0.95rem] font-bold">{feature.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{feature.text}</p>
              </article>
            ))}
          </div>
        </Section>

        <Section id="plano" title="Conheça o plano" subtitle="Um plano só, com tudo liberado.">
          <div
            className="relative mx-auto max-w-md rounded-[1.125rem] border-2 p-6 pt-8"
            style={{ borderColor: BRAND_CORAL }}
          >
            <span
              className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3.5 py-1 text-[0.6875rem] font-extrabold uppercase tracking-[0.08em] text-white"
              style={{ backgroundColor: BRAND_CORAL }}
            >
              {PLAN.name}
            </span>
            <h3 className="text-center font-display text-lg font-bold">{PLAN.title}</h3>
            <p className="mt-3 text-center">
              <span className="font-display text-4xl font-extrabold">{PLAN.priceLabel}</span>
              <span className="text-sm text-[var(--muted)]">{PLAN.pricePeriod}</span>
            </p>
            <p className="mt-1 text-center text-xs text-[var(--muted)]">{PLAN.priceNote}</p>
            <ul className="mt-6 flex flex-col gap-3 text-sm">
              {PLAN.features.map((feature) => (
                <li key={feature} className="flex items-start gap-2.5 leading-relaxed">
                  <span className="mt-0.5 flex-none" style={{ color: BRAND_CORAL }}>
                    <CheckIcon size={17} />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>
            <Link
              href="/login?mode=signup"
              className="mt-7 flex w-full items-center justify-center rounded-full px-5 py-3.5 text-[0.95rem] font-extrabold text-white shadow-[var(--shadow-accent)] transition-transform duration-[var(--duration-fast)] hover:-translate-y-px focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              style={{ backgroundColor: BRAND_CORAL }}
            >
              Quero assinar
            </Link>
          </div>
          <p className="mt-5 text-center text-sm text-[var(--muted)]">
            Sua conta é criada na assinatura. Já é aluno?{' '}
            <Link
              href="/login"
              className="font-extrabold focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
              style={{ color: BRAND_CORAL }}
            >
              Entrar
            </Link>
          </p>
        </Section>

        <Section
          title="Perguntas frequentes"
          subtitle="Tudo que você precisa saber antes de assinar."
        >
          <div className="mx-auto flex max-w-xl flex-col gap-2.5">
            {FAQ.map((item) => (
              <details
                key={item.question}
                className="rounded-2xl border-[1.5px] border-[var(--border)] px-5 py-4"
              >
                <summary className="text-sm font-bold">{item.question}</summary>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{item.answer}</p>
              </details>
            ))}
          </div>
        </Section>
      </main>

      <footer className="mt-10 bg-[#17131f] text-[#cfc9dd]">
        <div className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-8">
          <PulsoLogo heartSize={28} textClassName="text-xl text-white" />
          <p className="mt-3 max-w-md text-sm leading-relaxed">
            Questões certas, na hora certa. Estude no ritmo da sua aprovação.
          </p>
          <nav aria-label="Rodapé" className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <a
              href="#plano"
              className="font-bold text-white focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
            >
              O plano
            </a>
            <a
              href={`mailto:${SUPPORT_LINKS.email}`}
              className="font-bold text-white focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
            >
              Suporte e ajuda
            </a>
            <Link
              href="/login"
              className="font-bold text-white focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
            >
              Entrar
            </Link>
          </nav>
          <p className="mt-8 text-xs text-[#8d86a3]">Pulso · CNPJ a definir · Recife, PE</p>
        </div>
      </footer>

      <a
        href={SUPPORT_LINKS.whatsappUrl}
        target="_blank"
        rel="noreferrer"
        aria-label="Falar com o time no WhatsApp"
        title="Falar com o time"
        className="fixed bottom-5 right-5 z-40 grid h-[52px] w-[52px] place-items-center rounded-full bg-[#25d366] shadow-[0_6px_18px_rgba(0,0,0,0.25)] transition-transform duration-[var(--duration-fast)] hover:scale-105 focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
      >
        <svg viewBox="0 0 24 24" width="28" height="28" fill="#ffffff" aria-hidden="true">
          <path d="M17.5 14.4c-.3-.2-1.8-.9-2-1-.3-.1-.5-.2-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1a8.2 8.2 0 0 1-4-3.5c-.3-.5.3-.5.8-1.6a.6.6 0 0 0 0-.6c-.1-.1-.7-1.7-1-2.3-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1 2.9 1.2 3.1c.1.2 2.1 3.3 5.2 4.6.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4zM12 22a9.9 9.9 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A10 10 0 1 1 12 22zm0-21.8a11.8 11.8 0 0 0-10 18L.6 23.4l5.4-1.4A11.8 11.8 0 1 0 12 .2z" />
        </svg>
      </a>
    </div>
  );
}
