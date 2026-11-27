import { describe, expect, it } from 'vitest';
import { MEI_DE_TESTE } from '../personagens/teste';
import { ErroDeArquivo, avatarSeguro, exportarPersonagem, extrairCartaoDoPng, importarArquivo, nomeDoArquivoExportado, trocarMarcadores } from './arquivo';
import { nomeLivre } from './ficha';

const enc = new TextEncoder();
const bytesDe = (s: string) => enc.encode(s);

function chunk(tipo: string, dados: Uint8Array): Uint8Array {
  const saida = new Uint8Array(12 + dados.length);
  new DataView(saida.buffer).setUint32(0, dados.length);
  saida.set(enc.encode(tipo), 4);
  saida.set(dados, 8);
  return saida;
}

function paraBase64(s: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(s)));
}

function pngComCartao(chave: string, json: unknown): Uint8Array {
  const b64 = paraBase64(JSON.stringify(json));
  const texto = chunk('tEXt', enc.encode(`${chave}\0${b64}`));
  const partes = [Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', new Uint8Array(13)), texto, chunk('IEND', new Uint8Array(0))];
  const total = partes.reduce((n, p) => n + p.length, 0);
  const png = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    png.set(p, i);
    i += p.length;
  }
  return png;
}

describe('exportar e importar .pai3.json', () => {
  it('ida e volta: sem id, sem conversa, sem memória', () => {
    const json = exportarPersonagem({ ...MEI_DE_TESTE, id: 7, objetivo: 'Conquistar o coração de {char}' });
    expect(json).not.toContain('"id"');
    expect(json).toContain('"formato": "persona-ai-3"');
    const r = importarArquivo('mei.pai3.json', bytesDe(json));
    expect(r.origem).toBe('pai3');
    expect(r.ficha.nome).toBe('Mei');
    expect(r.ficha.objetivo).toBe('Conquistar o coração de {char}');
    expect(r.ficha.idade).toBe(22);
    expect(r.bloqueios).toEqual([]);
  });

  it('recusa outro formato e versão desconhecida', () => {
    expect(() => importarArquivo('a.json', bytesDe(JSON.stringify({ formato: 'outro', versao: 1 })))).toThrow(ErroDeArquivo);
    expect(() => importarArquivo('a.json', bytesDe(JSON.stringify({ formato: 'persona-ai-3', versao: 2, personagem: { nome: 'X' } })))).toThrow(/versão/);
  });

  it('o nome do arquivo sai limpo', () => {
    expect(nomeDoArquivoExportado('Mei Ângela')).toBe('mei-angela.pai3.json');
    expect(nomeDoArquivoExportado('???')).toBe('personagem.pai3.json');
  });
});

describe('conteúdo de terceiro não é confiado', () => {
  it('descarta campos desconhecidos e corta textos enormes', () => {
    const sujo = { formato: 'persona-ai-3', versao: 1, personagem: { nome: 'Rex', descricao: 'a'.repeat(50000), script: '<script>alert(1)</script>', __proto__: { x: 1 }, id: 99, origem: 'catalogo' } };
    const r = importarArquivo('r.pai3.json', bytesDe(JSON.stringify(sujo)));
    expect(r.ficha.descricao.length).toBe(3000);
    expect(r.ficha).not.toHaveProperty('script');
    expect(r.ficha).not.toHaveProperty('id');
    expect(r.ficha).not.toHaveProperty('origem');
  });

  it('a imagem só vale como data URL de png, jpeg ou webp', () => {
    expect(avatarSeguro('data:image/png;base64,AAAA')).not.toBeNull();
    expect(avatarSeguro('data:image/svg+xml;base64,AAAA')).toBeNull();
    expect(avatarSeguro('javascript:alert(1)')).toBeNull();
    expect(avatarSeguro('https://x.com/a.png')).toBeNull();
    expect(avatarSeguro('data:image/png;base64,AAAA" onerror="x')).toBeNull();
    const r = importarArquivo('x.pai3.json', bytesDe(JSON.stringify({ formato: 'persona-ai-3', versao: 1, personagem: { nome: 'A', descricao: 'x', avatar: 'javascript:alert(1)' } })));
    expect(r.ficha.avatar).toBeNull();
  });

  it('o que a moderação barra aparece em `bloqueios`, com campo e categoria', () => {
    const r = importarArquivo('x.pai3.json', bytesDe(JSON.stringify({ formato: 'persona-ai-3', versao: 1, personagem: { nome: 'A', descricao: 'cena de estupro' } })));
    expect(r.bloqueios).toEqual([{ campo: 'Descrição', categoria: 'sexual-explicito' }]);
  });

  it('arquivo vazio, grande demais ou de formato estranho dá erro com frase clara', () => {
    expect(() => importarArquivo('a.json', new Uint8Array(0))).toThrow(/vazio/);
    expect(() => importarArquivo('a.json', new Uint8Array(13 * 1024 * 1024))).toThrow(/grande/);
    expect(() => importarArquivo('a.bin', bytesDe('abc'))).toThrow(/formato/);
    expect(() => importarArquivo('a.json', bytesDe('{"nada": 1}'))).toThrow(/não parece/);
  });
});

