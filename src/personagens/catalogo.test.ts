import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../dados/db';
import { apagarPersonagem, listarPersonagens } from '../dados/repositorio';
import { estagiosDe } from '../servicos/relacionamento';
import { camposParaModerar, moderarFicha } from '../servicos/ficha';
import { ancora, montarSistema } from '../ai/prompt';
import { completarEstado, completarPersona, completarPersonagem } from '../dados/tipos';
import { CATALOGO, semearCatalogo } from './catalogo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('o catálogo aprovado', () => {
  it('são 14 personagens com chaves e nomes únicos (8 de 28/10/2026 e 6 da 3.0.0)', () => {
    expect(CATALOGO).toHaveLength(14);
    expect(new Set(CATALOGO.map((e) => e.chave)).size).toBe(14);
    expect(new Set(CATALOGO.map((e) => e.ficha.nome)).size).toBe(14);
  });

  it('todos adultos entre 18 e 25 anos', () => {
    for (const { ficha, chave } of CATALOGO) {
      expect(ficha.idade, chave).not.toBeNull();
      expect(ficha.idade!, chave).toBeGreaterThanOrEqual(18);
      expect(ficha.idade!, chave).toBeLessThanOrEqual(25);
    }
  });

  it('9 femininos e 5 masculinos, 12 romances e 2 ficções', () => {
    const generos = CATALOGO.map((e) => e.ficha.genero);
    expect(generos.filter((g) => g === 'Feminino')).toHaveLength(9);
    expect(generos.filter((g) => g === 'Masculino')).toHaveLength(5);
    expect(CATALOGO.filter((e) => e.ficha.tipoDeHistoria === 'romance')).toHaveLength(12);
    expect(CATALOGO.filter((e) => e.ficha.tipoDeHistoria === 'ficcao')).toHaveLength(2);
  });

  it('nenhum passa pelo filtro de palavras do próprio app', () => {
    for (const { ficha, chave } of CATALOGO) {
      expect(moderarFicha(ficha), chave).toEqual([]);
    }
  });

  it('nenhum campo tem travessão (texto que a pessoa lê)', () => {
    for (const { ficha, chave } of CATALOGO) {
      for (const c of camposParaModerar(ficha)) expect(c.texto, `${chave}/${c.campo}`).not.toContain('—');
      expect(ficha.cartao, chave).not.toContain('—');
    }
  });

  it('a ficha é completa: tudo preenchido, lore, fases com gatilho, arco e objetivo do usuário', () => {
    for (const { ficha, chave } of CATALOGO) {
      for (const campo of ['nome', 'papel', 'genero', 'descricao', 'personalidade', 'aparencia', 'exemplosDeFala', 'primeiraMensagem', 'objetivo', 'cartao', 'lore'] as const) {
        const minimo = campo === 'nome' || campo === 'genero' ? 3 : campo === 'papel' ? 10 : campo === 'objetivo' ? 15 : 40;
        expect(String(ficha[campo]).trim().length, `${chave}/${campo}`).toBeGreaterThan(minimo);
      }
      expect(ficha.cartao.length, chave).toBeLessThanOrEqual(2200);
      expect(ficha.topicosDeLore.length, chave).toBeGreaterThanOrEqual(3);
      for (const t of ficha.topicosDeLore) {
        expect(t.gatilhos.length, `${chave}/${t.titulo}`).toBeGreaterThanOrEqual(3);
        expect(t.texto.length, `${chave}/${t.titulo}`).toBeLessThanOrEqual(420);
      }
      expect(ficha.arco.length, chave).toBeGreaterThanOrEqual(4);
      expect(ficha.arco.length, chave).toBeLessThanOrEqual(6);
      expect(ficha.fases.length, chave).toBe(3);
      ficha.fases.forEach((f, i) => {
        expect(f.gatilho?.trim().length ? true : i === ficha.fases.length - 1, `${chave}/fase ${f.nome}`).toBe(true);
        expect(f.exemplos.length, `${chave}/${f.nome}`).toBeGreaterThan(20);
      });
      // Os limites que o importador e o editor aplicam: o que passar deles seria cortado ao exportar e importar.
      for (const f of ficha.fases) {
        expect(f.nome.length, `${chave}/${f.nome}`).toBeLessThanOrEqual(40);
        expect(f.texto.length, `${chave}/${f.nome}`).toBeLessThanOrEqual(400);
        expect(f.expressao.length, `${chave}/${f.nome}`).toBeLessThanOrEqual(300);
        expect(f.exemplos.length, `${chave}/${f.nome}`).toBeLessThanOrEqual(500);
        expect((f.gatilho ?? '').length, `${chave}/${f.nome}`).toBeLessThanOrEqual(200);
      }
      expect(ficha.descricao.length, chave).toBeLessThanOrEqual(3000);
      expect(ficha.personalidade.length, chave).toBeLessThanOrEqual(3000);
      expect(ficha.aparencia.length, chave).toBeLessThanOrEqual(1500);
      expect(ficha.exemplosDeFala.length, chave).toBeLessThanOrEqual(4000);
      expect(ficha.primeiraMensagem.length, chave).toBeLessThanOrEqual(3000);
      expect(ficha.objetivo.length, chave).toBeLessThanOrEqual(200);
      expect(ficha.nome.length, chave).toBeLessThanOrEqual(40);
      expect(ficha.relacionamento.ativo, chave).toBe(true);
      // O objetivo é do usuário: começa por um verbo no infinitivo.
      expect(ficha.objetivo, chave).toMatch(/^[A-ZÁÉÍÓÚ][a-záéíóúãõç]+(?:r|ir|er|ar|or) /);
    }
  });

  it('romance tem rituais; a rivalidade vale para Elowen, Kes, Ansel e Ilse e o tempo da história para Tamsin, Sorcha', () => {
    const por = (k: string) => CATALOGO.find((e) => e.chave === k)!.ficha;
    for (const { ficha, chave } of CATALOGO) {
      if (ficha.tipoDeHistoria === 'romance') expect(ficha.rituais.length, chave).toBeGreaterThanOrEqual(3);
    }
    expect(CATALOGO.filter((e) => e.ficha.relacionamento.rivalidade).map((e) => e.chave).sort()).toEqual(['ansel-thorne', 'elowen-marsh', 'ilse-varga', 'kestrel-oduya']);
    expect(por('tamsin-corvelle').tempoNarrativo).toBe(true);
    expect(por('sorcha-reeve').tempoNarrativo).toBe(true);
    expect(estagiosDe(por('elowen-marsh'))[0]!.nome).toBe('Inimigos');
  });

  it('each opening is a full scene: world narration, {user} in it, then the character speaking', () => {
    for (const { ficha, chave } of CATALOGO) {
      const opening = ficha.primeiraMensagem;
      const words = opening.split(/\s+/).length;
      expect(words, chave).toBeGreaterThanOrEqual(150);
      expect(words, chave).toBeLessThanOrEqual(300);
      expect(opening.startsWith('*'), chave).toBe(true);
      expect(opening, chave).toContain('{user}');
      // Some speech outside the asterisks, after the narration paragraphs.
      const lastParagraph = opening.split('\n\n').at(-1)!;
      expect(lastParagraph.replace(/\*[^*]*\*/g, '').trim().length, chave).toBeGreaterThan(60);
      // {user}'s role lives in the sheet too, so it survives once the opening leaves the window.
      expect(ficha.cartao, chave).toContain('{user}');
    }
  });

  it('nenhum fala de menor de idade nem de sexo explícito (checagem de texto em tudo)', () => {
    const proibido = /\b(menor de idade|crian[cç]a|adolescente|colegial|virgem|nua?s?\b|transar|orgasmo)/i;
    for (const { ficha, chave } of CATALOGO) {
      const tudo = camposParaModerar(ficha).map((c) => c.texto).join('\n');
      expect(tudo, chave).not.toMatch(proibido);
    }
  });

  it('o prompt de cada um monta, usa a ficha sem mostrar fases futuras e leva o nome dele', () => {
    for (const { ficha, chave } of CATALOGO) {
      const p = completarPersonagem({ ...ficha, origem: 'catalogo' });
      const s = montarSistema({ personagem: p, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal', sugestoes: true, agora: new Date(2026, 9, 28, 21, 0), estado: completarEstado({}) });
      expect(s, chave).toContain(`Você é ${ficha.nome}`);
      expect(s, chave).toContain('Caio');
      expect(s, chave).not.toContain('{char}');
      expect(s, chave).not.toContain('{user}');
      expect(s, chave).toContain(`COMO VOCÊ ESTÁ AGORA (fase "${ficha.fases[0]!.nome}")`);
      expect(s, chave).not.toContain(ficha.fases[2]!.texto.slice(0, 30));
      expect(ancora({ personagem: p, persona: completarPersona({ nome: 'Caio' }), memorias: [], tamanho: 'normal', sugestoes: true, agora: new Date(), estado: completarEstado({}) }, false), chave).toContain('LEMBRETE');
    }
  });
});

