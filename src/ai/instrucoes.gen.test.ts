// Writes docs/instrucoes-para-a-ia.md: every instruction the chat sends to the AI, built by the app's own
// functions (so the file shows what really goes, not a copy by hand). Skipped in `npm test`; to rebuild:
//   $env:GERAR_INSTRUCOES='1'; npx vitest run src/ai/instrucoes.gen.test.ts
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'vitest';
import { completarEstado, completarPersona, completarPersonagem, type Personagem } from '../dados/tipos';
import { audioTagRule, callRule, montarMensagens, montarMensagensDeIniciativa, soundEffectRule, type ContextoDoChat, type FalaGuardada } from './prompt';
import type { MensagemIA } from './tipos';
import { DIRECOES, instrucaoDaDirecao } from '../servicos/direcao';
import { redoInstruction } from '../servicos/conversa';
import { judgeRequests, minorCutOrder } from '../servicos/minorLock';
import { chapterRequest, partRequest, storyRequest } from '../servicos/chapters';
import { mergeRequest } from '../servicos/memoria';
import { montarPedidoDeContinuidade } from '../servicos/continuidade';
import { montarPedidoDeSecundarios } from '../servicos/secundarios';
import { completeGroup, type Mensagem } from '../dados/tipos';
import { minorsIn } from '../group/scene';
import { groupMemoryRequest, narratorRequest, relationsRequest, sceneRequest, speakerRequest, storyRequest as groupStoryRequest, type GroupPromptContext } from '../group/prompt';
import type { ScenePlay } from '../dados/tipos';
import { extrasRequest, progressRequest, sceneFromIdeaRequest } from '../scenes/prompt';
import { coverPromptRequest } from './image/characterImage';

const ROOT = path.resolve(__dirname, '../..');
const src = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const CHAR = completarPersonagem({
  nome: 'Lyra',
  papel: '«papel do personagem»',
  idade: 24,
  genero: 'Feminino',
  descricao: '«Descrição do personagem, da ficha.»',
  personalidade: '«Personalidade, da ficha.»',
  aparencia: '«Aparência, da ficha.»',
  exemplosDeFala: '«Exemplos de fala, da ficha.»',
  primeiraMensagem: '«Primeira mensagem.»',
  lore: '«O lore do personagem (o mundo, a história dele).»',
  avatar: null,
  origem: 'teste',
  criadoEm: 0,
} as Partial<Personagem> & Pick<Personagem, 'nome'>);
const MINOR_CHAR = { ...CHAR, idade: 16 };
const PERSONA = completarPersona({ nome: 'Caio', idade: 25, sobre: '«O "sobre você" da persona.»' });
const MINOR_PERSONA = completarPersona({ nome: 'Caio', idade: 15, sobre: '«O "sobre você" da persona.»' });
const HIST: FalaGuardada[] = [
  { papel: 'personagem', texto: '«Uma fala anterior da Lyra.»' },
  { papel: 'usuario', texto: '«A última fala de quem conversa.»' },
];

function ctx(extra: Partial<ContextoDoChat> = {}): ContextoDoChat {
  return {
    personagem: CHAR,
    persona: PERSONA,
    memorias: [{ texto: '«Um fato que a Lyra sabe do Caio.»' }],
    tamanho: 'normal',
    sugestoes: true,
    agora: new Date(2026, 11, 10, 21, 30),
    estado: completarEstado({ local: '«lugar da cena»', clima: '«clima»' }),
    loreAtiva: [{ titulo: '«tópico de lore»', gatilhos: ['«gatilho»'], texto: '«Texto do tópico de lore que entrou nesta cena.»' }],
    secundarios: [{ nome: '«Nome»', relacao: '«relação com a Lyra»', personalidade: '«jeito»', segredo: '«segredo»' }],
    ...extra,
  };
}

