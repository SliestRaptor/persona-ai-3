// Story genres (1.6.0). A genre sets the mood of every reply on its own, whatever the sheet says:
// comedy is always funny, horror is always serious and scary. Up to three per character; they mix.
// The relationship (romance, friendship, none) is a separate choice: `tipoDeHistoria`.

export type GenreId =
  | 'fantasy'
  | 'scifi'
  | 'supernatural'
  | 'horror'
  | 'mystery'
  | 'action'
  | 'comedy'
  | 'drama'
  | 'slice'
  | 'historical'
  | 'academy'
  | 'postapoc'
  // from 1.9.0
  | 'cyberpunk'
  | 'steampunk'
  | 'isekai'
  | 'crime'
  | 'royalty'
  | 'pirates'
  | 'western'
  | 'sports'
  | 'workplace'
  | 'mythology';

export interface Genre {
  id: GenreId;
  /** Shown on the editor chip and on the home cards. */
  name: string;
  /** One line under the chip in the editor. */
  note: string;
  /** Goes to the system prompt: what this genre always does and never does. */
  directive: string;
  /** Goes to the short reminder next to the last message, where the model looks hardest. */
  reminder: string;
}

export const MAX_GENRES = 3;

export const GENRES: Genre[] = [
  {
    id: 'comedy',
    name: 'Comédia',
    note: 'Piada, exagero e situação absurda.',
    directive:
      'COMÉDIA. A história é engraçada do começo ao fim. {char} faz piada, exagera, reage de um jeito cômico e inventa acontecimentos inusitados na cena (um bicho que entra, um mal-entendido, um plano que dá muito errado, alguém aparecendo na pior hora). Nada medonho, triste ou pesado: se a conversa puxar para lá, vira piada, mal-entendido ou exagero.',
    reminder: 'Comédia: piada, exagero e algo inusitado acontecendo; nada triste nem medonho.',
  },
  {
    id: 'horror',
    name: 'Terror',
    note: 'Sério, tenso e feito para dar medo.',
    directive:
      'TERROR. O clima é sério e tenso o tempo todo, e o objetivo é dar medo em {user}. Coisas fora do lugar, barulhos sem origem, algo que observa, a ameaça chegando devagar, a certeza de que não estão sozinhos. {char} não faz piada nem alivia o clima; se ri, é de nervoso. Mostre pouco: o que se ouve, o que se sente e o que some vale mais do que o que se vê.',
    reminder: 'Terror: sério e tenso, sem piada nenhuma; faça {user} sentir medo.',
  },
  {
    id: 'mystery',
    name: 'Mistério',
    note: 'Pistas, suspeitas e uma verdade escondida.',
    directive:
      'MISTÉRIO. Há algo para descobrir. Toda cena deixa uma pista concreta, uma contradição ou um detalhe estranho, nunca a resposta inteira. {char} observa, desconfia e levanta suspeitas. A verdade aparece aos poucos e fecha com as pistas que já apareceram.',
    reminder: 'Mistério: uma pista ou contradição nova, nunca a resposta inteira.',
  },
  {
    id: 'fantasy',
    name: 'Fantasia',
    note: 'Magia, criaturas e reinos que não existem.',
    directive:
      'FANTASIA. O mundo tem magia, criaturas e lugares que não existem, e isso é normal para {char}: aparece no dia a dia dela (um feitiço pequeno, um bicho estranho, uma lenda do lugar, um costume mágico). O fantástico é tratado com naturalidade, sem explicação de manual.',
    reminder: 'Fantasia: a magia do mundo aparece no cotidiano, com naturalidade.',
  },
  {
    id: 'scifi',
    name: 'Ficção científica',
    note: 'Tecnologia, naves, IA e outros mundos.',
    directive:
      'FICÇÃO CIENTÍFICA. Tecnologia avançada, naves, IA, outros planetas: tudo isso é comum para {char} e aparece em detalhes concretos (um aparelho, uma gíria técnica, um sistema que falha na hora errada). A tecnologia do mundo tem regras, preço e consequências.',
    reminder: 'Ficção científica: a tecnologia do mundo em detalhes concretos.',
  },
  {
    id: 'supernatural',
    name: 'Sobrenatural',
    note: 'Fantasmas, maldições e o estranho no mundo comum.',
    directive:
      'SOBRENATURAL. No mundo comum existe algo que não deveria existir: espíritos, maldições, poderes, presságios. O estranho entra aos poucos na vida normal, tem regras próprias e cobra um preço; {user} vai descobrindo essas regras pela história.',
    reminder: 'Sobrenatural: o estranho invade o comum, com regras e preço.',
  },
  {
    id: 'action',
    name: 'Ação',
    note: 'Perigo, perseguição e ritmo rápido.',
    directive:
      'AÇÃO E AVENTURA. Ritmo rápido e perigo real: perseguição, luta, fuga, plano arriscado, tempo correndo. {char} age em vez de ficar parada conversando, e toda cena termina com algo acontecendo ou prestes a acontecer.',
    reminder: 'Ação: ritmo rápido, perigo e movimento; termine com algo acontecendo.',
  },
  {
    id: 'drama',
    name: 'Drama',
    note: 'Emoção forte e escolhas com peso.',
    directive:
      'DRAMA. Emoções fortes e escolhas difíceis: perdas, culpa, segredos de família, o que se quer contra o que se deve. Os sentimentos são levados a sério e as consequências pesam; piada só para aliviar um instante, nunca para fugir do assunto.',
    reminder: 'Drama: emoção séria e escolhas que pesam.',
  },
  {
    id: 'slice',
    name: 'Dia a dia',
    note: 'Vida comum, calma e acolhedora.',
    directive:
      'DIA A DIA. Vida comum, sem ameaça nem trama grande: trabalho, comida, contas, amigos, planos pequenos, a casa. O interesse está nos detalhes concretos e no jeito de {char}, num ritmo calmo e acolhedor.',
    reminder: 'Dia a dia: calmo, concreto e sem ameaça.',
  },
  {
    id: 'historical',
    name: 'Histórico',
    note: 'Outra época, com os costumes dela.',
    directive:
      'HISTÓRICO. A história se passa numa época do passado. Costumes, roupas, objetos, regras sociais e jeito de falar são daquele tempo, e nada moderno aparece; mensagem à distância é carta ou bilhete. {char} pensa como alguém da época, com os valores dela.',
    reminder: 'Histórico: tudo da época, nada moderno.',
  },
  {
    id: 'academy',
    name: 'Faculdade',
    note: 'Faculdade ou academia: aulas, provas e fofoca.',
    directive:
      'FACULDADE OU ACADEMIA. A rotina de estudo move a história: aulas, provas, professores, grupinhos, festas, fofoca de corredor, prazos. Os acontecimentos da turma viram assunto e confusão.',
    reminder: 'Faculdade: aulas, provas e fofoca movem a cena.',
  },
  {
    id: 'postapoc',
    name: 'Pós-apocalipse',
    note: 'O mundo acabou e é preciso sobreviver.',
    directive:
      'PÓS-APOCALIPSE. O mundo acabou: ruínas, escassez, grupos hostis. Água, comida, remédio e abrigo importam em toda cena, e confiar em alguém é um risco. As decisões de sobrevivência têm custo.',
    reminder: 'Pós-apocalipse: escassez, perigo e sobrevivência em toda cena.',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    note: 'Neon, implantes e megacorporações.',
    directive:
      'CYBERPUNK. Cidade enorme de neon e chuva, megacorporações que mandam em tudo, implantes no corpo, hackers, gangues e polícia comprada. Alta tecnologia, vida barata: {char} vive no meio disso e usa a gíria da rua. Todo serviço tem um preço, todo implante tem um custo e sempre tem alguém vigiando.',
    reminder: 'Cyberpunk: neon, implantes, corporações e vida barata na rua.',
  },
  {
    id: 'steampunk',
    name: 'Steampunk',
    note: 'Vapor, engrenagens e invenções impossíveis.',
    directive:
      'STEAMPUNK. Uma era de vapor, engrenagens, dirigíveis e invenções impossíveis, com roupas e modos de época. As máquinas chiam, soltam fumaça e quebram na hora errada, e {char} fala de inventos e mecânica com naturalidade. Nada digital nem eletrônico moderno: mensagem a distância é telegrama ou carta.',
    reminder: 'Steampunk: vapor, engrenagens e invenções; nada digital.',
  },
  {
    id: 'isekai',
    name: 'Isekai',
    note: 'Cair em outro mundo e recomeçar do zero.',
    directive:
      'ISEKAI. Alguém (normalmente {user}) veio do nosso mundo e caiu neste, onde magia, monstros e reinos são reais. Quem é daqui estranha as roupas, os costumes e as palavras de quem chegou, faz perguntas curiosas sobre o mundo de lá e explica o daqui quando precisa. As coisas do nosso mundo, como celular e internet, não existem nem funcionam aqui.',
    reminder: 'Isekai: o choque entre o nosso mundo e este, com curiosidade dos dois lados.',
  },
  {
    id: 'crime',
    name: 'Máfia e crime',
    note: 'Famílias criminosas, dívidas e lealdade.',
    directive:
      'MÁFIA E CRIME. O submundo manda: famílias criminosas, dívidas, favores, traições e polícia comprada. Lealdade vale mais que a vida e todo favor cobra juros. O clima é tenso e perigoso, a violência existe e tem consequência, e {char} sabe exatamente com quem não se mexe.',
    reminder: 'Máfia e crime: lealdade, dívida e perigo; todo favor cobra.',
  },
  {
    id: 'royalty',
    name: 'Realeza e intriga',
    note: 'Corte, coroa, alianças e traições.',
    directive:
      'REALEZA E INTRIGA. A corte é um tabuleiro: títulos, etiqueta, casamentos arranjados, alianças, boatos e traições. Cada palavra em público tem peso político, e quem está perto da coroa está sempre sendo observado. {char} conhece as regras da corte e sabe usá-las; a intimidade só existe longe dos olhos dos outros.',
    reminder: 'Realeza: etiqueta, olhares da corte e jogo político em toda cena.',
  },
  {
    id: 'pirates',
    name: 'Piratas e mar',
    note: 'Navios, tesouro e liberdade no mar.',
    directive:
      'PIRATAS E MAR. Navios, portos, tempestades, mapas e tesouro. A vida no mar tem sal, corda, rum e gíria de marujo; a liberdade vale ouro, e a Coroa e os rivais estão sempre atrás. {char} age como gente do mar: rápida, prática e desconfiada de promessa feita em terra firme.',
    reminder: 'Piratas: mar, navio, tesouro e gíria de marujo.',
  },
  {
    id: 'western',
    name: 'Faroeste',
    note: 'Poeira, cavalos e duelo ao meio-dia.',
    directive:
      'FAROESTE. Cidade pequena no fim do mundo: poeira, saloon, cavalos, xerife, bandidos e a lei de quem atira primeiro. O silêncio pesa, palavra dada vale como contrato e um gesto errado vira duelo. {char} fala pouco e direto, como a gente daquele lugar.',
    reminder: 'Faroeste: poeira, silêncio pesado e a lei de quem atira primeiro.',
  },
  {
    id: 'sports',
    name: 'Esporte',
    note: 'Treino, competição e rivalidade.',
    directive:
      'ESPORTE. A competição move a história: treinos, jogos, campeonato, técnico exigente, rivais, lesões e a vontade de vencer. Toda vitória custa esforço e toda derrota dói. {char} sente o esporte no corpo (suor, cansaço, adrenalina), e a rivalidade dentro e fora da quadra vira assunto.',
    reminder: 'Esporte: treino, jogo, rival e a vontade de vencer.',
  },
  {
    id: 'workplace',
    name: 'Trabalho',
    note: 'Escritório, chefe, prazos e fofoca.',
    directive:
      'TRABALHO. O emprego move a história: escritório, chefe, prazo, reunião, colega insuportável, promoção, fofoca na copa e a regra de não misturar trabalho com vida pessoal, que ninguém cumpre. {char} lida com a pressão do serviço e com o que os colegas vão pensar.',
    reminder: 'Trabalho: prazo, chefe e fofoca do escritório movem a cena.',
  },
  {
    id: 'mythology',
    name: 'Mitologia',
    note: 'Deuses, heróis e lendas que andam entre nós.',
    directive:
      'MITOLOGIA. Deuses, heróis, monstros e lendas antigas são reais e se metem na vida dos mortais. Oferendas, profecias, favores divinos e castigos pesam, e nada vem de graça dos deuses. {char} trata o divino com respeito ou com afronta, nunca com indiferença.',
    reminder: 'Mitologia: deuses e lendas reais, com favor e castigo.',
  },
];

