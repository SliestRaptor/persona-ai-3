// Tests for the desktop app (Electron, 6.2.0): the window's server, the updater, the version swap
// with rollback, and the real window. Nothing real is touched: Electron's data goes to temp folders,
// GitHub is a fake local server, and the window tests open Electron for a few seconds.
import { test, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createStaticServer, publicFile } from '../electron/static-server.mjs';
import { createUpdater, isNewer, versionTuple, packageFileName, REQUIRED } from '../electron/updater.mjs';
import { criarZip, lerZip } from '../electron/zip.mjs';
import { aplicarPendente, reverter, confirmar, lerEstado } from '../instalador/inicio/swap.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ELECTRON = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
const BUILT = fs.existsSync(path.join(ROOT, 'dist', 'index.html'));
const canRunWindow = fs.existsSync(ELECTRON) && BUILT;

const temps = [];
function temp(name) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `pai3-${name}-`));
  temps.push(d);
  return d;
}
afterAll(() => {
  for (const d of temps) {
    try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* Electron may still hold a file for a moment */ }
  }
});

async function waitFor(cond, ms = 20000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

function get(port, urlPath, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const q = http.request({ host: '127.0.0.1', port, path: urlPath, headers, method }, (r) => {
      let body = '';
      r.on('data', (c) => { body += c; });
      r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, body }));
    });
    q.on('error', reject);
    q.end();
  });
}

// ------------------------------------------------------------------ the window's server

test("window server: only the token gets in, and only the built app comes out", async () => {
  const root = temp('dist');
  fs.writeFileSync(path.join(root, 'index.html'), '<title>P.AI 3</title>');
  fs.mkdirSync(path.join(root, 'assets'));
  fs.writeFileSync(path.join(root, 'assets', 'app.js'), 'export {}');
  fs.writeFileSync(path.join(root, '.env'), 'SECRET=1');
  fs.writeFileSync(path.join(path.dirname(root), `pai3-fora-${path.basename(root)}.txt`), 'outside');
  const port = 47840;
  const srv = createStaticServer({ root, port, token: 'segredo-do-teste' });
  await srv.listen();
  try {
    const ok = { 'X-Pai3-Token': 'segredo-do-teste' };
    expect((await get(port, '/')).status).toBe(403);
    expect((await get(port, '/', { 'X-Pai3-Token': 'errado' })).status).toBe(403);
    expect((await get(port, '/', { ...ok, Host: 'evil.example:47840' })).status).toBe(403);
    const home = await get(port, '/', ok);
    expect(home.status).toBe(200);
    expect(home.headers['content-type']).toMatch(/text\/html/);
    expect(home.headers['cache-control']).toBe('no-store');
    expect(home.body).toContain('P.AI 3');
    const js = await get(port, '/assets/app.js?v=1', ok);
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toMatch(/javascript/);
    for (const bad of ['/.env', '/../package.json', '/%2e%2e/package.json', `/..%2fpai3-fora-${path.basename(root)}.txt`, '/assets/../../x', '/nao-existe.js']) {
      expect((await get(port, bad, ok)).status, bad).toBe(404);
    }
    expect((await get(port, '/', ok, 'POST')).status).toBe(405);
  } finally {
    await srv.close();
    fs.rmSync(path.join(path.dirname(root), `pai3-fora-${path.basename(root)}.txt`), { force: true });
  }
});

test('publicFile: no way out of the folder, no hidden files', () => {
  const root = path.resolve('C:/x/dist');
  expect(publicFile(root, '/')).toBe(path.join(root, 'index.html'));
  expect(publicFile(root, '/assets/a.js?x=1#y')).toBe(path.join(root, 'assets', 'a.js'));
  for (const bad of ['/..', '/../x', '/a/../../x', '/%2e%2e/x', '/.git/config', '/a\\b', '/c:/x', '/%00', '/%E0%A4%A']) {
    expect(publicFile(root, bad), bad).toBeNull();
  }
});

// ------------------------------------------------------------------ updater

function fakePackage({ version, name = 'persona-ai-3', without = null }) {
  const files = [
    { nome: 'package.json', dados: Buffer.from(JSON.stringify({ name, version, versaoElectron: '44.5.0' })) },
    { nome: 'dist/index.html', dados: Buffer.from('<title>x</title>') },
    { nome: 'electron/main.mjs', dados: Buffer.from('//') },
    { nome: 'electron/preload.cjs', dados: Buffer.from('//') },
    { nome: 'instalador/inicio/inicio.js', dados: Buffer.from('//') },
  ].filter((a) => a.nome !== without);
  return criarZip(files);
}