// 8.0.0: a group with Lyra and two more, a whisper and someone who stepped out.
const G_CAST = [
  { ...CHAR, id: 1 },
  completarPersonagem({ ...CHAR, id: 2, nome: 'Bruno', idade: 26, genero: 'Masculino', descricao: '«Descrição do Bruno.»', personalidade: '«Personalidade do Bruno.»' } as Partial<Personagem> & Pick<Personagem, 'nome'>),
  completarPersonagem({ ...CHAR, id: 3, nome: 'Íris', idade: 22, descricao: '«Descrição da Íris.»', personalidade: '«Personalidade da Íris.»' } as Partial<Personagem> & Pick<Personagem, 'nome'>),
] as Personagem[];
G_CAST[1]!.id = 2;
G_CAST[2]!.id = 3;
const G_GROUP = completeGroup({
  id: 1,
  name: '«Nome do grupo»',
  characterIds: [1, 2, 3],
  situation: '«A situação: {user} chega e encontra Lyra, Bruno e Íris.»',
  where: '«onde»',
  when: '«quando»',
  userRole: '«o papel de {user} na cena»',
  relations: [
    { a: 1, b: 2, kind: '«relação de Lyra e Bruno»' },
    { a: 2, b: 3, kind: '«relação de Bruno e Íris»' },
  ],
  scene: { presentIds: [1, 2, 3], affinity: { '1': 2, '2': -1 } },
});
const G_LINES: Mensagem[] = [
  { id: 1, conversaId: 1, papel: 'personagem', speakerId: 2, texto: '«Uma fala do Bruno.»', presentIds: [1, 2, 3], criadoEm: 1 },
  { id: 2, conversaId: 1, papel: 'personagem', event: 'left', narrator: true, texto: 'Íris saiu.', presentIds: [1, 2], criadoEm: 2 },
  { id: 3, conversaId: 1, papel: 'usuario', texto: '«Uma fala de Caio enquanto a Íris estava fora.»', presentIds: [1, 2], criadoEm: 3 },
  { id: 4, conversaId: 1, papel: 'personagem', event: 'arrived', narrator: true, texto: 'Íris chegou.', presentIds: [1, 2, 3], criadoEm: 4 },
  { id: 5, conversaId: 1, papel: 'usuario', texto: '«Um cochicho de Caio só para a Lyra.»', whisperTo: 1, presentIds: [1, 2, 3], criadoEm: 5 },
  { id: 6, conversaId: 1, papel: 'usuario', texto: '«A última fala de quem conversa.»', presentIds: [1, 2, 3], criadoEm: 6 },
];
function gctx(extra: Partial<GroupPromptContext> = {}, persona = PERSONA, cast = G_CAST): GroupPromptContext {
  return {
    group: G_GROUP,
    cast,
    persona,
    size: 'normal',
    now: new Date(2026, 11, 10, 21, 30),
    state: completarEstado({ local: '«lugar da cena»', clima: '«clima»' }),
    minors: minorsIn(cast, persona),
    storySoFar: '«O que aconteceu no grupo antes das últimas falas.»',
    ...extra,
  };
}
const G_EXTRAS = { facts: [{ texto: '«Um fato que a Lyra sabe do Caio.»' }] };

// 8.1.0: a play of a scene with Lyra and Bruno in slots and someone the AI made up for the third.
const S_PLAY: ScenePlay = {
  sceneId: 1,
  title: '«Título da cena»',
  rating: 'romance',
  stages: ['«primeira etapa»', '«segunda etapa»', '«última etapa»'],
  stage: 0,
  endCondition: '«a cena termina quando {user} decide»',
  rules: ['«uma regra da cena»'],
  roles: { '1': '«papel da Lyra na cena»', '2': '«papel do Bruno na cena»' },
  slots: { char1: 1, char2: 2, char3: null },
  extras: [{ slot: 'char3', name: '«Nome do inventado»', age: 30, role: '«papel dele»', about: '«como ele é e fala»' }],
  fields: { lugar: '«valor do campo»' },
  done: false,
};
const S_GROUP = { ...G_GROUP, name: '«Título da cena»', situation: '«O texto da cena, com as vagas e os campos já preenchidos.»', characterIds: [1, 2], scene: { presentIds: [1, 2], affinity: {} }, relations: [], play: S_PLAY };
function sctx(extra: Partial<GroupPromptContext> = {}, play: ScenePlay = S_PLAY): GroupPromptContext {
  return gctx({ group: { ...S_GROUP, play }, cast: G_CAST.slice(0, 2), ...extra }, PERSONA, G_CAST.slice(0, 2));
}

