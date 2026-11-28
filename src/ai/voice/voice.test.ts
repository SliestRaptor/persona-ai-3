import { describe, expect, it } from 'vitest';
import { FEMALE_LOCAL, FEMALE_OPENAI, MALE_LOCAL, MALE_OPENAI, SUPERTONIC_FILES, VOICE_CACHE, voiceFor } from './catalog';
import { chunkText, preprocessText } from './supertonic';
import { openaiInstructions, spokenText } from './voice.svelte';

describe('voz dos personagens (6.6.0)', () => {
  it('lê só o que o personagem fala: sem *ação*, (pensamento), {recado} e mensagem de celular', () => {
    const reply = '*Ela sorri e cruza os braços.* Você demorou... (será que ele percebeu?) Senta aí. {cena calma}\n[CELULAR]Chego em 5 min[/CELULAR]';
    expect(spokenText(reply)).toBe('Você demorou... Senta aí.');
    expect(spokenText('*só uma ação*')).toBe('');
  });

  it('cada personagem tem sempre a mesma voz, pelo gênero da ficha', () => {
    const ela = { id: 3, nome: 'Ilse', genero: 'Feminino' };
    const ele = { id: 4, nome: 'Soren', genero: 'Masculino' };
    expect(FEMALE_LOCAL).toContain(voiceFor(ela, 'local'));
    expect(MALE_LOCAL).toContain(voiceFor(ele, 'local'));
    expect(FEMALE_OPENAI).toContain(voiceFor(ela, 'openai'));
    expect(MALE_OPENAI).toContain(voiceFor(ele, 'openai'));
    expect(voiceFor(ela, 'local')).toBe(voiceFor({ ...ela }, 'local'));
    // gender not said: a female voice (most of the catalog)
    expect(FEMALE_LOCAL).toContain(voiceFor({ id: 9, nome: 'X', genero: '' }, 'local'));
    // different characters spread over the five voices
    const many = new Set(Array.from({ length: 30 }, (_, i) => voiceFor({ id: i, nome: `P${i}`, genero: 'f' }, 'local')));
    expect(many.size).toBeGreaterThan(2);
  });

  it('o texto vai para o modelo limpo, com a marca de português e pontuação no fim', () => {
    expect(preprocessText('Oi  — tudo bem 😀')).toBe('<pt>Oi - tudo bem.</pt>');
    expect(preprocessText('Sério?')).toBe('<pt>Sério?</pt>'.normalize('NFKD'));
  });

  it('texto longo é cortado em pedaços de até 300 letras, sem quebrar frase', () => {
    const long = Array.from({ length: 20 }, (_, i) => `Esta é a frase número ${i} da fala.`).join(' ');
    const chunks = chunkText(long);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(300);
      expect(c.endsWith('.')).toBe(true);
    }
    expect(chunks.join(' ')).toBe(long);
  });

  it('a instrução da OpenAI diz quem fala e como, em português do Brasil, sem o resto da ficha', () => {
    const i = openaiInstructions({ nome: 'Nerys', genero: 'Feminino', papel: 'espírito de um rio', personalidade: '{char} é tímida e irônica. Gosta de chuva. Odeia barulho.' });
    expect(i).toContain('português do Brasil');
    expect(i).toContain('Nerys, espírito de um rio');
    expect(i).toContain('Nerys é tímida e irônica.');
    expect(i).not.toContain('Odeia barulho');
  });

  it('a voz baixada fica num cache que o service worker não apaga (não começa com pai3-)', () => {
    expect(VOICE_CACHE.startsWith('pai3-')).toBe(false);
    expect(SUPERTONIC_FILES.filter((f) => f.path.startsWith('voice_styles/'))).toHaveLength(10);
  });
});
