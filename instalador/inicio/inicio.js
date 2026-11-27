import { app, dialog } from 'electron';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { aplicarPendente, confirmar, lerEstado, reverter } from './swap.js';

/**
 * The launcher of the installed copy of P.AI 3.
 *
 * The shortcut opens Electron on this folder, not on the app: from here the
 * version the update button downloaded is put in place, the app is loaded from
 * `app/`, and if the new version does not open, the old one comes back. This file
 * is never replaced by the updater (see `swap.js`).
 *
 * The app says it opened by emitting `pai3:abriu` on the process, and that it broke
 * with `pai3:falhou`. A new version that says nothing within `WAIT_MS` counts as broken.
 */

const WAIT_MS = 45000;
const BASE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

let swapped = null;
try {
  swapped = aplicarPendente(BASE);
} catch (e) {
  // The swap failed, but the previous version stayed in place: open with it.
  console.error('não deu para trocar de versão:', e);
}

const state = lerEstado(BASE);
process.env.PAI3_INSTALADO = BASE;
// The reopened app inherits this process's environment: without deleting it, the
// "just updated" notice would survive every following start.
if (swapped) process.env.PAI3_ACABOU_DE_ATUALIZAR = swapped;
else delete process.env.PAI3_ACABOU_DE_ATUALIZAR;

function giveUp(reason) {
  if (reverter(BASE, reason)) {
    app.relaunch();
    app.exit(0);
  } else {
    app.exit(1);
  }
}

if (state.emTeste) {
  const timer = setTimeout(() => giveUp('não abriu a tempo'), WAIT_MS);
  process.once('pai3:abriu', () => {
    clearTimeout(timer);
    confirmar(BASE);
  });
  process.once('pai3:falhou', (reason) => {
    clearTimeout(timer);
    giveUp(reason);
  });
}

try {
  await import(pathToFileURL(path.join(BASE, 'app', 'electron', 'main.mjs')).href);
} catch (e) {
  if (state.emTeste) {
    giveUp(`não carregou: ${e?.message ?? e}`);
  } else {
    await app.whenReady();
    dialog.showErrorBox('O P.AI 3 não abriu', String(e?.stack ?? e));
    app.exit(1);
  }
}
