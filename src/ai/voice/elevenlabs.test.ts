import { describe, expect, it } from 'vitest';
import { ELEVENLABS_FALLBACK_MODEL, ELEVENLABS_MAX_CHARS, ELEVENLABS_MODEL, elevenError, elevenSpeech, listElevenVoices, pickElevenVoice, type ElevenVoice } from './elevenlabs';

interface Call {
  url: string;
  init: RequestInit;
}

function fakeFetch(...answers: Response[]) {
  const calls: Call[] = [];
  const impl = (async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    const r = answers.shift();
    if (!r) throw new Error('no more answers');
    return r;
  }) as typeof fetch;
  return { impl, calls };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const mp3 = () => new Response(new Uint8Array([0xff, 0xfb, 0x90, 0x00]), { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });

const VOICES: ElevenVoice[] = [
  { voice_id: 'f-en-1', name: 'Ana', labels: { gender: 'female', accent: 'american' } },
  { voice_id: 'f-en-2', name: 'Bia', labels: { gender: 'female', accent: 'british' } },
  { voice_id: 'm-en-1', name: 'Caio', labels: { gender: 'male', accent: 'american' } },
  { voice_id: 'm-pt-1', name: 'Davi', labels: { gender: 'male', language: 'pt', accent: 'brazilian' } },
];

describe('ElevenLabs (6.9.0)', () => {
  it('lista as vozes da conta com a chave no cabeçalho certo', async () => {
    const f = fakeFetch(json(200, { voices: [...VOICES, { name: 'sem id' }], has_more: false }));
    const list = await listElevenVoices('sk_teste', f.impl);
    expect(list.map((v) => v.voice_id)).toEqual(['f-en-1', 'f-en-2', 'm-en-1', 'm-pt-1']);
    expect(f.calls[0]!.url).toBe('https://api.elevenlabs.io/v2/voices?page_size=100');
    expect((f.calls[0]!.init.headers as Record<string, string>)['xi-api-key']).toBe('sk_teste');
  });

  it('cada personagem ganha uma voz do gênero dele, sempre a mesma, e a em português vem primeiro', () => {
    const her = { id: 3, nome: 'Lyra', genero: 'Feminino' };
    const a = pickElevenVoice(VOICES, her)!;
    expect(a.labels?.gender).toBe('female');
    expect(pickElevenVoice(VOICES, her)!.voice_id).toBe(a.voice_id);
    // The account has a Brazilian male voice: every man gets it.
    expect(pickElevenVoice(VOICES, { id: 9, nome: 'Riven', genero: 'Masculino' })!.voice_id).toBe('m-pt-1');
    // Unknown gender goes female, like the other engines.
    expect(pickElevenVoice(VOICES, { nome: 'X', genero: '' })!.labels?.gender).toBe('female');
    // No voice of that gender: any voice of the account, never nothing.
    expect(pickElevenVoice([VOICES[2]!], her)!.voice_id).toBe('m-en-1');
    expect(pickElevenVoice([], her)).toBeNull();
  });

  it('pede a fala no Eleven v4, em português, em MP3', async () => {
    const f = fakeFetch(mp3());
    const audio = await elevenSpeech('Oi... você demorou.', 'm-pt-1', 'sk_teste', f.impl);
    expect(audio.byteLength).toBe(4);
    const { url, init } = f.calls[0]!;
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/m-pt-1?output_format=mp3_44100_128');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('sk_teste');
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ text: 'Oi... você demorou.', model_id: ELEVENLABS_MODEL, language_code: 'pt' });
    expect(body.voice_settings.stability).toBeLessThan(0.5);
  });

  it('texto grande vai cortado no limite', async () => {
    const f = fakeFetch(mp3());
    await elevenSpeech('a'.repeat(ELEVENLABS_MAX_CHARS + 500), 'v', 'k', f.impl);
    expect(JSON.parse(String(f.calls[0]!.init.body)).text).toHaveLength(ELEVENLABS_MAX_CHARS);
  });

  it('conta que não pode usar o v4: tenta uma vez com o Multilingual v2', async () => {
    const f = fakeFetch(json(400, { detail: { status: 'model_not_allowed', message: 'This model is not available for your plan' } }), mp3());
    await elevenSpeech('Oi.', 'v', 'k', f.impl);
    expect(f.calls).toHaveLength(2);
    const second = JSON.parse(String(f.calls[1]!.init.body));
    expect(second.model_id).toBe(ELEVENLABS_FALLBACK_MODEL);
    expect(second.language_code).toBeUndefined();
  });

  it('chave errada e falta de crédito não tentam de novo e viram aviso em português', async () => {
    const bad = fakeFetch(json(401, { detail: { type: 'authentication_error', status: 'invalid_api_key', message: 'Invalid API key' } }));
    await expect(elevenSpeech('Oi.', 'v', 'k', bad.impl)).rejects.toThrow('a chave da ElevenLabs foi recusada.');
    expect(bad.calls).toHaveLength(1);

    const broke = fakeFetch(json(401, { detail: { status: 'quota_exceeded', message: 'This request exceeds your quota limit of 10000' } }));
    await expect(elevenSpeech('Oi.', 'v', 'k', broke.impl)).rejects.toThrow('sem créditos');
    expect(broke.calls).toHaveLength(1);
  });

  it('os outros erros mais comuns têm explicação', async () => {
    expect((await elevenError(json(401, { detail: { status: 'detected_unusual_activity', message: 'Unusual activity detected' } }))).message).toContain('atividade incomum');
    expect((await elevenError(json(401, { detail: { status: 'missing_permissions', message: 'The API key is missing the permission voices_read' } }))).message).toContain('permissão');
    expect((await elevenError(json(429, { detail: { status: 'too_many_concurrent_requests', message: 'Too many' } }))).message).toContain('limite de pedidos');
    expect((await elevenError(new Response('oops', { status: 500 }))).message).toContain('500');
  });
});
