export interface ExampleQuestion {
  id: string;
  subjectId: string;
  statement: string;
  alternatives: string[];
  correctAlternative: number;
  comment: string;
}

export const EXAMPLE_QUESTIONS: ExampleQuestion[] = [
  {
    id: 'example-cm-potassio',
    subjectId: 'cm-nefrologia-disturbios-hidroeletroliticos-disturbios-do-potassio',
    statement:
      'Homem de 68 anos, com doença renal crônica em uso de losartana e espironolactona, procura a emergência com fraqueza muscular. Exames: potássio sérico de 6,8 mEq/L e ECG com ondas T apiculadas e QRS alargado. Qual é a conduta imediata mais adequada?',
    alternatives: [
      'Administrar gluconato de cálcio endovenoso para estabilizar a membrana miocárdica',
      'Iniciar furosemida oral e repetir o potássio em 24 horas',
      'Suspender a espironolactona e dar alta com dieta pobre em potássio',
      'Administrar bicarbonato de sódio como única medida',
      'Realizar hemodiálise de emergência antes de qualquer outra medida',
    ],
    correctAlternative: 0,
    comment:
      'Hipercalemia grave com alterações eletrocardiográficas exige estabilização imediata da membrana com cálcio endovenoso, seguida de medidas para deslocar o potássio para o intracelular e removê-lo do organismo.',
  },
  {
    id: 'example-cm-cetoacidose',
    subjectId:
      'cm-endocrinologia-diabetes-mellitus-cetoacidose-diabetica-e-estado-hiperglicemico-hiperosmolar',
    statement:
      'Jovem de 19 anos com diabetes tipo 1 apresenta náuseas, dor abdominal, respiração de Kussmaul e hálito cetônico. Glicemia de 480 mg/dL, pH 7,12, bicarbonato de 8 mEq/L e cetonemia positiva. Além da insulinoterapia, qual é o pilar inicial do tratamento?',
    alternatives: [
      'Bicarbonato de sódio endovenoso de rotina',
      'Hidratação vigorosa com solução salina isotônica',
      'Restrição hídrica para evitar edema cerebral',
      'Glicose hipertônica para corrigir a acidose',
      'Antibioticoterapia de amplo espectro imediata',
    ],
    correctAlternative: 1,
    comment:
      'Na cetoacidose diabética, a reposição volêmica vigorosa é o primeiro passo, junto com insulina e reposição de potássio guiada pelos níveis séricos. Bicarbonato não é rotina.',
  },
  {
    id: 'example-cm-avc-isquemico',
    subjectId: 'cm-neurologia-avc-avc-isquemico',
    statement:
      'Mulher de 72 anos chega 90 minutos após início súbito de hemiparesia direita e afasia. A tomografia de crânio não mostra hemorragia nem sinais precoces extensos de isquemia. Pressão arterial de 170 × 95 mmHg e glicemia normal. Qual é a conduta mais adequada?',
    alternatives: [
      'Antiagregação plaquetária dupla e observação',
      'Anticoagulação plena imediata com heparina',
      'Trombólise endovenosa, se não houver contraindicações',
      'Redução agressiva da pressão arterial para 120 × 80 mmHg',
      'Aguardar ressonância magnética antes de qualquer terapia',
    ],
    correctAlternative: 2,
    comment:
      'AVC isquêmico dentro da janela de até 4,5 horas, sem hemorragia na tomografia e sem contraindicações, tem indicação de trombólise endovenosa. A pressão deve estar abaixo de 185 × 110 mmHg para trombolisar.',
  },
  {
    id: 'example-cm-carcinoma-basocelular',
    subjectId: 'cm-dermatologia-cancer-de-pele-carcinoma-basocelular',
    statement:
      'Homem de 65 anos, pele clara, apresenta lesão perolada de 8 mm no dorso nasal, com telangiectasias e crescimento lento há 2 anos, sem dor. Qual é o diagnóstico mais provável?',
    alternatives: [
      'Melanoma nodular',
      'Carcinoma espinocelular',
      'Queratose seborreica',
      'Carcinoma basocelular',
      'Nevus melanocítico intradérmico',
    ],
    correctAlternative: 3,
    comment:
      'Lesão perolada com telangiectasias, crescimento lento, em área fotoexposta de idoso de pele clara é a apresentação clássica do carcinoma basocelular, o câncer de pele mais comum.',
  },
  {
    id: 'example-cm-calcio',
    subjectId: 'cm-endocrinologia-paratireoide-e-metabolismo-osseo-disturbios-do-calcio',
    statement:
      'Mulher de 58 anos, em pós-operatório de tireoidectomia total há 1 dia, refere formigamento perioral e cãibras. Ao exame, espasmo carpal ao insuflar o manguito acima da pressão sistólica. Qual distúrbio explica o quadro?',
    alternatives: [
      'Hipercalcemia por hiperparatireoidismo primário',
      'Hipocalcemia por hipoparatireoidismo pós-cirúrgico',
      'Hipernatremia por diabetes insipidus',
      'Hipomagnesemia isolada sem relação com a cirurgia',
      'Hipercalemia por insuficiência renal aguda',
    ],
    correctAlternative: 1,
    comment:
      'O sinal de Trousseau com parestesia perioral após tireoidectomia indica hipocalcemia por lesão ou remoção das paratireoides durante a cirurgia.',
  },
  {
    id: 'example-cm-dii',
    subjectId: 'cm-gastroenterologia-doenca-inflamatoria-intestinal',
    statement:
      'Jovem de 24 anos com diarreia sanguinolenta, tenesmo e urgência evacuatória há 3 meses. A colonoscopia mostra inflamação contínua da mucosa a partir do reto, sem áreas poupadas. Qual é o diagnóstico mais provável?',
    alternatives: [
      'Doença de Crohn',
      'Colite infecciosa por Clostridioides difficile',
      'Retocolite ulcerativa',
      'Síndrome do intestino irritável',
      'Colite isquêmica',
    ],
    correctAlternative: 2,
    comment:
      'Inflamação contínua, simétrica, restrita ao cólon e iniciando no reto é característica da retocolite ulcerativa. Na doença de Crohn há lesões salteadas e pode acometer todo o trato gastrointestinal.',
  },
  {
    id: 'example-cc-pancreatite-aguda',
    subjectId: 'cc-abdome-agudo-abdome-agudo-inflamatorio-pancreatite-aguda',
    statement:
      'Homem de 45 anos, etilista, com dor epigástrica intensa irradiada para o dorso, vômitos e amilase três vezes o limite superior. Qual é a base do tratamento inicial?',
    alternatives: [
      'Antibioticoterapia profilática imediata',
      'Cirurgia de urgência para drenagem pancreática',
      'Hidratação endovenosa, analgesia e jejum inicial com realimentação precoce conforme tolerância',
      'Nutrição parenteral total prolongada',
      'Colecistectomia de emergência em todos os casos',
    ],
    correctAlternative: 2,
    comment:
      'O tratamento da pancreatite aguda é de suporte: hidratação vigorosa, analgesia e nutrição enteral precoce quando tolerada. Antibiótico profilático e cirurgia precoce não são rotina.',
  },
  {
    id: 'example-cc-hda',
    subjectId:
      'cc-cirurgia-do-aparelho-digestivo-hemorragia-digestiva-hemorragia-digestiva-alta',
    statement:
      'Homem de 60 anos com cirrose hepática apresenta hematêmese volumosa e hipotensão. Após reposição volêmica e proteção de via aérea, qual medicação deve ser iniciada precocemente, antes mesmo da endoscopia?',
    alternatives: [
      'Omeprazol oral em dose única',
      'Terlipressina ou octreotida endovenosa',
      'Vitamina K intramuscular isolada',
      'Propranolol oral em dose alta',
      'Lactulose por sonda nasogástrica',
    ],
    correctAlternative: 1,
    comment:
      'Na hemorragia digestiva alta por varizes esofágicas, vasoconstritores esplâncnicos como terlipressina ou octreotida devem começar precocemente, associados a antibioticoprofilaxia e endoscopia com ligadura elástica.',
  },
  {
    id: 'example-cc-cancer-colorretal',
    subjectId: 'cc-cirurgia-do-aparelho-digestivo-colon-cancer-colorretal',
    statement:
      'Mulher de 55 anos, assintomática, sem história familiar de câncer colorretal, procura orientação sobre rastreamento. Qual estratégia é adequada para a população de risco habitual?',
    alternatives: [
      'Colonoscopia a cada 10 anos a partir dos 45 anos',
      'Tomografia de abdome anual a partir dos 40 anos',
      'Dosagem anual de CEA sérico isolada',
      'Ultrassonografia de abdome a cada 5 anos',
      'Nenhum rastreamento é recomendado antes dos 65 anos',
    ],
    correctAlternative: 0,
    comment:
      'O rastreamento do câncer colorretal em risco habitual começa aos 45 anos; a colonoscopia a cada 10 anos é uma das estratégias aceitas, ao lado de testes fecais periódicos.',
  },
  {
    id: 'example-cc-aneurismas',
    subjectId: 'cc-cirurgia-vascular-aneurismas',
    statement:
      'Homem de 70 anos, tabagista, com massa abdominal pulsátil e dor lombar súbita, hipotenso. Ultrassonografia à beira do leito sugere aneurisma de aorta abdominal roto. Qual é a conduta?',
    alternatives: [
      'Tomografia computadorizada demorada antes de qualquer medida',
      'Reposição volêmica agressiva até normalizar a pressão e alta para cirurgia eletiva',
      'Reanimação com hipotensão permissiva e cirurgia ou reparo endovascular de emergência',
      'Anticoagulação plena e observação em enfermaria',
      'Betabloqueador oral e reavaliação em 30 dias',
    ],
    correctAlternative: 2,
    comment:
      'Aneurisma de aorta abdominal roto é emergência cirúrgica: hipotensão permissiva, tipagem e reserva de sangue, e reparo aberto ou endovascular imediato. Exames demorados não devem atrasar o tratamento no paciente instável.',
  },
  {
    id: 'example-cc-trauma-cervical',
    subjectId: 'cc-trauma-trauma-cervical',
    statement:
      'Jovem vítima de ferimento por arma branca na zona II do pescoço apresenta hematoma em expansão e sopro local, mas mantém via aérea pérvia e pressão estável. Qual é a conduta mais adequada?',
    alternatives: [
      'Alta hospitalar com curativo compressivo',
      'Exploração cirúrgica imediata sem exames',
      'Angiotomografia cervical para planejar a abordagem',
      'Sutura simples do ferimento e observação domiciliar',
      'Traqueostomia profilática em todos os casos',
    ],
    correctAlternative: 2,
    comment:
      'Paciente estável com sinais brandos de lesão vascular cervical deve ser investigado com angiotomografia. Sinais duros com instabilidade indicam exploração cirúrgica imediata.',
  },
  {
    id: 'example-cc-anestesia-regional',
    subjectId: 'cc-anestesiologia-anestesia-regional',
    statement:
      'Durante bloqueio periférico com bupivacaína, paciente refere gosto metálico, zumbido e agitação, seguidos de convulsão. Qual é o tratamento específico da toxicidade sistêmica por anestésico local?',
    alternatives: [
      'Fenitoína endovenosa em dose de ataque',
      'Emulsão lipídica endovenosa a 20%',
      'Flumazenil endovenoso',
      'Naloxona endovenosa',
      'Gluconato de cálcio como antídoto principal',
    ],
    correctAlternative: 1,
    comment:
      'A toxicidade sistêmica por anestésicos locais é tratada com suporte de via aérea, benzodiazepínicos para convulsão e emulsão lipídica a 20%, que sequestra o anestésico lipossolúvel.',
  },
  {
    id: 'example-go-pre-eclampsia',
    subjectId:
      'go-obstetricia-doenca-hipertensiva-especifica-da-gravidez-dheg-pre-eclampsia',
    statement:
      'Gestante de 34 semanas com pressão arterial de 165 × 110 mmHg, cefaleia, escotomas e proteinúria. Qual medicação é indicada para prevenção de convulsões?',
    alternatives: [
      'Diazepam endovenoso',
      'Fenitoína endovenosa',
      'Sulfato de magnésio endovenoso',
      'Hidralazina oral isolada',
      'Metildopa em dose única',
    ],
    correctAlternative: 2,
    comment:
      'Pré-eclâmpsia com sinais de gravidade exige sulfato de magnésio para profilaxia de eclâmpsia, controle pressórico e planejamento do parto conforme idade gestacional e condições materno-fetais.',
  },
  {
    id: 'example-go-dmg',
    subjectId: 'go-obstetricia-diabetes-mellitus-gestacional',
    statement:
      'Gestante de 26 semanas, sem diabetes prévio, realiza teste oral de tolerância à glicose com 75 g: jejum 88 mg/dL, 1 hora 185 mg/dL e 2 horas 140 mg/dL. Qual é a interpretação?',
    alternatives: [
      'Exame normal, repetir no terceiro trimestre',
      'Diabetes mellitus gestacional, pois um valor alterado basta',
      'Diabetes prévio à gestação',
      'Intolerância à glicose sem importância clínica',
      'Resultado inválido, pois são necessários dois valores alterados',
    ],
    correctAlternative: 1,
    comment:
      'Pelos critérios atuais, um único valor alterado no TOTG de 75 g (jejum ≥ 92, 1 hora ≥ 180 ou 2 horas ≥ 153 mg/dL) já define diabetes mellitus gestacional.',
  },
  {
    id: 'example-go-rpmo',
    subjectId: 'go-obstetricia-rotura-prematura-de-membranas-ovulares',
    statement:
      'Gestante de 30 semanas com rotura prematura de membranas, sem sinais de infecção, sem trabalho de parto e com feto em boas condições. Qual conduta faz parte do manejo expectante?',
    alternatives: [
      'Indução imediata do parto em todos os casos',
      'Corticoterapia antenatal e antibioticoprofilaxia, com vigilância materno-fetal',
      'Tocolíticos por tempo indeterminado até 40 semanas',
      'Alta hospitalar sem acompanhamento',
      'Cesariana eletiva imediata',
    ],
    correctAlternative: 1,
    comment:
      'Na rotura prematura pré-termo sem infecção, o manejo expectante inclui corticoterapia para maturação pulmonar, antibióticos para prolongar a latência e vigilância de infecção e bem-estar fetal.',
  },
  {
    id: 'example-go-hemorragia-pos-parto',
    subjectId: 'go-obstetricia-puerperio-hemorragia-pos-parto',
    statement:
      'Puérpera apresenta sangramento vaginal abundante logo após o parto vaginal, com útero amolecido e acima da cicatriz umbilical. Qual é a causa mais provável e a primeira medida?',
    alternatives: [
      'Laceração de colo uterino; sutura imediata sem massagem',
      'Atonia uterina; massagem uterina e ocitocina endovenosa',
      'Retenção placentária; curetagem imediata sem uterotônicos',
      'Coagulopatia; transfusão maciça como única medida',
      'Inversão uterina; reposição manual sob anestesia',
    ],
    correctAlternative: 1,
    comment:
      'A atonia uterina é a causa mais comum de hemorragia pós-parto. Massagem uterina e ocitocina são as primeiras medidas, junto com reposição volêmica e busca de outras causas.',
  },
  {
    id: 'example-go-vacinas-gestante',
    subjectId: 'go-obstetricia-pre-natal-vacinas-da-gestante',
    statement:
      'Gestante de 28 semanas, com esquema vacinal incompleto, pergunta quais vacinas deve receber na gestação. Qual alternativa está correta?',
    alternatives: [
      'Tríplice viral e febre amarela de rotina',
      'dTpa a partir de 20 semanas, além de influenza e hepatite B conforme situação',
      'Nenhuma vacina é permitida na gestação',
      'Apenas BCG no terceiro trimestre',
      'Varicela e tríplice viral no primeiro trimestre',
    ],
    correctAlternative: 1,
    comment:
      'Na gestação são recomendadas dTpa, influenza e hepatite B (conforme esquema), entre outras inativadas. Vacinas de vírus vivos atenuados, como tríplice viral e varicela, são contraindicadas.',
  },
  {
    id: 'example-go-cancer-mama',
    subjectId: 'go-ginecologia-mastologia-cancer-de-mama',
    statement:
      'Mulher de 52 anos com nódulo mamário endurecido, irregular, indolor e com retração de pele. Qual é a conduta diagnóstica adequada?',
    alternatives: [
      'Tranquilizar e repetir o exame em 1 ano',
      'Mamografia e ultrassonografia, com biópsia por agulha grossa da lesão suspeita',
      'Punção aspirativa apenas, sem imagem',
      'Mastectomia imediata sem diagnóstico histológico',
      'Antibioticoterapia e reavaliação em 30 dias',
    ],
    correctAlternative: 1,
    comment:
      'Nódulo suspeito exige avaliação por imagem e diagnóstico histológico por biópsia com agulha grossa antes de qualquer tratamento definitivo.',
  },
  {
    id: 'example-ped-pneumonia',
    subjectId: 'ped-infectologia-infeccoes-respiratorias-pneumonia-na-pediatria',
    statement:
      'Criança de 3 anos com febre, tosse e taquipneia, sem tiragem nem sinais de gravidade, saturação de 96% em ar ambiente. Radiografia mostra consolidação lobar. Qual é o tratamento ambulatorial de primeira linha?',
    alternatives: [
      'Azitromicina por 3 dias',
      'Amoxicilina oral em dose adequada',
      'Ceftriaxona intramuscular por 7 dias',
      'Corticoide oral isolado',
      'Observação sem antibiótico',
    ],
    correctAlternative: 1,
    comment:
      'Pneumonia comunitária não grave em pré-escolar é tratada ambulatorialmente com amoxicilina oral, cobrindo o pneumococo, agente bacteriano mais comum nessa faixa etária.',
  },
  {
    id: 'example-ped-meningite',
    subjectId: 'ped-infectologia-meningite-bacteriana-em-criancas',
    statement:
      'Lactente de 8 meses com febre alta, irritabilidade, abaulamento de fontanela e petéquias. Qual é a conduta imediata mais adequada?',
    alternatives: [
      'Aguardar hemocultura antes de qualquer antibiótico',
      'Iniciar antibioticoterapia endovenosa empírica imediata, sem atrasar por exames',
      'Antitérmico oral e reavaliação em 48 horas',
      'Punção lombar antes de estabilizar o paciente instável',
      'Corticoide oral isolado',
    ],
    correctAlternative: 1,
    comment:
      'Suspeita de meningite bacteriana com petéquias é emergência: antibiótico empírico imediato após coleta rápida de exames, sem atrasar o tratamento por tomografia ou punção lombar.',
  },
  {
    id: 'example-ped-sindrome-nefrotica',
    subjectId: 'ped-nefrologia-sindrome-nefrotica-na-crianca',
    statement:
      'Criança de 4 anos com edema periorbital matinal, proteinúria maciça, hipoalbuminemia e hiperlipidemia, sem hematúria nem hipertensão. Qual é a causa mais provável?',
    alternatives: [
      'Glomerulonefrite pós-estreptocócica',
      'Síndrome nefrótica por lesões mínimas',
      'Nefropatia por IgA',
      'Síndrome hemolítico-urêmica',
      'Pielonefrite aguda',
    ],
    correctAlternative: 1,
    comment:
      'Síndrome nefrótica em criança de 2 a 6 anos, sem hematúria ou hipertensão, é mais frequentemente causada por doença de lesões mínimas, geralmente responsiva a corticoide.',
  },
  {
    id: 'example-ped-sdr-rn',
    subjectId:
      'ped-neonatologia-desconforto-respiratorio-do-rn-sindrome-do-desconforto-respiratorio-do-rn',
    statement:
      'Recém-nascido pré-termo de 29 semanas apresenta desconforto respiratório progressivo nas primeiras horas, com gemência, tiragem e necessidade crescente de oxigênio. Qual é a fisiopatologia principal?',
    alternatives: [
      'Aspiração de mecônio com obstrução de vias aéreas',
      'Deficiência de surfactante pulmonar',
      'Cardiopatia congênita cianótica',
      'Hérnia diafragmática congênita',
      'Pneumonia por Streptococcus do grupo B isolada',
    ],
    correctAlternative: 1,
    comment:
      'A síndrome do desconforto respiratório do pré-termo decorre da deficiência de surfactante, levando a atelectasias e aumento do trabalho respiratório. Corticoide antenatal e surfactante exógeno são pilares do manejo.',
  },
  {
    id: 'example-ped-coqueluche',
    subjectId: 'ped-infectologia-infeccoes-respiratorias-coqueluche',
    statement:
      'Lactente de 2 meses, ainda sem completar o esquema vacinal, com tosse paroxística, guincho inspiratório e vômitos após os acessos, afebril entre as crises. Qual é o agente e o tratamento de escolha?',
    alternatives: [
      'Vírus sincicial respiratório; suporte apenas',
      'Bordetella pertussis; macrolídeo como azitromicina',
      'Streptococcus pneumoniae; amoxicilina',
      'Mycoplasma pneumoniae; corticoide inalatório',
      'Haemophilus influenzae; ceftriaxona',
    ],
    correctAlternative: 1,
    comment:
      'Tosse paroxística com guincho em lactente não imunizado é coqueluche, causada pela Bordetella pertussis. Macrolídeos são o tratamento e também servem para profilaxia de contactantes.',
  },
  {
    id: 'example-ped-imunizacao',
    subjectId: 'ped-puericultura-vacinacao-conceitos-basicos-de-imunizacao',
    statement:
      'Sobre vacinas de vírus vivos atenuados, como tríplice viral e varicela, qual afirmação está correta?',
    alternatives: [
      'Podem ser aplicadas em gestantes sem restrições',
      'São contraindicadas em imunossuprimidos graves e gestantes',
      'Exigem reforço mensal para manter imunidade',
      'Não geram imunidade duradoura',
      'Devem ser aplicadas apenas por via endovenosa',
    ],
    correctAlternative: 1,
    comment:
      'Vacinas vivas atenuadas são contraindicadas em gestantes e em imunossupressão grave, pelo risco teórico de doença vacinal. Em imunocompetentes, costumam gerar imunidade duradoura.',
  },
];