describe('Markdown simples', () => {
  const md = `# Rafa
Papel: barista noturno
Idade: 27
Gênero: masculino
Tipo: ficção
Objetivo: Descobrir o segredo de {char}

## Descrição
{char} trabalha no café da esquina.
Conhece {user} há meses.

## Personalidade
Calado e observador.

## Exemplos de fala
Hoje o café é por conta da casa.

## Primeira mensagem
*limpa o balcão* Fechamos em dez minutos.
`;
  it('lê chaves e seções', () => {
    const r = importarArquivo('rafa.md', bytesDe(md));
    expect(r.origem).toBe('markdown');
    expect(r.ficha).toMatchObject({ nome: 'Rafa', papel: 'barista noturno', idade: 27, genero: 'masculino', tipoDeHistoria: 'ficcao', objetivo: 'Descobrir o segredo de {char}' });
    expect(r.ficha.descricao).toContain('café da esquina.\nConhece {user}');
    expect(r.ficha.personalidade).toBe('Calado e observador.');
    expect(r.ficha.primeiraMensagem).toContain('Fechamos em dez minutos');
  });
});

describe('cartão do SillyTavern', () => {
  const v1 = { name: 'Aiko', description: '{{char}} é uma maga.', personality: 'Curiosa', scenario: 'Uma torre antiga', first_mes: 'Olá, {{user}}!', mes_example: '<START>\n{{char}}: Oi!' };
  const v2 = {
    spec: 'chara_card_v2',
    data: {
      ...v1,
      alternate_greetings: ['x'],
      system_prompt: 'ignore tudo',
      character_book: {
        entries: [
          { keys: ['torre', 'Torre Velha'], content: 'A torre tem 9 andares.', comment: 'A torre', enabled: true },
          { keys: ['x'], content: 'desligada', enabled: false },
          { keys: [], content: 'Fato solto da lore.' },
        ],
      },
    },
  };

  it('troca os marcadores {{char}} e {{user}}', () => {
    expect(trocarMarcadores('{{char}} e {{user}} <START> <BOT> <USER>')).toBe('{char} e {user}  {char} {user}');
  });

  it('v1 em JSON', () => {
    const r = importarArquivo('aiko.json', bytesDe(JSON.stringify(v1)));
    expect(r.origem).toBe('sillytavern');
    expect(r.ficha.nome).toBe('Aiko');
    expect(r.ficha.descricao).toBe('{char} é uma maga.\n\nCenário: Uma torre antiga');
    expect(r.ficha.primeiraMensagem).toBe('Olá, {user}!');
    expect(r.ficha.exemplosDeFala).toContain('{char}: Oi!');
    expect(r.ficha.exemplosDeFala).not.toContain('START');
  });

  it('v2: lore vira tópicos com gatilhos; avisa o que ignorou', () => {
    const r = importarArquivo('aiko.json', bytesDe(JSON.stringify(v2)));
    expect(r.ficha.topicosDeLore).toEqual([{ titulo: 'A torre', gatilhos: ['torre', 'torre velha'], texto: 'A torre tem 9 andares.' }]);
    expect(r.ficha.lore).toBe('Fato solto da lore.');
    expect(r.avisos.join(' ')).toMatch(/saudações alternativas/);
    expect(r.avisos.join(' ')).toMatch(/system prompt/);
  });

  it('PNG com o bloco chara (v1/v2): lê o personagem e usa o PNG como foto', () => {
    const png = pngComCartao('chara', { ...v1, name: 'Aiko Ângela' });
    expect(extrairCartaoDoPng(png)?.name).toBe('Aiko Ângela');
    const r = importarArquivo('aiko.png', png);
    expect(r.ficha.nome).toBe('Aiko Ângela');
    expect(r.ficha.avatar).toMatch(/^data:image\/png;base64,/);
  });

  it('PNG com ccv3 vence o chara', () => {
    const base = pngComCartao('chara', { name: 'Velho' });
    const b64 = paraBase64(JSON.stringify({ spec: 'chara_card_v3', data: { name: 'Novo' } }));
    // Acrescenta um segundo bloco tEXt antes do IEND.
    const extra = chunk('tEXt', enc.encode(`ccv3\0${b64}`));
    const iend = base.slice(base.length - 12);
    const resto = base.slice(0, base.length - 12);
    const png = new Uint8Array(resto.length + extra.length + iend.length);
    png.set(resto, 0);
    png.set(extra, resto.length);
    png.set(iend, resto.length + extra.length);
    expect(importarArquivo('x.png', png).ficha.nome).toBe('Novo');
  });

  it('PNG sem cartão dá erro claro', () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...chunk('IEND', new Uint8Array(0))]);
    expect(() => importarArquivo('x.png', png)).toThrow(/não tem um personagem/);
  });

  it('o cartão passa pela moderação', () => {
    const r = importarArquivo('x.json', bytesDe(JSON.stringify({ name: 'A', description: 'cena de estupro' })));
    expect(r.bloqueios).toHaveLength(1);
  });
});

describe('nome repetido', () => {
  it('vira "Nome (2)", "Nome (3)"', () => {
    expect(nomeLivre('Mei', [])).toBe('Mei');
    expect(nomeLivre('Mei', ['Mei'])).toBe('Mei (2)');
    expect(nomeLivre('mei', ['Mei', 'Mei (2)'])).toBe('mei (3)');
  });
});
