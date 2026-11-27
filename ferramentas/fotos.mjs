// Tira screenshots do P.AI 3 com o Edge sem interface, via DevTools Protocol.
// Precisa do `npm run dev` ligado (porta 5181) e do Edge instalado no caminho padrão do Windows.
// A Anthropic é falsa (nada é cobrado) e os dados do navegador de teste são zerados a cada tela.
// Uso: node ferramentas/fotos.mjs <pastaDeSaida>
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const saida = process.argv[2];
mkdirSync(saida, { recursive: true });
const perfil = mkdtempSync(join(tmpdir(), 'pai3-edge-'));
const porta = 9333;
const base = 'http://127.0.0.1:5181';

const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${perfil}`,
  `--remote-debugging-port=${porta}`, '--no-first-run', 'about:blank',
], { stdio: 'ignore' });

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

async function alvo() {
  for (let i = 0; i < 50; i++) {
    try {
      const lista = await (await fetch(`http://127.0.0.1:${porta}/json`)).json();
      const pagina = lista.find((t) => t.type === 'page');
      if (pagina) return pagina.webSocketDebuggerUrl;
    } catch { /* ainda subindo */ }
    await dormir(200);
  }
  throw new Error('Edge não abriu a porta de depuração');
}

const ws = new WebSocket(await alvo());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let n = 0;
const pendentes = new Map();
ws.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pendentes.has(m.id)) { pendentes.get(m.id)(m); pendentes.delete(m.id); }
});
const enviar = (method, params = {}) => new Promise((ok) => { const id = ++n; pendentes.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const avaliar = async (expressao) => (await enviar('Runtime.evaluate', { expression: expressao, awaitPromise: true, returnByValue: true })).result?.result?.value;

// Roda antes de qualquer página: chave de mentira, tema, e a Anthropic falsa que responde aos pedaços.
const preparo = (tema) => `
  try { localStorage.setItem('pai3_tema', '${tema}');
    if (!localStorage.getItem('pai3_config')) localStorage.setItem('pai3_config', JSON.stringify({anthropic:'sk-ant-fake', openai:'', modelo:'claude-haiku-5-5', reserva:'', tamanho:'normal', sugestoes:true, background:'dynamic', effects:true})); } catch (e) {}
  const orig = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    if (String(url).includes('api.anthropic.com/v1/messages')) {
      const corpo = JSON.parse(init.body);
      const mem = String(corpo.system).includes('organiza a memória');
      const texto = mem ? '["Caio trabalha até tarde","Caio tem um gato chamado Pipoca"]' : '{tá bom, sigo em português} *levanto uma sobrancelha* Ah, então você lembrou que eu existo. (Não sorri. Não sorri.) Eu quase mandei mensagem de novo, sabia?\\n[CELULAR]tá vivo? vou fingir que não me importei[/CELULAR]\\n[ESTADO]{"local":"Taverna do Corvo Manco","clima":"Chuva forte","ambiente":"quente","luz":"noite","tom":"romantico","efeito":"chuva"}[/ESTADO]\\n[SUGESTOES]\\n1) Desculpa, me atrasei\\n2) Senti sua falta\\n3) Quase? Então ia mandar mesmo\\n[/SUGESTOES]';
      const enc = new TextEncoder();
      const ev = (o) => 'data: ' + JSON.stringify(o) + '\\n\\n';
      const stream = new ReadableStream({ async start(c) {
        c.enqueue(enc.encode(ev({type:'message_start',message:{usage:{input_tokens:100}}})));
        for (const p of texto.match(/[\\s\\S]{1,14}/g)) { await new Promise(r => setTimeout(r, 8)); c.enqueue(enc.encode(ev({type:'content_block_delta',delta:{type:'text_delta',text:p}}))); }
        c.enqueue(enc.encode(ev({type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:30}}))); c.close(); }});
      return new Response(stream, {status:200, headers:{'content-type':'text/event-stream'}});
    }
    return orig(url, init);
  };`;

await enviar('Page.enable');
let script = null;

async function tela({ nome, w, h, hash, tema = 'escuro', depois }) {
  if (script) await enviar('Page.removeScriptToEvaluateOnNewDocument', { identifier: script });
  script = (await enviar('Page.addScriptToEvaluateOnNewDocument', { source: preparo(tema) })).result.identifier;
  await enviar('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w <= 1200 ? 2 : 1, mobile: w <= 500 });
  // about:blank antes, para a página recarregar de verdade (só mudar o hash não roda os scripts de novo),
  // e dados zerados para cada tela começar do mesmo ponto.
  await enviar('Page.navigate', { url: 'about:blank' });
  await dormir(200);
  await enviar('Storage.clearDataForOrigin', { origin: base, storageTypes: 'all' });
  await enviar('Page.navigate', { url: `${base}/${hash}` });
  await dormir(1800);
  if (depois) await avaliar(depois);
  await dormir(depois ? 3500 : 300);
  const info = await avaliar(`JSON.stringify({larguraDoc: document.documentElement.scrollWidth, janela: innerWidth, tema: document.documentElement.dataset.tema})`);
  const foto = await enviar('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(saida, `${nome}.png`), Buffer.from(foto.result.data, 'base64'));
  console.log(nome, info);
}

// A Mei só nasce ao abrir a lista; por isso toda tela parte de "#/" e depois troca o hash.
const irPara = (h, extra = '') => `(async () => {
  await new Promise(r => setTimeout(r, 900));
  location.hash = '${h}';
  await new Promise(r => setTimeout(r, 900));
  ${extra}
})()`;

const conversar = `
  const campo = document.querySelector('textarea');
  campo.value = 'Oi (nervoso), desculpa a demora {continua em português, tá?}';
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise(r => setTimeout(r, 100));
  document.querySelector('button[type=submit]').click();`;

await tela({ nome: '01-lista-escuro-390', w: 390, h: 844, hash: '#/' });
await tela({ nome: '02-chat-escuro-390', w: 390, h: 844, hash: '#/', depois: irPara('#/chat/1', conversar) });
// 3.0.0: the "more" sheet and the search, on the phone.
const abrirMais = `
  await new Promise(r => setTimeout(r, 3000)); document.querySelector('button[title="Mais opções"]').click();`;
const procurar = `
  await new Promise(r => setTimeout(r, 3000)); document.querySelector('button[title="Procurar na conversa"]').click();
  await new Promise(r => setTimeout(r, 200)); const b = document.querySelector('.busca-campo'); b.value = 'sabia'; b.dispatchEvent(new Event('input', { bubbles: true }));`;
await tela({ nome: '02b-chat-mais-390', w: 390, h: 844, hash: '#/', depois: irPara('#/chat/1', conversar + abrirMais) });
await tela({ nome: '02c-chat-busca-390', w: 390, h: 844, hash: '#/', depois: irPara('#/chat/1', conversar + procurar) });
await tela({ nome: '03-chat-claro-390', w: 390, h: 844, hash: '#/', tema: 'claro', depois: irPara('#/chat/1', conversar) });
await tela({ nome: '04-config-escuro-390', w: 390, h: 2300, hash: '#/', depois: irPara('#/config') });
await tela({ nome: '04b-config-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/config') });
await tela({ nome: '04c-voce-monitor-em-pe', w: 1080, h: 1920, hash: '#/', depois: irPara('#/voce') });
await tela({ nome: '05-memoria-escuro-390', w: 390, h: 844, hash: '#/', depois: irPara('#/memoria/1') });
await tela({ nome: '06-chat-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/chat/1', conversar) });
await tela({ nome: '06b-chat-claro-3440', w: 3440, h: 1440, hash: '#/', tema: 'claro', depois: irPara('#/chat/1', conversar) });
await tela({ nome: '04d-voce-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/voce') });
await tela({ nome: '04e-voce-390', w: 390, h: 1600, hash: '#/', depois: irPara('#/voce') });
await tela({ nome: '07-chat-monitor-em-pe', w: 1080, h: 1920, hash: '#/', depois: irPara('#/chat/1', conversar) });
await tela({ nome: '07b-lista-claro-390', w: 390, h: 1400, hash: '#/', tema: 'claro' });
await tela({ nome: '07c-lista-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/chat/1', conversar + "\n  await new Promise(r => setTimeout(r, 3000)); location.hash = '#/';") });
await tela({ nome: '07e-lista-3440-inteira', w: 3440, h: 4600, hash: '#/' });
await tela({ nome: '07f-lista-390-inteira', w: 390, h: 4200, hash: '#/' });
await tela({ nome: '07d-lista-monitor-em-pe', w: 1080, h: 1920, hash: '#/' });