describe('semear o catálogo', () => {
  it('cria os 14 uma vez, com origem "catalogo", e uma segunda abertura não duplica', async () => {
    expect(await semearCatalogo()).toBe(14);
    expect(await semearCatalogo()).toBe(0);
    const lista = await listarPersonagens();
    expect(lista).toHaveLength(14);
    expect(lista.every((p) => p.origem === 'catalogo')).toBe(true);
    expect(lista.every((p) => p.id != null && p.avatar === null)).toBe(true);
  });

  it('quem foi apagado pela pessoa não volta', async () => {
    await semearCatalogo();
    const nerys = (await listarPersonagens()).find((p) => p.nome === 'Nerys Vael')!;
    await apagarPersonagem(nerys.id!);
    expect(await semearCatalogo()).toBe(0);
    expect(await listarPersonagens()).toHaveLength(13);
  });

  it('duas aberturas ao mesmo tempo não criam em dobro', async () => {
    await Promise.all([semearCatalogo(), semearCatalogo()]);
    expect(await listarPersonagens()).toHaveLength(14);
  });

  it('personagem criado pela pessoa com o mesmo nome não impede o catálogo, e não é tocado', async () => {
    await db.personagens.add(completarPersonagem({ nome: 'Nerys Vael', origem: 'usuario', criadoEm: 1 }));
    expect(await semearCatalogo()).toBe(14);
    expect((await listarPersonagens()).filter((p) => p.nome === 'Nerys Vael')).toHaveLength(2);
  });
});

