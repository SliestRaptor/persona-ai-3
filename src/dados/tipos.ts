// Formato dos dados guardados no aparelho (IndexedDB, via Dexie).

import type { Ambient, Effect, Light, Mood } from '../servicos/backdrop';
import type { GenreId } from '../servicos/genres';

export type OrigemPersonagem = 'teste' | 'usuario' | 'catalogo';
export type TipoDeHistoria = 'romance' | 'ficcao' | 'outro';

/** Um pedaço da lore: só entra no prompt quando um gatilho aparece nas últimas falas. */
export interface TopicoDeLore {
  titulo: string;
  gatilhos: string[];
  texto: string;
}

/** Uma fase de personalidade (v1.1). Só a fase atual vai ao prompt. */
export interface Fase {
  nome: string;
  texto: string;
  expressao: string;
  exemplos: string;
  /** O que faz o personagem passar para a PRÓXIMA fase ("quando ele a defender diante da turma"). Vazio: vale o estágio do relacionamento. */
  gatilho?: string;
}

/** 7.4.0: how the character and {user} start the story. */
export type ComecoDoRelacionamento = 'zero' | 'namorando' | 'noivos' | 'casados';

export interface OpcoesDeRelacionamento {
  /** O relacionamento muda ao longo da conversa (estágios escondidos ou à vista). */
  ativo: boolean;
  /** Mostrar o estágio numa faixa discreta no cabeçalho do chat. */
  visivel: boolean;
  /** Usar o conjunto de estágios de rivalidade (Inimigos, Rivais, Trégua...). */
  rivalidade: boolean;
  /**
   * 7.4.0: how the two start the story. "zero" (or missing) is meeting from scratch; the others are a
   * couple from before the story (romance only), with their own stages (servicos/relacionamento.ts).
   */
  comeco?: ComecoDoRelacionamento;
}

export interface Personagem {
  id?: number;
  nome: string;
  /** Uma linha curta embaixo do nome, em versalete ("estudante de arquitetura"). */
  papel: string;
  descricao: string;
  personalidade: string;
  aparencia: string;
  /** Como ela fala: exemplos de falas, uma por linha ou em blocos. */
  exemplosDeFala: string;
  primeiraMensagem: string;
  /** Idade informada na ficha. Vazia = a trava de idade não age. */
  idade: number | null;
  avatar: string | null;
  origem: OrigemPersonagem;
  criadoEm: number;

  // ---- a partir da 0.3.0 ----
  genero: string;
  tipoDeHistoria: TipoDeHistoria;
  /** Objetivo principal do USUÁRIO ("Conquistar o coração de {char}"). Nunca da personagem. */
  objetivo: string;
  /** Resumo denso da ficha, gerado na criação, que vai para o prompt no lugar dos campos soltos. */
  cartao: string;
  lore: string;
  topicosDeLore: TopicoDeLore[];
  rituais: string[];
  /** Passos do objetivo principal, na ordem (4 a 6). */
  arco: string[];
  relacionamento: OpcoesDeRelacionamento;
  fases: Fase[];
  /** A IA mantém hora e dia da história; sem isso vale o relógio do aparelho. */
  tempoNarrativo: boolean;

  // ---- from 1.6.0 ----
  /** Up to three genres; each one sets the mood of every reply (see servicos/genres.ts). */
  genres: GenreId[];

  // ---- from 1.8.0 ----
  /** Phone messages ([CELULAR]) on or off. Missing = decided by the genre (see phoneAllowed). */
  phoneMessages?: boolean;

  // ---- from 7.0.0 ----
  /** The voice picked for this character in each engine. Missing or empty = chosen by gender. */
  voice?: CharacterVoice;
}

/** 7.0.0: the voice of one character, per engine (ai/voice). Every field is optional. */
export interface CharacterVoice {
  /** Supertonic voice on the device: F1 to F5, M1 to M5. */
  local?: string;
  /** OpenAI voice name (marin, cedar...). */
  openai?: string;
  /** How the character speaks, for the OpenAI voice ("voz rouca, fala devagar"). */
  style?: string;
  /** ElevenLabs voice id from the person's account, and its name to show. */
  elevenlabs?: string;
  elevenlabsName?: string;
  /** Name of a voice of the device's own speech. */
  sistema?: string;
}

export const RELACIONAMENTO_PADRAO: OpcoesDeRelacionamento = { ativo: true, visivel: false, rivalidade: false };

