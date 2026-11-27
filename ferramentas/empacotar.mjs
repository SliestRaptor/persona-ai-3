/**
 * Builds the package of a version: `release/persona-ai-3-<version>.zip` and its `.sha256`.
 *
 *   npm run pacote     (runs `npm run build` first)
 *
 * It is what the GitHub release carries and what the update button downloads. It
 * takes only what the app needs to run (the built app in `dist/`, the Electron
 * process, the launcher and the icon), never user data: that lives in Electron's
 * data folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { criarZip } from '../electron/zip.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** What goes in the package: loose files and whole folders. */
const FILES = ['package.json', 'CHANGELOG.md', 'LICENSE'];
const FOLDERS = ['dist', 'electron', 'instalador', 'icone'];
const SKIP = [/\.test\.[cm]?[jt]s$/, /\.pyc$/, /(^|\/)\./];

function listFolder(rel) {
  const out = [];
  for (const item of fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    const child = `${rel}/${item.name}`;
    if (item.isDirectory()) out.push(...listFolder(child));
    else out.push(child);
  }
  return out;
}

export function buildPackage() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const version = pkg.version;
  const installed = path.join(ROOT, 'node_modules', 'electron', 'package.json');
  if (fs.existsSync(installed)) {
    const v = JSON.parse(fs.readFileSync(installed, 'utf8')).version;
    if (pkg.versaoElectron !== v) {
      throw new Error(`package.json diz versaoElectron ${pkg.versaoElectron}, mas o Electron instalado é ${v}. As duas têm de bater.`);
    }
  }
  const head = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8').split(/\r?\n/).find((l) => /^## \d/.test(l)) || '';
  if (!head.startsWith(`## ${version} `)) throw new Error(`O topo do CHANGELOG.md não é a versão ${version} do package.json.`);
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) throw new Error('Falta o dist/: rode npm run build antes.');
  if (!fs.existsSync(path.join(ROOT, 'icone', 'icone.ico'))) throw new Error('Falta o icone/icone.ico.');

  const names = [...FILES, ...FOLDERS.flatMap((f) => listFolder(f))]
    .filter((n) => !SKIP.some((re) => re.test(n)))
    .sort();
  const files = names.map((nome) => ({ nome, dados: fs.readFileSync(path.join(ROOT, ...nome.split('/'))) }));
  const zip = criarZip(files);
  const hash = crypto.createHash('sha256').update(zip).digest('hex');

  const folder = path.join(ROOT, 'release');
  fs.mkdirSync(folder, { recursive: true });
  const zipFile = path.join(folder, `persona-ai-3-${version}.zip`);
  fs.writeFileSync(zipFile, zip);
  fs.writeFileSync(`${zipFile}.sha256`, `${hash}  persona-ai-3-${version}.zip\n`, 'utf8');
  return { zip: zipFile, sha: `${zipFile}.sha256`, version, hash, names };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = buildPackage();
  console.log(`pacote: ${path.relative(ROOT, r.zip)} (${(fs.statSync(r.zip).size / 1024 / 1024).toFixed(1)} MB, ${r.names.length} arquivos)`);
  console.log(`sha256: ${r.hash}`);
}
