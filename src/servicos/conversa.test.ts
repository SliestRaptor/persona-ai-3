import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { ErroIA } from '../ai/tipos';
import { db } from '../dados/db';
import { conversaDoPersonagem, gravarPersona, listarMemorias, listarMensagens, novaConversa } from '../dados/repositorio';
import { completarPersona, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, json, openaiOk, resposta } from '../testes/ajudantes';
import { sistemaDe } from '../testes/ajudantes';
import { guardarFalaDoUsuario, responder, type OpcoesDoChat } from './conversa';
import { INTERVALO_DE_MEMORIA, lerListaJson, soOsNovos } from './memoria';

const opcoes: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: 'sk-x' }, tamanho: 'normal', sugestoes: true };

const RESPOSTA_COM_SUGESTOES =
  '*levanta uma sobrancelha* Ah, então você lembrou que eu existo.\n[SUGESTOES]\n1) Desculpa, me atrasei\n2) Senti sua falta\n3) Quase? Então ia mandar mesmo\n[/SUGESTOES]';

async function montar(): Promise<{ personagem: Personagem; conversa: Awaited<ReturnType<typeof conversaDoPersonagem>> }> {
  const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
  personagem.id = (await db.personagens.add(personagem)) as number;
  const conversa = await conversaDoPersonagem(personagem);
  return { personagem, conversa };
}

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio', sobre: 'Trabalha até tarde.' }));
});

describe('repositório', () => {
  it('a conversa nasce com a primeira fala do personagem, e abrir de novo não duplica', async () => {
    const { personagem, conversa } = await montar();
    const msgs = await listarMensagens(conversa.id!);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]).toMatchObject({ papel: 'personagem' });
    const outra = await conversaDoPersonagem(personagem);
    expect(outra.id).toBe(conversa.id);
    expect(await listarMensagens(conversa.id!)).toHaveLength(1);
  });

  it('conversa nova é outra conversa, com a primeira fala de novo', async () => {
    const { personagem, conversa } = await montar();
    const nova = await novaConversa(personagem);
    expect(nova.id).not.toBe(conversa.id);
    expect(await listarMensagens(nova.id!)).toHaveLength(1);
  });
});

describe('responder', () => {
  it('guarda a resposta SEM o bloco de sugestões e com as 3 sugestões', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'Oi (nervoso), desculpa a demora');
    const parciais: string[] = [];
    const f = fetchFalso({ claude: () => resposta(claudeOk(RESPOSTA_COM_SUGESTOES), 200, 9) });
    const r = await responder({ personagem, conversa, opcoes, onTexto: (t) => parciais.push(t) }, { fetchImpl: f.impl });

    expect(r.mensagem.texto).toBe('*levanta uma sobrancelha* Ah, então você lembrou que eu existo.');
    expect(r.mensagem.sugestoes).toEqual(['Desculpa, me atrasei', 'Senti sua falta', 'Quase? Então ia mandar mesmo']);
    expect(r.mensagem.modelo).toBe('claude-haiku-5-5');
    expect(parciais.length).toBeGreaterThan(0);
    const salvas = await listarMensagens(conversa.id!);
    expect(salvas.map((m) => m.papel)).toEqual(['personagem', 'usuario', 'personagem']);
  });

  it('o pedido leva a ficha, a persona, o pensamento marcado e o lembrete, e nunca temperature', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'Oi (nervoso)');
    const f = fetchFalso({ claude: () => resposta(claudeOk('Oi.')) });
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    const corpo = f.chamadas[0]!.corpo;
    expect(sistemaDe(corpo)).toContain('Você é Mei');
    expect(sistemaDe(corpo)).toContain('conversa de chat com Caio');
    const msgs = corpo.messages as { role: string; content: string }[];
    expect(msgs.at(-1)!.content).toContain('pensamento silencioso de Caio');
    expect(msgs.at(-1)!.content).toContain('LEMBRETE INTERNO');
    expect(corpo).not.toHaveProperty('temperature');
  });

  it('sugestões desligadas: o bloco some e nada é guardado', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk(RESPOSTA_COM_SUGESTOES)) });
    const r = await responder({ personagem, conversa, opcoes: { ...opcoes, sugestoes: false } }, { fetchImpl: f.impl });
    expect(r.mensagem.texto).not.toContain('SUGESTOES');
    expect(r.mensagem.sugestoes).toBeUndefined();
    expect(sistemaDe(f.chamadas[0]!.corpo)).not.toContain('[SUGESTOES]');
  });

  it('erro de chave: a fala do usuário fica guardada e nenhuma resposta é criada', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => json({ error: { message: 'invalid x-api-key' } }, 401) });
    await expect(responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).rejects.toMatchObject({ tipo: 'chave' });
    const salvas = await listarMensagens(conversa.id!);
    expect(salvas.map((m) => m.papel)).toEqual(['personagem', 'usuario']);
  });

  it('falha técnica do Haiku: o luna responde e a mensagem registra quem escreveu', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => json({ error: { message: 'Overloaded' } }, 529), openai: () => resposta(openaiOk('Oi, aqui é o luna.')) });
    const r = await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(r).toMatchObject({ trocou: true, modelo: 'gpt-6-luna' });
    expect(r.mensagem.modelo).toBe('gpt-6-luna');
  });

  it('recusa: tenta UMA vez de novo pedindo para desviar a cena, no mesmo modelo', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    let n = 0;
    const f = fetchFalso({ claude: () => (++n === 1 ? resposta(claudeOk('', 'refusal')) : resposta(claudeOk('*muda de assunto* Quer café?'))) });
    const r = await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(r.mensagem.texto).toContain('Quer café?');
    expect(f.chamadas).toHaveLength(2);
    expect(f.chamadas.every((c) => c.url.includes('anthropic'))).toBe(true);
    const ultima = (f.chamadas[1]!.corpo.messages as { content: string }[]).at(-1)!.content;
    expect(ultima).toContain('Desvie com naturalidade');
  });

  it('recusa duas vezes: mensagem amigável e nenhuma resposta guardada', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')) });
    await expect(responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl })).rejects.toThrow(/não quis seguir por esse caminho/);
    expect((await listarMensagens(conversa.id!)).length).toBe(2);
  });

  it('resposta só com o bloco de sugestões (sem fala) vira erro de resposta vazia', async () => {
    const { personagem, conversa } = await montar();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk('[SUGESTOES]\n1) a\n[/SUGESTOES]')), openai: () => json({ error: { message: 'x' } }, 500) });
    await expect(responder({ personagem, conversa, opcoes: { ...opcoes, reserva: null } }, { fetchImpl: f.impl })).rejects.toBeInstanceOf(ErroIA);
  });

  it('exige que a última fala seja do usuário', async () => {
    const { personagem, conversa } = await montar();
    await expect(responder({ personagem, conversa, opcoes })).rejects.toThrow(/precisa ser do usuário/);
  });
});