let nextPort = 47850;
async function fakeGitHub({ version, zip, wrongHash = false, token = 'tok-de-teste', noAsset = false }) {
  const port = nextPort++;
  const seen = { auth: [], urls: [] };
  const hash = crypto.createHash('sha256').update(zip).digest('hex');
  const srv = http.createServer((req, res) => {
    seen.auth.push(req.headers.authorization || '');
    seen.urls.push(req.url);
    const json = (o, c = 200) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    // token null = a public repository, which answers without one
    if (token && req.headers.authorization !== `Bearer ${token}`) return json({ message: 'Not Found' }, 404);
    if (req.url === '/repos/SliestRaptor/persona-ai-3') return json({ id: 1 });
    if (req.url === '/repos/SliestRaptor/persona-ai-3/releases/latest') {
      return json({
        tag_name: `v${version}`, body: '### Novo\n- **Teste**', published_at: '2026-11-27T00:00:00Z',
        assets: noAsset ? [] : [{ name: packageFileName(version), url: `http://127.0.0.1:${port}/asset/zip`, digest: wrongHash ? `sha256:${'0'.repeat(64)}` : `sha256:${hash}` }],
      });
    }
    if (req.url === '/asset/zip' && req.headers.accept === 'application/octet-stream') { res.writeHead(200); return res.end(zip); }
    return json({ message: 'nope' }, 404);
  });
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  return { seen, close: () => new Promise((r) => srv.close(r)), port };
}

async function withUpdater({ current = '6.2.0', latest, token = 'tok-de-teste', appToken = token, installed = true, ...opts }) {
  const zip = fakePackage({ version: opts.versionInPackage || latest, name: opts.nameInPackage, without: opts.without });
  const gh = await fakeGitHub({ version: latest, zip, token, wrongHash: opts.wrongHash, noAsset: opts.noAsset });
  const root = temp('root');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'persona-ai-3', version: current }));
  const base = temp('base');
  const before = process.env.PAI3_API_ATUALIZACAO;
  process.env.PAI3_API_ATUALIZACAO = `http://127.0.0.1:${gh.port}`;
  const up = createUpdater({ root, base: installed ? base : null, electronVersion: '44.5.0', getToken: () => appToken });
  const close = async () => {
    await gh.close();
    if (before === undefined) delete process.env.PAI3_API_ATUALIZACAO;
    else process.env.PAI3_API_ATUALIZACAO = before;
  };
  return { up, base, gh, close };
}

test('updater: compares versions', () => {
  expect(isNewer('6.3.0', '6.2.0')).toBe(true);
  expect(isNewer('7.0.0', '6.9.9')).toBe(true);
  expect(isNewer('6.2.0', '6.2.0')).toBe(false);
  expect(isNewer('6.1.9', '6.2.0')).toBe(false);
  expect(versionTuple('v6.2')).toEqual([6, 2, 0]);
});

test('updater: finds the new version and downloads it into nova/, sending the token', async () => {
  const t = await withUpdater({ latest: '6.3.0' });
  try {
    const info = await t.up.check();
    expect(info).toMatchObject({ nova: true, ultima: '6.3.0', atual: '6.2.0', temPacote: true });
    expect(await t.up.download()).toEqual({ versao: '6.3.0' });
    expect(readJson(path.join(t.base, 'nova', 'PRONTA.json'))).toEqual({ versao: '6.3.0' });
    for (const f of REQUIRED) expect(fs.existsSync(path.join(t.base, 'nova', ...f.split('/'))), f).toBe(true);
    expect(fs.existsSync(path.join(t.base, 'nova-baixando'))).toBe(false);
    expect(t.gh.seen.auth.every((a) => a === 'Bearer tok-de-teste')).toBe(true);
  } finally { await t.close(); }
});

test('updater: without a token, or with a wrong one, explains instead of breaking', async () => {
  const t = await withUpdater({ latest: '6.3.0', appToken: null });
  try {
    await expect(t.up.check()).rejects.toThrow(/repositório das versões é privado/);
    await expect(t.up.check()).rejects.toMatchObject({ needsToken: true });
    expect((await t.up.state()).temToken).toBe(false);
  } finally { await t.close(); }
  const t2 = await withUpdater({ latest: '6.3.0', appToken: 'token-errado' });
  try {
    await expect(t2.up.check()).rejects.toThrow(/não enxerga ele/);
    await expect(t2.up.check()).rejects.toMatchObject({ needsToken: true });
  } finally { await t2.close(); }
});

