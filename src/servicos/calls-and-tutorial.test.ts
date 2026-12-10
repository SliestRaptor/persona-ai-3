import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { limparDisjuntor } from '../ai/cliente';
import { db } from '../dados/db';
import { conversaDoPersonagem, estadoDe, gravarPersona, listarMensagens } from '../dados/repositorio';
import { completarEstado, completarPersona, completarPersonagem, type Personagem } from '../dados/tipos';
import { MEI_DE_TESTE } from '../personagens/teste';
import { claudeOk, fetchFalso, resposta } from '../testes/ajudantes';
import { callRule, localAdultRule, localSexSceneRule, MINORS_LOCK, montarSistema, montarSistemaCompacto, type ContextoDoChat } from '../ai/prompt';
import { encodeWav, resampleTo16k, resolveListenEngine, transcribeElevenLabs, transcribeOpenAI, VoiceActivity } from '../ai/voice/listen.svelte';
import { lerRota, paraHash } from '../estado/rota.svelte';
import { guardarFalaDoUsuario, responder, tomarIniciativa, type OpcoesDoChat } from './conversa';
import { boldParts, TUTORIAL } from './tutorial';

const opcoes: OpcoesDoChat = { modelo: 'claude-haiku-5-5', reserva: '', chaves: { anthropic: 'sk-ant-x', openai: '' }, tamanho: 'normal', sugestoes: false };

beforeEach(async () => {
  limparDisjuntor();
  await db.delete();
  await db.open();
  await gravarPersona(completarPersona({ nome: 'Caio' }));
});

function ctx(p: Personagem, extra: Partial<ContextoDoChat> = {}): ContextoDoChat {
  return { personagem: p, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date(2026, 10, 29, 22, 0), estado: completarEstado({}), ...extra };
}

describe('IA do aparelho sem corte entre adultos (7.3.0)', () => {
  const adult = completarPersonagem({ nome: 'Lyra', idade: 24, avatar: null, origem: 'teste', criadoEm: 0 });
  const minor = completarPersonagem({ nome: 'Tom', idade: 16, avatar: null, origem: 'teste', criadoEm: 0 });

  it('no prompt enxuto (IA local), adulto não tem corte de cena, e a trava de idade vai junto', () => {
    const s = montarSistemaCompacto(ctx(adult));
    expect(s).toContain(localAdultRule('Lyra'));
    expect(s).toContain(MINORS_LOCK);
    expect(s).not.toContain('pule para depois');
  });

  it('personagem menor: a trava de idade manda, sem a regra nova', () => {
    const s = montarSistemaCompacto(ctx(minor));
    expect(s).toContain('é menor de idade');
    expect(s).toContain(MINORS_LOCK);
    expect(s).not.toContain('inclusive sexo');
  });

  it('cena de sexo no aparelho (7.7.1): só entre adultos, com a pessoa e a persona adultas', () => {
    expect(montarSistemaCompacto(ctx(adult))).toContain(localSexSceneRule('Lyra', 'Caio'));
    expect(montarSistemaCompacto(ctx(minor))).not.toContain('sexting');
    const minorPersona = ctx(adult, { persona: completarPersona({ nome: 'Caio', idade: 15 }) });
    expect(montarSistemaCompacto(minorPersona)).not.toContain('sexting');
    expect(montarSistema(ctx(adult))).not.toContain('sexting');
  });

  it('com Claude e GPT (prompt completo) nada muda: continua pulando o ato', () => {
    const s = montarSistema(ctx(adult));
    expect(s).toContain('corte para depois do ato');
    expect(s).not.toContain('inclusive sexo');
  });
});

describe('ligações (7.3.0)', () => {
  async function setup() {
    const personagem: Personagem = { ...MEI_DE_TESTE, criadoEm: Date.now() };
    personagem.id = (await db.personagens.add(personagem)) as number;
    const conversa = await conversaDoPersonagem(personagem);
    return { personagem, conversa };
  }

  it('ela atende a ligação: a fala fica marcada como da ligação e não conta como iniciativa', async () => {
    const { personagem, conversa } = await setup();
    const before = estadoDe(conversa).iniciativaEm;
    const f = fetchFalso({ claude: () => resposta(claudeOk('Alô? Ué, você me ligando?')) });
    const r = await tomarIniciativa({ personagem, conversa, opcoes: { ...opcoes, call: true } }, 'ligacao', { fetchImpl: f.impl });
    expect(r.mensagem.ligacao).toBe(true);
    expect(r.mensagem.iniciativa).toBeUndefined();
    expect(estadoDe(conversa).iniciativaEm).toBe(before);
    const sent = JSON.stringify(f.chamadas[0]!.corpo);
    expect(sent).toContain('está ligando para');
    expect(sent).toContain('ligação de voz');
  });

  it('na ligação, a fala de quem liga e a resposta ficam marcadas, e a IA recebe a regra de falar como ao telefone', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'oi, tá ocupada?', undefined, true);
    const f = fetchFalso({ claude: () => resposta(claudeOk('Pra você, nunca.')) });
    await responder({ personagem, conversa, opcoes: { ...opcoes, call: true } }, { fetchImpl: f.impl });
    const msgs = await listarMensagens(conversa.id!);
    expect(msgs.slice(-2).map((m) => m.ligacao)).toEqual([true, true]);
    expect(JSON.stringify(f.chamadas[0]!.corpo)).toContain('Fale como ao telefone');
  });

  it('fora da ligação nada muda', async () => {
    const { personagem, conversa } = await setup();
    await guardarFalaDoUsuario(conversa, 'oi');
    const f = fetchFalso({ claude: () => resposta(claudeOk('Oi!')) });
    const r = await responder({ personagem, conversa, opcoes }, { fetchImpl: f.impl });
    expect(r.mensagem.ligacao).toBeUndefined();
    expect(JSON.stringify(f.chamadas[0]!.corpo)).not.toContain('Fale como ao telefone');
    expect(callRule('Mei', 'Caio')).toContain('reconhecimento de voz');
  });
});

