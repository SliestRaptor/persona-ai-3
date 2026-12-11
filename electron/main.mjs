import { app, BrowserWindow, Menu, ipcMain, dialog, safeStorage, screen, session, shell } from 'electron';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUpdater } from './updater.mjs';
import { createStaticServer } from './static-server.mjs';
import { createFranco } from './franco.mjs';
import { createSd } from './sd.mjs';
import { posicaoDaJanela } from './window-position.mjs';

/**
 * P.AI 3 as a desktop app (Electron).
 *
 * - Serves the built app (`dist/`) from a server that only this window can use
 *   (127.0.0.1, fixed port, a token per launch). The fixed port matters: IndexedDB,
 *   localStorage and the local AI models live per origin, so a new port is an empty app.
 * - Looks for and installs updates from the GitHub releases (private repository,
 *   read-only token kept encrypted outside the project).
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const PORT = Number(process.env.PAI3_PORTA) || 8093;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const INSTALL_BASE = process.env.PAI3_INSTALADO || '';
const ICON = path.join(ROOT, 'icone', 'icone.ico');

app.setName('P.AI 3');
app.setAppUserModelId('com.persona-ai-3.app');
// One data folder for both ways of opening (installed shortcut and `npm run app`): same origin, same data.
app.setPath('userData', process.env.PAI3_DADOS || path.join(app.getPath('appData'), 'P.AI 3'));

// Tests only: a test window is usually covered by other windows, and Windows then tells Chromium to stop
// drawing it, so screenshots came out stale. The real app keeps the normal behavior.
if (process.env.PAI3_TESTE) app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const notFirst = !app.requestSingleInstanceLock();
if (notFirst) app.quit();

// ----------------------------------------------------------------- GitHub token

const tokenFile = () => path.join(app.getPath('userData'), 'github-token.bin');
let tokenInMemory = null;

function readTokenFromDisk() {
  try {
    if (!safeStorage.isEncryptionAvailable()) return null;
    return safeStorage.decryptString(fs.readFileSync(tokenFile()));
  } catch {
    return null;
  }
}

function getToken() {
  if (tokenInMemory === null) tokenInMemory = readTokenFromDisk() || '';
  return tokenInMemory || null;
}

const updater = createUpdater({
  root: ROOT,
  base: INSTALL_BASE || null,
  electronVersion: process.versions.electron,
  getToken,
});

// ----------------------------------------------------------------- app state

let server = null;
let win = null;
let errorBeforeConfirm = false;
let announcedOpen = false;
let openConfirmed = false; // once confirmed, a later error never rolls the version back
const WINDOW_TOKEN = crypto.randomBytes(24).toString('hex');
const fromWindow = (e) => String(e.senderFrame?.url || '').startsWith(ORIGIN + '/');

/**
 * Tells the launcher the app really opened. A freshly installed version that never
 * says so, or that breaks before, is rolled back by it (see `instalador/inicio`).
 */
function announceOpen() {
  if (announcedOpen) return;
  announcedOpen = true;
  setTimeout(() => {
    if (errorBeforeConfirm) return;
    openConfirmed = true;
    process.emit('pai3:abriu');
  }, 5000);
}

process.on('uncaughtException', (e) => {
  // The launcher only listens for "failed" until the opening is confirmed: an error after that is just an error.
  if (!openConfirmed && process.listenerCount('pai3:falhou') > 0) {
    errorBeforeConfirm = true;
    process.emit('pai3:falhou', String(e?.message ?? e));
    return;
  }
  dialog.showErrorBox('O P.AI 3 quebrou', String(e?.stack ?? e));
});

// ----------------------------------------------------------------- window

const windowFile = () => path.join(app.getPath('userData'), 'janela.json');

function readBounds() {
  try { return JSON.parse(fs.readFileSync(windowFile(), 'utf8')); } catch { return {}; }
}

function saveBounds() {
  if (!win || win.isDestroyed()) return;
  try {
    const b = win.isMaximized() ? (win.getNormalBounds?.() ?? win.getBounds()) : win.getBounds();
    fs.writeFileSync(windowFile(), JSON.stringify({ ...b, maximizada: win.isMaximized() }));
  } catch { /* no data folder: carries on without remembering */ }
}

