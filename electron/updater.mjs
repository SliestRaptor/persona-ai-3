import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { lerZip } from './zip.mjs';

/**
 * Looks for and installs updates from the GitHub releases of the PUBLIC repository
 * (SliestRaptor/persona-ai-3, since 6.2.3: the private one keeps the work, the public one the releases).
 *
 * The app asks GitHub for the latest release, compares it with its own version
 * (`package.json`) and shows what changed (the release notes, which are the
 * CHANGELOG section). To update:
 *
 * 1. downloads the `persona-ai-3-<version>.zip` asset of the release;
 * 2. checks its SHA-256 against the digest GitHub reports (or, without one,
 *    against the `.sha256` published with it): no check, no install;
 * 3. reads the zip in memory, refuses odd paths, checks it really is P.AI 3 at
 *    that version and writes it to `nova/` inside the install;
 * 4. reopens the app, and the launcher (`instalador/inicio/`) swaps the version
 *    in, and rolls it back if it does not open.
 *
 * A public repository needs no token. A private one needs a read-only GitHub token
 * (fine-grained, this repository only, "Contents: Read"): every call carries it when
 * one is saved, and an answer that only a token would change (401, or 404 without
 * one) comes back as an `AccessError`, so the window asks for the token only then.
 * The Electron main process keeps the token, encrypted by Windows and outside the
 * project folder: it never goes to the window, to git or to the package. Only code goes in the package; the
 * app's data (IndexedDB, local AI models) stays in Electron's data folder and is
 * never touched.
 *
 * It only installs into the **installed copy** (the shortcut's, made by
 * `instalador/instalar.ps1`). Running from the project folder, the button finds
 * and shows the new version but says to update with `git pull`.
 */

export const REPOSITORY = 'SliestRaptor/persona-ai-3';
const PACKAGE_NAME = 'persona-ai-3';

/** Where GitHub answers from. The tests point it at a local server. */
function api() {
  return (process.env.PAI3_API_ATUALIZACAO || 'https://api.github.com').replace(/\/$/, '');
}

export function versionTuple(v) {
  const parts = String(v || '0').replace(/^[vV]/, '').split('.').map((p) => parseInt(p, 10) || 0);
  while (parts.length < 3) parts.push(0);
  return parts.slice(0, 3);
}