test('updater: a public repository needs no token, to look or to download', async () => {
  const t = await withUpdater({ latest: '6.3.0', token: null, appToken: null });
  try {
    expect(await t.up.check()).toMatchObject({ nova: true, ultima: '6.3.0' });
    expect(await t.up.download()).toEqual({ versao: '6.3.0' });
    expect(t.gh.seen.auth.every((a) => a === '')).toBe(true);
  } finally { await t.close(); }
});

test('updater: refuses a tampered package, another app, another version or an incomplete one', async () => {
  const cases = [
    [{ wrongHash: true }, /não confere com o SHA-256/],
    [{ nameInPackage: 'persona-ai' }, /não é do P\.AI 3/],
    [{ versionInPackage: '9.9.9' }, /diz versão 9\.9\.9/],
    [{ without: 'dist/index.html' }, /incompleto \(falta dist\/index\.html\)/],
    [{ noAsset: true }, /não tem o pacote/],
  ];
  for (const [opts, expected] of cases) {
    const t = await withUpdater({ latest: '6.3.0', ...opts });
    try {
      await expect(t.up.download(), JSON.stringify(opts)).rejects.toThrow(expected);
      expect(fs.existsSync(path.join(t.base, 'nova')), JSON.stringify(opts)).toBe(false);
    } finally { await t.close(); }
  }
});

test('updater: from the project folder it says git pull, and on the latest version it downloads nothing', async () => {
  const t = await withUpdater({ latest: '6.3.0', installed: false });
  try { await expect(t.up.download()).rejects.toThrow(/git pull/); } finally { await t.close(); }
  const t2 = await withUpdater({ latest: '6.2.0' });
  try {
    await expect(t2.up.download()).rejects.toThrow(/já está na versão mais nova/);
    expect(t2.gh.seen.urls).not.toContain('/asset/zip');
  } finally { await t2.close(); }
});

test('updater: checks the token before saving it', async () => {
  const t = await withUpdater({ latest: '6.3.0' });
  try {
    expect(await t.up.checkToken('tok-de-teste')).toEqual({ ok: true });
    expect((await t.up.checkToken('outro')).ok).toBe(false);
  } finally { await t.close(); }
});

// ------------------------------------------------------------------ swap and rollback (launcher)

test('swap: a ready version goes in, the old one is kept, and rollback brings it back', () => {
  const base = temp('swap');
  const write = (dir, version) => {
    fs.mkdirSync(path.join(base, dir), { recursive: true });
    fs.writeFileSync(path.join(base, dir, 'package.json'), JSON.stringify({ version }));
  };
  write('app', '6.2.0');
  write('nova', '6.3.0');
  // a half download (no PRONTA.json) never becomes the version in use
  expect(aplicarPendente(base)).toBeNull();
  expect(fs.existsSync(path.join(base, 'nova'))).toBe(false);

  write('nova', '6.3.0');
  fs.writeFileSync(path.join(base, 'nova', 'PRONTA.json'), JSON.stringify({ versao: '6.3.0' }));
  expect(aplicarPendente(base)).toBe('6.3.0');
  expect(readJson(path.join(base, 'app', 'package.json')).version).toBe('6.3.0');
  expect(readJson(path.join(base, 'anterior', 'package.json')).version).toBe('6.2.0');
  expect(lerEstado(base).emTeste).toBe(true);

  expect(reverter(base, 'não abriu')).toBe(true);
  expect(readJson(path.join(base, 'app', 'package.json')).version).toBe('6.2.0');
  expect(readJson(path.join(base, 'recusada', 'package.json')).version).toBe('6.3.0');
  expect(lerEstado(base)).toMatchObject({ versao: '6.2.0', emTeste: false, revertida: { de: '6.3.0', motivo: 'não abriu' } });
  confirmar(base);
});

// ------------------------------------------------------------------ the real window

function openApp({ args, cwd, port, data = temp('data'), extra = {} }) {
  const mark = path.join(data, 'mark.json');
  const child = spawn(ELECTRON, args, {
    cwd,
    env: { ...process.env, PAI3_PORTA: String(port), PAI3_DADOS: path.join(data, 'usr'), PAI3_TESTE: mark, ...extra },
    stdio: 'ignore',
  });
  const kill = () => { try { spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }); } catch { /* already gone */ } };
  return { child, mark, kill, data };
}

