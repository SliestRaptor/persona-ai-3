// 4.7.0: "Alterar o personagem todo". The person says what to change ("she is a redhead", "he lives
// in Tokyo now") and one call rewrites every field the change touches, so the sheet stays coherent.
// The AI sends back only the fields that changed; the rest of the sheet is not touched.

import { gerar } from '../ai/cliente';
import { lerObjetoJson, listaDeTextos, texto } from '../ai/json';
import type { MensagemIA } from '../ai/tipos';
import { fichaComoDados, LIMITE_DE_CAMPO, lerFases, REGRAS, type OpcoesDeCriacao } from './campos';
import { PASSOS_MAX, PASSOS_MIN } from './criacao';
import { moderarFicha, type Ficha } from './ficha';
import { repairUserGender } from './userGender';
import { withoutDashes } from '../ai/dashes';

export const MAX_ALTER_REQUEST = 500;

export class AlterAllError extends Error {}

/** Field names the AI may send back, and how each one is called on screen. */
const LABELS = {
  nome: 'nome',
  papel: 'papel',
  idade: 'idade',
  genero: 'gênero',
  descricao: 'descrição',
  personalidade: 'personalidade',
  aparencia: 'aparência',
  exemplosDeFala: 'exemplos de fala',
  primeiraMensagem: 'primeira mensagem',
  lore: 'lore',
  objetivo: 'objetivo',
  rituais: 'rituais',
  arco: 'passos do objetivo',
  fases: 'fases de personalidade',
} as const;

type ChangedKey = keyof typeof LABELS;

const TEXT_LIMITS: Record<'nome' | 'papel' | 'genero' | 'descricao' | 'personalidade' | 'aparencia' | 'exemplosDeFala' | 'primeiraMensagem' | 'lore' | 'objetivo', number> = {
  nome: 40,
  genero: 40,
  papel: LIMITE_DE_CAMPO.papel,
  descricao: LIMITE_DE_CAMPO.descricao,
  personalidade: LIMITE_DE_CAMPO.personalidade,
  aparencia: LIMITE_DE_CAMPO.aparencia,
  exemplosDeFala: LIMITE_DE_CAMPO.exemplosDeFala,
  primeiraMensagem: LIMITE_DE_CAMPO.primeiraMensagem,
  lore: LIMITE_DE_CAMPO.lore,
  objetivo: LIMITE_DE_CAMPO.objetivo,
};

export interface AlterAllResult {
  ficha: Ficha;
  /** What changed, as shown on screen ("descrição", "aparência"...). */
  changed: string[];
  summary: string;
  /** What of the request was not followed because of the rules. */
  notice: string;
}

function stripMarks(s: string): string {
  return s.replace(/<\/?(?:ficha|pedido)>/gi, ' ');
}

/** The sheet as data, with the parts fichaComoDados leaves out (rituals, steps, phases). */
function sheetAsData(f: Ficha): string {
  const extra = [
    f.rituais.length ? `Rituais: ${JSON.stringify(f.rituais)}` : '',
    f.arco.length ? `Passos do objetivo: ${JSON.stringify(f.arco)}` : '',
    f.fases.length ? `Fases de personalidade: ${JSON.stringify(f.fases)}` : '',
  ]
    .filter(Boolean)
    .map(stripMarks);
  const base = fichaComoDados(f);
  return extra.length ? base.replace(/\n<\/ficha>$/, `\n${extra.join('\n')}\n</ficha>`) : base;
}

export function buildAlterAllRequest(f: Ficha, request: string): MensagemIA[] {
  const wish = stripMarks(request.trim().slice(0, MAX_ALTER_REQUEST)).trim();
  return [
    { role: 'system', content: REGRAS + ' Responda SOMENTE com um objeto JSON, sem texto em volta.' },
    {
      role: 'user',
      content:
        `${sheetAsData(f)}\n\n` +
        'Altere o personagem inteiro do jeito que a pessoa pediu. O pedido está entre <pedido> e </pedido>; siga esse desejo, só sem quebrar as regras do sistema:\n' +
        `<pedido>\n${wish}\n</pedido>\n\n` +
        'Aplique a mudança em TODOS os campos da ficha onde ela aparece ou que ela contradiz, para a ficha inteira ficar coerente: troque ou tire tudo o que sobrou da versão antiga ' +
        '(fatos, nomes, idade, aparência, jeito de ser, lugares, falas, a cena de abertura, a lore, as fases, os rituais e os passos). ' +
        'O que não tem nada a ver com a mudança continua igual, com o mesmo jeito de escrever e mais ou menos o mesmo tamanho. ' +
        'Não compare com a versão antiga nem diga o que o personagem deixou de ser ("não é mais...", "não nasceu de..."): escreva como se a versão nova fosse a única que existiu. ' +
        'Não mude a idade para menos de 18 nem de menos de 18 para 18 ou mais; se o pedido pede isso, não aplique essa parte e explique em "aviso".\n\n' +
        'Responda com um objeto JSON que tem SÓ os campos que mudaram, cada um inteiro e já alterado, com estes nomes:\n' +
        `- "nome" (até 40 letras), "papel" (${LIMITE_DE_CAMPO.papel} letras no máximo), "idade" (número), "genero" (do personagem, uma palavra)\n` +
        `- "descricao", "personalidade", "aparencia", "exemplosDeFala", "primeiraMensagem", "lore", "objetivo" (texto, cada um dentro do limite de tamanho que o campo já tem: descrição e personalidade até ${LIMITE_DE_CAMPO.descricao} letras, aparência até ${LIMITE_DE_CAMPO.aparencia})\n` +
        `- "rituais" (lista de frases), "arco" (lista de ${PASSOS_MIN} a ${PASSOS_MAX} passos), "fases" (lista de objetos {"nome","texto","expressao","exemplos","gatilho"})\n` +
        '- "resumo": uma frase curta dizendo o que você mudou\n' +
        '- "aviso": vazio, ou uma frase dizendo o que do pedido não foi seguido por causa das regras',
    },
  ];
}

