// Roteador mínimo por hash (#/, #/chat/3, #/memoria/3, #/config, #/novo, #/editar/3).
// Hash, e não caminho, porque o app é estático e funciona em qualquer hospedagem.

import { flushSync } from 'svelte';

export type Rota =
  | { tela: 'lista' }
  | { tela: 'chat'; personagemId: number }
  | { tela: 'memoria'; personagemId: number }
  | { tela: 'config' }
  | { tela: 'novo' }
  | { tela: 'editar'; personagemId: number }
  | { tela: 'voce' }
  | { tela: 'bemvindo' }
  // 4.0.0: shop, achievements and the legal pages (6.0.0: the account is gone, all on the device).
  | { tela: 'loja' }
  | { tela: 'conquistas' }
  | { tela: 'termos' }
  | { tela: 'privacidade' }
  | { tela: 'tutorial' }
  // 8.0.0: group chats.
  | { tela: 'grupo'; groupId: number }
  | { tela: 'novogrupo' }
  | { tela: 'editargrupo'; groupId: number }
  // 8.1.0: scenes (the library, one scene with its plays, the editor and the start screen).
  | { tela: 'cenas' }
  | { tela: 'cena'; sceneId: number }
  | { tela: 'novacena' }
  | { tela: 'editarcena'; sceneId: number }
  | { tela: 'jogarcena'; sceneId: number; after?: number };

const SIMPLES = ['config', 'novo', 'voce', 'bemvindo', 'loja', 'conquistas', 'termos', 'privacidade', 'tutorial', 'novogrupo', 'cenas', 'novacena'] as const;

export function lerRota(hash: string): Rota {
  // A query after the route (#/loja?pagamento=approved, from the payment page) is not part of it.
  const partes = hash.replace(/^#\/?/, '').replace(/\?.*$/, '').split('/').filter(Boolean);
  const [tela, id] = partes;
  const numero = id !== undefined && /^\d+$/.test(id) ? Number(id) : null;
  if (tela === 'chat' && numero !== null) return { tela: 'chat', personagemId: numero };
  if (tela === 'memoria' && numero !== null) return { tela: 'memoria', personagemId: numero };
  const simples = SIMPLES.find((s) => s === tela);
  if (simples) return { tela: simples };
  if (tela === 'editar' && numero !== null) return { tela: 'editar', personagemId: numero };
  if (tela === 'grupo' && numero !== null) return { tela: 'grupo', groupId: numero };
  if (tela === 'editargrupo' && numero !== null) return { tela: 'editargrupo', groupId: numero };
  if (tela === 'cena' && numero !== null) return { tela: 'cena', sceneId: numero };
  if (tela === 'editarcena' && numero !== null) return { tela: 'editarcena', sceneId: numero };
  if (tela === 'jogarcena' && numero !== null) {
    const after = partes[2] !== undefined && /^\d+$/.test(partes[2]) ? Number(partes[2]) : undefined;
    return after != null ? { tela: 'jogarcena', sceneId: numero, after } : { tela: 'jogarcena', sceneId: numero };
  }
  return { tela: 'lista' };
}

export function paraHash(r: Rota): string {
  switch (r.tela) {
    case 'chat':
      return `#/chat/${r.personagemId}`;
    case 'memoria':
      return `#/memoria/${r.personagemId}`;
    case 'config':
    case 'novo':
    case 'voce':
    case 'bemvindo':
    case 'loja':
    case 'conquistas':
    case 'termos':
    case 'privacidade':
    case 'tutorial':
    case 'novogrupo':
    case 'cenas':
    case 'novacena':
      return `#/${r.tela}`;
    case 'cena':
      return `#/cena/${r.sceneId}`;
    case 'editarcena':
      return `#/editarcena/${r.sceneId}`;
    case 'jogarcena':
      return r.after != null ? `#/jogarcena/${r.sceneId}/${r.after}` : `#/jogarcena/${r.sceneId}`;
    case 'grupo':
      return `#/grupo/${r.groupId}`;
    case 'editargrupo':
      return `#/editargrupo/${r.groupId}`;
    case 'editar':
      return `#/editar/${r.personagemId}`;
    default:
      return '#/';
  }
}

export const rota: { atual: Rota } = $state({ atual: lerRota(typeof location === 'undefined' ? '' : location.hash) });

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    type ViewTransition = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    const doc = document as Document & { startViewTransition?: (update: () => void) => ViewTransition };
    // Always reads the hash at the moment it applies, so a late call never brings back an older screen.
    const apply = () => {
      const next = lerRota(location.hash);
      if (paraHash(next) !== paraHash(rota.atual)) rota.atual = next;
    };
    // The screen change animates where the browser can (View Transitions); anywhere else it just swaps.
    if (typeof doc.startViewTransition !== 'function' || document.visibilityState !== 'visible') {
      apply();
      return;
    }
    try {
      const t = doc.startViewTransition(() => flushSync(apply));
      // A skipped transition (a second click mid-way) rejects these; the screen still changes.
      const ignore = () => {};
      t.ready.catch(ignore);
      t.finished.catch(ignore);
      t.updateCallbackDone.catch(ignore);
      // The browser only runs the update on its next frame. If no frame comes (a window that is
      // not painting), the screen must still change: after a moment it swaps without the animation.
      setTimeout(apply, 400);
    } catch {
      apply();
    }
  });
}

/** The query after the route, e.g. `pagamento` in #/loja?pagamento=approved. */
export function parametroDaRota(nome: string): string | null {
  if (typeof location === 'undefined') return null;
  const i = location.hash.indexOf('?');
  return i < 0 ? null : new URLSearchParams(location.hash.slice(i + 1)).get(nome);
}

export function ir(r: Rota): void {
  location.hash = paraHash(r);
}

export function voltar(): void {
  history.length > 1 ? history.back() : ir({ tela: 'lista' });
}