test.skipIf(!canRunWindow)('app: opens the build behind the token, with WebGPU, IndexedDB, Cache API and no service worker', async () => {
  const data = temp('janela');
  const script = path.join(data, 'script.js');
  fs.writeFileSync(script, `(async () => {
    const idb = await new Promise((ok) => { const r = indexedDB.open('pai3-teste-janela'); r.onsuccess = () => { r.result.close(); ok(true); }; r.onerror = () => ok(false); });
    const cache = await caches.open('pai3-teste').then(() => true, () => false);
    const regs = navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0;
    const adapter = navigator.gpu ? await navigator.gpu.requestAdapter().catch(() => null) : null;
    return { title: document.title, bridge: !!(window.paiApp && window.paiApp.nativo), secure: isSecureContext, idb, cache, regs, gpu: !!adapter,
      hasApp: !!document.querySelector('#app')?.children.length, state: await window.paiApp.atualizacao.estado() };
  })()`);
  const a = openApp({ args: ['.'], cwd: ROOT, port: 47870, data, extra: { PAI3_TESTE_SCRIPT: script, PAI3_TESTE_ESPERA: '1500', PAI3_FECHAR: '1' } });
  try {
    expect(await waitFor(() => readJson(a.mark)?.aberto, 30000), 'the window did not open').toBe(true);
    const m = readJson(a.mark);
    expect(m.erroDoRoteiro).toBeUndefined();
    expect(m.url.startsWith('http://127.0.0.1:47870/')).toBe(true);
    expect(m.resultado).toMatchObject({ bridge: true, secure: true, idb: true, cache: true, regs: 0, gpu: true, hasApp: true });
    expect(m.resultado.state).toMatchObject({ instalado: false, temToken: false, repositorio: 'SliestRaptor/persona-ai-3' });
    expect(m.errosDoConsole).toEqual([]);
  } finally { a.kill(); }
}, 45000);

test.skipIf(!canRunWindow)('app: the update button looks without a token and asks for one only when GitHub hides the releases', async () => {
  const current = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  const data = temp('botao');
  const script = path.join(data, 'script.js');
  fs.writeFileSync(script, `(async () => {
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let i = 0; i < 40; i++) { const y = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Tenho 18')); if (y) { y.click(); break; } await sleep(100); }
    await sleep(300);
    location.hash = '#/config';
    for (let i = 0; i < 40 && !document.querySelector('h2') ; i++) await sleep(100);
    await sleep(800);
    const section = () => [...document.querySelectorAll('h2')].find((h) => h.textContent.includes('Atualização do app')).closest('section');
    const before = { button: !![...section().querySelectorAll('button')].find((b) => b.textContent.includes('Procurar atualização')), tokenField: !!section().querySelector('input[type=password]') };
    [...section().querySelectorAll('button')].find((b) => b.textContent.includes('Procurar atualização')).click();
    await sleep(1500);
    return { before, after: section().innerText, tokenField: !!section().querySelector('input[type=password]') };
  })()`);
  const run = async (port, gh) => {
    const a = openApp({ args: ['.'], cwd: ROOT, port, data: temp(`botao-${port}`), extra: { PAI3_API_ATUALIZACAO: `http://127.0.0.1:${gh.port}`, PAI3_TESTE_SCRIPT: script, PAI3_TESTE_ESPERA: '800', PAI3_FECHAR: '1' } });
    try {
      expect(await waitFor(() => readJson(a.mark)?.resultado || readJson(a.mark)?.erroDoRoteiro, 30000)).toBeTruthy();
      return readJson(a.mark);
    } finally { a.kill(); }
  };
  // public repository: no token asked before or after, and it finds the version
  const publicGh = await fakeGitHub({ version: current, zip: fakePackage({ version: current }), token: null });
  try {
    const m = await run(47874, publicGh);
    expect(m.erroDoRoteiro).toBeUndefined();
    expect(m.resultado.before).toEqual({ button: true, tokenField: false });
    expect(m.resultado.after).toContain(`Você já está na versão mais nova (${current})`);
    expect(m.resultado.tokenField).toBe(false);
  } finally { await publicGh.close(); }
  // private repository: the same click explains and shows the token field
  const privateGh = await fakeGitHub({ version: current, zip: fakePackage({ version: current }), token: 'tok-de-teste' });
  try {
    const m = await run(47875, privateGh);
    expect(m.resultado.after).toContain('repositório das versões é privado');
    expect(m.resultado.tokenField).toBe(true);
  } finally { await privateGh.close(); }
}, 90000);

