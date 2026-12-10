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
      `---\nFora daqui ficam os pedidos do editor de personagem (gerar campo, acrescentar, alterar, criar pela descrição, personagem que já existe, resumo, exemplos de fala) e a checagem de foto: eles criam a ficha, não conversam.`,
    ];
    fs.writeFileSync(path.join(ROOT, 'docs/instrucoes-para-a-ia.md'), parts.join('\n\n') + '\n', 'utf8');
  });
});
