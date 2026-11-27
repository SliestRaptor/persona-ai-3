// Random character names (1.9.0). Local lists: instant, free and works without an API key.
// The style follows the story genres unless the person picks one; the gender field picks the list.

import type { GenreId } from './genres';

export type NameStyle = 'modern' | 'fantasy' | 'future' | 'classic' | 'japanese';
export type NameGender = 'f' | 'm' | 'any';

export const NAME_STYLES: { id: NameStyle; name: string }[] = [
  { id: 'modern', name: 'Moderno' },
  { id: 'fantasy', name: 'Fantasia' },
  { id: 'future', name: 'Futurista' },
  { id: 'classic', name: 'De época' },
  { id: 'japanese', name: 'Japonês' },
];

interface NameList {
  f: string[];
  m: string[];
  last: string[];
}

const LISTS: Record<NameStyle, NameList> = {
  modern: {
    f: ['Lívia', 'Helena', 'Marina', 'Bianca', 'Clara', 'Valentina', 'Giovana', 'Luana', 'Bruna', 'Sofia', 'Isadora', 'Nina', 'Alice', 'Carolina', 'Manuela', 'Yasmin', 'Rafaela', 'Júlia', 'Lara', 'Maya', 'Chloe', 'Ivy', 'Hazel', 'Zoe', 'Naomi', 'Elena', 'Camila', 'Débora', 'Mel', 'Aurora'],
    m: ['Caio', 'Rafael', 'Gabriel', 'Davi', 'Enzo', 'Lucas', 'Theo', 'Bento', 'Heitor', 'Miguel', 'Arthur', 'Daniel', 'Igor', 'Vicente', 'Henrique', 'Murilo', 'Otávio', 'Leon', 'Noah', 'Ethan', 'Julian', 'Felix', 'Adrian', 'Mateo', 'Diego', 'Renan', 'Breno', 'Thiago', 'Samuel', 'Ícaro'],
    last: ['Azevedo', 'Carvalho', 'Moreira', 'Teixeira', 'Fontes', 'Bastos', 'Prado', 'Rocha', 'Vasconcelos', 'Mendes', 'Lacerda', 'Saraiva', 'Duarte', 'Falcão', 'Monteiro', 'Brandão', 'Reyes', 'Hart', 'Lindqvist', 'Calloway', 'Moreau', 'Novak', 'Castellano', 'Ward', 'Bianchi', 'Okafor', 'Sato', 'Becker', 'Hale', 'Quintana'],
  },
  fantasy: {
    f: ['Elowen', 'Tamsin', 'Nerys', 'Isolde', 'Lyra', 'Seraphine', 'Aveline', 'Maelis', 'Rowena', 'Sylva', 'Ysolde', 'Thessaly', 'Brisa', 'Carys', 'Liriel', 'Morwen', 'Elara', 'Fenna', 'Aelis', 'Kestra', 'Wren', 'Sorcha', 'Ondine', 'Vesna', 'Ilse', 'Maren', 'Eira', 'Calla', 'Nimue', 'Arwyn'],
    m: ['Soren', 'Caedmon', 'Aldric', 'Thorne', 'Emrys', 'Kael', 'Lucan', 'Rowan', 'Galen', 'Bram', 'Corvin', 'Darian', 'Faelan', 'Hadrian', 'Ivor', 'Jory', 'Lorcan', 'Merek', 'Osric', 'Perrin', 'Ronan', 'Tobias', 'Ulric', 'Varian', 'Wystan', 'Aeron', 'Cassian', 'Dorian', 'Evander', 'Torin'],
    last: ['Vael', 'Corvelle', 'Hallvard', 'Marsh', 'Ashgrove', 'Thornfield', 'Blackwood', 'Ravenscar', 'Duskmere', 'Silverbrook', 'Wyndham', 'Greymantle', 'Larkspur', 'Moonvale', 'Stormholt', 'Brightwater', 'Emberly', 'Frostwick', 'Hollowell', 'Ironvale', 'Merrow', 'Nightingale', 'Oakhart', 'Quillon', 'Rookwood', 'Sablewing', 'Tallowmere', 'Underhill', 'Vantor', 'Wolfsbane'],
  },
  future: {
    f: ['Nova', 'Kira', 'Vex', 'Lumi', 'Astra', 'Ione', 'Juno', 'Zara', 'Echo', 'Nyx', 'Sable', 'Tessa', 'Rhea', 'Mira', 'Kestrel', 'Orla', 'Vega', 'Ziva', 'Lyx', 'Cass'],
    m: ['Kai', 'Ryn', 'Dax', 'Orion', 'Cade', 'Jax', 'Zeke', 'Rook', 'Talon', 'Ash', 'Nico', 'Lex', 'Vance', 'Riven', 'Silas', 'Kade', 'Axel', 'Cyrus', 'Idris', 'Tycho'],
    last: ['Oduya', 'Vantar', 'Kessler', 'Okoro', 'Reyes', 'Tanaka', 'Voss', 'Halcyon', 'Mercer', 'Drakos', 'Nakamura', 'Sterling', 'Quell', 'Arkwright', 'Zhou', 'Castellan', 'Ibarra', 'Kovac', 'Lin', 'Solari'],
  },
  classic: {
    f: ['Leonor', 'Beatriz', 'Isabel', 'Inês', 'Catarina', 'Margarida', 'Constança', 'Mariana', 'Eleanor', 'Charlotte', 'Amélia', 'Violeta', 'Rosalind', 'Josefina', 'Guilhermina', 'Henriqueta', 'Clementina', 'Adelaide', 'Cecília', 'Matilde'],
    m: ['Afonso', 'Henrique', 'Duarte', 'Sebastião', 'Álvaro', 'Gaspar', 'Rodrigo', 'Tomás', 'Edmund', 'William', 'Frederico', 'Bernardo', 'Augusto', 'Leopoldo', 'Joaquim', 'Damião', 'Lourenço', 'Fernão', 'Cristóvão', 'Silas'],
    last: ['de Albuquerque', 'de Bragança', 'de Castro', 'de Menezes', 'Pereira de Sá', 'de Lancaster', 'Whitcombe', 'Ashford', 'Montague', 'Holloway', 'Valcourt', 'de Vilhena', 'Sotomaior', 'Barlow', 'Pemberton', 'Carrington', 'de Mello', 'Galvão', 'Rothwell', 'Hargreave'],
  },
  japanese: {
    f: ['Hana', 'Yui', 'Aoi', 'Rin', 'Sakura', 'Mei', 'Akari', 'Hinata', 'Mio', 'Natsuki', 'Kaede', 'Sora', 'Yuki', 'Rei', 'Haruka', 'Asuka', 'Nanami', 'Chiyo', 'Misaki', 'Emi'],
    m: ['Haruto', 'Ren', 'Sota', 'Kaito', 'Riku', 'Yuto', 'Daichi', 'Akira', 'Takumi', 'Hayato', 'Shin', 'Kenji', 'Itsuki', 'Ryo', 'Satoshi', 'Kazuki', 'Yamato', 'Hiro', 'Jun', 'Touma'],
    last: ['Tanaka', 'Watanabe', 'Kobayashi', 'Yamamoto', 'Nakamura', 'Saito', 'Fujiwara', 'Kuroda', 'Shiraishi', 'Aizawa', 'Takahashi', 'Morimoto', 'Hoshino', 'Kanzaki', 'Tsukishima', 'Amano', 'Kurosawa', 'Minami', 'Sakuraba', 'Hayashi'],
  },
};