test.skipIf(!canRunWindow)('app: a busy port does not open the app empty on another port', async () => {
  const squatter = http.createServer((_q, s) => s.end('x'));
  await new Promise((r) => squatter.listen(47871, '127.0.0.1', r));
  const a = openApp({ args: ['.'], cwd: ROOT, port: 47871 });
  try {
    expect(await waitFor(() => readJson(a.mark)?.erro, 30000)).toBe(true);
    expect(readJson(a.mark).erro).toMatch(/porta 47871 está ocupada/);
  } finally { a.kill(); await new Promise((r) => squatter.close(r)); }
}, 45000);

/** An installed copy in a temp folder, made from the real package, like instalar.ps1 does. */
function fakeInstall() {
  const zip = fs.readFileSync(path.join(ROOT, 'release', `persona-ai-3-${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version}.zip`));
  const base = temp('instalado');
  const unpack = (dir, edit = (n, d) => d) => {
    for (const { nome, dados } of lerZip(zip)) {
      const target = path.join(base, dir, ...nome.split('/'));
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, edit(nome, dados));
    }
  };
  unpack('app');
  fs.cpSync(path.join(base, 'app', 'instalador', 'inicio'), path.join(base, 'inicio'), { recursive: true });
  const version = readJson(path.join(base, 'app', 'package.json')).version;
  fs.writeFileSync(path.join(base, 'estado.json'), JSON.stringify({ versao: version, emTeste: false }));
  return { base, version, unpack };
}

const hasPackage = () => {
  try { return fs.existsSync(path.join(ROOT, 'release', `persona-ai-3-${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version}.zip`)); } catch { return false; }
};

test.skipIf(!canRunWindow || !hasPackage())('installed: a new version goes in on the next start, and a broken one rolls back', async () => {
  const { base, version, unpack } = fakeInstall();
  const next = `${versionTuple(version)[0]}.${versionTuple(version)[1]}.${versionTuple(version)[2] + 1}`;
  const bump = (nome, dados) => (nome === 'package.json' ? Buffer.from(JSON.stringify({ ...JSON.parse(dados.toString('utf8')), version: next })) : dados);

  // 1) a good new version: the launcher swaps it in, the app opens and the version is confirmed
  unpack('nova', bump);
  fs.writeFileSync(path.join(base, 'nova', 'PRONTA.json'), JSON.stringify({ versao: next }));
  const a = openApp({ args: [path.join(base, 'inicio')], cwd: base, port: 47872, extra: { PAI3_FECHAR: '0' } });
  try {
    expect(await waitFor(() => readJson(a.mark)?.aberto, 30000), 'the new version did not open').toBe(true);
    expect(await waitFor(() => readJson(path.join(base, 'estado.json'))?.emTeste === false, 15000), 'the new version was not confirmed').toBe(true);
    expect(readJson(path.join(base, 'app', 'package.json')).version).toBe(next);
    expect(readJson(path.join(base, 'anterior', 'package.json')).version).toBe(version);
  } finally { a.kill(); }

  // 2) a broken version: it does not load, the launcher puts the previous one back and reopens it
  const broken = `${versionTuple(next)[0]}.${versionTuple(next)[1]}.${versionTuple(next)[2] + 1}`;
  unpack('nova', (nome, dados) => {
    if (nome === 'package.json') return Buffer.from(JSON.stringify({ ...JSON.parse(dados.toString('utf8')), version: broken }));
    if (nome === 'electron/main.mjs') return Buffer.from("throw new Error('versão quebrada de teste');");
    return dados;
  });
  fs.writeFileSync(path.join(base, 'nova', 'PRONTA.json'), JSON.stringify({ versao: broken }));
  const b = openApp({ args: [path.join(base, 'inicio')], cwd: base, port: 47873, extra: { PAI3_FECHAR: '1' } });
  try {
    expect(await waitFor(() => readJson(path.join(base, 'estado.json'))?.revertida, 30000), 'the broken version was not rolled back').toBeTruthy();
    expect(readJson(path.join(base, 'estado.json')).revertida.de).toBe(broken);
    expect(readJson(path.join(base, 'app', 'package.json')).version).toBe(next);
    expect(readJson(path.join(base, 'recusada', 'package.json')).version).toBe(broken);
    // the reopened (previous) version really opens
    expect(await waitFor(() => readJson(b.mark)?.aberto, 30000), 'the previous version did not reopen').toBe(true);
  } finally {
    b.kill();
    // the relaunched process is not a child of the first one: close any Electron still using this test's data folder
    spawnSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | Where-Object { $_.CommandLine -like '*${path.basename(base)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`], { windowsHide: true });
  }
}, 90000);
