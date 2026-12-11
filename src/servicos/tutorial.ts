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
    isNew: true,
    blocks: [
      { kind: 'p', text: 'O botão de **telefone** no topo da conversa liga para o personagem. Ele atende do jeito dele e fala em voz alta; você responde **falando** ou pelo **teclado** da ligação.' },
      { kind: 'passos', items: ['Toque no telefone e espere ele atender.', 'Quando aparecer "Pode falar", fale normalmente. Quando você para, ele entende e responde.', 'Para responder escrevendo, toque em **Teclado**.', 'Toque em **Interromper** para cortar a fala dele, e em **Desligar** para encerrar.'] },
      { kind: 'p', text: 'Tudo o que vocês falam entra na conversa com a etiqueta "Na ligação", e a história continua depois.' },
      { kind: 'nota', text: 'A ligação usa a voz dos personagens (precisa estar ligada) e quem ouve você é escolhido em Configurações, "Voz dos personagens", em "Ouvir você nas ligações". O do aparelho é grátis e baixa uns 565 MB na primeira vez.' },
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
    id: 'backup',
    icon: '💾',
    title: 'Backup, importar e exportar',
    blocks: [
      { kind: 'p', text: 'Em **Configurações**, "Backup", você salva tudo num arquivo e restaura depois, em outro aparelho também. As chaves nunca vão junto.' },
      { kind: 'p', text: 'No editor, "Exportar este personagem" gera um arquivo para compartilhar; o botão de importar no Início lê esse arquivo e também fichas de outros apps.' },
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