function createWindow() {
  const saved = readBounds();
  // The old position only counts if it still lands on a screen (the portrait monitor or the TV may be gone).
  const place = posicaoDaJanela(saved, screen.getAllDisplays().map((d) => d.workArea), { width: 1500, height: 920 });
  win = new BrowserWindow({
    ...place,
    minWidth: 380,
    minHeight: 560,
    backgroundColor: '#120D11',
    autoHideMenuBar: true,
    show: false,
    title: 'P.AI 3',
    icon: ICON,
    webPreferences: {
      preload: path.join(HERE, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: process.env.PAI3_DEVTOOLS === '1',
      backgroundThrottling: !process.env.PAI3_TESTE,
    },
  });
  if (saved.maximizada) win.maximize();
  const wc = win.webContents;

  // Only the app's own address stays in the window; links to elsewhere open in the default browser (http/https only).
  const outside = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };
  wc.setWindowOpenHandler(({ url }) => { try { if (new URL(url).origin !== ORIGIN) outside(url); } catch { /* bad url */ } return { action: 'deny' }; });
  wc.on('will-navigate', (e, url) => {
    try { if (new URL(url).origin === ORIGIN) return; } catch { /* bad url */ }
    e.preventDefault();
    outside(url);
  });

  wc.session.setPermissionRequestHandler((_w, permission, done, detail) => {
    let ok = false;
    try {
      const own = new URL(detail.requestingUrl).origin === ORIGIN;
      // 7.3.0: the microphone for calls with the characters; audio only, never the camera.
      const microphoneOnly = permission === 'media' && Array.isArray(detail.mediaTypes) && detail.mediaTypes.length > 0 && detail.mediaTypes.every((t) => t === 'audio');
      ok = own && (['clipboard-sanitized-write', 'fullscreen'].includes(permission) || microphoneOnly);
    } catch { /* ignore */ }
    done(ok);
  });

  wc.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    const c = input.control || input.meta;
    const k = input.key;
    if (k === 'F5' || (c && k.toLowerCase() === 'r')) { wc.reload(); e.preventDefault(); }
    else if (k === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (c && (k === '+' || k === '=')) { wc.setZoomLevel(wc.getZoomLevel() + 0.5); e.preventDefault(); }
    else if (c && (k === '-' || k === '_')) { wc.setZoomLevel(wc.getZoomLevel() - 0.5); e.preventDefault(); }
    else if (c && k === '0') { wc.setZoomLevel(0); e.preventDefault(); }
  });

  win.once('ready-to-show', () => { win.show(); announceOpen(); });
  win.on('close', saveBounds);
  win.on('closed', () => { win = null; app.quit(); });

  // Tests only (PAI3_TESTE): records what the window did, runs a script in it and takes a screenshot.
  const consoleErrors = [];
  wc.on('console-message', (e) => { if (e.level === 'error') consoleErrors.push(e.message); });
  wc.on('did-finish-load', () => {
    if (!wc.getURL().startsWith(ORIGIN) || !process.env.PAI3_TESTE) return;
    setTimeout(async () => {
      const mark = { aberto: true, url: wc.getURL(), titulo: win?.getTitle() };
      try {
        if (process.env.PAI3_TESTE_SCRIPT) mark.resultado = await wc.executeJavaScript(fs.readFileSync(process.env.PAI3_TESTE_SCRIPT, 'utf8'));
        if (process.env.PAI3_TESTE_PRINT) fs.writeFileSync(process.env.PAI3_TESTE_PRINT, (await wc.capturePage()).toPNG());
      } catch (e) { mark.erroDoRoteiro = String(e?.message ?? e); }
      mark.errosDoConsole = consoleErrors;
      fs.writeFileSync(process.env.PAI3_TESTE, JSON.stringify(mark));
      if (process.env.PAI3_FECHAR === '1') setTimeout(() => app.quit(), 300);
    }, Number(process.env.PAI3_TESTE_ESPERA) || 0);
  });
  wc.loadURL(`${ORIGIN}/`);
}

// ----------------------------------------------------------------- IPC (update button)

const refused = { ok: false, erro: 'recusado' };

ipcMain.handle('atualizacao:estado', async (e) => (fromWindow(e) ? updater.state() : null));
ipcMain.handle('atualizacao:checar', async (e) => {
  if (!fromWindow(e)) return refused;
  try { return { ok: true, ...(await updater.check()) }; } catch (x) { return { ok: false, erro: String(x?.message ?? x), precisaToken: Boolean(x?.needsToken) }; }
});
ipcMain.handle('atualizacao:baixar', async (e) => {
  if (!fromWindow(e)) return refused;
  try { return { ok: true, ...(await updater.download()) }; } catch (x) { return { ok: false, erro: String(x?.message ?? x), precisaToken: Boolean(x?.needsToken) }; }
});
// Reopens the app: the launcher swaps the version on the next start.
ipcMain.handle('atualizacao:reabrir', async (e) => {
  if (!fromWindow(e)) return;
  app.relaunch();
  app.exit(0);
});
ipcMain.handle('atualizacao:salvarToken', async (e, text) => {
  if (!fromWindow(e)) return refused;
  const token = String(text ?? '').trim();
  if (!/^[A-Za-z0-9_\-]{20,255}$/.test(token)) return { ok: false, erro: 'Isso não parece um token do GitHub (letras, números e _ ou -).' };
  if (!safeStorage.isEncryptionAvailable()) return { ok: false, erro: 'O Windows não liberou a cifragem neste usuário: o token não foi salvo.' };
  const probe = await updater.checkToken(token).catch((x) => ({ ok: false, erro: String(x?.message ?? x) }));
  if (!probe.ok) return probe;
  fs.mkdirSync(path.dirname(tokenFile()), { recursive: true });
  fs.writeFileSync(tokenFile(), safeStorage.encryptString(token));
  tokenInMemory = token;
  return { ok: true };
});
ipcMain.handle('atualizacao:apagarToken', async (e) => {
  if (!fromWindow(e)) return { ok: false };
  try { fs.rmSync(tokenFile(), { force: true }); } catch { /* was not there */ }
  tokenInMemory = '';
  return { ok: true };
});

