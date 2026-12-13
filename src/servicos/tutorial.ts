// The Tutorial tab (7.3.0), like the one of P.AI 1: every system of the app explained in plain words,
// with a summary on top. Kept as data so the screen only draws it. **text** is bold.
// When a system changes, its section here changes in the same task.

export type TutorialBlock =
  | { kind: 'p'; text: string }
  | { kind: 'passos'; items: string[] }
  | { kind: 'ex'; tag: string; tone: 'acao' | 'pensamento' | 'fora' | 'neutro'; text: string }
  | { kind: 'nota'; text: string };

export interface TutorialSection {
  id: string;
  icon: string;
  title: string;
  /** Shows the "novo" badge (what came in the last update). */
  isNew?: boolean;
  blocks: TutorialBlock[];
}

export const TUTORIAL: TutorialSection[] = [
  {
    id: 'comeco',
    icon: '🚀',
    title: 'Primeiros passos',
    blocks: [
      {
        kind: 'passos',
        items: [
          'Em **Configurações**, em "Quem escreve", escolha a IA: **Sua chave** (cole a chave da **Anthropic** ou da **OpenAI**) ou **No aparelho** (baixe o **franco**, grátis e sem chave).',
          'Em **Você**, conte quem você é: nome, gênero, um pouco da sua vida e o seu jeito. Os personagens usam isso para te conhecer.',
          'Escolha alguém no **Início** ou crie o seu em **Criar personagem**.',
          'Toque no personagem e comece a conversar. Não precisa saber puxar assunto: ele conduz.',
        ],
      },
      { kind: 'nota', text: 'Tudo fica só neste aparelho: conversas, personagens, memória e chaves. Faça um backup de vez em quando.' },
    ],
  },
  {
    id: 'escrever',
    icon: '✍️',
    title: 'Como escrever na conversa',
    blocks: [
      { kind: 'p', text: 'Escreva normal, como mensagem. Três marcas mudam o sentido:' },
      { kind: 'ex', tag: '*ação*', tone: 'acao', text: 'O que você faz na cena. Ex.: *sento do seu lado*' },
      { kind: 'ex', tag: '(pensamento)', tone: 'pensamento', text: 'O que você pensa. O personagem não ouve, mas a história sabe.' },
      { kind: 'ex', tag: '{fora da história}', tone: 'fora', text: 'Conversa com a IA fora da cena. Ex.: {fala em inglês} ou {deixa as respostas mais curtas}.' },
      { kind: 'p', text: 'O personagem responde do mesmo jeito: ações em itálico, pensamentos apagadinhos e a fala normal.' },
      { kind: 'p', text: 'Sem ideia do que dizer? O botão **Direção** (ao lado do campo de texto) dá um rumo para a próxima resposta, como mudar de cena, lembrar do passado ou aumentar a tensão. As **sugestões de resposta** embaixo de cada fala também ajudam.' },
    ],
  },
  {
    id: 'conversa',
    icon: '💬',
    title: 'Mexer nas mensagens',
    blocks: [
      { kind: 'p', text: 'Toque numa mensagem para ver o que dá para fazer com ela:' },
      { kind: 'ex', tag: 'Regerar', tone: 'neutro', text: 'Uma nova versão da última resposta: outra, mais curta, mais longa, com mais emoção ou do seu jeito. As setas ‹ › passam pelas versões e "Voltar à original" volta à primeira.' },
      { kind: 'ex', tag: 'Editar', tone: 'neutro', text: 'Muda uma fala sua; o que veio depois sai e o personagem responde de novo.' },
      { kind: 'ex', tag: 'Voltar uma mensagem', tone: 'neutro', text: 'Apaga a última mensagem e desfaz o que ela mudou (lugar, clima, relação).' },
      { kind: 'ex', tag: 'Tentar diferente daqui', tone: 'neutro', text: 'Abre outra linha da história a partir dali, sem perder a atual. As linhas ficam em "Linhas da história", no menu da conversa.' },
      { kind: 'p', text: 'A lupa no topo procura qualquer coisa na conversa.' },
    ],
  },
  {
    id: 'ligacao',
    icon: '📞',
    title: 'Ligações',
    blocks: [
      { kind: 'p', text: 'O botão de **telefone** no topo da conversa liga para o personagem. Ele atende do jeito dele e fala em voz alta; você responde **falando** ou pelo **teclado** da ligação.' },
      { kind: 'passos', items: ['Toque no telefone e espere ele atender.', 'Quando aparecer "Pode falar", fale normalmente. Quando você para, ele entende e responde.', 'Para responder escrevendo, toque em **Teclado**.', 'Toque em **Interromper** para cortar a fala dele, e em **Desligar** para encerrar.'] },
      { kind: 'p', text: 'Tudo o que vocês falam entra na conversa com a etiqueta "Na ligação", e a história continua depois.' },
      { kind: 'p', text: '**Ligação em grupo:** o telefone no topo de um grupo liga para todo mundo que está na cena. Cada um fala com a **voz dele**, **um de cada vez**, e quem responde é escolhido pela cena. Para chamar alguém, diga o **nome primeiro**: "Ayla, e você?". **Interromper** corta quem está falando e pula quem ainda ia falar. Quem está fora da cena não entra na ligação.' },
      { kind: 'nota', text: 'A ligação usa a voz dos personagens (precisa estar ligada) e quem ouve você é escolhido em Configurações, "Voz dos personagens", em "Ouvir você nas ligações". O do aparelho é grátis e baixa uns 565 MB na primeira vez.' },
    ],
  },
  {
    id: 'grupo',
    icon: '👥',
    title: 'Chat em grupo',
    blocks: [
      { kind: 'p', text: 'Junte de **2 a 6 personagens** numa cena só. No Início, toque no **+** e em **Criar grupo** (no computador, também na barra do lado).' },
      {
        kind: 'passos',
        items: [
          'Escolha quem entra, na ordem que quiser.',
          'Escreva a **situação**: o que está acontecendo quando você chega. Os botões embaixo põem {user} (você) e os nomes no texto.',
          'Se quiser, diga **onde**, **quando** e o **seu papel** na cena.',
          'Em **Relações**, diga como cada par se dá, ou toque em "Sugerir pelas fichas".',
          'Ligue ou desligue o **narrador** e toque em "Criar grupo". Eles reagem à sua chegada sozinhos.',
        ],
      },
      { kind: 'p', text: 'Na conversa, quem responde é escolhido pela cena: quem você chamou pelo nome, quem tem a ver com o assunto, sem deixar ninguém dominar.' },
      { kind: 'ex', tag: '@nome', tone: 'neutro', text: 'Digite @ e escolha alguém: essa pessoa responde com certeza (os outros podem entrar depois).' },
      { kind: 'ex', tag: 'Cochichar', tone: 'neutro', text: 'Na lista do @, toque em "Cochichar": só aquela pessoa ouve. Os outros só veem que você cochichou, e ela pode responder baixinho ou em voz alta.' },
      { kind: 'ex', tag: 'Narrador', tone: 'neutro', text: 'Uma voz de fora que descreve a cena quando ela pede: alguém chega, o lugar muda. Nunca diz o que você faz ou sente.' },
      { kind: 'ex', tag: 'Assistir', tone: 'neutro', text: 'O botão de tela no topo deixa eles conversarem entre si por algumas falas (5 por padrão, até 20). Dá para parar ou entrar na conversa a qualquer hora. Com a sua chave, o app diz antes quanto deve gastar.' },
      { kind: 'p', text: 'As fotos embaixo do topo mostram **quem está na cena**. Toque numa para ver como a pessoa está com você, chamar, cochichar, **tirar da cena** ou **trazer de volta**. Os personagens também saem e chegam sozinhos, e quem está fora **não fica sabendo** do que foi dito.' },
      { kind: 'p', text: 'Cada um sente alguma coisa por você, e isso muda com a atenção que você dá, as escolhas e os cochichos que eles percebem: dá ciúme, disputa, aliança e provocação.' },
      { kind: 'p', text: 'Todo grupo caminha para um **harém ao seu redor**: cada um se sente atraído por você, do jeito da própria ficha (quem é tímido se entrega aos poucos, quem é atirado vai direto), e os outros viram rivais, até a disputa virar aceitação de dividir você. Quem escolhe é você. Personagem que é da sua família fica de fora, e nas **cenas** isso não vale: elas seguem o próprio roteiro.' },
      { kind: 'p', text: 'Cada grupo tem a **memória dele**: cada personagem lembra do que presenciou naquele grupo, e isso fica só ali. A conversa a sós com cada um não entra no grupo, e o grupo não entra nela.' },
      { kind: 'nota', text: 'Se alguém da cena for menor de idade (um personagem ou você), a cena inteira fica sem nada sexual ou sensual, para todo mundo, e o harém não acontece.' },
    ],
  },
  {
    id: 'cenas',
    icon: '🎬',
    title: 'Cenas',
    blocks: [
      { kind: 'p', text: 'Uma **cena** é um roteiro que você joga com quem quiser: você escolhe os personagens, a IA conduz o que acontece e cada um continua sendo quem é. Fica na aba **Cenas** (no Início, o botão de claquete no topo; no computador, na barra do lado).' },
      { kind: 'p', text: 'A aba já vem com **20 cenas prontas**, cada uma com capa e com personagens sugeridos para as vagas. Cena pronta não se edita: toque em **Duplicar** e mude a cópia. Se apagar uma, ela não volta.' },
      {
        kind: 'passos',
        items: [
          'Abra uma cena da lista e toque em **Jogar esta cena**.',
          'Escolha quem entra em cada **vaga** (ou "Ninguém: a IA inventa", e ela cria alguém que combina com a cena) e quem mais vem junto.',
          'Preencha os detalhes que a cena pedir, escolha a sua persona e toque em **Começar a cena**.',
        ],
      },
      { kind: 'p', text: 'Com um personagem só, a cena funciona como a conversa a sós. Com vários, como o chat em grupo, com @, cochicho e assistir.' },
      { kind: 'ex', tag: 'Etapas', tone: 'neutro', text: 'Algumas cenas andam em etapas, e o topo mostra em qual você está. Quando a cena tem um fim e ele acontece, o narrador fecha com um desfecho e a cena fica concluída. Se ela tiver continuação, aparece "Próxima cena", com o mesmo elenco e o que aconteceu até ali.' },
      { kind: 'p', text: 'Para **criar** a sua, toque no **+** da aba Cenas. No texto, {user} é você, {char} são os personagens escolhidos e {char1}, {char2}... são vagas. Qualquer outra palavra entre chaves, como {lugar}, vira um campo para preencher ao começar. Ou escreva a ideia numa linha e toque em **Gerar**: a IA preenche tudo para você revisar.' },
      { kind: 'p', text: 'A cena pode ter **capa** (sua ou feita pela IA de imagem), que vira o fundo da conversa, escurecida para o texto continuar legível. Dá para marcar como favorita, duplicar, exportar e importar.' },
      { kind: 'p', text: 'Cada vez que você joga uma cena é uma conversa nova, que fica na própria cena para continuar depois. O que acontece numa cena fica só nela: não vai para as conversas a sós nem para os grupos.' },
      { kind: 'nota', text: 'Cena de romance não se joga com quem tem menos de 14 anos, e cena sensual só entre adultos, você incluído. O app avisa o motivo na hora de escolher. Durante a cena, se alguém for menor de idade, nada sexual ou sensual acontece, para ninguém.' },
    ],
  },
  {
    id: 'voz',
    icon: '🔊',
    title: 'Voz dos personagens',
    blocks: [
      { kind: 'p', text: 'Os personagens podem ler em voz alta o que falam. Em **Configurações**, "Voz dos personagens", escolha quem faz a voz:' },
      { kind: 'ex', tag: 'No aparelho', tone: 'neutro', text: 'Grátis, baixada uma vez, roda sem internet.' },
      { kind: 'ex', tag: 'OpenAI', tone: 'neutro', text: 'Muito expressiva, com a sua chave da OpenAI.' },
      { kind: 'ex', tag: 'ElevenLabs', tone: 'neutro', text: 'A mais natural, com a sua chave da ElevenLabs. Ela sussurra, ri e suspira onde a IA marca, e pode tocar o som de algumas ações (um zíper, uma porta).' },
      { kind: 'ex', tag: 'Do sistema', tone: 'neutro', text: 'Sem baixar nada; no celular costuma ser boa.' },
      { kind: 'p', text: 'Toque numa fala e escolha **Ouvir**, ou ligue o alto-falante no topo da conversa para cada resposta já sair falada. A voz faz uma pausa quando tem uma ação no meio da fala. A voz de cada personagem se escolhe no editor dele, em Opções.' },
    ],
  },
  {
    id: 'relacao',
    icon: '💞',
    title: 'Relação e história',
    blocks: [
      { kind: 'p', text: 'A relação muda sozinha, devagar, pelo que acontece entre vocês: de desconhecidos até apaixonados (ou de rivais até uma trégua). Uma fala simpática não basta; leva várias mensagens.' },
      { kind: 'p', text: 'O personagem também pode **já começar com você**: namorando, noivo ou casado. Aí vocês não se conhecem na história; o que muda é o momento do casal (apaixonados, na rotina, distantes, em crise ou inseparáveis). Escolha em "Como os dois começam", na etapa "A história" do editor.' },
      { kind: 'p', text: 'O personagem pode ter **fases** de personalidade (frio no começo, mais aberto depois) e um **objetivo** para você conquistar, com passos que a história traz aos poucos.' },
      { kind: 'p', text: 'Ele também fala primeiro: quando você volta depois de umas horas, ou quando a conversa esfria com o app aberto. Se você apagar essa mensagem, ele entende o recado e não insiste.' },
      { kind: 'nota', text: 'Quem criou o personagem decide se o estágio da relação aparece na tela ou fica escondido.' },
    ],
  },
  {
    id: 'memoria',
    icon: '🧠',
    title: 'Memória',
    blocks: [
      { kind: 'p', text: 'O personagem guarda o que você conta sobre você (gostos, nomes, planos) e lembra disso depois. Para ver e corrigir, abra o menu da conversa (os três pontos) e vá em "O que ela sabe de você".' },
      { kind: 'p', text: 'Conversas longas viram capítulos resumidos, então mesmo depois de milhares de mensagens ele lembra do começo.' },
    ],
  },
  {
    id: 'criar',
    icon: '🎭',
    title: 'Criar personagem',
    blocks: [
      { kind: 'p', text: 'Em **Criar personagem**, o editor vai em etapas: o básico, quem ele é, a história, o mundo (lore), as opções e a revisão. Quase todo campo tem um botão para a IA escrever, acrescentar ou alterar.' },
      { kind: 'p', text: 'Com pressa? Em **Criar com IA**, toque em **Pela descrição**, conte do seu jeito como o personagem é e toque em **Gerar personagem inteiro**: a IA escreve tudo de uma vez (nome, ficha, falas, primeira mensagem, lore e fases), e você confere antes de criar.' },
      { kind: 'p', text: 'Para alguém de anime, jogo, livro ou filme, toque em **Que já existe**, no mesmo lugar: a IA monta a ficha inteira.' },
      { kind: 'p', text: 'A foto também pode ser feita por IA: em **Foto com IA**, escreva como é a imagem e escolha quem desenha. O **GPT** usa a sua chave da OpenAI. O **Stable Diffusion** (modelo Animagine) só funciona no app de janela, no computador, com o ComfyUI aberto; a IA que escreve transforma o seu pedido nas tags que ele entende. A foto é sempre comum, sem nada adulto.' },
      { kind: 'p', text: 'A primeira mensagem pode ser escrita pela IA, no tamanho que você quiser e com uma ideia da cena. Ela sempre começa no começo da história.' },
      { kind: 'p', text: 'Em **Opções** ficam a relação, a rivalidade, o tempo da história, as mensagens de celular, a voz do personagem e as fases.' },
      { kind: 'nota', text: 'Ao criar e ao importar, a ficha passa por uma lista de palavras proibidas: automutilação e instruções de suicídio, discurso de ódio, estupro, zoofilia, necrofilia, pornografia e qualquer coisa sexual junto de menor de idade. Palavrão de sexo sozinho passa; junto de "novinha" ou de uma idade menor de 18, não.' },
    ],
  },
  {
    id: 'cena',
    icon: '🌦️',
    title: 'Cena, fundo e celular',
    blocks: [
      { kind: 'p', text: 'A IA acompanha onde vocês estão, a hora e o clima. O fundo da conversa muda de cor com a cena, e os efeitos (chuva, neve, vaga-lumes) podem ser ligados em Configurações, "Aparência".' },
      { kind: 'p', text: 'Quando os dois estão longe, o personagem pode mandar **mensagem de celular**, num balão pontilhado. Em mundo sem celular (medieval, por exemplo), isso fica desligado.' },
      { kind: 'p', text: 'Os **gêneros** do personagem (até três) mandam no clima de toda resposta: terror deixa tudo tenso, comédia deixa tudo leve.' },
    ],
  },
  {
    id: 'diamantes',
    icon: '💎',
    title: 'Diamantes, missões e loja',
    blocks: [
      { kind: 'p', text: 'Você ganha diamantes com o bônus do dia, as **missões** do dia e as **conquistas**. Eles compram itens de visual na **Loja**. Não valem dinheiro e não se compram.' },
    ],
  },
  {
    id: 'ia-aparelho',
    icon: '🤖',
    title: 'IA no aparelho',
    blocks: [
      { kind: 'p', text: 'A IA que roda no aparelho é o **franco**, de graça e sem chave. Em **Configurações**, "Quem escreve", escolha **No aparelho** e baixe um dos dois: o **franco PC**, para computador com placa de vídeo (só no app de janela do P.AI 3), ou o **franco celular**, mais leve, que roda também no navegador e no celular. O app marca o recomendado para o seu aparelho. No app de janela ele baixa sozinho (ou, se você já tem os arquivos do franco no PC, use "Escolher a pasta" e ele usa os de lá); no navegador e no celular, por enquanto, só com um endereço dos pesos colado nas Configurações.' },
      { kind: 'p', text: 'Ele é mais fraco que Claude e GPT, mas não corta cena entre adultos. Serve para ficção: ele erra conta e número, então não use para nada de verdade, como dose de remédio ou dinheiro.' },
      { kind: 'p', text: 'Trocar entre **Sua chave** e **No aparelho** não mexe em nenhuma conversa: a mesma história continua com a outra IA.' },
      { kind: 'p', text: 'No modo **Sua chave**, o franco também pode ajudar a IA principal: como **reserva** (em "Se o modelo falhar"), quando o Claude ou o GPT cai, e no interruptor **IA do aparelho na recusa**, que passa para ele só as partes que a principal recusa ou cortaria. A IA principal nunca recebe esse texto.' },
      { kind: 'nota', text: 'Com personagem menor de idade, ou com você menor de idade no seu perfil, nada sexual, nunca, com nenhuma IA. Personagem com menos de 14 anos não tem romance nenhum: a história fica de amizade e aventura. Com o franco quem confere é o próprio app: cada resposta passa por uma checagem antes de aparecer, e a que tenta ir por esse caminho é escrita de novo ou vira recusa.' },
    ],
  },
  {
    id: 'modo-adulto',
    icon: '🔥',
    title: 'Modo +18',
    isNew: true,
    blocks: [
      { kind: 'p', text: 'Um interruptor em **Configurações**, "Modo +18", desligado de início. Ele só liga depois da confirmação de 18 anos e com o **franco** baixado neste aparelho: o modo usa só ele, nunca a IA da sua chave. Ligado, o app muda de cor e mostra só o que é do modo; desligado, tudo do modo some de uma vez, sem apagar nada.' },
      { kind: 'p', text: 'Cada personagem adulto ganha uma **conversa +18** separada da normal, com história e memória próprias. Ela já começa interessada e manda a primeira mensagem. Grupos e cenas do modo também são separados, com cenas prontas próprias e jogos no grupo (verdade ou desafio, strip e roleta, pelo botão de dado no topo).' },
      { kind: 'p', text: 'Na ficha e na aba **Você** aparece o campo **Gostos**: do que a pessoa gosta e quem conduz (dominante, submisso ou reveza). Os gostos moldam a cena sem precisar pedir, e quando batem de frente, os seus ganham.' },
      { kind: 'p', text: 'Em "Não quero", nas Configurações, você lista o que nunca deve acontecer no modo. A lista ganha de gosto, de cena e da Direção: resposta que passa disso é escrita de novo e, insistindo, não aparece.' },
      { kind: 'p', text: 'A personagem pode mandar uma **foto** pelo celular, descrita em texto num balão próprio, e você pode pedir uma. Quando a cena chega ao fim, aparecem **Mais uma rodada** e **Encerrar**.' },
      { kind: 'nota', text: 'No modo só entra quem tem **idade escrita de 18 anos ou mais**, você incluído: personagem sem idade fica de fora, e grupo ou cena com alguém assim some do modo. Cada resposta passa por uma checagem antes de aparecer.' },
    ],
  },
  {
    id: 'backup',
    icon: '💾',
    title: 'Backup, importar e exportar',
    blocks: [
      { kind: 'p', text: 'Em **Configurações**, "Backup", você salva tudo num arquivo e restaura depois, em outro aparelho também. As chaves nunca vão junto.' },
      { kind: 'p', text: 'No editor, "Exportar este personagem" gera um arquivo para compartilhar; o botão de importar no Início lê esse arquivo e também fichas de outros apps.' },
      { kind: 'p', text: 'Ao editar um grupo, "Exportar grupo" leva a situação, as relações e as fichas de todos (a conversa não vai). Importar cria o grupo e quem ainda não existe aqui.' },
      { kind: 'p', text: '"Apagar todos os dados" tira tudo deste aparelho. Não dá para desfazer.' },
    ],
  },
  {
    id: 'config',
    icon: '⚙️',
    title: 'Configurações',
    blocks: [
      { kind: 'ex', tag: 'Tamanho', tone: 'neutro', text: 'Respostas curtas, normais ou longas.' },
      { kind: 'ex', tag: 'Sugestões', tone: 'neutro', text: 'Três ideias do que dizer embaixo de cada fala.' },
      { kind: 'ex', tag: 'Corretor', tone: 'neutro', text: 'Arruma acento, "vc" e maiúscula enquanto você digita.' },
      { kind: 'ex', tag: 'Sons', tone: 'neutro', text: 'Sons baixinhos do app, gravados ou sintetizados.' },
      { kind: 'ex', tag: 'Aparência', tone: 'neutro', text: 'Tema claro ou escuro, fundo da conversa e efeitos.' },
      { kind: 'ex', tag: 'Guia do app', tone: 'neutro', text: 'Mostra de novo o passeio da primeira vez.' },
      { kind: 'p', text: 'No app de janela do PC, as Configurações também procuram e instalam a versão nova.' },
    ],
  },
];

/** Splits **bold** marks into parts for the screen. */
export function boldParts(text: string): { text: string; bold: boolean }[] {
  const parts: { text: string; bold: boolean }[] = [];
  const re = /\*\*([^*]+)\*\*/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) parts.push({ text: text.slice(last, m.index), bold: false });
    parts.push({ text: m[1]!, bold: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), bold: false });
  return parts;
}