/** Preenche o que falta num personagem guardado por uma versão anterior. */
export function completarPersonagem(p: Partial<Personagem> & Pick<Personagem, 'nome'>): Personagem {
  return {
    papel: '',
    descricao: '',
    personalidade: '',
    aparencia: '',
    exemplosDeFala: '',
    primeiraMensagem: '',
    idade: null,
    avatar: null,
    origem: 'usuario',
    criadoEm: 0,
    genero: '',
    tipoDeHistoria: 'romance',
    objetivo: '',
    cartao: '',
    lore: '',
    topicosDeLore: [],
    rituais: [],
    arco: [],
    fases: [],
    tempoNarrativo: false,
    genres: [],
    ...p,
    relacionamento: { ...RELACIONAMENTO_PADRAO, ...(p.relacionamento ?? {}) },
  };
}

/** How the characters address the person (4.3.0). '' = not told: they avoid gendered words. */
export type GeneroDaPersona = '' | 'masculino' | 'feminino' | 'neutro';

export interface Persona {
  nome: string;
  sobre: string;
  idade: number | null;
  /** From 4.3.0. Older saved profiles come without it (= not told). */
  genero: GeneroDaPersona;
  /** Até 5 traços que colorem a reação da personagem ao usuário (a partir da 1.0.0). */
  tracos: string[];
  /** Apelidos por estágio de relacionamento (a partir da 1.0.0): chave = nome do estágio. */
  apelidos: Record<string, string[]>;
}

/** Um perfil de persona guardado; o ativo é o que vale no chat (a partir da 1.0.0). */
export interface PerfilDePersona extends Persona {
  id: string;
  /** Nome do perfil na lista (pode ser diferente do nome do usuário na história). */
  rotulo: string;
}

export const PERSONA_VAZIA: Persona = { nome: '', sobre: '', idade: null, genero: '', tracos: [], apelidos: {} };

const GENEROS_DA_PERSONA: GeneroDaPersona[] = ['', 'masculino', 'feminino', 'neutro'];

export function completarPersona(p: Partial<Persona> | undefined): Persona {
  const genero = GENEROS_DA_PERSONA.includes(p?.genero as GeneroDaPersona) ? (p!.genero as GeneroDaPersona) : '';
  return { ...PERSONA_VAZIA, ...(p ?? {}), genero, tracos: [...(p?.tracos ?? [])], apelidos: { ...(p?.apelidos ?? {}) } };
}

export function completarPerfil(p: Partial<PerfilDePersona> & { id: string }): PerfilDePersona {
  return { ...completarPersona(p), id: p.id, rotulo: (p.rotulo ?? '').trim() || (p.nome ?? '').trim() || 'Meu perfil' };
}

export const MAX_TRACOS = 5;

/** Traços sugeridos para a persona: colorem como a personagem reage ao usuário. */
export const TRACOS_SUGERIDOS = [
  'Tímido',
  'Brincalhão',
  'Ansioso',
  'Sarcástico',
  'Romântico',
  'Carinhoso',
  'Reservado',
  'Curioso',
  'Teimoso',
  'Sonhador',
  'Sensível',
  'Dramático',
  'Competitivo',
  'Protetor',
  'Desastrado',
  'Misterioso',
  'Ciumento',
  'Inseguro',
  'Corajoso',
  'Gentil',
  'Zoeiro',
  'Calado',
  'Nerd',
  'Aventureiro',
];

export type RitmoDoArco = 'respirar' | 'normal' | 'retomar';

/** Tudo o que a conversa guarda por baixo dos panos (o usuário não vê). */
export interface EstadoDaConversa {
  local: string;
  clima: string;
  /** Hora da história ("21:30"), só com tempo narrativo. */
  hora: string;
  /** Dia da história (1 = o primeiro). */
  dia: number;
  /** Índice do estágio de relacionamento (no conjunto do personagem). */
  estagio: number;
  motivoDoEstagio: string;
  /** 6.8.1: the reply count when the stage last moved (pacing: it never climbs twice in a row). */
  estagioDesde: number;
  /**
   * 7.4.0: which list of stages `estagio` points into ('romance', 'casal'...). When it does not match the
   * character's list anymore (the creator changed how the two start), the stage goes back to that list's start.
   */
  estagioConjunto?: string;
  /** Fase de personalidade atual (índice) e quantas respostas a personagem já escreveu nela. */
  fase: number;
  mensagensNaFase: number;
  /** Quantos passos do arco já foram concluídos e as respostas desde o último avanço. */
  arcoConcluidos: number;
  respostasDesdeOAvancoDoArco: number;
  /** Respostas da personagem nesta conversa (relógio interno das regras). */
  respostas: number;
  /** Lembrete de continuidade para a âncora dos próximos turnos. */
  lembrete: string;
  /** O defeito de estilo que o leitor de código achou na última resposta ("evite isso agora"). */
  alertaDeEstilo: string;
  /** Resposta em que uma consequência apareceu pela última vez e quais já apareceram. */
  consequenciaEm: number;
  consequenciasUsadas: string[];
  iniciativaEm: number;
  /**
   * 6.7.1: id of the message her deleted initiative came after (0 = none). The person said "not now":
   * she does not speak on her own again until the conversation moves past that message.
   */
  declinedAfterId: number;
  /** Scene tags for the dynamic background (1.6.0): kind of place, light, mood, weather effect. */
  sceneAmbient: Ambient | '';
  sceneLight: Light | '';
  sceneMood: Mood | '';
  sceneEffect: Effect | '';
}

