// Banco do aparelho (IndexedDB). Tudo fica aqui, nada sai sem o usuário mandar.
// As chaves de API NÃO ficam neste banco: ficam no localStorage (ver
// estado/config.svelte.ts) e nunca entram em backup.

import Dexie, { type EntityTable } from 'dexie';
import { completarPersonagem, type Chapter, type Conversa, type Memoria, type Mensagem, type Personagem } from './tipos';

export interface Ajuste {
  chave: string;
  valor: unknown;
}

class BancoPai extends Dexie {
  personagens!: EntityTable<Personagem, 'id'>;
  conversas!: EntityTable<Conversa, 'id'>;
  mensagens!: EntityTable<Mensagem, 'id'>;
  memorias!: EntityTable<Memoria, 'id'>;
  ajustes!: EntityTable<Ajuste, 'chave'>;
  chapters!: EntityTable<Chapter, 'id'>;

  constructor() {
    super('persona-ai-3');
    this.version(1).stores({
      personagens: '++id, origem, criadoEm',
      conversas: '++id, personagemId, atualizadaEm',
      mensagens: '++id, conversaId, criadoEm',
      memorias: '++id, personagemId, criadaEm',
      ajustes: '&chave',
    });
    // v2 (0.3.0): personagem ganha os campos novos; os índices são os mesmos.
    // Quem já tinha a Mei (ou qualquer outro personagem) não perde nada.
    this.version(2)
      .stores({
        personagens: '++id, origem, criadoEm',
        conversas: '++id, personagemId, atualizadaEm',
        mensagens: '++id, conversaId, criadoEm',
        memorias: '++id, personagemId, criadaEm',
        ajustes: '&chave',
      })
      .upgrade((tx) =>
        tx
          .table('personagens')
          .toCollection()
          .modify((p: Personagem) => {
            Object.assign(p, completarPersonagem(p));
          }),
      );
    // v3 (3.0.0): the long memory of each conversation (chapters and parts). Nothing else changes;
    // conversations that already exist get their chapters built in the background.
    this.version(3).stores({
      personagens: '++id, origem, criadoEm',
      conversas: '++id, personagemId, atualizadaEm',
      // [conversaId+id]: reading only the newest messages of a story with thousands.
      // [conversaId+papel]: counting the person's lines (Top 10) without reading every message.
      mensagens: '++id, conversaId, criadoEm, [conversaId+id], [conversaId+papel]',
      memorias: '++id, personagemId, criadaEm',
      ajustes: '&chave',
      chapters: '++id, conversaId',
    });
  }
}

export const db = new BancoPai();