export function isNewer(a, b) {
  const x = versionTuple(a);
  const y = versionTuple(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

export function packageFileName(version) {
  return `${PACKAGE_NAME}-${version}.zip`;
}

/** Files every package must have to be the app. */
export const REQUIRED = ['package.json', 'dist/index.html', 'electron/main.mjs', 'electron/preload.cjs', 'instalador/inicio/inicio.js'];

/** GitHub refused or hid the repository: a token (or a new one) is what would change that. */
export class AccessError extends Error {
  constructor(message) {
    super(message);
    this.needsToken = true;
  }
}

function headers(token, extra = {}) {
  const h = { 'User-Agent': 'P.AI-3-app', 'X-GitHub-Api-Version': '2022-11-28', ...extra };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

async function getJson(url, token) {
  const r = await fetch(url, { headers: headers(token, { Accept: 'application/vnd.github+json' }) });
  if (r.status === 401) throw new AccessError('O GitHub recusou o token guardado (venceu ou foi revogado). Cole um token novo.');
  if (r.status === 404) {
    throw new AccessError(token
      ? 'O repositório não tem versão publicada, ou o token não enxerga ele (precisa de "Contents: Read" no persona-ai-3).'
      : 'O GitHub não mostrou as versões sem um token: o repositório das versões é privado.');
  }
  if (!r.ok) throw new Error(`O GitHub respondeu ${r.status}.`);
  return r.json();
}

async function downloadBuffer(url, token) {
  const r = await fetch(url, { headers: headers(token, { Accept: 'application/octet-stream' }) });
  if (!r.ok) throw new Error(`O download falhou (${r.status}).`);
  return Buffer.from(await r.arrayBuffer());
}

/**
 * The updater for this process.
 *
 * `root` is the folder of the running app (where its `package.json` is); `base` is
 * the install folder, or null when running from the project folder; `getToken`
 * returns the saved token (or null).
 */
export function createUpdater({ root, base, electronVersion, getToken = () => null }) {
  let latest = null;

  async function currentVersion() {
    const pkg = JSON.parse(await fs.readFile(path.join(root, 'package.json'), 'utf8'));
    return pkg.version;
  }

  async function state() {
    let rolledBack = null;
    const justUpdated = process.env.PAI3_ACABOU_DE_ATUALIZAR || null;
    if (base) {
      try {
        const e = JSON.parse(await fs.readFile(path.join(base, 'estado.json'), 'utf8'));
        if (e.revertida && Date.now() - (e.revertida.em ?? 0) < 10 * 60 * 1000) rolledBack = e.revertida;
      } catch {
        // fresh install, no state yet
      }
    }
    return {
      versao: await currentVersion(),
      instalado: Boolean(base),
      repositorio: REPOSITORY,
      temToken: Boolean(getToken()),
      revertida: rolledBack,
      acabouDeAtualizar: justUpdated,
    };
  }

  async function check() {
    const current = await currentVersion();
    const token = getToken();
    const rel = await getJson(`${api()}/repos/${REPOSITORY}/releases/latest`, token);
    const version = String(rel.tag_name || '').replace(/^[vV]/, '');
    const name = packageFileName(version);
    const asset = (rel.assets || []).find((a) => a.name === name) || null;
    const checksum = (rel.assets || []).find((a) => a.name === `${name}.sha256`) || null;
    latest = { version, asset, checksum };
    return {
      atual: current,
      ultima: version,
      nova: isNewer(version, current),
      notas: rel.body || '',
      publicadaEm: rel.published_at || '',
      temPacote: Boolean(asset),
    };
  }

  /** The SHA-256 the package must have, from GitHub or from the `.sha256` file. */
  async function expectedHash(asset, checksum, token) {
    const digest = String(asset.digest || '');
    if (digest.startsWith('sha256:')) return digest.slice(7).toLowerCase();
    if (checksum) {
      const text = (await downloadBuffer(checksum.url, token)).toString('utf8');
      const m = /\b([0-9a-fA-F]{64})\b/.exec(text);
      if (m) return m[1].toLowerCase();
    }
    return null;
  }

  /** Downloads, checks and leaves the new version in `nova/`, ready for the next start. */
  async function download() {
    if (!base) {
      throw new Error('Esta é a pasta do projeto (cópia com git): atualize com git pull. O atalho instalado se atualiza por aqui.');
    }
    const token = getToken();
    const info = await check();
    if (!info.nova) throw new Error('Você já está na versão mais nova.');
    const { asset, checksum } = latest;
    if (!asset) throw new Error(`A versão ${info.ultima} não tem o pacote ${packageFileName(info.ultima)}.`);

    const expected = await expectedHash(asset, checksum, token);
    if (!expected) throw new Error('A versão publicada não diz o SHA-256 do pacote: sem conferir, não instalo.');
    // `url` is the API address of the asset: the only one that works on a private repository
    const data = await downloadBuffer(asset.url, token);
    const got = crypto.createHash('sha256').update(data).digest('hex');
    if (got !== expected) throw new Error('O pacote baixado não confere com o SHA-256 publicado. Nada foi trocado.');

    const files = lerZip(data);
    const names = new Set(files.map((a) => a.nome));
    for (const required of REQUIRED) {
      if (!names.has(required)) throw new Error(`O pacote está incompleto (falta ${required}).`);
    }
    const pkg = JSON.parse(files.find((a) => a.nome === 'package.json').dados.toString('utf8'));
    if (pkg.name !== PACKAGE_NAME) throw new Error('O pacote não é do P.AI 3.');
    if (versionTuple(pkg.version).join('.') !== versionTuple(info.ultima).join('.')) {
      throw new Error(`O pacote diz versão ${pkg.version}, mas a publicada é ${info.ultima}.`);
    }
    // Electron belongs to the installer, not to the package. A version that wants another
    // Electron needs the installer again: swapping only the app would open an app made for
    // another Electron.
    if (pkg.versaoElectron && electronVersion && pkg.versaoElectron !== electronVersion) {
      throw new Error(`A versão ${info.ultima} pede o Electron ${pkg.versaoElectron}; rode o instalar.bat de novo para atualizar.`);
    }

    const temp = path.join(base, 'nova-baixando');
    const next = path.join(base, 'nova');
    await fs.rm(temp, { recursive: true, force: true });
    await fs.rm(next, { recursive: true, force: true });
    for (const { nome, dados } of files) {
      const target = path.join(temp, ...nome.split('/'));
      if (!target.startsWith(temp + path.sep)) throw new Error(`caminho inválido no pacote: ${nome}`);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, dados);
    }
    // the mark goes last: without it the launcher treats the folder as a half download and deletes it
    await fs.writeFile(path.join(temp, 'PRONTA.json'), JSON.stringify({ versao: info.ultima }), 'utf8');
    await fs.rename(temp, next);
    return { versao: info.ultima };
  }

  /** Checks the token can see the repository, before saving it. */
  async function checkToken(token) {
    const r = await fetch(`${api()}/repos/${REPOSITORY}`, { headers: headers(token, { Accept: 'application/vnd.github+json' }) });
    if (r.status === 401) return { ok: false, erro: 'O GitHub não aceitou este token.' };
    if (r.status === 404) return { ok: false, erro: 'O token não enxerga o repositório persona-ai-3 (marque "Contents: Read" nele).' };
    if (!r.ok) return { ok: false, erro: `O GitHub respondeu ${r.status}.` };
    return { ok: true };
  }

  return { state, check, download, checkToken };
}
