import { describe, expect, it } from 'vitest';
import { completarPersona, completarPersonagem, completarEstado } from '../../dados/tipos';
import { previewOf } from '../../dados/recent';
import { fichaDeObjeto } from '../../servicos/arquivo';
import { stripAudioTags } from '../formato';
import { ancora, montarSistema, type ContextoDoChat } from '../prompt';
import { MALE_OPENAI, voiceFor } from './catalog';
import { openaiInstructions, spokenText } from './voice.svelte';

describe('voz escolhida para cada personagem (7.0.0)', () => {
  const ela = { id: 3, nome: 'Ilse', genero: 'Feminino' };

  it('a voz escolhida no editor vence a automática, no aparelho e na OpenAI', () => {
    expect(voiceFor({ ...ela, voice: { local: 'M4' } }, 'local')).toBe('M4');
    expect(voiceFor({ ...ela, voice: { openai: 'onyx' } }, 'openai')).toBe('onyx');
    // A voice of the "other" group can be picked too.
    expect(voiceFor({ ...ela, voice: { openai: 'fable' } }, 'openai')).toBe('fable');
  });

  it('voz que não existe (arquivo velho, nome errado) cai na automática', () => {
    const auto = voiceFor(ela, 'local');
    expect(voiceFor({ ...ela, voice: { local: 'Z9' } }, 'local')).toBe(auto);
    expect(MALE_OPENAI).not.toContain(voiceFor({ ...ela, voice: { openai: 'nao-existe' } }, 'openai'));
  });

  it('o jeito da voz vai para a instrução da OpenAI', () => {
    const i = openaiInstructions({ ...ela, voice: { style: 'voz rouca e baixa, fala devagar' } });
    expect(i).toContain('A voz: voz rouca e baixa, fala devagar');
    expect(openaiInstructions(ela)).not.toContain('A voz:');
  });

  it('o arquivo importado traz só uma voz limpa', () => {
    const f = fichaDeObjeto({ nome: 'Ilse', voice: { local: 'F2', openai: 'marin', elevenlabs: 'abc123', elevenlabsName: 'Sara', style: 'x'.repeat(500), outro: 'lixo', sistema: 42 } });
    expect(f.voice).toEqual({ local: 'F2', openai: 'marin', elevenlabs: 'abc123', elevenlabsName: 'Sara', style: 'x'.repeat(200) });
    expect(fichaDeObjeto({ nome: 'Sem voz' }).voice).toBeUndefined();
    expect(fichaDeObjeto({ nome: 'Lixo', voice: 'F1' }).voice).toBeUndefined();
  });
});

describe('marcações de voz da ElevenLabs (7.0.0)', () => {
  const reply = '*chego mais perto* [whispers] Não conta pra ninguém, tá? [laughs] Brincadeira... (ou não) [CELULAR]te espero[/CELULAR]';

  it('a tela nunca mostra as marcações, e as marcas do app continuam', () => {
    const shown = stripAudioTags(reply);
    expect(shown).not.toMatch(/\[(whispers|laughs)\]/);
    expect(shown).toContain('Não conta pra ninguém, tá? Brincadeira...');
    expect(shown).toContain('[CELULAR]te espero[/CELULAR]');
    expect(stripAudioTags('[clears throat] Bom dia.')).toBe('Bom dia.');
    expect(stripAudioTags('Oi [sighs].')).toBe('Oi.');
    // Capital letters are the app's markers, never audio tags.
    expect(stripAudioTags('[ESTADO]{}[/ESTADO]')).toBe('[ESTADO]{}[/ESTADO]');
  });

  it('só a ElevenLabs recebe as marcações; as outras vozes leem a fala sem elas', () => {
    expect(spokenText(reply, true)).toBe('[whispers] Não conta pra ninguém, tá? [laughs] Brincadeira...');
    expect(spokenText(reply)).toBe('Não conta pra ninguém, tá? Brincadeira...');
  });

  it('a prévia na lista de conversas também esconde as marcações', () => {
    expect(previewOf('[softly] Oi... [laughs] tudo bem?')).toBe('Oi... tudo bem?');
  });

  it('a IA só é mandada escrever as marcações quando a voz é a ElevenLabs', () => {
    const p = completarPersonagem({ nome: 'Lyra', idade: 22, avatar: null, origem: 'teste', criadoEm: 0 });
    const ctx = (audioTags: boolean): ContextoDoChat => ({
      personagem: p,
      persona: completarPersona({ nome: 'Caio' }),
      memorias: [],
      tamanho: 'normal',
      sugestoes: false,
      agora: new Date(2026, 10, 28, 21, 0),
      estado: completarEstado({}),
      audioTags,
    });
    expect(montarSistema(ctx(true))).toContain('[whispers]');
    expect(ancora(ctx(true), false)).toContain('marcações em inglês entre colchetes');
    expect(montarSistema(ctx(false))).not.toContain('[whispers]');
    expect(ancora(ctx(false), false)).not.toContain('marcações');
  });
});