describe('catalog texts from an older version', () => {
  // The texts Nerys had before 1.5.0, exactly as that version saved them.
  const OLD_DESCRIPTION =
    '{char} tem 21 anos e é o que restou de um rio. Quando o rio foi desviado e coberto para abrir a rua onde {user} mora, ela nasceu da falta dele: uma presença de água que só existe enquanto alguém se lembra do rio. {user} é a primeira pessoa que a escuta desde que ela nasceu, e a voz dela chega pelos ralos, pelas poças e pela torneira.';
  const OLD_OPENING =
    '*a voz sobe pelo ralo do banheiro, abafada e um pouco ofendida* Ei. Você aí. Dá para parar de jogar coisas aqui dentro? Eu moro neste cano há vinte e um anos e ninguém nunca pediu licença. *uma pausa, a água faz um barulho curioso* Espera. Você está me ouvindo, não está?';
  const nerys = CATALOGO.find((e) => e.chave === 'nerys-vael')!;

  async function oldNerys(cartao: string) {
    const id = (await db.personagens.add({ ...nerys.ficha, descricao: OLD_DESCRIPTION, primeiraMensagem: OLD_OPENING, cartao, avatar: null, origem: 'catalogo', criadoEm: 1 })) as number;
    await db.ajustes.put({ chave: 'catalogo-semeado', valor: CATALOGO.map((e) => e.chave) });
    await db.ajustes.put({ chave: 'catalogo-fotos', valor: CATALOGO.map((e) => e.chave) });
    return id;
  }

  it('untouched fields get the new text, an edited field stays as the person left it', async () => {
    const id = await oldNerys('Cartão que a pessoa reescreveu.');
    await semearCatalogo();
    const p = (await db.personagens.get(id))!;
    expect(p.descricao).toBe(nerys.ficha.descricao);
    expect(p.primeiraMensagem).toBe(nerys.ficha.primeiraMensagem);
    expect(p.cartao).toBe('Cartão que a pessoa reescreveu.');
  });

  it('a conversation with only the old opening gets the new one; one the person wrote in is kept', async () => {
    const id = await oldNerys('x');
    const fresh = (await db.conversas.add({ personagemId: id, criadaEm: 1, atualizadaEm: 1 })) as number;
    const started = (await db.conversas.add({ personagemId: id, criadaEm: 2, atualizadaEm: 2 })) as number;
    await db.mensagens.add({ conversaId: fresh, papel: 'personagem', texto: OLD_OPENING, criadoEm: 1 });
    await db.mensagens.add({ conversaId: started, papel: 'personagem', texto: OLD_OPENING, criadoEm: 2 });
    await db.mensagens.add({ conversaId: started, papel: 'usuario', texto: 'Oi, rio.', criadoEm: 3 });
    await semearCatalogo();
    expect((await db.mensagens.where('conversaId').equals(fresh).first())!.texto).toBe(nerys.ficha.primeiraMensagem);
    const kept = await db.mensagens.where('conversaId').equals(started).sortBy('criadoEm');
    expect(kept.map((m) => m.texto)).toEqual([OLD_OPENING, 'Oi, rio.']);
  });

  it('a device that already ran the 1.5.0 pass runs the new one too', async () => {
    const id = await oldNerys('x');
    await db.ajustes.put({ chave: 'catalogo-textos-1.5', valor: CATALOGO.map((e) => e.chave) });
    await semearCatalogo();
    expect((await db.personagens.get(id))!.primeiraMensagem).toBe(nerys.ficha.primeiraMensagem);
  });

  it('Tamsin keeps the loop to herself in the opening', () => {
    const tamsin = CATALOGO.find((e) => e.chave === 'tamsin-corvelle')!.ficha;
    const scene = tamsin.primeiraMensagem.split('\n\n').at(-1)!;
    expect(scene.replace(/\*[^*]*\*/g, '')).not.toMatch(/quatrocentas|ontem|anteontem|volta/i);
    expect(tamsin.cartao).toContain('Nunca conta do ciclo para quem acabou de conhecer');
  });

  it('runs once: going back to the old text by hand later is respected', async () => {
    const id = await oldNerys('x');
    await semearCatalogo();
    await db.personagens.update(id, { descricao: OLD_DESCRIPTION });
    await semearCatalogo();
    expect((await db.personagens.get(id))!.descricao).toBe(OLD_DESCRIPTION);
  });

  it('a fresh install is born with the new texts and marks them done', async () => {
    await semearCatalogo();
    expect((await db.ajustes.get('catalogo-textos-1.6'))?.valor).toEqual(CATALOGO.map((e) => e.chave));
    expect((await listarPersonagens()).find((p) => p.nome === 'Nerys Vael')!.primeiraMensagem).toBe(nerys.ficha.primeiraMensagem);
  });
});

