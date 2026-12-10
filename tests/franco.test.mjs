// electron/franco.mjs downloading the GGUF whole or in parts, against a local server (no GitHub).
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFranco } from '../electron/franco.mjs';

const whole = crypto.randomBytes(300_000);
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const spec = { file: 'mini.gguf', bytes: whole.length, sha256: sha(whole), parts: 3 };
const cut = [0, 120_000, 240_000, whole.length];
const parts = [1, 2, 3].map((i) => whole.subarray(cut[i - 1], cut[i]));

let server;
let base;
let served = {};
const hits = [];

beforeAll(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url);
    const body = served[req.url];
    if (!body) {
      res.statusCode = 404;
      return res.end();
    }
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => server.close());

function setup() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pai3-franco-'));
  // llama.cpp "already downloaded", so only the model is fetched.
  const llama = path.join(dataDir, 'franco', 'llama-b13083');
  fs.mkdirSync(llama, { recursive: true });
  fs.writeFileSync(path.join(llama, 'llama-server.exe'), '');
  const franco = createFranco({ dataDir, origin: 'http://127.0.0.1:8093', send: () => {}, models: { celular: spec } });
  return { dataDir, franco, file: path.join(dataDir, 'franco', spec.file) };
}

describe('franco: download do GGUF', () => {
  it('baixa o arquivo inteiro quando o endereço tem', async () => {
    served = { '/mini.gguf': whole };
    hits.length = 0;
    const { franco, file } = setup();
    expect((await franco.download('celular', base)).baixados).toEqual(['celular']);
    expect(fs.readFileSync(file).equals(whole)).toBe(true);
    expect(hits).toEqual(['/mini.gguf']);
  });

  it('sem o inteiro (404, como na release do GitHub), junta as partes em ordem', async () => {
    served = { '/mini.gguf.part1': parts[0], '/mini.gguf.part2': parts[1], '/mini.gguf.part3': parts[2] };
    hits.length = 0;
    const { franco, file } = setup();
    await franco.download('celular', `${base}/`);
    expect(fs.readFileSync(file).equals(whole)).toBe(true);
    expect(hits).toEqual(['/mini.gguf', '/mini.gguf.part1', '/mini.gguf.part2', '/mini.gguf.part3']);
  });

  it('parte trocada não passa no SHA-256 e não deixa arquivo', async () => {
    served = { '/mini.gguf.part1': parts[1], '/mini.gguf.part2': parts[0], '/mini.gguf.part3': parts[2] };
    const { franco, file } = setup();
    await expect(franco.download('celular', base)).rejects.toThrow(/SHA-256/);
    expect(fs.existsSync(file) || fs.existsSync(`${file}.part`)).toBe(false);
  });

  it('parte que falta dá erro com o nome dela', async () => {
    served = { '/mini.gguf.part1': parts[0] };
    const { franco, file } = setup();
    await expect(franco.download('celular', base)).rejects.toThrow(/404.*mini\.gguf\.part2/);
    expect(fs.existsSync(`${file}.part`)).toBe(false);
  });
});