const STYLE_OF_GENRE: Partial<Record<GenreId, NameStyle>> = {
  fantasy: 'fantasy',
  isekai: 'fantasy',
  mythology: 'fantasy',
  scifi: 'future',
  cyberpunk: 'future',
  historical: 'classic',
  royalty: 'classic',
  western: 'classic',
  pirates: 'classic',
  steampunk: 'classic',
};

/** The style the genres suggest; modern when none of them says anything. */
export function styleForGenres(genres: GenreId[]): NameStyle {
  return genres.map((g) => STYLE_OF_GENRE[g]).find((s): s is NameStyle => !!s) ?? 'modern';
}

const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Reads the free-text gender field ("feminino", "mulher", "ele"...). Anything else: either list. */
export function genderOf(field: string): NameGender {
  const t = plain(field);
  if (/\b(mulher|feminin[oa]|fem|garota|menina|moca|ela|female|woman|girl|f)\b/.test(t)) return 'f';
  if (/\b(homem|masculin[oa]|masc|garoto|menino|rapaz|ele|male|man|boy|m)\b/.test(t)) return 'm';
  return 'any';
}

/** A first name and a surname, never the same as `current`. */
export function randomName(style: NameStyle, gender: NameGender, current = '', rng: () => number = Math.random): string {
  const list = LISTS[style];
  const pick = <T,>(a: T[]): T => a[Math.floor(rng() * a.length) % a.length]!;
  for (let tries = 0; tries < 8; tries++) {
    const firsts = gender === 'f' ? list.f : gender === 'm' ? list.m : rng() < 0.5 ? list.f : list.m;
    const name = `${pick(firsts)} ${pick(list.last)}`;
    if (plain(name) !== plain(current.trim())) return name;
  }
  return `${pick(list.f)} ${pick(list.last)}`;
}