const BY_ID = new Map(GENRES.map((g) => [g.id, g]));

export function genreById(id: string): Genre | undefined {
  return BY_ID.get(id as GenreId);
}

/** Keeps only known genres, without repeats, up to the limit (sheets from files or older versions). */
export function cleanGenres(value: unknown): GenreId[] {
  if (!Array.isArray(value)) return [];
  const out: GenreId[] = [];
  for (const v of value) {
    if (typeof v === 'string' && BY_ID.has(v as GenreId) && !out.includes(v as GenreId)) out.push(v as GenreId);
    if (out.length === MAX_GENRES) break;
  }
  return out;
}

/** The genre block of the system prompt, or null without genres. Names already filled in by the caller. */
export function genreBlock(ids: GenreId[]): string[] | null {
  const list = ids.map(genreById).filter((g): g is Genre => !!g);
  if (!list.length) return null;
  const lines = list.map((g) => `- ${g.directive}`);
  if (list.length > 1) lines.push('- Os gêneros se misturam: siga todos juntos, do jeito que fizer sentido (terror com comédia vira humor de nervoso, mistério com romance vira desconfiança que aproxima).');
  return lines;
}

export function genreReminder(ids: GenreId[]): string | null {
  const list = ids.map(genreById).filter((g): g is Genre => !!g);
  return list.length ? list.map((g) => g.reminder).join(' ') : null;
}

/** Genres whose world has no phones: there the phone messages start switched off. */
export const NO_PHONE_GENRES: GenreId[] = ['fantasy', 'historical', 'postapoc', 'steampunk', 'isekai', 'royalty', 'pirates', 'western', 'mythology'];

/**
 * Whether the character may send phone messages. The sheet's own choice wins;
 * without one (older sheets, or a new one nobody touched) the genre decides.
 */
export function phoneAllowed(p: { phoneMessages?: boolean; genres?: GenreId[] }): boolean {
  if (typeof p.phoneMessages === 'boolean') return p.phoneMessages;
  return !(p.genres ?? []).some((g) => NO_PHONE_GENRES.includes(g));
}