describe('memória', () => {
  it('lerListaJson e soOsNovos', () => {
    expect(lerListaJson('Claro:\n["Caio tem um gato", "  ", 3, "Caio trabalha tarde"]\nfim')).toEqual(['Caio tem um gato', 'Caio trabalha tarde']);
    expect(lerListaJson('sem json')).toEqual([]);
    expect(lerListaJson('[quebrado')).toEqual([]);
    expect(soOsNovos(['Caio tem um gato'], ['caio tem um GATO!', 'Caio odeia chuva'])).toEqual(['Caio odeia chuva']);
  });

  it(`a cada ${INTERVALO_DE_MEMORIA} falas do usuário a IA atualiza a memória, sem repetir o fato`, async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({
      claude: (c) => (sistemaDe(c.corpo).includes('organiza a memória') ? resposta(claudeOk('["Caio tem um gato chamado Pipoca"]')) : resposta(claudeOk('Tá.'))),
    });
    let avisos = 0;
    for (let i = 0; i < INTERVALO_DE_MEMORIA; i++) {
      await guardarFalaDoUsuario(conversa, `fala ${i}`);
      await responder({ personagem, conversa, opcoes, aoAtualizarMemoria: () => avisos++ }, { fetchImpl: f.impl });
    }
    await new Promise((ok) => setTimeout(ok, 50));
    const mem = await listarMemorias(personagem.id!);
    expect(mem.map((m) => m.texto)).toEqual(['Caio tem um gato chamado Pipoca']);
    expect(mem[0]!.origem).toBe('ia');
    expect(avisos).toBe(1);
    // As falas anteriores ao marco não disparam de novo.
    const chamadasDeMemoria = f.chamadas.filter((c) => sistemaDe(c.corpo).includes('organiza a memória'));
    expect(chamadasDeMemoria).toHaveLength(1);
  });

  it('a memória entra no prompt da conversa seguinte', async () => {
    const { personagem, conversa } = await montar();
    await db.memorias.add({ personagemId: personagem.id!, texto: 'Caio tem um gato chamado Pipoca.', criadaEm: 1, origem: 'ia' });
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk('Oi.')) });
    await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(sistemaDe(f.chamadas[0]!.corpo)).toContain('- Caio tem um gato chamado Pipoca.');
  });

  it('falha ao atualizar a memória não derruba a conversa', async () => {
    const { personagem, conversa } = await montar();
    const f = fetchFalso({
      claude: (c) => (sistemaDe(c.corpo).includes('organiza a memória') ? json({ error: { message: 'chave' } }, 401) : resposta(claudeOk('Tá.'))),
    });
    for (let i = 0; i < INTERVALO_DE_MEMORIA; i++) {
      await guardarFalaDoUsuario(conversa, `fala ${i}`);
      await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    }
    await new Promise((ok) => setTimeout(ok, 50));
    expect(await listarMemorias(personagem.id!)).toEqual([]);
    expect((await listarMensagens(conversa.id!)).length).toBe(1 + INTERVALO_DE_MEMORIA * 2);
  });
});
