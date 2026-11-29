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
  | { tela: 'tutorial' };

const SIMPLES = ['config', 'novo', 'voce', 'bemvindo', 'loja', 'conquistas', 'termos', 'privacidade', 'tutorial'] as const;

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
      return `#/${r.tela}`;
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