const fence = (s: string) => '````text\n' + s.trim() + '\n````';
function dump(msgs: MensagemIA[]): string {
  return msgs
    .map((m, i) => `**Mensagem ${i + 1}, papel \`${m.role}\`**\n\n${fence(typeof m.content === 'string' ? m.content : JSON.stringify(m.content, null, 1))}`)
    .join('\n\n');
}
const text = (msgs: MensagemIA[]) => msgs.map((m) => String(m.content)).join('\n');
/** Lines of `b` that are not in `a`: what a variant adds. */
function extraLines(a: MensagemIA[], b: MensagemIA[]): string {
  const have = new Set(text(a).split('\n').map((l) => l.trim()));
  return text(b).split('\n').filter((l) => l.trim() && !have.has(l.trim())).join('\n');
}
function constant(rel: string, name: string): string {
  const m = src(rel).match(new RegExp(`const ${name} = (?:\\([^)]*\\) =>\\s*)?([\`'])([\\s\\S]*?)\\1;`));
  return m ? m[2] : `(não achei ${name})`;
}

describe.skipIf(!process.env.GERAR_INSTRUCOES)('gerar docs/instrucoes-para-a-ia.md', () => {
  it('escreve o arquivo', () => {
    const version = JSON.parse(src('package.json')).version as string;
    const full = montarMensagens(ctx(), HIST);
    const fullToLocal = montarMensagens(ctx({ intimacyToLocal: true }), HIST);
    const fullMinorChar = montarMensagens(ctx({ personagem: MINOR_CHAR }), HIST);
    const compact = montarMensagens(ctx({ compacto: true, sugestoes: false }), HIST);
    // 8.0.0: group chat.
    const LYRA = G_CAST[0]!;
    const gFull = speakerRequest(gctx(), LYRA, G_EXTRAS, G_LINES, {}, 'Nas últimas falas, Caio tem dado mais atenção a Lyra.');
    const gIris = speakerRequest(gctx(), G_CAST[2]!, { facts: [] }, G_LINES, {}, null);
    const gCompact = speakerRequest(gctx({ compact: true }), LYRA, G_EXTRAS, G_LINES, {}, null);
    const minorCast = [G_CAST[0]!, { ...G_CAST[1]!, idade: 16 }, G_CAST[2]!];
    const gMinor = speakerRequest(gctx({}, PERSONA, minorCast), LYRA, G_EXTRAS, G_LINES, {}, 'Nas últimas falas, Caio tem dado mais atenção a Lyra.');
    const gCompactMinor = speakerRequest(gctx({ compact: true }, PERSONA, minorCast), LYRA, G_EXTRAS, G_LINES, {}, null);
    const gWhisper = speakerRequest(gctx(), LYRA, G_EXTRAS, G_LINES, { whisperedToMe: true }, 'Nas últimas falas, Caio tem dado mais atenção a Lyra.');
    const gWatch = speakerRequest(gctx(), LYRA, G_EXTRAS, G_LINES, { watching: true }, 'Nas últimas falas, Caio tem dado mais atenção a Lyra.');
    const gCall = speakerRequest(gctx({ call: true }), LYRA, G_EXTRAS, G_LINES, {}, 'Nas últimas falas, Caio tem dado mais atenção a Lyra.');
    // 8.1.0: scenes.
    const sFull = speakerRequest(sctx(), LYRA, G_EXTRAS, G_LINES, {}, null);
    const sLast = speakerRequest(sctx({}, { ...S_PLAY, stage: 2 }), LYRA, G_EXTRAS, G_LINES, {}, null);
    const sCompact = speakerRequest(sctx({ compact: true }), LYRA, G_EXTRAS, G_LINES, {}, null);
    const sMinorCast = [G_CAST[0]!, { ...G_CAST[1]!, idade: 16 }];
    const sMinor = speakerRequest(gctx({ group: { ...S_GROUP, play: S_PLAY }, cast: sMinorCast }, PERSONA, sMinorCast), LYRA, G_EXTRAS, G_LINES, {}, null);
    const compactMinor = montarMensagens(ctx({ compacto: true, sugestoes: false, persona: MINOR_PERSONA }), HIST);
    const initiative = (['volta', 'cutucada', 'ligacao'] as const).map((t) => {
      const m = montarMensagensDeIniciativa(ctx(), HIST, t, 5 * 60 * 60 * 1000);
      return `- **${t}:** ${String(m.at(-1)?.content).split('\n\n[O MOMENTO')[0].trim()}`;
    });

    const parts: string[] = [
      `# Instruções que o app manda para a IA dos personagens`,
      `Gerado pelo próprio código na versão ${version} (\`src/ai/instrucoes.gen.test.ts\`), então é o texto que sai de verdade. Para gerar de novo: \`$env:GERAR_INSTRUCOES='1'; npx vitest run src/ai/instrucoes.gen.test.ts\`.`,
      `O exemplo usa a personagem **Lyra** (24 anos, romance) e a persona **Caio** (25). O que está entre «aspas angulares» é onde entra o texto da ficha, da persona, da memória ou da conversa. Vários blocos só aparecem quando a história pede (fases, arco, rituais, rivalidade, tempo da história, atrito da cena, foco, lembranças de capítulos antigos): o exemplo mostra uma conversa no começo, então alguns deles não aparecem aqui.`,
      `## Sumário`,
      [
        '1. Prompt completo (Claude e GPT, com a chave)',
        '2. Variações do prompt completo (IA do aparelho na recusa, personagem menor)',
        '3. Prompt enxuto (o franco, no aparelho)',
        '4. Variação do prompt enxuto com menor',
        '5. Regras que entram só com um recurso ligado (voz da ElevenLabs, efeitos sonoros, ligação)',
        '6. Iniciativa do personagem',
        '7. Ordens extras numa resposta (regerar, Direção, desvio, lembrete de estilo, trava de idade do franco)',
        '8. Pedidos de bastidor durante a conversa (memória, capítulos, continuidade, pessoas ao redor)',
        '9. Chat em grupo (quem fala, franco, menor, cochicho, assistir, ligação, narrador, chamada única, memória do grupo, resumo, relações)',
        '10. Cenas (o roteiro no prompt, franco, menor, etapas e fim, inventados para vagas vazias, gerar cena com IA, capa)',
      ].join('\n'),
      `## 1. Prompt completo (Claude e GPT, com a chave)`,
      `É o que vai a cada resposta com a chave. As primeiras mensagens de sistema são as camadas do cache (a parte fixa primeiro, o que muda a cada turno por último), depois vêm as últimas falas da conversa e, no fim, a âncora.`,
      dump(full),
      `## 2. Variações do prompt completo`,
      `### Com "IA do aparelho na recusa" ligado\nO que muda em relação ao item 1 (só as linhas novas):`,
      fence(extraLines(full, fullToLocal) || '(nada)'),
      `### Com personagem menor de idade\nLinhas novas em relação ao item 1:`,
      fence(extraLines(full, fullMinorChar) || '(nada)'),
      `## 3. Prompt enxuto (o franco, no aparelho)`,
      `Usado quando quem escreve é o franco: como IA principal, como reserva e na troca da recusa. Entre adultos leva a regra sem corte e a da cena de sexo.`,
      dump(compact),
      `## 4. Prompt enxuto com menor (aqui, a persona com 15 anos)\nLinhas novas em relação ao item 3 (as regras sem corte e da cena de sexo somem):`,
      fence(extraLines(compact, compactMinor) || '(nada)'),
      `## 5. Regras que entram só com um recurso ligado`,
      `- **Voz da ElevenLabs (marcações de voz):** ${audioTagRule('Lyra').replace(/^- /, '')}`,
      `- **Efeitos sonoros:** ${soundEffectRule('Lyra').replace(/^- /, '')}`,
      `- **Ligação:** ${callRule('Lyra', 'Caio')}`,
      `## 6. Iniciativa do personagem\nNo lugar da fala de quem conversa, a última mensagem começa com uma destas situações (o exemplo usa 5 horas fora) e segue com o mesmo [O MOMENTO] e o mesmo lembrete do item 1:`,
      initiative.join('\n'),
      `## 7. Ordens extras numa resposta`,
      `Vão junto da âncora, no fim, só naquela resposta.`,
      `### Regerar`,
      `- **Outra versão (sempre):** ${constant('src/servicos/conversa.ts', 'PEDIDO_DE_OUTRA_VERSAO').replace('${comeco}', '«começo da versão anterior»')}`,
      `- **Mais curta:** ${redoInstruction({ kind: 'curta' })}`,
      `- **Mais longa:** ${redoInstruction({ kind: 'longa' })}`,
      `- **Mais emoção:** ${redoInstruction({ kind: 'emocao' })}`,
      `- **Pedido da pessoa:** ${redoInstruction({ kind: 'personalizada', request: '«o que a pessoa escreveu»' })}`,
      `### Direção (botão no chat)`,
      DIRECOES.map((d) => `- **${d.nome}**${d.sensual ? ' (some com menor de idade)' : ''}: ${instrucaoDaDirecao(d.id, CHAR, PERSONA)}`).join('\n'),
      `### Desvio (Claude ou GPT recusou e a troca para o aparelho está desligada)`,
      constant('src/servicos/conversa.ts', 'DESVIO'),
      `### Lembrete de estilo (quando a resposta anterior teve um destes defeitos)`,
      `Formato: "Na última resposta houve: «defeitos». Evite isso agora." Os defeitos possíveis (\`src/servicos/qualidade.ts\`):`,
      fence(src('src/servicos/qualidade.ts').match(/const DICA[\s\S]*?\n};/)?.[0] ?? ''),
      `### Trava de idade do franco (com menor na cena)`,
      `- **Ordem de cortar** (quando a fala leva para algo sexual): ${minorCutOrder('Lyra')}`,
      `- **Juiz** (o próprio franco confere a resposta antes de ela aparecer, perguntado de dois jeitos; «resposta» é o texto conferido):`,
      ...judgeRequests('«resposta»').map((r, i) => `#### Juiz, pergunta ${i + 1}\n\n${dump(r)}`),
      `## 8. Pedidos de bastidor durante a conversa`,
      `Não escrevem a fala: organizam o que o personagem lembra e mantêm a história coerente.`,
      `### Memória: fatos novos sobre quem conversa (a cada algumas respostas)\nTrecho do código (\`src/servicos/memoria.ts\`, os \${...} são trocados pelos nomes):`,
      fence(src('src/servicos/memoria.ts').match(/const sistema = \[[\s\S]*?\]\.join/)?.[0] ?? ''),
      `### Memória: juntar quando a lista fica grande`,
      dump(mergeRequest(CHAR, PERSONA, ['«fato 1»', '«fato 2»'], 40)),
      `### Capítulo (resumo de um trecho da conversa)`,
      dump(chapterRequest(CHAR, PERSONA, undefined, HIST)),
      `### Parte (junta capítulos)`,
      dump(partRequest(CHAR, PERSONA, [{ conversaId: 1, level: 0, index: 0, fromId: 1, toId: 2, title: '«título»', summary: '«resumo»', facts: [], milestones: ['«marco»'], createdAt: 0 }])),
      `### A história até aqui`,
      dump(storyRequest(CHAR, PERSONA, [{ conversaId: 1, level: 1, index: 0, fromId: 1, toId: 2, title: '«título»', summary: '«resumo»', facts: [], milestones: [], createdAt: 0 }], '', false)),
      `### Checagem de continuidade (a cada 3 respostas)`,
      dump(montarPedidoDeContinuidade(CHAR, PERSONA, ctx().estado!, [{ texto: '«fato»' }], HIST)),
      `### Pessoas ao redor (uma vez, ao começar a conversa)`,
      dump(montarPedidoDeSecundarios(CHAR, PERSONA)),
      `## 9. Chat em grupo (8.0.0)`,
      `Uma chamada por personagem que fala. O exemplo tem Lyra, Bruno e Íris; a Íris saiu e voltou, e o Caio cochichou com a Lyra. Cada um só recebe o que presenciou: o pedido da Íris não tem a fala dita enquanto ela estava fora, e só a Lyra lê o cochicho (os outros recebem que houve um cochicho).`,
      `### Quem fala, com a chave (aqui, a Lyra)`,
      dump(gFull),
      `### O mesmo turno visto pela Íris (linhas novas em relação ao pedido da Lyra)`,
      fence(extraLines(gFull, gIris) || '(nada)'),
      `### Quem fala, no franco (prompt enxuto)`,
      dump(gCompact),
      `### Com alguém menor de idade no grupo (aqui, o Bruno com 16 anos)\nLinhas novas em relação ao primeiro pedido; valem para todos, adultos incluídos, e também no narrador, no assistir, no cochicho e na ligação:`,
      fence(extraLines(gFull, gMinor) || '(nada)'),
      `### Franco com alguém menor de idade no grupo\nLinhas novas em relação ao pedido enxuto (as regras sem corte e da cena de sexo somem):`,
      fence(extraLines(gCompact, gCompactMinor) || '(nada)'),
      `### Cochicho para quem fala\nLinhas novas quando a última fala foi cochichada para a Lyra:`,
      fence(extraLines(gFull, gWhisper) || '(nada)'),
      `### Modo assistir\nLinhas novas quando a pessoa só assiste:`,
      fence(extraLines(gFull, gWatch) || '(nada)'),
      `### Ligação em grupo\nLinhas novas numa ligação:`,
      fence(extraLines(gFull, gCall) || '(nada)'),
      `### Narrador`,
      dump(narratorRequest(gctx(), G_LINES, '«por que o narrador fala agora»')),
      `### Uma chamada só escrevendo todos (só para a comparação de \`docs/comparacao-grupo.md\`; o app não usa)`,
      dump(sceneRequest(gctx(), G_CAST.slice(0, 2), G_LINES)),
      `### Memória do grupo (o que a Lyra lembra deste grupo; fica só nele, a conversa a sós não recebe)`,
      dump(groupMemoryRequest(gctx(), G_CAST[0]!, G_LINES)),
      `### Resumo do grupo (a história até aqui)`,
      dump(groupStoryRequest(gctx(), G_LINES, '«resumo anterior»')),
      `### Relações sugeridas pelas fichas (na criação do grupo)`,
      dump(relationsRequest(G_CAST)),
      `## 10. Cenas (8.1.0)`,
      `Uma cena roda no motor do chat em grupo, mesmo com um personagem só: tudo do item 9 vale, e o roteiro entra no bloco "A CENA". O exemplo tem a Lyra e o Bruno em duas vagas e alguém inventado pela IA na terceira, numa cena de romance com três etapas.`,
      `### Quem fala, com a chave (linhas novas em relação ao item 9)`,
      fence(extraLines(gFull, sFull) || '(nada)'),
      `### Na última etapa (linhas novas: o fim aparece só perto do fim)`,
      fence(extraLines(sFull, sLast) || '(nada)'),
      `### No franco (linhas novas em relação ao pedido enxuto do item 9)`,
      fence(extraLines(gCompact, sCompact) || '(nada)'),
      `### Com alguém menor de idade na cena (aqui, o Bruno com 16 anos)\nLinhas novas em relação ao primeiro pedido da cena; a linha de romance do roteiro some e a trava vale para a cena inteira:`,
      fence(extraLines(sFull, sMinor) || '(nada)'),
      `E as linhas que saem:`,
      fence(extraLines(sMinor, sFull) || '(nada)'),
      `### Narrador da cena (dá voz a quem a IA inventou)`,
      dump(narratorRequest(sctx(), G_LINES, '«por que o narrador fala agora»')),
      `### Juiz de progresso (depois de cada fala: a etapa aconteceu? a cena terminou?)`,
      dump(progressRequest({ ...S_PLAY, stage: 2 }, 'Caio', ['«Uma fala.»', '«Outra fala.»'])),
      `### Alguém para uma vaga vazia (ao começar; em cena de romance ou sensual, sempre adulto, e quem vier menor é trocado)`,
      dump(extrasRequest('«O texto da cena.»', [{ slot: 'char3', role: '«papel da vaga»' }], 'romance', ['Lyra', 'Bruno'])),
      `### Gerar cena com IA (no editor de cena)`,
      dump(sceneFromIdeaRequest('«a ideia numa linha»')),
      `### Capa da cena pelo Stable Diffusion (a IA de texto escreve as tags)`,
      dump(coverPromptRequest('«como é a capa»', '«Título da cena»')),
      `---\nFora daqui ficam os pedidos do editor de personagem (gerar campo, acrescentar, alterar, criar pela descrição, personagem que já existe, resumo, exemplos de fala) e a checagem de foto: eles criam a ficha, não conversam.`,
    ];
    fs.writeFileSync(path.join(ROOT, 'docs/instrucoes-para-a-ia.md'), parts.join('\n\n') + '\n', 'utf8');
  });
});
