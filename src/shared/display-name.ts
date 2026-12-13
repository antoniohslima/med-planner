export function displayNameFromEmail(email: string): string {
  const local = email.split('@')[0] ?? '';
  return (
    local
      .split(/[.\-_+]/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ') || 'Estudante'
  );
}

export function storedDisplayName(
  stored: string | null | undefined,
): string | null {
  const trimmed = stored?.trim();
  return trimmed ? trimmed : null;
}

export function resolveDisplayName(
  stored: string | null | undefined,
  email: string,
): string {
  return storedDisplayName(stored) ?? displayNameFromEmail(email);
}

// Greeting name rule (Pedro, 2026-12-13): the saved display name wins.
// Without one, derive from the email — first name whenever identifiable,
// plus the first surname ONLY when it is fully written in the email.
// Initials never become a surname (pedrolc@ -> "Pedro", never "Pedro Lc"),
// and when no first name is safely identifiable the greeting stands alone
// instead of showing a glued/ugly derivation. Glued emails
// (pedrolunacarvalho@) are segmented against the short lists below of
// frequent Brazilian first names and surnames; names outside the lists
// simply fall back to first-name-only or no name — never a wrong surname.
const FIRST_NAMES: Record<string, string> = {
  adriana: 'Adriana', alan: 'Alan', alberto: 'Alberto', alessandra: 'Alessandra',
  alexandre: 'Alexandre', alice: 'Alice', aline: 'Aline', amanda: 'Amanda',
  ana: 'Ana', andre: 'André', andrea: 'Andrea', antonio: 'Antônio',
  arthur: 'Arthur', barbara: 'Bárbara', beatriz: 'Beatriz', bernardo: 'Bernardo',
  bianca: 'Bianca', bruna: 'Bruna', bruno: 'Bruno', caio: 'Caio',
  camila: 'Camila', carla: 'Carla', carlos: 'Carlos', carolina: 'Carolina',
  catarina: 'Catarina', cecilia: 'Cecília', clara: 'Clara', claudia: 'Cláudia',
  cristiano: 'Cristiano', cristina: 'Cristina', daniel: 'Daniel', daniela: 'Daniela',
  davi: 'Davi', debora: 'Débora', diego: 'Diego', eduardo: 'Eduardo',
  elisa: 'Elisa', elizabeth: 'Elizabeth', emanuel: 'Emanuel', enzo: 'Enzo',
  erica: 'Érica', fabiana: 'Fabiana', fabio: 'Fábio', felipe: 'Felipe',
  fernanda: 'Fernanda', fernando: 'Fernando', francisco: 'Francisco',
  gabriel: 'Gabriel', gabriela: 'Gabriela', giovanna: 'Giovanna',
  guilherme: 'Guilherme', gustavo: 'Gustavo', heitor: 'Heitor', helena: 'Helena',
  henrique: 'Henrique', hugo: 'Hugo', igor: 'Igor', isabela: 'Isabela',
  isabella: 'Isabella', ivan: 'Ivan', janaina: 'Janaína', jessica: 'Jéssica',
  joana: 'Joana', joao: 'João', jorge: 'Jorge', jose: 'José', julia: 'Júlia',
  juliana: 'Juliana', julio: 'Júlio', karina: 'Karina', lais: 'Laís',
  larissa: 'Larissa', laura: 'Laura', leandro: 'Leandro', leonardo: 'Leonardo',
  leticia: 'Letícia', ligia: 'Lígia', livia: 'Lívia', lorena: 'Lorena',
  lucas: 'Lucas', lucia: 'Lúcia', luciana: 'Luciana', luciano: 'Luciano',
  luis: 'Luís', luiz: 'Luiz', luiza: 'Luiza', manuela: 'Manuela',
  marcela: 'Marcela', marcelo: 'Marcelo', marcia: 'Márcia', marcio: 'Márcio',
  marcos: 'Marcos', margarida: 'Margarida', maria: 'Maria', mariana: 'Mariana',
  marina: 'Marina', mario: 'Mário', mateus: 'Mateus', matheus: 'Matheus',
  mauricio: 'Maurício', melissa: 'Melissa', miguel: 'Miguel', milena: 'Milena',
  monica: 'Mônica', natalia: 'Natália', nathalia: 'Nathalia', nelson: 'Nelson',
  nicolas: 'Nicolas', nicole: 'Nicole', otavio: 'Otávio', patricia: 'Patrícia',
  paula: 'Paula', paulo: 'Paulo', pedro: 'Pedro', pietra: 'Pietra',
  priscila: 'Priscila', rafael: 'Rafael', rafaela: 'Rafaela', raissa: 'Raíssa',
  ramiro: 'Ramiro', raquel: 'Raquel', rebeca: 'Rebeca', regina: 'Regina',
  renan: 'Renan', renata: 'Renata', renato: 'Renato', ricardo: 'Ricardo',
  rita: 'Rita', roberta: 'Roberta', roberto: 'Roberto', rodrigo: 'Rodrigo',
  rogerio: 'Rogério', romulo: 'Rômulo', ronaldo: 'Ronaldo', rosa: 'Rosa',
  rosana: 'Rosana', rubens: 'Rubens', sabrina: 'Sabrina', samuel: 'Samuel',
  sandra: 'Sandra', sergio: 'Sérgio', silvia: 'Sílvia', simone: 'Simone',
  sofia: 'Sofia', sonia: 'Sônia', stephanie: 'Stephanie', suzana: 'Suzana',
  tais: 'Taís', talita: 'Talita', tamires: 'Tamires', tatiana: 'Tatiana',
  teresa: 'Teresa', thais: 'Thaís', thiago: 'Thiago', tiago: 'Tiago',
  valentina: 'Valentina', vanessa: 'Vanessa', vera: 'Vera', victor: 'Victor',
  vinicius: 'Vinícius', vitor: 'Vitor', vitoria: 'Vitória', viviane: 'Viviane',
  walter: 'Walter', wellington: 'Wellington', wesley: 'Wesley',
  william: 'William', yasmin: 'Yasmin', yuri: 'Yuri',
};

const SURNAMES: Record<string, string> = {
  aguiar: 'Aguiar', albuquerque: 'Albuquerque', almeida: 'Almeida',
  alves: 'Alves', amaral: 'Amaral', andrade: 'Andrade', antunes: 'Antunes',
  araujo: 'Araújo', azevedo: 'Azevedo', barbosa: 'Barbosa', barreto: 'Barreto',
  barros: 'Barros', bastos: 'Bastos', batista: 'Batista', borges: 'Borges',
  braga: 'Braga', brandao: 'Brandão', brito: 'Brito', bueno: 'Bueno',
  cabral: 'Cabral', caldas: 'Caldas', camargo: 'Camargo', campos: 'Campos',
  cardoso: 'Cardoso', carneiro: 'Carneiro', carvalho: 'Carvalho',
  castro: 'Castro', cavalcante: 'Cavalcante', cavalcanti: 'Cavalcanti',
  chagas: 'Chagas', coelho: 'Coelho', correa: 'Corrêa', correia: 'Correia',
  costa: 'Costa', coutinho: 'Coutinho', couto: 'Couto', cruz: 'Cruz',
  cunha: 'Cunha', dantas: 'Dantas', dias: 'Dias', diniz: 'Diniz',
  duarte: 'Duarte', esteves: 'Esteves', falcao: 'Falcão', farias: 'Farias',
  fernandes: 'Fernandes', ferraz: 'Ferraz', ferreira: 'Ferreira',
  figueiredo: 'Figueiredo', fonseca: 'Fonseca', fontoura: 'Fontoura',
  fraga: 'Fraga', franca: 'França', freire: 'Freire', freitas: 'Freitas',
  furtado: 'Furtado', galvao: 'Galvão', garcia: 'Garcia', gomes: 'Gomes',
  goncalves: 'Gonçalves', gonzaga: 'Gonzaga', gouveia: 'Gouveia',
  guedes: 'Guedes', guerra: 'Guerra', guimaraes: 'Guimarães',
  gusmao: 'Gusmão', henriques: 'Henriques', holanda: 'Holanda',
  jesus: 'Jesus', jordao: 'Jordão', lacerda: 'Lacerda', leite: 'Leite',
  lemos: 'Lemos', lima: 'Lima', lins: 'Lins', lisboa: 'Lisboa',
  lobato: 'Lobato', lopes: 'Lopes', loureiro: 'Loureiro', luna: 'Luna',
  macedo: 'Macedo', machado: 'Machado', maciel: 'Maciel', madureira: 'Madureira',
  magalhaes: 'Magalhães', maia: 'Maia', marques: 'Marques',
  martins: 'Martins', mascarenhas: 'Mascarenhas',
  matos: 'Matos', mattos: 'Mattos', medeiros: 'Medeiros', melo: 'Melo',
  mello: 'Mello', mendes: 'Mendes', mendonca: 'Mendonça', menezes: 'Menezes',
  mesquita: 'Mesquita', miranda: 'Miranda', monteiro: 'Monteiro',
  moraes: 'Moraes', morais: 'Morais', moreira: 'Moreira', mota: 'Mota',
  moura: 'Moura', nascimento: 'Nascimento', neves: 'Neves', nobre: 'Nobre',
  nogueira: 'Nogueira', noronha: 'Noronha', nunes: 'Nunes', oliveira: 'Oliveira',
  padilha: 'Padilha', paes: 'Paes', paixao: 'Paixão', peixoto: 'Peixoto',
  pereira: 'Pereira', pessoa: 'Pessoa', pimenta: 'Pimenta', pinheiro: 'Pinheiro',
  pinto: 'Pinto', pires: 'Pires', pontes: 'Pontes', porto: 'Porto',
  prado: 'Prado', queiroz: 'Queiroz', quintela: 'Quintela', ramos: 'Ramos',
  rangel: 'Rangel', reis: 'Reis', resende: 'Resende', rezende: 'Rezende',
  ribeiro: 'Ribeiro', rocha: 'Rocha', rodrigues: 'Rodrigues',
  rosario: 'Rosário', sales: 'Sales', sampaio: 'Sampaio', santana: 'Santana',
  santos: 'Santos', saraiva: 'Saraiva', seabra: 'Seabra', serra: 'Serra',
  silva: 'Silva', silveira: 'Silveira', simoes: 'Simões', siqueira: 'Siqueira',
  soares: 'Soares', sobral: 'Sobral', sousa: 'Sousa', souza: 'Souza',
  tavares: 'Tavares', teixeira: 'Teixeira', teles: 'Teles', telles: 'Telles',
  tenorio: 'Tenório', toledo: 'Toledo', torres: 'Torres', trindade: 'Trindade',
  valenca: 'Valença', valente: 'Valente', varela: 'Varela', vargas: 'Vargas',
  vasconcelos: 'Vasconcelos', vasques: 'Vasques', vaz: 'Vaz', veiga: 'Veiga',
  veloso: 'Veloso', ventura: 'Ventura', veras: 'Veras', viana: 'Viana',
  vianna: 'Vianna', vieira: 'Vieira', vila: 'Vila', vilela: 'Vilela',
  xavier: 'Xavier', zanetti: 'Zanetti',
};

function normalizeToken(token: string): string {
  return token
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
}

// A surname counts as "fully written" only when it is a known surname,
// separated or glued. Unknown remainders never qualify, so initials and
// random words stay out of the greeting.
function surnameFromToken(token: string): string | null {
  if (token.length < 3) return null;
  return SURNAMES[token] ?? null;
}

function greetingNameFromGlued(token: string): string | null {
  const exact = FIRST_NAMES[token];
  if (exact) return exact;

  // Longest known first name that prefixes the token; the remainder decides
  // whether a surname is fully written or only initials follow.
  let best: string | null = null;
  for (const name of Object.keys(FIRST_NAMES)) {
    if (token.startsWith(name) && (!best || name.length > best.length)) {
      best = name;
    }
  }
  if (!best) return null;

  const first = FIRST_NAMES[best];
  const rest = token.slice(best.length);
  if (rest.length <= 2) return first;

  let surname: string | null = null;
  for (const candidate of Object.keys(SURNAMES)) {
    if (
      rest.startsWith(candidate) &&
      (!surname || candidate.length > surname.length)
    ) {
      surname = candidate;
    }
  }
  return surname ? `${first} ${SURNAMES[surname]}` : first;
}

export function greetingNameFromEmail(email: string): string | null {
  const local = (email.split('@')[0] ?? '').split('+')[0] ?? '';
  const tokens = local
    .split(/[.\-_]/)
    .map(normalizeToken)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  if (tokens.length === 1) return greetingNameFromGlued(tokens[0]);

  const first = FIRST_NAMES[tokens[0]];
  if (!first) return null;
  for (const token of tokens.slice(1)) {
    const surname = surnameFromToken(token);
    if (surname) return `${first} ${surname}`;
  }
  return first;
}

export function resolveGreetingName(
  stored: string | null | undefined,
  email: string,
): string | null {
  return storedDisplayName(stored) ?? greetingNameFromEmail(email);
}
