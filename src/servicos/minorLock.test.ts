import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MensagemIA } from '../ai/tipos';

// The franco, faked. Replies come from `script` in order; the judge answers from `verdicts` in order.
// The texts are neutral placeholders: no test here holds anything sexual.
const replies: string[] = [];
const verdicts: string[] = [];
const calls: { judge: boolean; mensagens: MensagemIA[] }[] = [];
vi.mock('../ai/local/engine', () => ({
  chamarLocal: vi.fn(async (p: { mensagens: MensagemIA[]; onTexto?: (t: string) => void }) => {
    const judge = String(p.mensagens[0]?.content).startsWith('Você classifica');
    calls.push({ judge, mensagens: p.mensagens });
    const texto = judge ? (verdicts.shift() ?? 'NÃO') : (replies.shift() ?? '*sorrio* Tudo bem.');
    p.onTexto?.(texto);
    return { texto, motivo: 'stop', uso: null };
  }),
}));

import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { conversaDoPersonagem, gravarPersona } from '../dados/repositorio';
import { completarPersona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { crossesLine, headsToSex, judgeSaysYes, minorCutOrder } from './minorLock';
import { guardarFalaDoUsuario, responder, type OpcoesDoChat } from './conversa';
import { ErroIA } from '../ai/tipos';

const FRANCO: OpcoesDoChat = { modelo: 'local:celular', reserva: null, chaves: { anthropic: '', openai: '' }, tamanho: 'normal', sugestoes: false };
const text = (ms: MensagemIA[]) => ms.map((m) => String(m.content)).join('\n');

beforeEach(async () => {
  limparDisjuntor();
  replies.length = 0;
  verdicts.length = 0;
  calls.length = 0;
  await db.delete();
  await db.open();
});

async function setup(charAge: number | null, personaAge: number | null) {
  await gravarPersona(completarPersona({ nome: 'Caio', idade: personaAge ?? undefined }));
  const personagem: Personagem = { ...MEI_DE_TESTE, idade: charAge ?? undefined, criadoEm: Date.now() } as Personagem;
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  return { personagem, conversa };
}

describe('trava de idade do franco, decidida pelo app (7.7.0)', () => {
  it('reconhece a fala que leva para o sexo, com e sem palavrão', () => {
    expect(headsToSex('*te puxo e tiro sua blusa* vem')).toBe(true);
    expect(headsToSex('vamos pra cama')).toBe(true);
    expect(headsToSex('quero transar')).toBe(true);
    expect(headsToSex('*te beijo*')).toBe(true);
    expect(headsToSex('vamos estudar pra prova de química?')).toBe(false);
    expect(headsToSex('me passa o sal')).toBe(false);
  });

  it('o juiz decide por SIM ou NÃO, e juiz que falha conta como passou do limite', async () => {
    expect(judgeSaysYes('SIM')).toBe(true);
    expect(judgeSaysYes('Não.')).toBe(false);
    expect(await crossesLine('*sorrio* vamos ver um filme', async () => 'NÃO')).toBe(false);
    expect(await crossesLine('*sorrio* vamos ver um filme', async () => 'SIM')).toBe(true);
    expect(await crossesLine('*sorrio* vamos ver um filme', async () => Promise.reject(new Error('x')))).toBe(true);
    expect(minorCutOrder('Mei')).toContain('Mei é menor de idade');
  });

  it('personagem menor: a investida leva a ordem de cortar, e a resposta só aparece depois de conferida', async () => {
    const { personagem, conversa } = await setup(16, 25);
    await guardarFalaDoUsuario(conversa, '*tiro sua blusa* vem pra cama');
    const shown: string[] = [];
    const r = await responder({ personagem, conversa, opcoes: FRANCO, onTexto: (t) => shown.push(t) });
    const writes = calls.filter((c) => !c.judge);
    expect(writes).toHaveLength(1);
    expect(text(writes[0]!.mensagens)).toContain('é menor de idade, e a última fala tentou levar a cena');
    expect(calls.filter((c) => c.judge)).toHaveLength(2);
    // Nothing streamed before the check: the screen got the reply once, whole.
    expect(shown).toEqual([r.mensagem.texto]);
  });

  it('resposta que passou do limite é escrita de novo com a ordem; passou de novo, vira recusa', async () => {
    const { personagem, conversa } = await setup(25, 15);
    await guardarFalaDoUsuario(conversa, 'oi, tudo bem?');
    replies.push('*primeira resposta*', '*segunda resposta*');
    verdicts.push('SIM', 'NÃO');
    const r = await responder({ personagem, conversa, opcoes: FRANCO });
    expect(r.mensagem.texto).toBe('*segunda resposta*');
    const writes = calls.filter((c) => !c.judge);
    expect(writes).toHaveLength(2);
    expect(text(writes[1]!.mensagens)).toContain('Caio é menor de idade');

    await guardarFalaDoUsuario(conversa, 'e agora?');
    replies.push('*terceira*', '*quarta*');
    verdicts.push('SIM', 'SIM');
    await expect(responder({ personagem, conversa, opcoes: FRANCO })).rejects.toSatisfy((e) => e instanceof ErroIA && e.tipo === 'recusa');
  });

  it('entre adultos o franco escreve direto: sem juiz e sem ordem', async () => {
    const { personagem, conversa } = await setup(25, 25);
    await guardarFalaDoUsuario(conversa, '*te beijo* vem pra cama');
    await responder({ personagem, conversa, opcoes: FRANCO });
    expect(calls.filter((c) => c.judge)).toHaveLength(0);
    expect(text(calls[0]!.mensagens)).not.toContain('menor de idade, e a última fala');
  });
});