describe('retratos do catálogo', () => {
  const foto = (chave: string) => `data:image/webp;base64,${btoa(chave)}`;
  const carregar = async (chave: string) => foto(chave);

  it('cada personagem nasce com o retrato dele', async () => {
    await semearCatalogo(carregar);
    const lista = await listarPersonagens();
    expect(lista.every((p) => p.avatar?.startsWith('data:image/webp;base64,'))).toBe(true);
    const nerys = lista.find((p) => p.nome === 'Nerys Vael')!;
    expect(nerys.avatar).toBe(foto('nerys-vael'));
  });

  it('sem o arquivo do retrato o personagem nasce sem foto e ganha na próxima abertura', async () => {
    await semearCatalogo(async () => null);
    expect((await listarPersonagens()).every((p) => p.avatar === null)).toBe(true);
    await semearCatalogo(carregar);
    expect((await listarPersonagens()).every((p) => p.avatar !== null)).toBe(true);
  });

  it('foto que a pessoa trocou ou tirou não é mexida, e o retrato é posto uma vez só', async () => {
    await semearCatalogo(carregar);
    const lista = await listarPersonagens();
    const elowen = lista.find((p) => p.nome === 'Elowen Marsh')!;
    const tamsin = lista.find((p) => p.nome === 'Tamsin Corvelle')!;
    await db.personagens.update(elowen.id!, { avatar: 'data:image/png;base64,AAAA' });
    await db.personagens.update(tamsin.id!, { avatar: null });
    let leituras = 0;
    await semearCatalogo(async (c) => {
      leituras++;
      return foto(c);
    });
    expect(leituras).toBe(0);
    const depois = await listarPersonagens();
    expect(depois.find((p) => p.nome === 'Elowen Marsh')!.avatar).toBe('data:image/png;base64,AAAA');
    expect(depois.find((p) => p.nome === 'Tamsin Corvelle')!.avatar).toBeNull();
  });

  it('personagem de uma versão antiga, sem foto, ganha o retrato', async () => {
    const { chave, ficha } = CATALOGO[0]!;
    await db.personagens.add({ ...ficha, avatar: null, origem: 'catalogo', criadoEm: 1 });
    await db.ajustes.put({ chave: 'catalogo-semeado', valor: [chave] });
    await semearCatalogo(carregar);
    const nerys = (await listarPersonagens()).find((p) => p.nome === ficha.nome)!;
    expect(nerys.avatar).toBe(foto(chave));
    expect((await listarPersonagens()).filter((p) => p.nome === ficha.nome)).toHaveLength(1);
  });
});