// Editor: etapa $i dos segmentos da barra de etapas (0 = Básico ... 5 = Revisar).
const etapa = (i) => `document.querySelectorAll('.segmento')[${i}].click(); await new Promise(r => setTimeout(r, 400));`;
await tela({ nome: '08-novo-basico-390', w: 390, h: 844, hash: '#/', depois: irPara('#/novo') });
await tela({ nome: '08b-novo-sortear-390', w: 390, h: 1100, hash: '#/', depois: irPara('#/novo', "\n  document.querySelector('.sortear').click();") });
await tela({ nome: '08c-novo-sortear-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/novo', "\n  document.querySelector('.sortear').click();") });
await tela({ nome: '09-editar-quem-e-390', w: 390, h: 1400, hash: '#/', depois: irPara('#/editar/1', etapa(1)) });
await tela({ nome: '09b-editar-historia-390', w: 390, h: 1700, hash: '#/', depois: irPara('#/editar/1', etapa(2)) });
await tela({ nome: '10-editar-lore-390', w: 390, h: 1400, hash: '#/', depois: irPara('#/editar/1', etapa(3)) });
await tela({ nome: '11-editar-opcoes-claro-390', w: 390, h: 1400, hash: '#/', tema: 'claro', depois: irPara('#/editar/1', etapa(4)) });
await tela({ nome: '12-editar-revisar-390', w: 390, h: 1400, hash: '#/', depois: irPara('#/editar/1', etapa(5)) });
await tela({ nome: '13-editor-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/editar/1', etapa(1)) });
await tela({ nome: '13b-editor-historia-3440', w: 3440, h: 1440, hash: '#/', depois: irPara('#/editar/1', etapa(2)) });
await tela({ nome: '14-editor-monitor-em-pe', w: 1080, h: 1920, hash: '#/', depois: irPara('#/editar/1', etapa(2)) });

ws.close();
edge.kill();
process.exit(0);
