import { beforeEach, describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { claudeOk, fetchFalso, json, openaiOk, resposta } from '../testes/ajudantes';
import { checarFoto, imagemDeDataUrl, lerVeredito } from './foto';

const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
const opcoes = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: 'sk-x' } };
const ficha = { nome: 'Mei', papel: 'estudante' };

beforeEach(() => limparDisjuntor());

describe('lerVeredito', () => {
  it('lê o JSON, mesmo com texto em volta', () => {
    expect(lerVeredito('{"bloquear": false}')).toBe(false);
    expect(lerVeredito('Claro! {"bloquear":true} pronto')).toBe(true);
  });
  it('ilegível ou de outro formato vira null', () => {
    expect(lerVeredito('')).toBeNull();
    expect(lerVeredito('não sei')).toBeNull();
    expect(lerVeredito('{"bloquear":"talvez"}')).toBeNull();
    expect(lerVeredito('{"outro":1}')).toBeNull();
  });
});

describe('imagemDeDataUrl', () => {
  it('só aceita png, jpeg e webp em base64', () => {
    expect(imagemDeDataUrl(FOTO)?.tipo).toBe('image/jpeg');
    expect(imagemDeDataUrl('data:image/svg+xml;base64,AAAA')).toBeNull();
    expect(imagemDeDataUrl('data:image/gif;base64,AAAA')).toBeNull();
    expect(imagemDeDataUrl('https://x.com/a.png')).toBeNull();
    expect(imagemDeDataUrl('data:image/png;base64,AAA"onerror=')).toBeNull();
  });
});

describe('checarFoto: fecha, não abre', () => {
  it('foto limpa passa, e o pedido leva a imagem como bloco de imagem', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('{"bloquear": false}')) });
    expect(await checarFoto(FOTO, ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: true });
    const msgs = f.chamadas[0]!.corpo.messages as { content: { type: string }[] }[];
    expect(msgs[0]!.content.map((b) => b.type)).toEqual(['image', 'text']);
  });

  it('a IA diz que é +18: reprovada como adulto', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('{"bloquear": true}')) });
    expect(await checarFoto(FOTO, ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: false, motivo: 'adulto' });
  });

  it('resposta ilegível: reprovada', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('hmm, parece uma foto bonita')) });
    expect(await checarFoto(FOTO, ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: false, motivo: 'nao-verificada' });
  });

  it('recusa da IA: reprovada, e NÃO chama a reserva', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('', 'refusal')), openai: () => resposta(openaiOk('{"bloquear": false}')) });
    expect(await checarFoto(FOTO, ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: false, motivo: 'adulto' });
    expect(f.chamadas.every((c) => c.url.includes('anthropic'))).toBe(true);
  });

  it('erro de rede tenta de novo e, se passar, usa o resultado', async () => {
    let n = 0;
    const f = fetchFalso({
      claude: () => {
        n++;
        if (n < 3) return json({ error: { message: 'x' } }, 500);
        return resposta(claudeOk('{"bloquear": false}'));
      },
    });
    const soClaude = { ...opcoes, chaves: { anthropic: 'sk-ant-x' } };
    expect(await checarFoto(FOTO, ficha, { ...soClaude, fetchImpl: f.impl })).toEqual({ ok: true });
    expect(n).toBe(3);
  });

  it('rede fora do ar de vez: nunca libera', async () => {
    const f = fetchFalso({ claude: () => json({ error: { message: 'x' } }, 500), openai: () => json({ error: { message: 'x' } }, 500) });
    expect(await checarFoto(FOTO, ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: false, motivo: 'nao-verificada' });
  });

  it('sem chave: não verificada', async () => {
    expect(await checarFoto(FOTO, ficha, { modelo: 'claude-haiku-5-5', reserva: '', chaves: {} })).toEqual({ ok: false, motivo: 'nao-verificada' });
  });

  it('imagem que não é data URL válida: não verificada, sem chamar a IA', async () => {
    const f = fetchFalso({ claude: () => resposta(claudeOk('{"bloquear": false}')) });
    expect(await checarFoto('http://x/a.png', ficha, { ...opcoes, fetchImpl: f.impl })).toEqual({ ok: false, motivo: 'nao-verificada' });
    expect(f.chamadas).toHaveLength(0);
  });
});
