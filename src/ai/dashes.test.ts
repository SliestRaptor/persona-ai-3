import { describe, expect, it } from 'vitest';
import { dividirEmPartes, textoParaGuardar } from './blocos';
import { withoutDashes } from './dashes';
import { montarMensagens } from './prompt';
import { completarPersona, completarPersonagem, ESTADO_VAZIO } from '../dados/tipos';
import { limparFicha, fichaVazia } from '../servicos/ficha';

describe('falas sem travessão (4.8.0)', () => {
  it('a fala que abre com travessão perde a marca; no meio vira reticências', () => {
    expect(withoutDashes('— Então é você.')).toBe('Então é você.');
    expect(withoutDashes('*olho pra porta*\n\n— Então é você.')).toBe('*olho pra porta*\n\nEntão é você.');
    expect(withoutDashes('Eu — eu não sei.')).toBe('Eu... eu não sei.');
    expect(withoutDashes('Espera —')).toBe('Espera...');
    expect(withoutDashes('Espera — tem alguém aí?')).toBe('Espera... tem alguém aí?');
    expect(withoutDashes('Não sei –, talvez.')).toBe('Não sei..., talvez.');
    expect(withoutDashes('*paro — e olho de volta*')).toBe('*paro... e olho de volta*');
    expect(withoutDashes('Abre das 10–20h.')).toBe('Abre das 10-20h.');
    expect(withoutDashes('Nada aqui... tudo certo.')).toBe('Nada aqui... tudo certo.');
  });

  it('a resposta guardada, o balão e o histórico que a IA relê vêm sem travessão', () => {
    expect(textoParaGuardar('— Oi. Eu — eu vim.').texto).toBe('Oi. Eu... eu vim.');
    expect(dividirEmPartes('— Oi.[CELULAR]Tô — chegando[/CELULAR]').map((p) => p.texto)).toEqual(['Oi.', 'Tô... chegando']);
    const personagem = completarPersonagem({ id: 1, nome: 'Lia', origem: 'catalogo', criadoEm: 1 });
    const msgs = montarMensagens(
      { personagem, persona: completarPersona({ nome: 'Ana' } as never), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date('2026-11-27T20:00:00'), estado: ESTADO_VAZIO },
      [
        { papel: 'personagem', texto: '— Oi — tudo bem?' },
        { papel: 'usuario', texto: 'Tudo — e você?' },
      ],
    );
    const bot = msgs.find((m) => m.role === 'assistant')!;
    expect(bot.content).toBe('Oi... tudo bem?');
    // The person's own line stays as written.
    expect(String(msgs.at(-1)!.content)).toContain('Tudo — e você?');
  });

  it('o prompt proíbe e a ficha guarda as falas sem travessão', () => {
    const personagem = completarPersonagem({ id: 1, nome: 'Lia', origem: 'catalogo', criadoEm: 1 });
    const msgs = montarMensagens(
      { personagem, persona: completarPersona({ nome: 'Ana' } as never), memorias: [], tamanho: 'normal', sugestoes: false, agora: new Date('2026-11-27T20:00:00'), estado: ESTADO_VAZIO },
      [{ papel: 'usuario', texto: 'oi' }],
    );
    const all = msgs.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n');
    expect(all).toContain('Nunca use travessão');
    expect(all).toContain('Nada de travessão');
    const f = limparFicha({ ...fichaVazia(), nome: 'Lia', primeiraMensagem: '— Oi.', exemplosDeFala: 'Eu — sei lá.', descricao: 'Ela — a dona — chegou.' });
    expect(f.primeiraMensagem).toBe('Oi.');
    expect(f.exemplosDeFala).toBe('Eu... sei lá.');
    expect(f.descricao).toBe('Ela — a dona — chegou.');
  });
});