export const ESTADO_VAZIO: EstadoDaConversa = {
  local: '',
  clima: '',
  hora: '',
  dia: 1,
  estagio: 0,
  motivoDoEstagio: '',
  estagioDesde: 0,
  fase: 0,
  mensagensNaFase: 0,
  arcoConcluidos: 0,
  respostasDesdeOAvancoDoArco: 99,
  respostas: 0,
  lembrete: '',
  alertaDeEstilo: '',
  consequenciaEm: -99,
  consequenciasUsadas: [],
  iniciativaEm: 0,
  declinedAfterId: 0,
  sceneAmbient: '',
  sceneLight: '',
  sceneMood: '',
  sceneEffect: '',
};

export function completarEstado(e: Partial<EstadoDaConversa> | undefined): EstadoDaConversa {
  return { ...ESTADO_VAZIO, ...(e ?? {}), consequenciasUsadas: [...(e?.consequenciasUsadas ?? [])] };
}

/** Pessoa secundária da história (v1.1): escondida do usuário, resumida no prompt. */
export interface Secundario {
  nome: string;
  relacao: string;
  personalidade: string;
  segredo: string;
}

export interface Conversa {
  id?: number;
  personagemId: number;
  criadaEm: number;
  atualizadaEm: number;
  estado?: EstadoDaConversa;
  secundarios?: Secundario[];

  // ---- from 3.0.0 ----
  /** "The story so far": every closed part of the story, compressed (see servicos/chapters.ts). */
  storySoFar?: string;
  /** How many parts storySoFar was written from; a different count means it must be rewritten. */
  storyParts?: number;
  /** The person corrected storySoFar by hand: the next rewrite keeps the corrections. */
  storyEdited?: boolean;
  /** Name of this line of the story in the line picker. */
  title?: string;
  /** The line this one branched from, and the message it branched after. */
  branchOf?: number;
  branchFrom?: number;
}

/**
 * Long memory of one conversation (3.0.0). Level 0 is a chapter: 40 messages that left the
 * history window, summarized. Level 1 is a part: 8 chapters, summarized again.
 */
export interface Chapter {
  id?: number;
  conversaId: number;
  level: 0 | 1;
  /** Position within its level, from 0. */
  index: number;
  /** First and last message id it covers (inclusive). */
  fromId: number;
  toId: number;
  title: string;
  summary: string;
  /** Concrete things worth recalling later: events, promises, names, places, objects. */
  facts: string[];
  /** Turning points the story must never contradict (the first kiss, a secret told). */
  milestones: string[];
  createdAt: number;
  /** Corrected by the person in the Memory tab. */
  edited?: boolean;
}

export type PapelNaConversa = 'usuario' | 'personagem';

export interface Mensagem {
  id?: number;
  conversaId: number;
  papel: PapelNaConversa;
  /** Texto como guardado: pode ter [CELULAR]...[/CELULAR], nunca o bloco de sugestões. */
  texto: string;
  criadoEm: number;
  /** Respostas sugeridas para o usuário (só na última fala do personagem). */
  sugestoes?: string[];
  /** Modelo que escreveu a fala (só personagem). */
  modelo?: string;
  /** Todas as versões da mesma fala (ao regerar). `texto` é a que está valendo. */
  variantes?: string[];
  /** Fala escrita por iniciativa da personagem (ao abrir a conversa ou depois de um silêncio). */
  iniciativa?: boolean;
  /** 7.3.0: said during a call (spoken, or typed in the call screen). */
  ligacao?: boolean;
  /**
   * 7.5.0: written by the AI on the device instead of the key's AI: 'recusa' (the key's AI refused) or
   * 'intimo' (a sex scene). The key's AI never reads this text back: it gets a placeholder.
   */
  viaLocal?: 'recusa' | 'intimo';
  /** O estado da conversa antes desta fala: serve para voltar atrás ao regerar, editar ou apagar. */
  estadoAntes?: EstadoDaConversa;
  /** A "Direção" escolhida junto desta fala do usuário (vale só para a resposta a ela). */
  direcao?: string;
}

export interface Memoria {
  id?: number;
  personagemId: number;
  texto: string;
  criadaEm: number;
  origem: 'ia' | 'usuario';
}
