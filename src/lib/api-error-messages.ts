const MESSAGES: Record<string, string> = {
  unauthorized: 'Sua sessão expirou. Entre de novo.',
  forbidden: 'Não foi possível confirmar a origem do pedido. Atualize a página e tente de novo.',
  not_found: 'Não encontramos esse item. Atualize a página.',
  already_in_plan: 'Esse assunto já está no plano de hoje.',
  plan_not_open: 'O plano de hoje ainda não foi aberto. Atualize a página.',
  subject_not_active: 'Ative esse assunto no catálogo antes de adicioná-lo.',
  no_questions_match: 'Nenhuma questão encontrada com esses filtros.',
};

export function describeApiError(error: unknown, fallback: string): string {
  if (error instanceof TypeError) {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.';
  }
  if (error instanceof Error && Object.hasOwn(MESSAGES, error.message)) {
    return MESSAGES[error.message];
  }
  return fallback;
}
