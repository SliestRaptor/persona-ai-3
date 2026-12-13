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

  // ---- from 9.0.0 ----
  /** What attracts this character and how they like it, used only by the +18 mode (never sent to the key's AI). */
  gostos?: Gostos;
}

/** 9.0.0: who leads, in the +18 mode. '' = not told. */
export type Lead = '' | 'dominante' | 'submisso' | 'reveza';

/** 9.0.0: likes and attraction for the +18 mode (free text) and who leads. Lives only on the device. */
export interface Gostos {
  text: string;
  lead: Lead;
}

export const LEADS: Lead[] = ['', 'dominante', 'submisso', 'reveza'];

export function completeGostos(g: Partial<Gostos> | undefined): Gostos {
  const lead = LEADS.includes(g?.lead as Lead) ? (g!.lead as Lead) : '';
  return { text: typeof g?.text === 'string' ? g.text : '', lead };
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
  /** 9.0.0: the person's likes for the +18 mode. Missing = none. */
  gostos?: Gostos;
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
  /** 9.0.0, +18 conversations only: hidden arousal 0 to 100 (see adult/heat.ts). */
  heat?: number;
  /** 9.0.0: the last reply was the climax; the screen offers "mais uma rodada" or "encerrar". */
  climax?: boolean;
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

  // ---- from 8.0.0 ----
  /** A group chat line: the group it belongs to (personagemId is then 0, no character owns it). */
  groupId?: number;
  /** 9.0.0: a +18 conversation (only seen with the mode on; nothing of it crosses to the normal one). */
  adult?: boolean;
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

  // ---- from 8.0.0, group chat only ----
  /** The character who said it (papel 'personagem'). Missing on a narrator line or a person's line. */
  speakerId?: number;
  /** The narrator wrote it (papel 'personagem', no speakerId). */
  narrator?: boolean;
  /** A whisper: the one character in it. Nobody else ever reads the text, only that something was whispered. */
  whisperTo?: number;
  /** A discreet scene line instead of speech: someone arrived or left, or the situation changed. */
  event?: 'arrived' | 'left' | 'situation';
  /** Who was in the scene when it was said: only they know it. */
  presentIds?: number[];
  /** Said while the person only watched (watch mode). */
  watched?: boolean;
  /** Presence and affinity before this line, to go back on regenerate, edit or undo. */
  sceneBefore?: GroupScene;
}

export interface Memoria {
  id?: number;
  personagemId: number;
  texto: string;
  criadaEm: number;
  origem: 'ia' | 'usuario';
  /** 8.0.0: learned in this group chat (cross memory), not in the character's own chat. */
  groupId?: number;
  /** 9.0.0: learned in the +18 conversation; only shown and used there. */
  adult?: boolean;
}

// ---------- group chat (8.0.0) ----------

/** How two characters of a group relate ("rivais", "irmãs", "ex" or free text). Order of a and b does not matter. */
export interface GroupRelation {
  a: number;
  b: number;
  kind: string;
}

/** What changes during a group scene and has to go back when a line is undone. */
export interface GroupScene {
  presentIds: number[];
  /** Affinity of each character with the person in this group, -5 to 5, by character id. */
  affinity: Record<string, number>;
  /** 9.0.0, +18 groups: each character's hidden arousal (0 to 100), by character id. */
  heat?: Record<string, number>;
  /** 9.0.0: the character whose climax was the last line (the buttons show), if any. */
  climaxBy?: number;
  /** 9.0.0: the game running in a +18 group, if any. */
  game?: GroupGame;
}

/** 9.0.0: a game of a +18 group, drawn and run by the app; the franco narrates. */
export interface GroupGame {
  kind: 'verdade' | 'strip' | 'roleta';
  round: number;
  /** The last draw, shown on screen and given to the franco. */
  draw: GameDraw | null;
  /** strip: pieces left per participant, by id ('user' for the person). */
  pieces?: Record<string, number>;
}

export interface GameDraw {
  /** Who acts and who receives: a character id or 'user'. */
  from: number | 'user';
  to: number | 'user';
  /** verdade: 'verdade' or 'desafio'; roleta: the action drawn; strip: 'perdeu'. */
  what: string;
}

export interface Group {
  id?: number;
  name: string;
  /** The characters, in the order the person picked (2 to 6). */
  characterIds: number[];
  /** What puts everyone in the same scene, written by the person ({user} and the names allowed). */
  situation: string;
  where: string;
  when: string;
  /** Who the person is in the scene (optional). */
  userRole: string;
  relations: GroupRelation[];
  /** Who is in the scene now, and each one's affinity with the person. */
  scene: GroupScene;
  narrator: boolean;
  /** The persona profile used in this group; '' = the active profile. */
  profileId: string;
  /** Changes to the situation after it started, in order: each one entered the story as a twist. */
  situationChanges?: string[];
  /** Characters deleted after the group started: their old lines keep this name. */
  departed?: Record<string, string>;
  /** 8.1.0: this group is one play of a scene (Cenas), not a group the person made. */
  play?: ScenePlay;
  /** 9.0.0: a +18 group or a play of a +18 scene (only seen with the mode on). */
  adult?: boolean;
  createdAt: number;
  updatedAt: number;
}