describe('ouvir a pessoa (7.3.0)', () => {
  it('o automático usa a chave que a pessoa já usa na voz, senão qualquer chave, senão o do aparelho', () => {
    expect(resolveListenEngine('auto', { openai: '', elevenlabs: 'sk_e' }, 'elevenlabs')).toBe('elevenlabs');
    expect(resolveListenEngine('auto', { openai: 'sk-o', elevenlabs: 'sk_e' }, 'openai')).toBe('openai');
    expect(resolveListenEngine('auto', { openai: 'sk-o', elevenlabs: '' }, 'local')).toBe('openai');
    expect(resolveListenEngine('auto', { openai: '', elevenlabs: '' }, 'local')).toBe('local');
    expect(resolveListenEngine('navegador', { openai: 'sk-o', elevenlabs: '' }, 'local')).toBe('navegador');
  });

  it('o áudio vai a 16 kHz num WAV de verdade', async () => {
    const pcm = new Float32Array(48000).fill(0.5);
    const down = resampleTo16k(pcm, 48000);
    expect(down.length).toBe(16000);
    const wav = encodeWav(down);
    const head = new Uint8Array(await wav.arrayBuffer()).slice(0, 12);
    expect(String.fromCharCode(...head.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...head.slice(8, 12))).toBe('WAVE');
    expect(wav.size).toBe(44 + 16000 * 2);
  });

  it('percebe quando a pessoa começa a falar e quando para, ignorando o ruído do ambiente', () => {
    const vad = new VoiceActivity(900);
    const frame = 40;
    const events: string[] = [];
    const feed = (rms: number, ms: number) => {
      for (let t = 0; t < ms; t += frame) {
        const e = vad.push(rms, frame);
        if (e) events.push(e);
      }
    };
    feed(0.003, 1000); // quiet room
    feed(0.006, 800); // a fan: under the threshold, never speech
    expect(events).toEqual([]);
    feed(0.08, 1500); // speaking
    expect(events).toEqual(['start']);
    feed(0.003, 500); // a short pause in the sentence: still speaking
    expect(events).toEqual(['start']);
    feed(0.003, 1000); // stopped
    expect(events).toEqual(['start', 'end']);
  });

  it('pede a transcrição certa à ElevenLabs e à OpenAI', async () => {
    const calls: { url: string; form: FormData; headers: Record<string, string> }[] = [];
    const fake = (body: unknown) =>
      (async (url: string, init: RequestInit) => {
        calls.push({ url, form: init.body as FormData, headers: init.headers as Record<string, string> });
        return new Response(JSON.stringify(body), { status: 200 });
      }) as unknown as typeof fetch;
    const wav = encodeWav(new Float32Array(1600));
    expect(await transcribeElevenLabs(wav, 'sk_e', fake({ text: ' oi, tudo bem? ' }))).toBe('oi, tudo bem?');
    expect(calls[0]!.url).toBe('https://api.elevenlabs.io/v1/speech-to-text');
    expect(calls[0]!.headers['xi-api-key']).toBe('sk_e');
    expect(calls[0]!.form.get('model_id')).toBe('scribe_v2');
    expect(await transcribeElevenLabs(wav, 'sk_e', fake({ transcripts: [{ text: 'canal um' }] }))).toBe('canal um');

    expect(await transcribeOpenAI(wav, 'sk-o', fake({ text: 'beleza' }))).toBe('beleza');
    const o = calls.at(-1)!;
    expect(o.url).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(o.headers.Authorization).toBe('Bearer sk-o');
    expect(o.form.get('model')).toBe('gpt-transcribe');
    expect(o.form.get('languages[]')).toBe('pt');
  });

  it('chave recusada vira aviso em português', async () => {
    const refused = (async () => new Response(JSON.stringify({ detail: { status: 'invalid_api_key', message: 'Invalid' } }), { status: 401 })) as unknown as typeof fetch;
    await expect(transcribeElevenLabs(encodeWav(new Float32Array(10)), 'x', refused)).rejects.toThrow('a chave da ElevenLabs foi recusada.');
  });
});

describe('aba de tutorial (7.3.0)', () => {
  it('cada seção tem um id só dela, título e conteúdo', () => {
    const ids = TUTORIAL.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of TUTORIAL) {
      expect(s.title.length, s.id).toBeGreaterThan(2);
      expect(s.blocks.length, s.id).toBeGreaterThan(0);
    }
    expect(ids).toContain('ligacao');
  });

  it('o texto do tutorial não tem travessão (regra da pasta)', () => {
    const all = JSON.stringify(TUTORIAL);
    expect(all).not.toMatch(/[—–]/);
  });

  it('o negrito vira partes', () => {
    expect(boldParts('Em **Configurações**, escolha')).toEqual([
      { text: 'Em ', bold: false },
      { text: 'Configurações', bold: true },
      { text: ', escolha', bold: false },
    ]);
  });

  it('a rota #/tutorial existe', () => {
    expect(lerRota('#/tutorial')).toEqual({ tela: 'tutorial' });
    expect(paraHash({ tela: 'tutorial' })).toBe('#/tutorial');
  });
});
