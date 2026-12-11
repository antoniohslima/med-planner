import { Card } from '@/components/ui/Card';
import {
  ArrowRightIcon,
  ChevronDownIcon,
  HelpCircleIcon,
  InstagramIcon,
  MailIcon,
} from '@/components/ui/icons';
import { SUPPORT_LINKS } from '@/lib/support-links';

const FREQUENT_QUESTIONS = [
  {
    question: 'Como o plano do dia é montado?',
    answer:
      'O plano separa o seu dia em questões novas e questões de revisão. Os assuntos novos entram pela incidência deles nas provas das bancas que você escolheu, e as revisões são os assuntos que venceram ou em que você errou ou chutou. O total do dia respeita o máximo de questões que você mesmo definiu. Na tela Hoje, o botão "Começar o dia" monta a sessão guiada a partir desse plano — e na aba Questões você continua podendo montar sessões manuais de qualquer assunto do acervo.',
  },
  {
    question: 'O que significam Errei, Acertei e Chutei? Quando a questão volta?',
    answer:
      'Depois de responder, você conta como foi: "Acertei" quando sabia a resposta, "Chutei" quando acertou ou errou sem ter certeza, e "Errei" quando não sabia. Se você marcou "Acertei", a questão volta seguindo a cadência do assunto. Se marcou "Chutei" ou "Errei", ela volta em 7 dias para você rever enquanto o assunto ainda está fresco.',
  },
  {
    question: 'Como pauso uma sessão e continuo depois?',
    answer:
      'Durante a sessão, toque em Pausar: o cronômetro para e você vê quantas questões já fez, o tempo total e o tempo médio por questão. Para continuar, toque em "Continuar de onde parei" — ou saia para outra parte do site e volte pela seção "Questões em andamento", no topo da aba Questões. A sessão retoma exatamente na questão onde você parou, mesmo que tenha fechado o site.',
  },
  {
    question: 'Onde ficam as minhas anotações pessoais?',
    answer:
      'Na aba "Minhas anotações pessoais". Durante uma questão, toque em Anotar e escreva um post-it sobre ela — pode fazer mais de um por questão. Na aba de anotações você vê a questão completa junto com as suas notas e as marcações de texto que fez, podendo editar, apagar e buscar por texto, assunto ou instituição.',
  },
  {
    question: 'Por que a incidência de um assunto muda para mim?',
    answer:
      'Porque ela é calculada para as suas bancas, não é uma média igual para todo mundo. Na Minha meta você escolhe a especialidade e os seus 5 locais de prova; cada local tem uma banca, e os corações de cada assunto refletem o quanto ele cai nas provas dessas bancas. Se trocar os locais da meta, a incidência e o plano se ajustam.',
  },
  {
    question: 'Como mudo o máximo de questões por dia?',
    answer:
      'Em Ajustes, no controle "Meta diária". É esse número que limita o plano do dia e a sessão guiada, sempre dividido entre questões novas e revisões. Ajuste para um ritmo que você consiga manter todos os dias — constância vale mais que um dia gigante.',
  },
  {
    question: 'Como funciona o tema claro e escuro?',
    answer:
      'Por padrão ele é automático: claro das 6h às 18h e escuro das 18h às 6h. Você pode trocar na hora pelo botão de sol e lua no menu, ou fixar sempre claro ou sempre escuro em Ajustes, na seção Aparência.',
  },
] as const;

export default function SupportPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <header className="flex flex-col gap-1.5">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-[-0.02em]">
          <HelpCircleIcon size={26} className="text-[var(--accent)]" /> Suporte e ajuda
        </h1>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          Respostas rápidas sobre como o Pulso monta o seu dia de estudos. Se a sua dúvida
          não estiver aqui, fala com a gente pelos canais no fim da página.
        </p>
      </header>

      <section aria-label="Perguntas frequentes" className="flex flex-col gap-3">
        {FREQUENT_QUESTIONS.map(({ question, answer }) => (
          <Card key={question} className="overflow-hidden">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[0.9375rem] font-semibold marker:hidden focus-visible:outline-none focus-visible:shadow-[var(--ring)] [&::-webkit-details-marker]:hidden">
                {question}
                <ChevronDownIcon
                  size={18}
                  className="flex-none text-[var(--faint)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-open:rotate-180"
                />
              </summary>
              <p className="px-5 pb-5 text-sm leading-relaxed text-[var(--muted)]">{answer}</p>
            </details>
          </Card>
        ))}
      </section>

      <section aria-label="Falar com a equipe" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold tracking-[-0.01em]">Falar com a equipe</h2>
          <p className="text-sm leading-relaxed text-[var(--muted)]">
            Não achou a sua dúvida aqui, encontrou um erro ou tem uma sugestão? Fala com a
            gente por um destes canais.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href={`mailto:${SUPPORT_LINKS.email}`}
            className="group flex items-center gap-3.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 transition-[transform,box-shadow,border-color] duration-[var(--duration-base)] ease-[var(--ease-out)] hover:-translate-y-[2px] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-hover)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)]">
              <MailIcon size={22} className="text-[var(--accent)]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">E-mail</span>
              <span className="block truncate text-sm text-[var(--muted)]">
                {SUPPORT_LINKS.email}
              </span>
            </span>
            <ArrowRightIcon
              size={18}
              className="flex-none text-[var(--faint)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:translate-x-[2px]"
            />
          </a>
          <a
            href={SUPPORT_LINKS.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center gap-3.5 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-5 transition-[transform,box-shadow,border-color] duration-[var(--duration-base)] ease-[var(--ease-out)] hover:-translate-y-[2px] hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-hover)] focus-visible:outline-none focus-visible:shadow-[var(--ring)]"
          >
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--accent-soft)]">
              <InstagramIcon size={22} className="text-[var(--accent)]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">Instagram</span>
              <span className="block truncate text-sm text-[var(--muted)]">
                {SUPPORT_LINKS.instagramHandle}
              </span>
            </span>
            <ArrowRightIcon
              size={18}
              className="flex-none text-[var(--faint)] transition-transform duration-[var(--duration-base)] ease-[var(--ease-out)] group-hover:translate-x-[2px]"
            />
          </a>
        </div>
      </section>
    </div>
  );
}