export const MIN_GROUP = 2;
export const MAX_GROUP = 6;
/** 8.1.0: a scene can be played with one character. */
export const MIN_SCENE_CAST = 1;

// ---------- scenes (8.1.0) ----------

/** How far a scene goes. The author marks it; the word list and headsToSex only raise it. */
export type SceneRating = 'neutral' | 'romance' | 'sensual';

/** The time, weather and place a scene starts in (they go into the hidden state). */
export interface SceneAmbient {
  hour: string;
  weather: string;
  place: string;
}

/** A reusable script of what happens, written by whoever made it. */
export interface Scene {
  id?: number;
  /** Default scenes (scenes/catalog.ts) have a stable key; they cannot be edited, only copied. */
  catalogKey?: string;
  title: string;
  /** One or two lines for the library. */
  summary: string;
  /** What happens, with {user}, {char}, {char1}... and free fields like {lugar}. */
  text: string;
  rating: SceneRating;
  /** Steps the scene follows in order ([] = off). */
  stages: string[];
  /** "termina quando {char1} confessa" ('' = off). */
  endCondition: string;
  /** Role of each numbered slot, by its key ("char1": "o anfitrião"). */
  roles: Record<string, string>;
  /** Example of each free field, by its key ("lugar": "um parque de diversões"). */
  fieldExamples: Record<string, string>;
  ambient: SceneAmbient;
  /** Rules that hold for the whole scene ("ninguém pode mentir"). */
  rules: string[];
  /** Genre ids and free tags. */
  tags: string[];
  /** Data URL of the cover, shown as the background of the scene. */
  cover: string | null;
  favorite: boolean;
  /** Sequence: the scene that comes after this one (it starts where this one ended). */
  nextId?: number | null;
  /** Characters suggested per slot ("char1", "char"), by name (the default scenes suggest the catalog's). */
  suggested: Record<string, string[]>;
  /** 9.0.0: a +18 scene: only in the +18 library, played only by the franco. */
  adult?: boolean;
  /** 9.0.0, +18 scenes: where the hidden arousal starts (0 to 100); missing = the default start. */
  heatStart?: number;
  createdAt: number;
  updatedAt: number;
}

/** Someone the scene needs who is not one of the person's characters: made up for an empty slot. */
export interface SceneExtra {
  slot: string;
  name: string;
  age: number | null;
  role: string;
  about: string;
}

/** One play of a scene, kept on the group that runs it. */
export interface ScenePlay {
  sceneId: number;
  title: string;
  rating: SceneRating;
  stages: string[];
  /** Index of the stage the scene is in now. */
  stage: number;
  endCondition: string;
  rules: string[];
  /** Role in this scene of each character, by character id. */
  roles: Record<string, string>;
  /** Who took each slot: a character id, or null when a made-up person took it (see extras). */
  slots: Record<string, number | null>;
  extras: SceneExtra[];
  fields: Record<string, string>;
  done: boolean;
  /** The play of the scene before this one in a sequence, if any. */
  previousGroupId?: number;
  /** How many scenes of a sequence led here, this one included (1 = first). */
  chain?: number;
  /** 9.0.0, +18 scenes: where the hidden arousal starts. */
  heatStart?: number;
}

export function completeScene(s: Partial<Scene> & Pick<Scene, 'title'>): Scene {
  return {
    summary: '',
    text: '',
    rating: 'neutral',
    stages: [],
    endCondition: '',
    roles: {},
    fieldExamples: {},
    rules: [],
    tags: [],
    cover: null,
    favorite: false,
    suggested: {},
    createdAt: 0,
    updatedAt: 0,
    ...s,
    ambient: { hour: '', weather: '', place: '', ...(s.ambient ?? {}) },
  };
}

/** Fills what a group saved by an older build (or a file) may lack. */
export function completeGroup(g: Partial<Group> & Pick<Group, 'name' | 'characterIds'>): Group {
  const ids = [...new Set(g.characterIds.filter((n) => typeof n === 'number'))];
  const present = (g.scene?.presentIds ?? ids).filter((n) => ids.includes(n));
  return {
    situation: '',
    where: '',
    when: '',
    userRole: '',
    relations: [],
    narrator: true,
    profileId: '',
    createdAt: 0,
    updatedAt: 0,
    ...g,
    characterIds: ids,
    scene: { presentIds: present, affinity: { ...(g.scene?.affinity ?? {}) } },
  };
}
