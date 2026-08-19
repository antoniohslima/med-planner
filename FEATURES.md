# Med Planner — O que o produto faz

---

## Para que serve

O Med Planner é um aplicativo para estudantes de medicina que precisam revisar muitos assuntos ao longo da preparação para provas. Em vez de o aluno decidir o que estudar, o app decide por ele — todo dia, automaticamente — com base no que ele mais erra, no que faz mais tempo sem revisar e no que cai mais em prova.

---

## As telas do app

### Login
Tela de entrada. O aluno cria uma conta com e-mail e senha, ou entra em uma conta que já existe.

---

### Configuração inicial (Onboarding)
Aparece só na primeira vez que o aluno acessa o app. São 4 perguntas rápidas:

- **Em que momento da preparação você está?** — Começando, no meio do caminho ou na reta final.
- **Quantas questões quer fazer por dia?** — O aluno escolhe sua meta (por exemplo, 30 questões por dia).
- **Tem alguma área que quer priorizar?** — Clínica Médica, Pediatria, Cirurgia, etc. Opcional.
- **Em que fuso horário você está?** — Para que o dia de estudo vire na hora certa.

Depois disso, o app já monta o primeiro plano de estudos.

---

### Plano do dia (tela principal)
É a tela que o aluno vai usar todo dia. Ela mostra:

- **Quantos dias seguidos ele está estudando** (o streak), junto com seu recorde pessoal.
- **Quantas "congelamentos" ele tem disponíveis** — proteções que evitam o streak ser zerado em dias que o aluno não conseguiu estudar.
- **A lista de assuntos para revisar hoje**, cada um com o número de questões alocadas e uma indicação de há quanto tempo esse assunto não é revisado.

Para cada assunto da lista, o aluno pode:
- **Registrar quantas questões acertou** (de 0 a 5) — o jeito normal de usar.
- **Adiar** — tirar o assunto da lista de hoje sem marcar como feito.
- **Pular** — ignorar o assunto no dia.
- **Desfazer** — se errou ao registrar, pode voltar atrás.

Quando todos os assuntos do dia forem feitos, o app mostra uma confirmação e conta mais um dia no streak.

---

### Catálogo
Lista todos os assuntos médicos disponíveis no app, organizados por área (Clínica Médica, Pediatria, Cirurgia, etc.). O aluno pode:

- **Buscar** qualquer assunto pelo nome.
- **Ativar ou desativar** assuntos — os ativos entram no plano diário, os desativados são ignorados.

É aqui que o aluno controla o que quer ou não quer estudar.

---

### Progresso
Mostra um panorama geral de como o aluno está indo. Exibe:

- Quantos assuntos ele está revisando e quantos dias leva para passar por todos eles uma vez.
- Alertas de assuntos que estão esquecidos há muito tempo.
- O desempenho por área médica — quanto ele está acertando em cada uma e quais assuntos estão em dia, atrasados ou com revisão urgente.

---

### Configurações
O aluno pode alterar a qualquer momento:

- A meta de questões por dia.
- As áreas que quer priorizar.
- O fuso horário.

---

## Funcionalidades implementadas

- **Conta e autenticação** — cadastro e login com e-mail e senha.
- **Plano diário automático** — o app monta o plano do dia sozinho, sem o aluno precisar escolher nada.
- **Priorização inteligente** — os assuntos são ordenados levando em conta frequência em provas, desempenho recente do aluno e tempo sem revisão. Áreas priorizadas sobem na fila.
- **Registro de revisão** — o aluno informa quantas questões acertou; o app atualiza o desempenho dele no assunto.
- **Streak de dias consecutivos** — contador de dias seguidos estudando, com recorde histórico.
- **Freezes de proteção** — o aluno acumula até 2 proteções por semana que evitam o streak ser quebrado em dias que não foi possível estudar.
- **Recuperação de dias perdidos** — se o aluno ficou dias sem abrir o app, o sistema atualiza o histórico automaticamente ao voltar.
- **Desfazer revisão** — permite corrigir um registro feito por engano.
- **Adiar ou pular assuntos** — flexibilidade para não travar o dia quando um assunto específico não é possível revisar.
- **Catálogo navegável** — árvore de assuntos com busca e ativação individual.
- **Tela de progresso** — visão consolidada do desempenho por área, com alertas de assuntos neglicenciados.
- **Configurações editáveis** — meta diária, áreas de foco e fuso horário podem ser alterados a qualquer momento.

---

## O que ainda não está no produto

- As **questões em si** não estão no app — o sistema diz o que estudar, mas o aluno precisa buscar as questões em outra fonte.
- **Notificações** — o app não avisa o aluno quando está na hora de estudar.
- **Gráficos de evolução** — não existe ainda uma visualização histórica do desempenho ao longo do tempo.
