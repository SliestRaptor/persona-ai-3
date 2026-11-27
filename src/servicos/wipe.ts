// "Apagar todos os dados" (6.0.0): everything the app keeps on this device goes away, in one go.
// Conversations, characters, memory, persona, wallet, settings and keys, the downloaded local
// models and the app's offline copy. It cannot be undone; the screen asks before calling this.

import { db } from '../dados/db';
import { deleteAllModels } from '../ai/local/engine';
import { resetWallet } from '../economia/wallet.svelte';

/** Every localStorage key of the app starts like this (pai3_config, pai3_tema, pai3-menu...). */
const APP_KEYS = /^pai3[_-]/;

export async function wipeEverything(): Promise<void> {
  // The models first: they are the big part, and the engine has to let go of them.
  await deleteAllModels().catch(() => undefined);
  resetWallet();
  db.close();
  await db.delete().catch(() => undefined);
  // Anything else this site keeps in IndexedDB (the model library's own records, if any).
  try {
    for (const info of (await indexedDB.databases?.()) ?? []) if (info.name) indexedDB.deleteDatabase(info.name);
  } catch {
    // Older browsers without databases(): the app's own database is already gone.
  }
  try {
    for (const key of Object.keys(localStorage)) if (APP_KEYS.test(key)) localStorage.removeItem(key);
    sessionStorage.clear();
  } catch {
    // Storage blocked: nothing was kept there either.
  }
  try {
    for (const name of await caches.keys()) await caches.delete(name);
  } catch {
    // No Cache API here.
  }
}