// ----------------------------------------------------------------- IPC (the franco, 7.7.0)

const franco = createFranco({
  dataDir: app.getPath('userData'),
  origin: ORIGIN,
  send: (p) => { if (win && !win.isDestroyed()) win.webContents.send('franco:progresso', p); },
});
const tierOf = (t) => (t === 'pc' || t === 'celular' ? t : null);
const francoCall = (fn) => async (e, ...args) => {
  if (!fromWindow(e)) return refused;
  try { return { ok: true, ...(await fn(...args)) }; } catch (x) { return { ok: false, erro: String(x?.message ?? x) }; }
};

ipcMain.handle('franco:estado', francoCall(() => franco.state()));
ipcMain.handle('franco:baixar', francoCall((tier, base) => franco.download(tierOf(tier), String(base ?? ''))));
ipcMain.handle('franco:cancelar', francoCall(() => { franco.cancel(); return {}; }));
ipcMain.handle('franco:iniciar', francoCall((tier) => franco.start(tierOf(tier))));
ipcMain.handle('franco:apagar', francoCall((tier) => franco.remove(tierOf(tier))));
ipcMain.handle('franco:apagarTudo', francoCall(() => { franco.removeAll(); return {}; }));
// 7.9.2: a folder on the PC with the GGUF files, picked by the person in a system dialog.
ipcMain.handle('franco:escolherPasta', francoCall(async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Pasta com os arquivos do franco', properties: ['openDirectory'] });
  if (r.canceled || !r.filePaths[0]) return franco.state();
  return franco.setFolder(r.filePaths[0]);
}));
ipcMain.handle('franco:tirarPasta', francoCall(() => franco.setFolder('')));

// ----------------------------------------------------------------- IPC (Stable Diffusion, 7.9.0)

const sd = createSd();
const sdCall = (fn) => async (e, ...args) => {
  if (!fromWindow(e)) return refused;
  try { return { ok: true, ...(await fn(...args)) }; } catch (x) { return { ok: false, erro: String(x?.message ?? x), tipo: x?.kind ?? 'erro' }; }
};
ipcMain.handle('sd:checar', sdCall((base) => sd.check(base)));
ipcMain.handle('sd:gerar', sdCall((pedido) => sd.generate({ base: pedido?.base, positive: pedido?.positivo, negative: pedido?.negativo })));

// ----------------------------------------------------------------- lifecycle

app.on('second-instance', () => {
  if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); }
});

app.on('before-quit', () => { franco.stop(); if (server) server.close(); });
process.on('exit', () => franco.stop());
app.on('window-all-closed', () => app.quit());

if (!notFirst) {
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    franco.cleanLeftovers();
    // Tests only: an unhandled error after the confirmed opening must not roll the version back.
    if (process.env.PAI3_TESTE && process.env.PAI3_TESTE_ERRO_TARDE) {
      setTimeout(() => { throw new Error('erro tardio de teste'); }, Number(process.env.PAI3_TESTE_ERRO_TARDE) || 0);
    }
    if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
      const why = 'Falta o app montado (dist/index.html). Na pasta do projeto, rode npm run build.';
      errorBeforeConfirm = true;
      if (process.listenerCount('pai3:falhou') > 0) { process.emit('pai3:falhou', why); return; }
      if (process.env.PAI3_TESTE) { fs.writeFileSync(process.env.PAI3_TESTE, JSON.stringify({ erro: why })); app.exit(1); return; }
      dialog.showErrorBox('O P.AI 3 não abriu', why);
      app.exit(1);
      return;
    }
    try {
      server = createStaticServer({ root: path.join(ROOT, 'dist'), port: PORT, token: WINDOW_TOKEN });
      await server.listen();
    } catch (e) {
      errorBeforeConfirm = true;
      const why = e?.code === 'EADDRINUSE'
        ? `A porta ${PORT} está ocupada por outro programa. O P.AI 3 precisa dela (é nela que moram os seus dados): feche o que a usa e abra de novo.`
        : String(e?.message ?? e);
      if (process.listenerCount('pai3:falhou') > 0) { process.emit('pai3:falhou', why); return; }
      if (process.env.PAI3_TESTE) { fs.writeFileSync(process.env.PAI3_TESTE, JSON.stringify({ erro: why })); app.exit(1); return; }
      dialog.showErrorBox('O P.AI 3 não abriu', why);
      app.exit(1);
      return;
    }

    // The app's window sends the token on its requests (workers included); nobody else gets into the server.
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${ORIGIN}/*`] }, (d, done) => {
      d.requestHeaders['X-Pai3-Token'] = WINDOW_TOKEN;
      done({ requestHeaders: d.requestHeaders });
    });

    createWindow();
  });
}
