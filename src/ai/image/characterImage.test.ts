import { beforeEach, describe, expect, it, vi } from 'vitest';

const gerarMock = vi.fn();
vi.mock('../cliente', () => ({ gerar: (...args: unknown[]) => gerarMock(...args) }));

import { createCharacterImage, finishSdPrompt, OPENAI_IMAGE_MODEL, openaiImage, readSdTags, SD_NEGATIVE, sdPromptRequest, type ImageSheet } from './characterImage';
import { ErroIA } from '../tipos';

const sheet: ImageSheet = { nome: 'Lyra', papel: 'barista', idade: 24, genero: 'Feminino', aparencia: 'cabelo prateado curto' };
const opts = { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'x', openai: 'sk-test' } };

beforeEach(() => gerarMock.mockReset());

describe('prompt do Stable Diffusion', () => {
  it('pede tags do Animagine, com a ficha como dado e sempre vestido', () => {
    const [sys, user] = sdPromptRequest('de casaco vermelho', sheet);
    expect(sys!.content).toContain('Animagine XL 4.0');
    expect(sys!.content).toContain('sempre vestido');
    expect(sys!.content).not.toContain('menor de idade');
    expect(user!.content).toContain('<pedido>\nde casaco vermelho\n</pedido>');
    expect(user!.content).toContain('aparência: cabelo prateado curto');
  });
  it('personagem menor ganha a linha a mais', () => {
    expect(sdPromptRequest('retrato', { ...sheet, idade: 16 })[0]!.content).toContain('menor de idade: nada de pose ou roupa sensual');
  });
  it('lê o JSON ou a linha solta', () => {
    expect(readSdTags('{"tags":"1girl, silver hair"}')).toBe('1girl, silver hair');
    expect(readSdTags('Aqui:\n```\n1girl, solo, red coat\n```')).toBe('1girl, solo, red coat');
    expect(readSdTags('não sei')).toBeNull();
  });
  it('tira tag adulta e o rating que veio, põe safe e a qualidade no fim', () => {
    const p = finishSdPrompt('1girl, Silver Hair, nsfw, nude, cleavage, explicit, red coat, silver hair, safe');
    expect(p).toBe('1girl, silver hair, red coat, safe, masterpiece, high score, great score, absurdres');
    expect(SD_NEGATIVE).toContain('nsfw');
  });
});

describe('GPT', () => {
  it('chama o modelo de imagem e devolve a imagem como data URL', async () => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe(OPENAI_IMAGE_MODEL);
      expect(body.size).toBe('1024x1024');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
      return new Response(JSON.stringify({ data: [{ b64_json: 'QUJD' }], output_format: 'jpeg' }), { status: 200 });
    });
    expect(await openaiImage('retrato', 'sk-test', { fetchImpl: fetchImpl as unknown as typeof fetch })).toBe('data:image/jpeg;base64,QUJD');
  });
  it('sem chave, chave recusada e recusa de conteúdo viram erros claros', async () => {
    await expect(openaiImage('x', '')).rejects.toMatchObject({ tipo: 'sem-chave' });
    const f = (status: number, msg = '') => (async () => new Response(JSON.stringify({ error: { message: msg } }), { status })) as unknown as typeof fetch;
    await expect(openaiImage('x', 'k', { fetchImpl: f(401) })).rejects.toMatchObject({ tipo: 'chave' });
    await expect(openaiImage('x', 'k', { fetchImpl: f(400, 'Your request was rejected by the safety system') })).rejects.toMatchObject({ tipo: 'recusa' });
  });
  it('o GPT usa o pedido como está, sem passar pela IA de texto', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ data: [{ b64_json: 'QUJD' }] }), { status: 200 }));
    const r = await createCharacterImage('gpt', 'garota de casaco', sheet, { ...opts, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(r.imagem.startsWith('data:image/')).toBe(true);
    expect(gerarMock).not.toHaveBeenCalled();
  });
});

describe('Stable Diffusion', () => {
  it('a IA de texto escreve as tags e o app de janela desenha', async () => {
    gerarMock.mockResolvedValue({ texto: '{"tags":"1girl, red coat, nude"}' });
    const gerar = vi.fn(async () => ({ ok: true as const, imagem: 'data:image/png;base64,AAA', semente: 1 }));
    const stages: string[] = [];
    const r = await createCharacterImage('sd', 'de casaco vermelho', sheet, { ...opts, sd: { checar: vi.fn(), gerar }, onStage: (s) => stages.push(s) });
    expect(stages).toEqual(['prompt', 'desenho']);
    expect(r.sdPrompt).toBe('1girl, red coat, safe, masterpiece, high score, great score, absurdres');
    expect(gerar).toHaveBeenCalledWith({ base: 'http://127.0.0.1:8188', positivo: r.sdPrompt, negativo: SD_NEGATIVE });
  });
  it('fora do app de janela não dá', async () => {
    await expect(createCharacterImage('sd', 'x', sheet, opts)).rejects.toBeInstanceOf(ErroIA);
  });
  it('a recusa do filtro do ComfyUI chega como recusa', async () => {
    gerarMock.mockResolvedValue({ texto: '{"tags":"1girl"}' });
    const gerar = vi.fn(async () => ({ ok: false as const, erro: 'O filtro do Stable Diffusion recusou o pedido.', tipo: 'recusado' as const }));
    await expect(createCharacterImage('sd', 'x', sheet, { ...opts, sd: { checar: vi.fn(), gerar } })).rejects.toMatchObject({ tipo: 'recusa' });
  });
});
