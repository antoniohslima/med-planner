/**
 * Generates catalog nodes for Clínica Médica (cm) and Clínica Cirúrgica (cc)
 * from the structured data below, then rewrites catalog/tree.json with the
 * existing PED+GO nodes preserved and the two new areas appended.
 *
 * Run with: `npx tsx scripts/generate-cm-cc-catalog.ts`
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const TREE_PATH = path.resolve(process.cwd(), 'catalog/tree.json');

const TIER: Record<number, { weight: number; incidence: number }> = {
  4: { weight: 5, incidence: 4 },
  3: { weight: 4, incidence: 3 },
  2: { weight: 3, incidence: 2 },
  1: { weight: 2, incidence: 1 },
};

interface SubjectEntry {
  name: string;
  tier: number;
}

interface SubgrupoEntry {
  name: string;
  subjects: SubjectEntry[];
}

interface SistemaEntry {
  name: string;
  directSubjects?: SubjectEntry[];
  subgrupos?: SubgrupoEntry[];
}

interface AreaDef {
  id: string;
  name: string;
  sistemas: SistemaEntry[];
}

function slugify(v: string): string {
  return v
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface Node {
  id: string;
  parent_id: string | null;
  name: string;
  weight?: number;
  incidence?: number;
}

function buildNodes(area: AreaDef): Node[] {
  const nodes: Node[] = [];
  const areaId = area.id;
  nodes.push({ id: areaId, parent_id: null, name: area.name });

  for (const sistema of area.sistemas) {
    const sistemaId = `${areaId}-${slugify(sistema.name)}`;
    nodes.push({ id: sistemaId, parent_id: areaId, name: sistema.name });

    for (const s of sistema.directSubjects ?? []) {
      const { weight, incidence } = TIER[s.tier];
      nodes.push({
        id: `${sistemaId}-${slugify(s.name)}`,
        parent_id: sistemaId,
        name: s.name,
        weight,
        incidence,
      });
    }

    for (const sub of sistema.subgrupos ?? []) {
      const subId = `${sistemaId}-${slugify(sub.name)}`;
      nodes.push({ id: subId, parent_id: sistemaId, name: sub.name });
      for (const s of sub.subjects) {
        const { weight, incidence } = TIER[s.tier];
        nodes.push({
          id: `${subId}-${slugify(s.name)}`,
          parent_id: subId,
          name: s.name,
          weight,
          incidence,
        });
      }
    }
  }

  return nodes;
}

// ─── CLÍNICA MÉDICA ───────────────────────────────────────────────────────────

const CM: AreaDef = {
  id: 'cm',
  name: 'Clínica Médica',
  sistemas: [
    {
      name: 'Cardiologia',
      directSubjects: [
        { name: 'Síndrome Coronariana Aguda', tier: 4 },
        { name: 'Dislipidemia', tier: 3 },
        { name: 'Eletrocardiograma', tier: 3 },
        { name: 'Cardiomiopatias', tier: 2 },
        { name: 'Miocardite', tier: 2 },
        { name: 'Síndrome Coronariana Crônica', tier: 2 },
        { name: 'Anatomia e Fisiologia Cardiovascular', tier: 1 },
        { name: 'Choque Cardiogênico', tier: 1 },
        { name: 'Classificação e Hemodinâmica do Choque', tier: 1 },
        { name: 'Estratificação de Risco Cardiovascular', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Distúrbios do Ritmo',
          subjects: [
            { name: 'Fibrilação Atrial', tier: 4 },
            { name: 'Taquiarritmias', tier: 4 },
            { name: 'Abordagem da Síncope', tier: 3 },
            { name: 'Advanced Cardiac Life Support (ACLS)', tier: 3 },
            { name: 'Bradiarritmias', tier: 3 },
            { name: 'Flutter Atrial', tier: 1 },
          ],
        },
        {
          name: 'Doenças do Pericárdio',
          subjects: [
            { name: 'Pericardite Aguda', tier: 3 },
            { name: 'Tamponamento Cardíaco', tier: 2 },
          ],
        },
      ],
    },
    {
      name: 'Hipertensão Arterial Sistêmica',
      directSubjects: [
        { name: 'Tratamento - HAS', tier: 4 },
        { name: 'Hipertensão Arterial Sistêmica Secundária', tier: 3 },
        { name: 'Hipertensão no Adulto', tier: 3 },
        { name: 'Hipertensão — Urgências e Emergências', tier: 3 },
        { name: 'Feocromocitoma & Paraganglioma', tier: 1 },
        { name: 'Hipertensão Resistente e Refratária', tier: 1 },
      ],
    },
    {
      name: 'Insuficiência Cardíaca',
      directSubjects: [
        { name: 'Insuficiência Cardíaca Ambulatorial', tier: 4 },
        { name: 'Insuficiência Cardíaca Descompensada', tier: 3 },
        { name: 'Transplante Cardíaco', tier: 1 },
      ],
    },
    {
      name: 'Valvopatias',
      directSubjects: [
        { name: 'Doenças Valvares', tier: 4 },
        { name: 'Endocardite Infecciosa', tier: 3 },
      ],
    },
    {
      name: 'Endocrinologia',
      directSubjects: [
        { name: 'Obesidade e Síndrome Metabólica', tier: 2 },
        { name: 'Neoplasia Endócrina Múltipla', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Diabetes Mellitus',
          subjects: [
            { name: 'Cetoacidose Diabética e Estado Hiperglicêmico Hiperosmolar', tier: 4 },
            { name: 'DM 2 - Tratamento sem Insulina', tier: 4 },
            { name: 'Complicações Crônicas do DM', tier: 3 },
            { name: 'DM 2 - Clínica e Diagnóstico', tier: 3 },
            { name: 'DM 2 - Insulina', tier: 3 },
            { name: 'Doença Renal Diabética', tier: 3 },
            { name: 'DM 1', tier: 2 },
            { name: 'Pé Diabético', tier: 2 },
            { name: 'Pré-Diabetes', tier: 2 },
            { name: 'Hipoglicemia', tier: 1 },
          ],
        },
        {
          name: 'Tireoide',
          subjects: [
            { name: 'Hipertireoidismo', tier: 4 },
            { name: 'Hipotireoidismo', tier: 3 },
            { name: 'Hipotireoidismo Subclínico', tier: 2 },
            { name: 'Tireoidite Subaguda', tier: 1 },
          ],
        },
        {
          name: 'Adrenal',
          subjects: [
            { name: 'Distúrbios do Cortisol', tier: 3 },
            { name: 'Distúrbios da Aldosterona', tier: 1 },
            { name: 'Incidentaloma Adrenal', tier: 1 },
          ],
        },
        {
          name: 'Paratireoide e Metabolismo Ósseo',
          subjects: [
            { name: 'Distúrbios do Cálcio', tier: 3 },
            { name: 'Hiperparatireoidismo Primário', tier: 3 },
            { name: 'Osteoporose', tier: 3 },
            { name: 'Distúrbios da Vitamina D', tier: 2 },
            { name: 'Distúrbios do Magnésio', tier: 1 },
            { name: 'Hipoparatireoidismo', tier: 1 },
          ],
        },
        {
          name: 'Hipófise',
          subjects: [
            { name: 'Hiperprolactinemia', tier: 2 },
            { name: 'Adenomas Hipofisários', tier: 1 },
            { name: 'Deficiência de Arginina Vasopressina', tier: 1 },
            { name: 'Distúrbios do GH', tier: 1 },
            { name: 'Hipopituitarismo', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Dermatologia',
      directSubjects: [
        { name: 'Eritema Nodoso', tier: 1 },
        { name: 'Princípios da Dermatologia', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Câncer de Pele',
          subjects: [
            { name: 'Carcinoma Basocelular', tier: 3 },
            { name: 'Melanoma', tier: 3 },
            { name: 'Carcinoma Espinocelular', tier: 1 },
          ],
        },
        {
          name: 'Dermatites Eczematosas',
          subjects: [
            { name: 'Dermatite Atópica', tier: 3 },
            { name: 'Dermatite de Contato', tier: 1 },
            { name: 'Dermatite de Fralda', tier: 1 },
            { name: 'Dermatite Seborreica', tier: 1 },
          ],
        },
        {
          name: 'Dermatoses Infecciosas',
          subjects: [
            { name: 'Dermatoses Virais', tier: 3 },
            { name: 'Dermatoses Fúngicas', tier: 2 },
            { name: 'Dermatoses Parasitárias', tier: 2 },
            { name: 'Dermatoses Bacterianas', tier: 1 },
          ],
        },
        {
          name: 'Dermatoses Papuloescamosas',
          subjects: [{ name: 'Psoríase', tier: 1 }],
        },
        {
          name: 'Dermatoses Vesicobolhosas',
          subjects: [
            { name: 'Pênfigo', tier: 1 },
            { name: 'Penfigoide Bolhoso', tier: 1 },
          ],
        },
        {
          name: 'Outras Dermatoses',
          subjects: [
            { name: 'Acne', tier: 1 },
            { name: 'Anexos da Pele', tier: 1 },
            { name: 'Hidradenite Supurativa', tier: 1 },
            { name: 'Miliária', tier: 1 },
            { name: 'Neurofibromatose', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Alergia e Imunologia',
      directSubjects: [
        { name: 'Imunodeficiências Primárias', tier: 3 },
        { name: 'Anafilaxia', tier: 1 },
        { name: 'Angioedema', tier: 1 },
        { name: 'Imunologia Básica', tier: 1 },
        { name: 'Reações de Hipersensibilidade', tier: 1 },
        { name: 'Urticária', tier: 1 },
      ],
    },
    {
      name: 'Exposições Ambientais',
      directSubjects: [{ name: 'Mordedura de Animais', tier: 2 }],
      subgrupos: [
        {
          name: 'Acidentes com Animais Peçonhentos',
          subjects: [
            { name: 'Acidentes Ofídicos', tier: 3 },
            { name: 'Acidente Escorpiônico', tier: 2 },
            { name: 'Acidentes com Aracnídeos', tier: 1 },
            { name: 'Acidentes por Animais Marinhos', tier: 1 },
            { name: 'Acidentes por Himenópteros', tier: 1 },
          ],
        },
        {
          name: 'Intoxicações Exógenas',
          subjects: [
            { name: 'Manejo de Intoxicações', tier: 3 },
            { name: 'Síndrome Colinérgica & Intoxicação por Carbamatos e Organofosforados', tier: 3 },
            { name: 'Intoxicação por Opioides', tier: 2 },
            { name: 'Intoxicação por Paracetamol', tier: 2 },
            { name: 'Intoxicação Digitálica', tier: 1 },
            { name: 'Intoxicação por Antidepressivos Tricíclicos', tier: 1 },
            { name: 'Intoxicação por Benzeno', tier: 1 },
            { name: 'Intoxicação por Benzodiazepínicos', tier: 1 },
            { name: 'Intoxicação por Lítio', tier: 1 },
            { name: 'Intoxicação por Metanol e Etilenoglicol', tier: 1 },
            { name: 'Intoxicações por Metais Pesados', tier: 1 },
            { name: 'Síndrome Adrenérgica', tier: 1 },
            { name: 'Síndrome Anticolinérgica', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Gastroenterologia',
      directSubjects: [
        { name: 'Doença Inflamatória Intestinal', tier: 4 },
        { name: 'Anatomia e Fisiologia Gastrointestinal', tier: 3 },
        { name: 'Diarreia Aguda e Crônica', tier: 3 },
        { name: 'Síndrome do Intestino Irritável', tier: 3 },
        { name: 'Transtornos Disabsortivos', tier: 3 },
        { name: 'Dispepsia', tier: 2 },
        { name: 'Esofagites', tier: 2 },
        { name: 'Pancreatite Crônica', tier: 2 },
        { name: 'Diagnóstico Diferencial da Dor Abdominal', tier: 1 },
        { name: 'Disfagia', tier: 1 },
        { name: 'Endoscopia Digestiva Alta', tier: 1 },
        { name: 'Gastrite Atrófica Autoimune', tier: 1 },
        { name: 'Intolerância à Lactose', tier: 1 },
        { name: 'Profilaxia de Úlcera de Estresse', tier: 1 },
        { name: 'Síndrome Carcinoide', tier: 1 },
        { name: 'Supercrescimento Bacteriano do Intestino Delgado (SIBO)', tier: 1 },
      ],
    },
    {
      name: 'Geriatria',
      directSubjects: [
        { name: 'Delirium', tier: 4 },
        { name: 'Cuidados Paliativos', tier: 3 },
        { name: 'Idoso Frágil & Polifarmácia', tier: 3 },
        { name: 'Avaliação Multidimensional do Idoso', tier: 2 },
        { name: 'Prevenção de Quedas', tier: 2 },
        { name: 'Atendimento ao Idoso Vítima de Violência', tier: 1 },
        { name: 'Depressão no Idoso', tier: 1 },
        { name: 'Fisiologia do Envelhecimento', tier: 1 },
      ],
    },
    {
      name: 'Hematologia',
      directSubjects: [
        { name: 'Trombose Venosa Profunda', tier: 3 },
        { name: 'Avaliação do Hemograma', tier: 2 },
        { name: 'Reações Transfusionais', tier: 2 },
        { name: 'Hemoterapia', tier: 1 },
        { name: 'Porfirias', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Anemias',
          subjects: [
            { name: 'Anemia Ferropriva no Adulto e na Criança', tier: 4 },
            { name: 'Anemia Megaloblástica', tier: 3 },
            { name: 'Anemia da Doença Crônica', tier: 2 },
            { name: 'Deficiência de G6PD', tier: 2 },
            { name: 'Anemia Fisiológica da Infância', tier: 1 },
            { name: 'Anemia Sideroblástica', tier: 1 },
            { name: 'Anemias Autoimunes', tier: 1 },
            { name: 'Conceitos Gerais de Anemia', tier: 1 },
          ],
        },
        {
          name: 'Anemias Hemolíticas',
          subjects: [
            { name: 'Abordagem Diagnóstica da Anemia Hemolítica', tier: 1 },
            { name: 'Anemias Microangiopáticas (SHU e PTT e CIVD)', tier: 1 },
          ],
        },
        {
          name: 'Hemoglobinopatias',
          subjects: [
            { name: 'Doença Falciforme', tier: 4 },
            { name: 'Talassemias', tier: 3 },
          ],
        },
        {
          name: 'Distúrbios da Hemostasia',
          subjects: [
            { name: 'Anticoagulação e sua Reversão', tier: 3 },
            { name: 'Púrpura Trombocitopênica Imune (PTI)', tier: 3 },
            { name: 'Hemofilias', tier: 2 },
            { name: 'Trombofilias', tier: 2 },
            { name: 'Doença de von Willebrand', tier: 1 },
            { name: 'Hemostasia Primária e Secundária', tier: 1 },
            { name: 'Púrpura Trombocitopênica Trombótica (PTT)', tier: 1 },
            { name: 'Trombocitopenia Induzida por Heparina', tier: 1 },
          ],
        },
        {
          name: 'Oncohematologia',
          subjects: [
            { name: 'Emergências Oncológicas', tier: 3 },
            { name: 'Leucemias', tier: 3 },
            { name: 'Linfomas', tier: 3 },
            { name: 'Mieloma Múltiplo', tier: 3 },
            { name: 'Linfohistiocitose Hemofagocítica', tier: 1 },
            { name: 'Outras Gamopatias Monoclonais', tier: 1 },
            { name: 'Policitemia Vera', tier: 1 },
            { name: 'Princípios da Oncologia', tier: 1 },
            { name: 'Síndromes de Predisposição Hereditária ao Câncer', tier: 1 },
            { name: 'Síndromes Mielodisplásicas', tier: 1 },
            { name: 'Síndromes Mieloproliferativas', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Hepatologia',
      directSubjects: [
        { name: 'Cirrose', tier: 2 },
        { name: 'Insuficiência Hepática Aguda', tier: 1 },
        { name: 'Transplante Hepático', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Aspectos Anatômicos e Fisiológicos',
          subjects: [
            { name: 'Abordagem Geral da Icterícia', tier: 1 },
            { name: 'Abordagem Geral das Hepatopatias', tier: 1 },
            { name: 'Metabolismo da Bilirrubina & Icterícias não-obstrutivas', tier: 1 },
          ],
        },
        {
          name: 'Hepatites Virais',
          subjects: [
            { name: 'Hepatite B', tier: 3 },
            { name: 'Hepatite C', tier: 3 },
            { name: 'Hepatite A', tier: 2 },
            { name: 'Diagnóstico Diferencial das Hepatites Virais', tier: 1 },
          ],
        },
        {
          name: 'Insuficiência Hepática – Complicações',
          subjects: [
            { name: 'Hipertensão Portal', tier: 3 },
            { name: 'Peritonite Bacteriana Espontânea', tier: 3 },
            { name: 'Ascite', tier: 2 },
            { name: 'Encefalopatia Hepática', tier: 2 },
            { name: 'Síndrome Hepatorrenal', tier: 2 },
            { name: 'Hidrotórax Hepático', tier: 1 },
            { name: 'Peritonite Bacteriana Secundária', tier: 1 },
          ],
        },
        {
          name: 'Tumores Hepáticos',
          subjects: [
            { name: 'Carcinoma Hepatocelular', tier: 3 },
            { name: 'Tumores Hepáticos Benignos', tier: 3 },
            { name: 'Abscessos Hepáticos', tier: 1 },
            { name: 'Lesões Císticas do Fígado e Via Biliar', tier: 1 },
            { name: 'Metástases Hepáticas', tier: 1 },
          ],
        },
        {
          name: 'Outras Hepatopatias',
          subjects: [
            { name: 'Colangite Biliar Primária', tier: 2 },
            { name: 'Colangite Esclerosante Primária', tier: 2 },
            { name: 'Hepatite Alcoólica', tier: 2 },
            { name: 'Doença de Wilson', tier: 1 },
            { name: 'Doença Hepática Esteatótica Associada à Disfunção Metabólica', tier: 1 },
            { name: 'Hemocromatose Hereditária', tier: 1 },
            { name: 'Hepatite Autoimune', tier: 1 },
            { name: 'Hepatite Isquêmica', tier: 1 },
            { name: 'Lesão Hepática Induzida por Drogas', tier: 1 },
            { name: 'Síndrome de Budd-Chiari', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Infectologia',
      directSubjects: [
        { name: 'Infecção do Trato Urinário', tier: 4 },
        { name: 'Sepse e Choque Séptico', tier: 4 },
        { name: 'Hanseníase', tier: 3 },
        { name: 'Infecções de Pele e Partes Moles', tier: 3 },
        { name: 'Vacinas', tier: 3 },
        { name: 'Botulismo', tier: 1 },
        { name: 'Tétano', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Arboviroses',
          subjects: [
            { name: 'Dengue', tier: 4 },
            { name: 'Chikungunya', tier: 3 },
            { name: 'Febre Amarela', tier: 2 },
            { name: 'Diagnóstico Diferencial das Arboviroses', tier: 1 },
            { name: 'Febre Mayaro', tier: 1 },
            { name: 'Febre Oropouche', tier: 1 },
            { name: 'Malária', tier: 1 },
            { name: 'Zika', tier: 1 },
          ],
        },
        {
          name: 'Infecções do Sistema Nervoso Central',
          subjects: [
            { name: 'Meningites em Adultos', tier: 4 },
            { name: 'Encefalite Herpética', tier: 2 },
            { name: 'Raiva Humana', tier: 2 },
            { name: 'Encefalite Viral', tier: 1 },
            { name: 'Meningite Tuberculosa', tier: 1 },
            { name: 'Neurossífilis', tier: 1 },
            { name: 'Polio', tier: 1 },
          ],
        },
        {
          name: 'Pneumonia',
          subjects: [
            { name: 'Pneumonia Adquirida na Comunidade', tier: 4 },
            { name: 'Abscesso Pulmonar', tier: 1 },
            { name: 'Pneumonia Associada a Cuidados de Saúde', tier: 1 },
            { name: 'Pneumonite Aspirativa', tier: 1 },
          ],
        },
        {
          name: 'Úlceras Genitais',
          subjects: [
            { name: 'Sífilis', tier: 4 },
            { name: 'Herpes Genital', tier: 3 },
            { name: 'Diagnóstico Diferencial das Úlceras Genitais', tier: 2 },
            { name: 'Cancro Mole', tier: 1 },
            { name: 'Donovanose', tier: 1 },
            { name: 'Linfogranuloma Venéreo', tier: 1 },
          ],
        },
        {
          name: 'Herpes',
          subjects: [
            { name: 'Herpes-Zóster', tier: 3 },
            { name: 'Herpes Simplex', tier: 1 },
          ],
        },
        {
          name: 'HIV e Aids',
          subjects: [
            { name: 'AIDS e Profilaxia de Infecções Oportunistas', tier: 3 },
            { name: 'HIV — Manejo', tier: 3 },
            { name: 'HIV — PEP e PrEP', tier: 3 },
            { name: 'Epidemiologia do HIV', tier: 1 },
            { name: 'HIV — Clínica & Diagnóstico', tier: 1 },
          ],
        },
        {
          name: 'Infecções de Vias Aéreas Superiores',
          subjects: [
            { name: 'Mononucleose & Epstein Barr', tier: 3 },
            { name: 'Resfriado Comum', tier: 2 },
            { name: 'Rinossinusite', tier: 2 },
            { name: 'Síndrome Gripal & SRAG', tier: 2 },
            { name: 'Faringite Aguda', tier: 1 },
          ],
        },
        {
          name: 'Infecções Nosocomiais',
          subjects: [
            { name: 'Infecção de Corrente Sanguínea Associada à Cateter', tier: 3 },
            { name: 'Infecção por Clostridioides difficile', tier: 3 },
            { name: 'Segurança do Profissional da Saúde', tier: 3 },
            { name: 'Pneumonia Associada ao Ventilador', tier: 1 },
            { name: 'Pneumonia Hospitalar', tier: 1 },
          ],
        },
        {
          name: 'Infecções por Clamídia e Gonorreia',
          subjects: [
            { name: 'Cervicite & Uretrite & Epididimite & Proctite', tier: 3 },
            { name: 'Tracoma', tier: 1 },
          ],
        },
        {
          name: 'Infecções Respiratórias',
          subjects: [
            { name: 'COVID-19', tier: 3 },
            { name: 'Difteria', tier: 1 },
            { name: 'Varíola e Mpox', tier: 1 },
          ],
        },
        {
          name: 'Infecções Transmitidas por Artrópodes',
          subjects: [
            { name: 'Leishmaniose', tier: 3 },
            { name: 'Doença de Chagas', tier: 1 },
          ],
        },
        {
          name: 'Síndromes Febris',
          subjects: [
            { name: 'Leptospirose', tier: 3 },
            { name: 'Diagnóstico Diferencial das Síndromes Febris', tier: 2 },
            { name: 'Febre Maculosa', tier: 2 },
            { name: 'Brucelose', tier: 1 },
            { name: 'Doença de Lyme', tier: 1 },
            { name: 'Ebola', tier: 1 },
            { name: 'Febre Tifoide', tier: 1 },
            { name: 'Infecção pelo CMV', tier: 1 },
            { name: 'Toxoplasmose', tier: 1 },
          ],
        },
        {
          name: 'Tuberculose',
          subjects: [
            { name: 'Diagnóstico da Tuberculose', tier: 3 },
            { name: 'Infecção Latente por Tuberculose (ILTB)', tier: 3 },
            { name: 'Tratamento da Tuberculose', tier: 3 },
            { name: 'Ações de Controle da Tuberculose', tier: 2 },
            { name: 'Tuberculose Miliar e Extrapulmonar', tier: 2 },
          ],
        },
        {
          name: 'Fundamentos da Antibioticoterapia',
          subjects: [
            { name: 'Betalactâmicos', tier: 1 },
            { name: 'Efeitos Adversos da Antibioticoterapia', tier: 1 },
            { name: 'Glicopeptídeos e Lipoglicopeptídeos', tier: 1 },
            { name: 'Princípios da Antibioticoterapia', tier: 1 },
            { name: 'Tratamento de Infecções por Bactérias Multirresistentes', tier: 1 },
          ],
        },
        {
          name: 'Infecções Fúngicas',
          subjects: [
            { name: 'Esporotricose', tier: 2 },
            { name: 'Aspergilose', tier: 1 },
            { name: 'Candidíase', tier: 1 },
            { name: 'Criptococose', tier: 1 },
            { name: 'Paracoccidioidomicose', tier: 1 },
            { name: 'Pneumocistose', tier: 1 },
          ],
        },
        {
          name: 'Infecções Gastrointestinais',
          subjects: [{ name: 'Cólera', tier: 1 }],
        },
        {
          name: 'Infecções Sexualmente Transmissíveis',
          subjects: [
            { name: 'Abordagem Geral das Infecções Sexualmente Transmissíveis', tier: 2 },
          ],
        },
        {
          name: 'Parasitoses',
          subjects: [
            { name: 'Esquistossomose', tier: 2 },
            { name: 'Tratamento e Profilaxia das Parasitoses', tier: 2 },
            { name: 'Tricuríase e Enterobíase', tier: 2 },
            { name: 'Amebíase', tier: 1 },
            { name: 'Ancilostomíase', tier: 1 },
            { name: 'Ascaridíase', tier: 1 },
            { name: 'Estrongiloidíase', tier: 1 },
            { name: 'Filariose Linfática', tier: 1 },
            { name: 'Giardíase', tier: 1 },
            { name: 'Larva Migrans Cutânea', tier: 1 },
            { name: 'Síndrome de Loeffler', tier: 1 },
            { name: 'Toxocaríase', tier: 1 },
            { name: 'Tungíase', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Nefrologia',
      directSubjects: [
        { name: 'Fisiologia Renal', tier: 2 },
        { name: 'Doença Renal Policística', tier: 1 },
        { name: 'Exame de Urina', tier: 1 },
        { name: 'Rabdomiólise e Mioglobinúria', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Distúrbios Hidroeletrolíticos',
          subjects: [
            { name: 'Distúrbios do Potássio', tier: 4 },
            { name: 'Distúrbios do Sódio – Hiponatremia', tier: 4 },
            { name: 'Distúrbios do Sódio – Hipernatremia', tier: 1 },
          ],
        },
        {
          name: 'Insuficiência Renal',
          subjects: [
            { name: 'Injúria Renal Aguda', tier: 4 },
            { name: 'Doença Renal Crônica', tier: 3 },
            { name: 'Diálise', tier: 2 },
            { name: 'Nefropatia por Contraste', tier: 1 },
          ],
        },
        {
          name: 'Distúrbios do Equilíbrio Ácido-Básico',
          subjects: [
            { name: 'Acidose Metabólica', tier: 3 },
            { name: 'Distúrbios Mistos', tier: 3 },
            { name: 'Alcalose Metabólica', tier: 2 },
            { name: 'Acidose Respiratória', tier: 1 },
            { name: 'Alcalose Respiratória', tier: 1 },
          ],
        },
        {
          name: 'Glomerulopatias',
          subjects: [
            { name: 'Glomerulonefrite Pós-Estreptocócica', tier: 3 },
            { name: 'Síndrome Nefrótica', tier: 3 },
            { name: 'Nefrite Lúpica', tier: 2 },
            { name: 'Nefropatia por IgA', tier: 2 },
            { name: 'Síndrome Nefrítica', tier: 2 },
            { name: 'Biópsia Renal', tier: 1 },
            { name: 'Diagnóstico Diferencial das Glomerulopatias', tier: 1 },
            { name: 'Doença de Lesões Mínimas', tier: 1 },
            { name: 'Glomeruloesclerose Segmentar e Focal (GESF)', tier: 1 },
            { name: 'Glomerulonefrite Membranoproliferativa', tier: 1 },
            { name: 'Glomerulonefrite Rapidamente Progressiva (GNRP)', tier: 1 },
            { name: 'Nefropatia Membranosa', tier: 1 },
          ],
        },
        {
          name: 'Doenças Túbulo-Intersticiais',
          subjects: [{ name: 'Tubulopatias', tier: 1 }],
        },
      ],
    },
    {
      name: 'Neurologia',
      directSubjects: [
        { name: 'Cefaleias', tier: 4 },
        { name: 'Crises Epilépticas & Epilepsia & Estado de Mal', tier: 3 },
        { name: 'Vertigem', tier: 3 },
        { name: 'Coma', tier: 2 },
        { name: 'Doenças Desmielinizantes', tier: 2 },
        { name: 'Mielopatias', tier: 2 },
        { name: 'Semiologia Neurológica', tier: 2 },
        { name: 'Distúrbios do Sono', tier: 1 },
        { name: 'Hipertensão Intracraniana', tier: 1 },
        { name: 'Neuropatias Cranianas', tier: 1 },
        { name: 'Paralisia de Bell', tier: 1 },
        { name: 'Punção Lombar', tier: 1 },
        { name: 'Síndrome da Encefalopatia Posterior Reversível (PRES)', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'AVC',
          subjects: [
            { name: 'AVC Isquêmico', tier: 3 },
            { name: 'Avaliação Inicial do AVC', tier: 2 },
            { name: 'AVC Hemorrágico', tier: 2 },
            { name: 'Hemorragia Subaracnóidea', tier: 2 },
            { name: 'Acidente Isquêmico Transitório', tier: 1 },
            { name: 'Trombose Venosa Cerebral', tier: 1 },
          ],
        },
        {
          name: 'Doenças Neuromusculares',
          subjects: [
            { name: 'Síndrome de Guillain-Barré', tier: 3 },
            { name: 'Doenças da Junção Neuromuscular', tier: 2 },
            { name: 'Neuropatias Periféricas', tier: 1 },
          ],
        },
        {
          name: 'Transtornos do Movimento',
          subjects: [
            { name: 'Doença de Parkinson', tier: 3 },
            { name: 'Parkinsonismo', tier: 1 },
            { name: 'Tremor Essencial', tier: 1 },
          ],
        },
        {
          name: 'Síndromes Demenciais',
          subjects: [
            { name: 'Avaliação do Paciente com Demência', tier: 2 },
            { name: 'Demência Frontotemporal', tier: 1 },
            { name: 'Demência por Corpúsculos de Lewy', tier: 1 },
            { name: 'Demência Vascular', tier: 1 },
            { name: 'Hidrocefalia de Pressão Normal', tier: 1 },
          ],
        },
        {
          name: 'Doenças Neurodegenerativas',
          subjects: [
            { name: 'Degeneração Cerebelar Alcoólica', tier: 1 },
            { name: 'Esclerose Lateral Amiotrófica', tier: 1 },
          ],
        },
        {
          name: 'Encefalopatias',
          subjects: [{ name: 'Síndrome de Wernicke-Korsakoff', tier: 2 }],
        },
      ],
    },
    {
      name: 'Nutrologia e Medicina do Esporte',
      directSubjects: [
        { name: 'Deficiências Nutricionais e Vitamínicas', tier: 2 },
        { name: 'Nutrologia Esportiva', tier: 1 },
      ],
    },
    {
      name: 'Pneumologia',
      directSubjects: [
        { name: 'Derrame Pleural', tier: 4 },
        { name: 'Tromboembolismo Pulmonar', tier: 4 },
        { name: 'Tabagismo', tier: 3 },
        { name: 'Ventilação Mecânica', tier: 3 },
        { name: 'Apneia Obstrutiva do Sono', tier: 2 },
        { name: 'Doenças Pulmonares Intersticiais', tier: 2 },
        { name: 'Hipertensão Pulmonar', tier: 2 },
        { name: 'Síndrome do Desconforto Respiratório Agudo', tier: 2 },
        { name: 'Atelectasia', tier: 1 },
        { name: 'Bronquiectasia', tier: 1 },
        { name: 'Espirometria', tier: 1 },
        { name: 'Hipoxemia', tier: 1 },
        { name: 'Semiologia Respiratória', tier: 1 },
        { name: 'Síndrome de Hipoventilação da Obesidade', tier: 1 },
        { name: 'Tosse Subaguda e Crônica', tier: 1 },
        { name: 'Ultrassonografia Pulmonar', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Asma',
          subjects: [
            { name: 'Asma Ambulatorial no Adulto e na Criança', tier: 4 },
            { name: 'Exacerbação da Asma no Adulto e na Criança', tier: 4 },
          ],
        },
        {
          name: 'Doença Pulmonar Obstrutiva Crônica',
          subjects: [
            { name: 'DPOC – Diagnóstico e Tratamento', tier: 4 },
            { name: 'DPOC – Exacerbações', tier: 3 },
          ],
        },
      ],
    },
    {
      name: 'Psiquiatria',
      directSubjects: [
        { name: 'Psicofarmacologia', tier: 3 },
        { name: 'Disforia de Gênero', tier: 1 },
        { name: 'Esquizofrenia & Psicose', tier: 1 },
        { name: 'Psicopatologia', tier: 1 },
        { name: 'Transtorno de Estresse Pós-Traumático', tier: 1 },
        { name: 'Transtorno Obsessivo-Compulsivo', tier: 1 },
        { name: 'Transtornos de Personalidade', tier: 1 },
        { name: 'Transtornos Somáticos', tier: 1 },
        { name: 'Transtornos Alimentares', tier: 2 },
      ],
      subgrupos: [
        {
          name: 'Transtorno por Abuso de Substâncias',
          subjects: [
            { name: 'Álcool', tier: 3 },
            { name: 'Cocaína e Crack', tier: 1 },
            { name: 'Outras Drogas', tier: 1 },
          ],
        },
        {
          name: 'Transtornos do Humor',
          subjects: [
            { name: 'Transtornos de Ansiedade', tier: 3 },
            { name: 'Transtornos Depressivos', tier: 3 },
            { name: 'Suicídio', tier: 2 },
            { name: 'Luto', tier: 1 },
            { name: 'Síndrome de Burnout', tier: 1 },
            { name: 'Transtorno Afetivo Bipolar', tier: 1 },
            { name: 'Transtornos Dissociativos', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Reumatologia',
      directSubjects: [
        { name: 'Fibromialgia', tier: 3 },
        { name: 'Lúpus Eritematoso Sistêmico', tier: 3 },
        { name: 'Esclerose Sistêmica', tier: 2 },
        { name: 'Síndrome do Anticorpo Antifosfolípide', tier: 2 },
        { name: 'Conceitos em Reumatologia', tier: 1 },
        { name: 'Doença de Sjögren', tier: 1 },
        { name: 'Doença de Still do Adulto', tier: 1 },
        { name: 'Polimialgia Reumática', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Artropatias',
          subjects: [
            { name: 'Artrite Reumatoide', tier: 3 },
            { name: 'Espondiloartrites', tier: 3 },
            { name: 'Gota', tier: 3 },
            { name: 'Osteoartrite', tier: 3 },
            { name: 'Artrite Gonocóccica', tier: 2 },
            { name: 'Artrite Psoriásica', tier: 1 },
            { name: 'Artrite Reativa', tier: 1 },
            { name: 'Diagnóstico Diferencial das Artrites', tier: 1 },
          ],
        },
        {
          name: 'Miopatias',
          subjects: [{ name: 'Dermatomiosite e Polimiosite', tier: 2 }],
        },
        {
          name: 'Vasculites',
          subjects: [
            { name: 'Grandes Vasos', tier: 2 },
            { name: 'Pequenos Vasos', tier: 2 },
            { name: 'Behçet e Tromboangeíte Obliterante', tier: 1 },
            { name: 'Médios Vasos', tier: 1 },
            { name: 'Tromboangeíte Obliterante', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Temas Gerais',
      directSubjects: [{ name: 'Genética e Biologia Molecular', tier: 1 }],
    },
  ],
};

// ─── CLÍNICA CIRÚRGICA ────────────────────────────────────────────────────────

const CC: AreaDef = {
  id: 'cc',
  name: 'Clínica Cirúrgica',
  sistemas: [
    {
      name: 'Abdome Agudo',
      directSubjects: [
        { name: 'Abdome Agudo Obstrutivo', tier: 4 },
        { name: 'Abdome Agudo Perfurativo', tier: 4 },
        { name: 'Abdome Agudo Vascular', tier: 3 },
        { name: 'Abordagem Abdome Agudo', tier: 3 },
      ],
      subgrupos: [
        {
          name: 'Abdome Agudo Inflamatório',
          subjects: [
            { name: 'Apendicite', tier: 4 },
            { name: 'Diverticulite', tier: 4 },
            { name: 'Pancreatite Aguda', tier: 4 },
          ],
        },
      ],
    },
    {
      name: 'Anestesiologia',
      directSubjects: [
        { name: 'Anestesia Local', tier: 3 },
        { name: 'Anestesia Regional', tier: 3 },
        { name: 'Intubação Orotraqueal', tier: 3 },
        { name: 'Anestesia Geral', tier: 2 },
        { name: 'Manejo da Dor', tier: 2 },
        { name: 'Avaliação Pré-Operatória', tier: 1 },
        { name: 'Bloqueadores Neuromusculares', tier: 1 },
        { name: 'Capnografia', tier: 1 },
        { name: 'Hipertermia Maligna', tier: 1 },
        { name: 'Monitorização Anestésica', tier: 1 },
        { name: 'Sedação', tier: 1 },
      ],
    },
    {
      name: 'Cabeça e Pescoço',
      directSubjects: [
        { name: 'Nódulos Cervicais', tier: 3 },
        { name: 'Câncer de Cabeça e Pescoço', tier: 2 },
        { name: 'Afecções das Glândulas Salivares', tier: 1 },
        { name: 'Crico e Traqueostomia', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Tireoide',
          subjects: [
            { name: 'Nódulos Tireoidianos', tier: 4 },
            { name: 'Câncer de Tireoide', tier: 2 },
            { name: 'Tireoidectomia', tier: 2 },
          ],
        },
        {
          name: 'Afecções da Parótida',
          subjects: [{ name: 'Parotidite', tier: 1 }],
        },
      ],
    },
    {
      name: 'Cirurgia do Aparelho Digestivo',
      directSubjects: [
        { name: 'Cirurgia Bariátrica', tier: 4 },
        { name: 'Megaesôfago & Megacólon Chagásico', tier: 3 },
        { name: 'Tumores Neuroendócrinos', tier: 2 },
        { name: 'Abscessos Intra-abdominais', tier: 1 },
        { name: 'Corpo Estranho no Trato Gastrointestinal', tier: 1 },
        { name: 'Ostomias Gastrointestinais', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Cólon',
          subjects: [
            { name: 'Câncer Colorretal', tier: 4 },
            { name: 'Doença Diverticular', tier: 1 },
            { name: 'Neoplasias do Apêndice', tier: 1 },
          ],
        },
        {
          name: 'Doenças das Vias Biliares',
          subjects: [
            { name: 'Colecistite', tier: 4 },
            { name: 'Coledocolitíase', tier: 4 },
            { name: 'Câncer de Vesícula Biliar', tier: 3 },
            { name: 'Colangite Aguda', tier: 3 },
            { name: 'Colecistectomia', tier: 3 },
            { name: 'Colelitíase e Colecistolitíase', tier: 3 },
            { name: 'Íleo Biliar', tier: 1 },
            { name: 'Síndrome de Mirizzi', tier: 1 },
          ],
        },
        {
          name: 'Esôfago',
          subjects: [
            { name: 'Câncer de Esôfago', tier: 3 },
            { name: 'Doença do Refluxo Gastroesofágico', tier: 3 },
            { name: 'Divertículos Esofágicos', tier: 2 },
            { name: 'Esôfago de Barrett', tier: 2 },
            { name: 'Lesão Cáustica Esofágica', tier: 1 },
          ],
        },
        {
          name: 'Estômago',
          subjects: [
            { name: 'Câncer de Estômago', tier: 4 },
            { name: 'Úlcera Péptica', tier: 3 },
            { name: 'H. Pylori', tier: 1 },
            { name: 'Hérnia de Hiato', tier: 1 },
          ],
        },
        {
          name: 'Hemorragia Digestiva',
          subjects: [
            { name: 'Hemorragia Digestiva Alta', tier: 4 },
            { name: 'Hemorragia Digestiva Baixa', tier: 3 },
            { name: 'Abordagem Inicial da Hemorragia Digestiva', tier: 1 },
          ],
        },
        {
          name: 'Pâncreas',
          subjects: [
            { name: 'Câncer de Pâncreas Exócrino', tier: 4 },
            { name: 'Neoplasias Císticas do Pâncreas', tier: 3 },
          ],
        },
        {
          name: 'Baço',
          subjects: [{ name: 'Esplenectomia', tier: 1 }],
        },
        {
          name: 'Intestino Delgado',
          subjects: [
            { name: 'Neoplasias do Intestino Delgado', tier: 1 },
            { name: 'Síndrome do Intestino Curto', tier: 1 },
          ],
        },
        {
          name: 'Retroperitôneo',
          subjects: [{ name: 'Tumores Retroperitoneais', tier: 1 }],
        },
      ],
    },
    {
      name: 'Cirurgia Geral',
      subgrupos: [
        {
          name: 'Hérnias',
          subjects: [
            { name: 'Hérnias Inguinocrurais', tier: 4 },
            { name: 'Outras Hérnias', tier: 3 },
          ],
        },
      ],
    },
    {
      name: 'Cirurgia Pediátrica',
      directSubjects: [
        { name: 'Hérnias na Infância', tier: 2 },
      ],
      subgrupos: [
        {
          name: 'Abdome Agudo Pediátrico',
          subjects: [
            { name: 'Estenose Hipertrófica do Piloro', tier: 3 },
            { name: 'Intussuscepção Intestinal', tier: 3 },
            { name: 'Enterocolite Necrosante', tier: 2 },
            { name: 'Divertículo de Meckel', tier: 1 },
            { name: 'Volvo', tier: 1 },
          ],
        },
        {
          name: 'Malformações Gastrointestinais',
          subjects: [
            { name: 'Atresia de Esôfago', tier: 2 },
            { name: 'Atresia Intestinal', tier: 2 },
            { name: 'Doença de Hirschsprung', tier: 2 },
            { name: 'Anomalias do Ducto Onfalomesentérico', tier: 1 },
            { name: 'Gastrosquise e Onfalocele', tier: 1 },
            { name: 'Má Rotação Intestinal', tier: 1 },
            { name: 'Malformações Anorretais', tier: 1 },
          ],
        },
        {
          name: 'Malformações Genitourinárias',
          subjects: [
            { name: 'Criptorquidia', tier: 2 },
            { name: 'Hipospádia e Fimose', tier: 2 },
            { name: 'Malformações de Vias Urinárias', tier: 2 },
          ],
        },
        {
          name: 'Malformações do Sistema Nervoso',
          subjects: [{ name: 'Mielomeningocele', tier: 1 }],
        },
        {
          name: 'Malformações Intratorácicas',
          subjects: [
            { name: 'Hérnia Diafragmática Congênita', tier: 1 },
            { name: 'Malformações Broncopulmonares', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Cirurgia Plástica',
      directSubjects: [
        { name: 'Cicatrização e Avaliação de Feridas', tier: 3 },
        { name: 'Enxertos e Retalhos', tier: 3 },
        { name: 'Lesões por Pressão', tier: 1 },
        { name: 'Sarcomas', tier: 1 },
      ],
    },
    {
      name: 'Cirurgia Torácica',
      directSubjects: [
        { name: 'Câncer de Pulmão', tier: 4 },
        { name: 'Pneumotórax', tier: 3 },
        { name: 'Drenagem Torácica', tier: 2 },
        { name: 'Anatomia Torácica', tier: 1 },
        { name: 'Cirurgia Cardíaca', tier: 1 },
        { name: 'Complicações da Cirurgia Torácica', tier: 1 },
        { name: 'Estenose Traqueal', tier: 1 },
        { name: 'Hemoptise', tier: 1 },
        { name: 'Hérnia Diafragmática', tier: 1 },
        { name: 'Hiperidrose', tier: 1 },
        { name: 'Laringomalácia e Traqueomalácia', tier: 1 },
        { name: 'Massas Mediastinais', tier: 1 },
      ],
    },
    {
      name: 'Cirurgia Vascular',
      directSubjects: [
        { name: 'Aneurismas', tier: 3 },
        { name: 'Dissecção de Aorta e outras Síndromes Aórticas', tier: 3 },
        { name: 'Doença Arterial Obstrutiva Periférica', tier: 3 },
        { name: 'Oclusão Arterial Aguda', tier: 3 },
        { name: 'Insuficiência Venosa Crônica', tier: 2 },
        { name: 'Anatomia Vascular', tier: 1 },
        { name: 'Estenose de Carótidas', tier: 1 },
        { name: 'Linfedema', tier: 1 },
        { name: 'Úlceras de Membros Inferiores', tier: 1 },
      ],
    },
    {
      name: 'Coloproctologia',
      directSubjects: [
        { name: 'Câncer Anal', tier: 1 },
        { name: 'Abordagem dos Distúrbios Anorretais', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Doenças Anorificiais Benignas',
          subjects: [
            { name: 'Abscesso e Fístula Anorretal', tier: 3 },
            { name: 'Doença Hemorroidária', tier: 3 },
            { name: 'Fissura Anal', tier: 3 },
            { name: 'Doença Pilonidal', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Neurocirurgia',
      directSubjects: [
        { name: 'Complicações Pós-Operatórias em Neurocirurgia', tier: 1 },
        { name: 'Tumores do SNC', tier: 1 },
      ],
    },
    {
      name: 'Oftalmologia',
      directSubjects: [
        { name: 'Glaucoma', tier: 2 },
        { name: 'Catarata', tier: 1 },
        { name: 'Conjuntivites', tier: 1 },
        { name: 'Córnea', tier: 1 },
        { name: 'Dacrioestenose Congênita', tier: 1 },
        { name: 'Distúrbios da Refração', tier: 1 },
        { name: 'Doenças da Pálpebra', tier: 1 },
        { name: 'Estrabismo', tier: 1 },
        { name: 'Nistagmo', tier: 1 },
        { name: 'Olho Vermelho', tier: 1 },
        { name: 'Retinopatias', tier: 1 },
        { name: 'Trauma Ocular', tier: 1 },
        { name: 'Tumores Oculares', tier: 1 },
      ],
    },
    {
      name: 'Ortopedia',
      directSubjects: [
        { name: 'Fraturas e Luxações', tier: 3 },
        { name: 'Quadril', tier: 2 },
        { name: 'Tumores Ósseos', tier: 2 },
        { name: 'Joelho', tier: 1 },
        { name: 'Mão', tier: 1 },
        { name: 'Punho', tier: 1 },
        { name: 'Tornozelo', tier: 1 },
        { name: 'Úmero', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Coluna Vertebral',
          subjects: [
            { name: 'Lombalgia', tier: 3 },
            { name: 'Síndrome de Compressão Medular', tier: 2 },
            { name: 'Radiculopatias', tier: 1 },
          ],
        },
        {
          name: 'Infecções Osteoarticulares',
          subjects: [
            { name: 'Artrite Séptica', tier: 2 },
            { name: 'Espondilodiscite', tier: 1 },
            { name: 'Osteomielite', tier: 1 },
          ],
        },
        {
          name: 'Ombro',
          subjects: [{ name: 'Síndrome do Desfiladeiro Torácico', tier: 1 }],
        },
        {
          name: 'Ortopedia Pediátrica',
          subjects: [
            { name: 'Doenças do Quadril', tier: 3 },
            { name: 'Acondroplasia', tier: 1 },
            { name: 'Doenças do Joelho', tier: 1 },
            { name: 'Escoliose', tier: 1 },
            { name: 'Fraturas na Criança', tier: 1 },
            { name: 'Infecções Osteoarticulares na Criança', tier: 1 },
            { name: 'Pronação Dolorosa', tier: 1 },
            { name: 'Torcicolo Congênito', tier: 1 },
          ],
        },
        {
          name: 'Traumatologia',
          subjects: [
            { name: 'Síndrome Compartimental', tier: 3 },
            { name: 'Síndrome da Embolia Gordurosa', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Otorrinolaringologia',
      directSubjects: [
        { name: 'Corpo Estranho', tier: 1 },
        { name: 'Distúrbios da Audição', tier: 1 },
        { name: 'Epistaxe', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Afecções da Orelha e Ouvido',
          subjects: [{ name: 'Cerume', tier: 1 }],
        },
      ],
    },
    {
      name: 'Princípios de Cirurgia',
      directSubjects: [
        { name: 'Avaliação Pré-Operatória', tier: 4 },
        { name: 'Nutrição Perioperatória', tier: 4 },
        { name: 'Fios & Suturas', tier: 3 },
        { name: 'Protocolo de Cirurgia Segura', tier: 3 },
        { name: 'REMIT', tier: 3 },
        { name: 'Acesso Venoso Central', tier: 2 },
        { name: 'Cirurgia Minimamente Invasiva', tier: 2 },
        { name: 'História da Cirurgia', tier: 2 },
        { name: 'Hemoterapia Perioperatória', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Complicações Pós-Operatórias',
          subjects: [
            { name: 'Infecção de Sítio Cirúrgico e Antibioticoprofilaxia', tier: 4 },
            { name: 'Disfunções Orgânicas Pós-Operatórias', tier: 3 },
            { name: 'Fístulas do Trato Gastrointestinal', tier: 3 },
            { name: 'Seroma & Hematoma & Deiscência', tier: 3 },
            { name: 'Febre e Atelectasia no Pós-Operatório', tier: 2 },
            { name: 'Profilaxia de Tromboembolismo Venoso', tier: 2 },
            { name: 'Síndrome Compartimental Abdominal', tier: 2 },
            { name: 'Abscesso Intra-Abdominal Pós-Operatório', tier: 1 },
            { name: 'Choque Hemorrágico Pós-Operatório', tier: 1 },
            { name: 'Gossipiboma', tier: 1 },
          ],
        },
        {
          name: 'Técnica Operatória',
          subjects: [
            { name: 'Anatomia Cirúrgica', tier: 3 },
            { name: 'Anastomoses Intestinais', tier: 1 },
            { name: 'Fios & Suturas', tier: 1 },
            { name: 'Instrumentação Cirúrgica', tier: 1 },
            { name: 'Sondas & Drenos & Cateteres', tier: 1 },
          ],
        },
      ],
    },
    {
      name: 'Trauma',
      directSubjects: [
        { name: 'Queimaduras', tier: 4 },
        { name: 'Trauma Torácico', tier: 4 },
        { name: 'Traumatismo Cranioencefálico', tier: 4 },
        { name: 'Trauma Cervical', tier: 3 },
        { name: 'Trauma na Criança', tier: 3 },
        { name: 'Trauma Vertebral e Raquimedular', tier: 3 },
        { name: 'Cirurgia de Controle de Danos', tier: 2 },
        { name: 'FAST', tier: 2 },
        { name: 'Trauma de Extremidades', tier: 2 },
        { name: 'Choque Elétrico', tier: 1 },
        { name: 'Profilaxia do Tétano', tier: 1 },
        { name: 'Trauma de Face', tier: 1 },
        { name: 'Trauma na Gestante', tier: 1 },
        { name: 'Trauma Ocular', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Avaliação Inicial',
          subjects: [
            { name: 'Avaliação Primária e Secundária', tier: 4 },
            { name: 'Choque Hemorrágico', tier: 4 },
            { name: 'Vias Aéreas', tier: 3 },
            { name: 'Atendimento Pré-Hospitalar', tier: 1 },
            { name: 'Coagulopatia no Trauma', tier: 1 },
            { name: 'Escores de Trauma', tier: 1 },
            { name: 'Hipotermia no Trauma', tier: 1 },
            { name: 'Síndrome de Esmagamento', tier: 1 },
            { name: 'Triagem em Desastres', tier: 1 },
          ],
        },
        {
          name: 'Trauma Abdominal e Pélvico',
          subjects: [
            { name: 'Trauma Abdominal Contuso', tier: 3 },
            { name: 'Trauma Abdominal Penetrante', tier: 3 },
            { name: 'Trauma Esplênico', tier: 3 },
            { name: 'Trauma Pélvico', tier: 3 },
            { name: 'Abordagem do Trauma Abdominal', tier: 1 },
            { name: 'Trauma Gástrico', tier: 1 },
            { name: 'Trauma Mesentérico', tier: 1 },
            { name: 'Trauma Pancreático', tier: 1 },
            { name: 'Trauma Perineal', tier: 1 },
            { name: 'Trauma Retroperitoneal', tier: 1 },
            { name: 'Trauma Diafragmático', tier: 2 },
            { name: 'Trauma Hepático', tier: 2 },
            { name: 'Trauma Intestinal', tier: 2 },
          ],
        },
        {
          name: 'Trauma Urológico',
          subjects: [
            { name: 'Trauma de Uretra & Bexiga & Ureter', tier: 3 },
            { name: 'Trauma Renal', tier: 2 },
          ],
        },
        {
          name: 'Acidentes Ambientais',
          subjects: [{ name: 'Afogamento', tier: 1 }],
        },
      ],
    },
    {
      name: 'Urologia',
      directSubjects: [
        { name: 'Nefrolitíase', tier: 4 },
        { name: 'Hiperplasia Prostática Benigna', tier: 2 },
        { name: 'Anatomia Urológica', tier: 1 },
        { name: 'Cistite Intersticial', tier: 1 },
        { name: 'Disfunção Sexual Masculina', tier: 1 },
      ],
      subgrupos: [
        {
          name: 'Neoplasias Urológicas',
          subjects: [
            { name: 'Câncer de Bexiga', tier: 3 },
            { name: 'Câncer de Próstata', tier: 3 },
            { name: 'Câncer de Testículo', tier: 2 },
            { name: 'Cistos & Neoplasias Renais', tier: 2 },
            { name: 'Câncer de Pênis', tier: 1 },
          ],
        },
        {
          name: 'Urgências Urológicas',
          subjects: [
            { name: 'Retenção Urinária Aguda', tier: 2 },
            { name: 'Torção Testicular', tier: 2 },
            { name: 'Gangrena de Fournier', tier: 1 },
            { name: 'Hidrocele', tier: 1 },
            { name: 'Orquiepididimite', tier: 1 },
            { name: 'Priapismo', tier: 1 },
          ],
        },
      ],
    },
  ],
};

// ─── SERIALIZE ────────────────────────────────────────────────────────────────

function serializeNode(node: Node): string {
  const parts = [
    `"id": ${JSON.stringify(node.id)}`,
    `"parent_id": ${JSON.stringify(node.parent_id)}`,
    `"name": ${JSON.stringify(node.name)}`,
  ];
  if (node.weight !== undefined) parts.push(`"weight": ${node.weight}`);
  if (node.incidence !== undefined) parts.push(`"incidence": ${node.incidence}`);
  return `    { ${parts.join(', ')} }`;
}

function main(): void {
  const existing = JSON.parse(readFileSync(TREE_PATH, 'utf8'));
  const existingNodes: Node[] = existing.nodes;

  // Filter out any previously-added cm/cc nodes (idempotent)
  const pedGoNodes = existingNodes.filter(
    (n) => !n.id.startsWith('cm') && !n.id.startsWith('cc'),
  );

  const cmNodes = buildNodes(CM);
  const ccNodes = buildNodes(CC);

  const allNodes = [...pedGoNodes, ...cmNodes, ...ccNodes];

  const cmSubjects = cmNodes.filter((n) => n.incidence !== undefined);
  const ccSubjects = ccNodes.filter((n) => n.incidence !== undefined);

  const lines = allNodes.map(serializeNode);
  const output = `{\n  "$schema": "./tree.schema.json",\n  "catalog_version": 1,\n  "nodes": [\n${lines.join(',\n')}\n  ]\n}\n`;
  writeFileSync(TREE_PATH, output, 'utf8');

  console.log(`✓ wrote ${allNodes.length} total nodes to catalog/tree.json`);
  console.log(`  existing (ped+go): ${pedGoNodes.length} nodes`);
  console.log(`  cm: ${cmNodes.length} nodes, ${cmSubjects.length} subjects`);
  console.log(`  cc: ${ccNodes.length} nodes, ${ccSubjects.length} subjects`);

  for (const [label, nodes] of [['cm', cmSubjects], ['cc', ccSubjects]] as const) {
    const byTier = new Map<number, number>();
    for (const n of nodes) byTier.set(n.incidence!, (byTier.get(n.incidence!) ?? 0) + 1);
    for (const t of [4, 3, 2, 1])
      console.log(`  ${label} · incidence ${t}: ${byTier.get(t) ?? 0} subjects`);
  }
}

main();
