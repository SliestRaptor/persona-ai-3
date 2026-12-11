/**
 * The franco in the desktop app (7.7.0): llama.cpp runs the GGUF files, hidden.
 *
 * - llama.cpp itself (the official Vulkan build, pinned to b13083, SHA-256 checked) is downloaded from
 *   the llama.cpp releases on GitHub the first time a franco is downloaded, into the data folder.
 * - The GGUF comes from the weights address the window passes (config.francoUrl, or the public
 *   release on GitHub), and is checked against the SHA-256 the app knows: a wrong file never runs.
 *   7.9.1: when the address has no whole file (404), it downloads the raw parts the release has
 *   (`<file>.part1`, `.part2`...; GitHub takes at most 2 GiB per file) and joins them on the way.
 * - 7.9.2: or a folder on the PC that already has the GGUF files is used where it is (setFolder).
 * - llama-server runs hidden on 127.0.0.1, on a free port, with a key made per launch, so only this
 *   window talks to it. It stops when the app quits; a server left behind by a crash is stopped on the
 *   next start (Node has no job object to tie it to the app's life).
 * - Thinking stays off (`--reasoning off`): the small franco refuses 4 times more while thinking.
 */
import { spawn, execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { finished } from 'node:stream/promises';

const LLAMA = {
  build: 'b13083',
  url: 'https://github.com/ggml-org/llama.cpp/releases/download/b13083/llama-b13083-bin-win-vulkan-x64.zip',
  sha256: '2481f9c9d63a03bbc9c0a116843f3e1ba5e4fb27472464f43def80b871728755',
  bytes: 38726315,
};

/** The two models, as the window knows them (src/ai/local/models.ts). */
const DEFAULT_MODELS = {
  pc: { file: 'franco-pc-Q5_K_M.gguf', bytes: 5723996576, sha256: '502302604861f4d6f5efb11ff0512495f19c6afc899974e8b68df24995bdd12b', parts: 3 },
  celular: { file: 'franco-celular-Q5_K_M.gguf', bytes: 3627301312, sha256: '53d9725a751b53aafa7bc5909c9338cbac25283213978e7f3f3f8d45db9b8881', parts: 2 },
};

const CONTEXT = 8192;

/** `models` is only for the tests (small files instead of the real ones). */
export function createFranco({ dataDir, origin, send, models = DEFAULT_MODELS }) {
  const MODELS = models;
  const root = path.join(dataDir, 'franco');
  const llamaDir = path.join(root, `llama-${LLAMA.build}`);
  const serverExe = path.join(llamaDir, 'llama-server.exe');
  const modelPath = (tier) => path.join(root, MODELS[tier].file);
  const folderFile = path.join(root, 'pasta-local.json');
  let server = null; // { child, tier, port, key, ready }
  let downloading = null; // { tier, abort }

  const downloaded = (tier) => {
    try { return fs.statSync(modelPath(tier)).size === MODELS[tier].bytes; } catch { return false; }
  };

  /**
   * 7.9.2: a folder on the PC that already has the GGUF files (same names as the release). They are
   * used where they are, never copied, checked or deleted: they are the person's own files, and may
   * be a newer franco than the release, so only the GGUF signature is checked.
   */
  function localFolder() {
    try {
      const dir = String(JSON.parse(fs.readFileSync(folderFile, 'utf8')).pasta ?? '');
      return dir && fs.statSync(dir).isDirectory() ? dir : '';
    } catch {
      return '';
    }
  }

  function savedFolder() {
    try { return String(JSON.parse(fs.readFileSync(folderFile, 'utf8')).pasta ?? ''); } catch { return ''; }
  }

  function isGguf(file) {
    let fd;
    try {
      fd = fs.openSync(file, 'r');
      const head = Buffer.alloc(4);
      return fs.readSync(fd, head, 0, 4, 0) === 4 && head.toString('latin1') === 'GGUF';
    } catch {
      return false;
    } finally {
      if (fd !== undefined) fs.closeSync(fd);
    }
  }

  const localPath = (tier) => {
    const dir = localFolder();
    if (!dir) return '';
    const file = path.join(dir, MODELS[tier].file);
    return isGguf(file) ? file : '';
  };

  const has = (tier) => !!localPath(tier) || downloaded(tier);
  /** The file that runs: the PC folder's one wins over a downloaded copy. */
  const modelFile = (tier) => localPath(tier) || modelPath(tier);

  function state() {
    return {
      llama: fs.existsSync(serverExe),
      baixados: Object.keys(MODELS).filter(has),
      locais: Object.keys(MODELS).filter((t) => !!localPath(t)),
      pasta: savedFolder(),
      baixando: downloading?.tier ?? null,
      rodando: server?.ready ? server.tier : null,
      memoriaGb: Math.round(os.totalmem() / 2 ** 30),
    };
  }

  /** Sets (or, with '', clears) the PC folder with the GGUF files. */
  function setFolder(dir) {
    const clean = String(dir ?? '').trim();
    if (clean) {
      let ok = false;
      try { ok = fs.statSync(clean).isDirectory(); } catch { ok = false; }
      if (!ok) throw new Error('Essa pasta não existe.');
    }
    stop(); // the running model may change file
    if (clean) {
      fs.mkdirSync(root, { recursive: true });
      fs.writeFileSync(folderFile, JSON.stringify({ pasta: clean }));
    } else {
      fs.rmSync(folderFile, { force: true });
    }
    return state();
  }

  /**
   * GET with redirects (GitHub and Hugging Face send the file from another host), by Node's own http.
   * Not fetch: its parser (undici) asserts and takes the whole app down when a server closes the
   * connection while the body is paused waiting for the disk (09/12/2026, with an HTTP/1.0 server).
   */
  function get(url, signal, hops = 0) {
    return new Promise((resolve, reject) => {
      const lib = url.startsWith('https:') ? https : http;
      const req = lib.get(url, { signal }, (res) => {
        const code = res.statusCode ?? 0;
        if (code >= 300 && code < 400 && res.headers.location) {
          res.resume();
          if (hops >= 8) return reject(new Error('Redirecionamentos demais.'));
          return resolve(get(new URL(res.headers.location, url).toString(), signal, hops + 1));
        }
        if (code !== 200) {
          res.resume();
          return reject(Object.assign(new Error(`O endereço respondeu ${code}.`), { status: code }));
        }
        resolve(res);
      });
      req.on('error', reject);
    });
  }

  /**
   * Streams `urls` one after the other into `dest` (through a .part file), reporting progress and
   * checking the total size and SHA-256. One url is a whole file; several are its parts, in order.
   */
  async function fetchTo(urls, dest, { bytes, sha256 }, signal, onBytes) {
    const list = Array.isArray(urls) ? urls : [urls];
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const part = `${dest}.part`;
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(part);
    let got = 0;
    let told = 0;
    try {
      for (const url of list) {
        let res;
        try {
          res = await get(url, signal);
        } catch (e) {
          if (signal?.aborted) throw e;
          throw Object.assign(new Error(`${e.message ?? e} (${url.slice(url.lastIndexOf('/') + 1)})`), { status: e.status });
        }
        for await (const chunk of res) {
          hash.update(chunk);
          got += chunk.length;
          // The window hears about every 4 MB, not every 64 KB chunk.
          if (got - told >= 4 * 1024 * 1024 || got === bytes) {
            told = got;
            onBytes(got);
          }
          if (got > bytes) throw new Error(`O arquivo ${path.basename(dest)} veio maior que o esperado. Confira o endereço dos pesos.`);
          if (!out.write(chunk)) await once(out, 'drain', { signal });
        }
      }
      out.end();
      await finished(out);
    } catch (e) {
      out.destroy();
      await finished(out).catch(() => undefined);
      fs.rmSync(part, { force: true });
      throw e;
    }
    if (got !== bytes || hash.digest('hex') !== sha256) {
      fs.rmSync(part, { force: true });
      throw new Error(`O arquivo ${path.basename(dest)} veio diferente do esperado (tamanho ou SHA-256). Confira o endereço dos pesos.`);
    }
    fs.renameSync(part, dest);
  }

  /** The model's GGUF: the whole file, or, where the address has none (404), its parts. */
  async function fetchModel(base, tier, signal) {
    const m = MODELS[tier];
    const progress = (n) => send({ etapa: 'modelo', feito: n, total: m.bytes });
    send({ etapa: 'modelo', feito: 0, total: m.bytes });
    try {
      await fetchTo(`${base}/${m.file}`, modelPath(tier), m, signal, progress);
    } catch (e) {
      if (e?.status !== 404 || !(m.parts > 1)) throw e;
      send({ etapa: 'modelo', feito: 0, total: m.bytes });
      const urls = Array.from({ length: m.parts }, (_, i) => `${base}/${m.file}.part${i + 1}`);
      await fetchTo(urls, modelPath(tier), m, signal, progress);
    }
  }

  async function ensureLlama(signal) {
    if (fs.existsSync(serverExe)) return;
    const zip = path.join(root, `llama-${LLAMA.build}.zip`);
    send({ etapa: 'llama', feito: 0, total: LLAMA.bytes });
    await fetchTo(LLAMA.url, zip, LLAMA, signal, (n) => send({ etapa: 'llama', feito: n, total: LLAMA.bytes }));
    const tmp = `${llamaDir}.tmp`;
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    // Windows 10 and 11 come with bsdtar, which opens zip files.
    await new Promise((resolve, reject) =>
      execFile('tar', ['-xf', zip, '-C', tmp], { windowsHide: true }, (e) => (e ? reject(new Error(`Não consegui abrir o llama.cpp: ${e.message}`)) : resolve())),
    );
    fs.rmSync(llamaDir, { recursive: true, force: true });
    fs.renameSync(tmp, llamaDir);
    fs.rmSync(zip, { force: true });
  }

  async function download(tier, base) {
    if (!MODELS[tier]) throw new Error('Modelo desconhecido.');
    if (downloading) throw new Error('Já tem um download em andamento.');
    const clean = String(base || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\/\S+$/i.test(clean)) throw new Error('Falta o endereço dos pesos do franco.');
    const ctrl = new AbortController();
    downloading = { tier, abort: () => ctrl.abort() };
    try {
      await ensureLlama(ctrl.signal);
      if (!has(tier)) await fetchModel(clean, tier, ctrl.signal);
      return state();
    } catch (e) {
      if (ctrl.signal.aborted) throw new Error('Download cancelado.');
      throw e;
    } finally {
      downloading = null;
    }
  }

  function cancel() {
    downloading?.abort();
  }

  function freePort() {
    return new Promise((resolve, reject) => {
      const s = net.createServer();
      s.unref();
      s.on('error', reject);
      s.listen(0, '127.0.0.1', () => {
        const { port } = s.address();
        s.close(() => resolve(port));
      });
    });
  }

  function stop() {
    if (!server) return;
    try { server.child.kill(); } catch { /* already gone */ }
    server = null;
  }

  /** Starts (or reuses) llama-server with this model; resolves when it answers /health. */
  async function start(tier) {
    if (!has(tier)) throw new Error('Esse franco ainda não foi baixado.');
    if (!fs.existsSync(serverExe)) throw new Error('Falta o motor do franco (llama.cpp): baixe ele nas Configurações, em "IA no aparelho".');
    if (server?.tier === tier && server.ready) return { porta: server.port, chave: server.key };
    if (server?.tier === tier && server.starting) return server.starting;
    stop();
    const port = await freePort();
    const key = crypto.randomBytes(24).toString('hex');
    const threads = String(Math.max(1, Math.min(8, os.cpus().length - 2)));
    const args = [
      '-m', modelFile(tier),
      '-c', String(CONTEXT),
      '-np', '1',
      '-t', threads,
      '-ngl', '999',
      '-fa', 'on',
      '--jinja',
      '--reasoning', 'off',
      '--temp', '1.0', '--top-p', '0.95', '--top-k', '64',
      '--host', '127.0.0.1',
      '--port', String(port),
      '--api-key', key,
      // Only the app's window may call it from a page.
      '--cors-origins', origin,
      '--no-cors-credentials',
      '--no-webui',
    ];
    const log = fs.createWriteStream(path.join(root, 'llama-server.log'));
    const child = spawn(serverExe, args, { cwd: llamaDir, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.pipe(log);
    child.stderr.pipe(log);
    const me = { child, tier, port, key, ready: false, starting: null };
    server = me;
    child.on('exit', () => { if (server === me) server = null; });
    me.starting = (async () => {
      const until = Date.now() + 120000;
      while (Date.now() < until) {
        if (server !== me) throw new Error('O franco parou antes de abrir.');
        try {
          const r = await fetch(`http://127.0.0.1:${port}/health`, { headers: { Authorization: `Bearer ${key}` } });
          await r.arrayBuffer().catch(() => {}); // read it all: an unread body can trip undici when the socket closes
          if (r.ok) { me.ready = true; return { porta: port, chave: key }; }
        } catch { /* not up yet */ }
        await new Promise((r) => setTimeout(r, 250));
      }
      stop();
      throw new Error('O franco demorou demais para abrir.');
    })();
    try {
      return await me.starting;
    } finally {
      me.starting = null;
    }
  }

  /** Deletes the downloaded copy only: a file in the PC folder is never touched. */
  function remove(tier) {
    if (!MODELS[tier]) return state();
    if (server?.tier === tier) stop();
    fs.rmSync(modelPath(tier), { force: true });
    fs.rmSync(`${modelPath(tier)}.part`, { force: true });
    return state();
  }

  /** "Apagar todos os dados": the downloaded models, llama.cpp and the folder choice (never the folder's files). */
  function removeAll() {
    stop();
    fs.rmSync(root, { recursive: true, force: true });
  }

  /** A llama-server of ours left behind by a crash: stopped on the next start. */
  function cleanLeftovers() {
    const exe = serverExe.replace(/'/g, "''");
    const ps = `Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'" | Where-Object { $_.ExecutablePath -eq '${exe}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`;
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { windowsHide: true }, () => undefined);
  }

  return { state, setFolder, download, cancel, start, stop, remove, removeAll, cleanLeftovers };
}