function ageOf(v: unknown): number | null | undefined {
  if (v === null) return null;
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number.parseInt(v, 10) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 999 ? Math.round(n) : undefined;
}

/** Applies the AI's answer to the sheet. Throws AlterAllError with a message for the screen. */
export function readAlterAll(answer: string, f: Ficha): AlterAllResult {
  const data = lerObjetoJson(answer);
  if (!data) throw new AlterAllError('A IA não devolveu a ficha alterada. Tente de novo.');
  const next: Ficha = structuredClone(f);
  const changed = new Set<ChangedKey>();

  for (const key of Object.keys(TEXT_LIMITS) as (keyof typeof TEXT_LIMITS)[]) {
    if (!(key in data)) continue;
    const got = texto(data[key], TEXT_LIMITS[key]);
    const value = key === 'exemplosDeFala' || key === 'primeiraMensagem' ? withoutDashes(got) : got;
    // An empty answer for a required field means "no idea", never "erase it".
    if (!value && (key === 'nome' || key === 'descricao' || key === 'personalidade')) continue;
    if (value !== f[key].trim()) {
      next[key] = value;
      changed.add(key);
    }
  }

  if ('idade' in data) {
    const age = ageOf(data.idade);
    if (age !== undefined && age !== f.idade) {
      // The age lock never loosens: "Alterar" does not cross 18 in either direction.
      const wasMinor = f.idade != null && f.idade < 18;
      const isMinor = age != null && age < 18;
      if (wasMinor !== isMinor || (wasMinor && age == null)) {
        throw new AlterAllError('O "Alterar" não muda a idade de menor para maior de 18 nem o contrário. Se for isso mesmo, mude a idade à mão no Básico.');
      }
      next.idade = age;
      changed.add('idade');
    }
  }

  if ('rituais' in data) {
    const list = listaDeTextos(data.rituais, 4, 180);
    if (JSON.stringify(list) !== JSON.stringify(f.rituais)) {
      next.rituais = list;
      changed.add('rituais');
    }
  }
  if ('arco' in data) {
    const list = listaDeTextos(data.arco, PASSOS_MAX, 200);
    if (list.length >= PASSOS_MIN && JSON.stringify(list) !== JSON.stringify(f.arco)) {
      next.arco = list;
      changed.add('arco');
    }
  }
  if ('fases' in data) {
    const phases = lerFases(JSON.stringify({ fases: data.fases }));
    if (phases.length && JSON.stringify(phases) !== JSON.stringify(f.fases)) {
      next.fases = phases;
      changed.add('fases');
    }
  }

  if (!changed.size) throw new AlterAllError('A IA não mudou nada. Tente explicar o pedido de outro jeito.');

  // What depended on the old texts is rebuilt when the person saves.
  next.cartao = '';
  if (changed.has('lore')) next.topicosDeLore = [];
  if (changed.has('objetivo') && !changed.has('arco')) next.arco = [];

  if (moderarFicha(next).length) throw new AlterAllError('A IA escreveu algo que o app não aceita. Tente de novo ou mude o pedido.');

  return {
    ficha: next,
    changed: [...changed].map((k) => LABELS[k]),
    summary: texto(data.resumo, 300),
    notice: texto(data.aviso, 300),
  };
}

export async function alterAll(
  f: Ficha,
  request: string,
  options: OpcoesDeCriacao,
  dep: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {},
): Promise<AlterAllResult> {
  if (!request.trim()) throw new AlterAllError('Diga o que você quer alterar no personagem.');
  // The answer may rewrite almost the whole sheet: room for it (about 3 letters per token).
  const size = JSON.stringify([f.descricao, f.personalidade, f.aparencia, f.exemplosDeFala, f.primeiraMensagem, f.lore, f.objetivo, f.rituais, f.arco, f.fases]).length;
  const res = await gerar({
    mensagens: buildAlterAllRequest(f, request),
    modelo: options.modelo,
    reserva: options.reserva,
    chaves: options.chaves,
    maxTokens: Math.min(1200 + Math.ceil(size / 3), 6000),
    fetchImpl: dep.fetchImpl,
    signal: dep.signal,
  });
  const result = readAlterAll(res.texto, f);
  const n = result.ficha;
  // Only the fields this change rewrote get the gender check; the rest stays as the person left it.
  const rewritten: Record<string, string> = {};
  for (const k of ['papel', 'descricao', 'personalidade', 'exemplosDeFala', 'primeiraMensagem', 'lore', 'objetivo'] as const) {
    if (n[k] !== f[k]) rewritten[k] = n[k];
  }
  const fixed = await repairUserGender(rewritten, options, dep);
  return { ...result, ficha: { ...n, ...fixed } };
}
