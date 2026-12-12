// Tira screenshots do P.AI 3 com o Edge sem interface, via DevTools Protocol.
// Precisa do `npm run dev` ligado (porta 5181) e do Edge instalado no caminho padrão do Windows.
// A Anthropic é falsa (nada é cobrado) e os dados do navegador de teste são zerados a cada tela.
// Uso: node ferramentas/fotos.mjs <pastaDeSaida>
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const saida = process.argv[2];
// 8.0.0: "grupo" as the second argument takes only the group chat shots.
const soGrupo = process.argv[3] === 'grupo';
// 8.1.0: "cena" takes only the scene shots (library, editor, start, the scene with its cover).
const soCena = process.argv[3] === 'cena';
const soPadrao = process.argv[3] === 'padrao';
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
  try { localStorage.setItem('pai3_tema', '${tema}'); localStorage.setItem('pai3_maior_de_idade', 'sim'); localStorage.setItem('pai3_tours_vistos', JSON.stringify(['inicio', 'chat', 'editor']));
    if (!localStorage.getItem('pai3_config')) localStorage.setItem('pai3_config', JSON.stringify({anthropic:'sk-ant-fake', openai:'', modelo:'claude-haiku-5-5', reserva:'', tamanho:'normal', sugestoes:true, background:'dynamic', effects:true})); } catch (e) {}
  const orig = window.fetch.bind(window);
  window.fetch = async (url, init) => {
    if (String(url).includes('api.anthropic.com/v1/messages')) {
      const corpo = JSON.parse(init.body);
      const sys = typeof corpo.system === 'string' ? corpo.system : JSON.stringify(corpo.system);
      const mem = sys.includes('organiza a memória');
      const quem = sys.match(/Você é ([^,]+), um personagem de ficção, numa cena em grupo/);
      const grupo = sys.includes('resume lembranças') ? '[]' : sys.includes('mantém o resumo') ? 'Resumo da cena.' : sys.includes('Você é o narrador') ? 'A música do bar baixa de repente, e por um segundo só se ouve a chuva batendo na janela.' : quem ? '*puxo uma cadeira e sento do seu lado* Chegou bem na hora, a gente tava decidindo quem paga a próxima rodada. (E eu já sei quem vai ser.)\\n[ESTADO]{"local":"Bar do Porto","clima":"chuva fina","ambiente":"cidade","luz":"noite","tom":"alegre","efeito":"chuva","afinidade":"subiu","sai":false,"chega":""}[/ESTADO]' : null;
      const texto = grupo ?? (mem ? '["Caio trabalha até tarde","Caio tem um gato chamado Pipoca"]' : '{tá bom, sigo em português} *levanto uma sobrancelha* Ah, então você lembrou que eu existo. (Não sorri. Não sorri.) Eu quase mandei mensagem de novo, sabia?\\n[CELULAR]tá vivo? vou fingir que não me importei[/CELULAR]\\n[ESTADO]{"local":"Taverna do Corvo Manco","clima":"Chuva forte","ambiente":"quente","luz":"noite","tom":"romantico","efeito":"chuva"}[/ESTADO]\\n[SUGESTOES]\\n1) Desculpa, me atrasei\\n2) Senti sua falta\\n3) Quase? Então ia mandar mesmo\\n[/SUGESTOES]');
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
  if (depois) {
    const erro = await avaliar(depois);
    if (erro) console.log('  erro:', erro);
  }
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

// 8.0.0: a group with three of the catalog and a scene already going (narrator, a whisper, someone out).
const montarGrupo = (destino, extra = '') => `(async () => {
  await new Promise(r => setTimeout(r, 1500));
  const G = await import('/src/dados/groups.ts');
  const T = await import('/src/dados/tipos.ts');
  const R = await import('/src/dados/repositorio.ts');
  const todos = (await R.listarPersonagens()).filter((p) => p.avatar);
  const [a, b, c] = todos;
  const ids = [a.id, b.id, c.id];
  const g = T.completeGroup({ name: 'Bar do Porto', characterIds: ids, situation: '{user} chega no Bar do Porto numa sexta de chuva e encontra os três discutindo quem vai pagar a conta.', where: 'Bar do Porto', when: 'sexta à noite', narrator: true,
    relations: [{ a: a.id, b: b.id, kind: 'amigos desde a escola' }, { a: b.id, b: c.id, kind: 'rivais no sinuca' }],
    scene: { presentIds: [a.id, b.id], affinity: { [a.id]: 3, [b.id]: 1, [c.id]: -1 } } });
  const gid = await G.saveGroup(g);
  const conv = await G.newGroupLine(gid);
  const nome = (p) => p.nome.split(' ')[0];
  const t0 = Date.now() - 600000;
  const add = (m, i) => R.adicionarMensagem({ conversaId: conv.id, criadoEm: t0 + i * 20000, ...m });
  const todosAqui = [...ids];
  await add({ papel: 'personagem', narrator: true, texto: 'O Bar do Porto está cheio e abafado. A chuva escorre pela vidraça e alguém insiste em pôr a mesma música de novo.', presentIds: todosAqui }, 0);
  await add({ papel: 'personagem', speakerId: a.id, texto: '*levanto o copo quando te vejo* Olha quem resolveu aparecer! Senta aqui, a gente precisa de alguém pra desempatar.', presentIds: todosAqui }, 1);
  await add({ papel: 'personagem', speakerId: c.id, texto: '*cruzo os braços* Desempatar nada. Quem perdeu no sinuca paga, e quem perdeu foi ' + nome(b) + '.', presentIds: todosAqui }, 2);
  await add({ papel: 'usuario', texto: 'Calma, gente. ' + nome(b) + ', você perdeu mesmo?', presentIds: todosAqui }, 3);
  await add({ papel: 'personagem', speakerId: b.id, texto: '*rio sem graça* Perdi, mas foi roubado. (Ninguém viu o taco escorregar, só eu.)', presentIds: todosAqui }, 4);
  await add({ papel: 'usuario', texto: 'Depois me conta o que aconteceu de verdade, tá?', whisperTo: a.id, presentIds: todosAqui }, 5);
  await add({ papel: 'personagem', speakerId: a.id, whisperTo: a.id, texto: '*chego perto do seu ouvido* Conto, mas só se você ficar até o fim.', presentIds: todosAqui }, 6);
  await add({ papel: 'personagem', event: 'left', narrator: true, texto: nome(c) + ' saiu.', presentIds: [a.id, b.id] }, 7);
  await add({ papel: 'personagem', speakerId: b.id, texto: '*espero a porta fechar* Pronto, agora dá pra falar. Alguém aqui sabe por que ' + nome(c) + ' tá tão estranha hoje?', presentIds: [a.id, b.id] }, 8);
  location.hash = '${destino}'.replace('ID', gid);
  await new Promise(r => setTimeout(r, 1500));
  ${extra}
})()`;
const clicar = (seletor, espera = 900) => `await new Promise(r => setTimeout(r, ${espera})); document.querySelector('${seletor}').click();`;
const novoGrupo = `
  await new Promise(r => setTimeout(r, 600));
  const ps = document.querySelectorAll('.elenco .pessoa');
  for (const i of [0, 1, 2]) { ps[i].click(); await new Promise(r => setTimeout(r, 150)); }
  const sit = document.querySelector('textarea');
  sit.value = '{user} chega no Bar do Porto numa sexta de chuva e encontra os três discutindo quem vai pagar a conta.';
  sit.dispatchEvent(new Event('input', { bubbles: true }));`;
// 8.1.0: three scenes (one with a cover, stages and two slots) and, for the chat, a play of the first one.
const montarCenas = (destino, extra = '', jogar = false) => `(async () => {
  await new Promise(r => setTimeout(r, 1500));
  try {
  const S = await import('/src/dados/scenes.ts');
  const T = await import('/src/dados/tipos.ts');
  const R = await import('/src/dados/repositorio.ts');
  const todos = (await R.listarPersonagens()).filter((p) => p.avatar);
  const blob = await (await fetch('/avatares/caspian-rook.webp')).blob();
  const cover = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
  const farol = await S.saveScene(T.completeScene({ title: 'A luz do farol', summary: 'O farol da ilha apagou e alguém precisa subir antes do navio chegar.', text: '{char1} e {user} sobem a escada do farol no meio da tempestade, enquanto {char2} segura a porta lá embaixo. Alguma coisa apagou a luz de propósito.', roles: { char1: 'a faroleira', char2: 'o pescador desconfiado' }, stages: ['subir a escada', 'achar o que apagou a luz', 'acender o farol'], endCondition: 'a luz volta a girar', ambient: { place: 'farol da ilha', hour: '23:40', weather: 'tempestade' }, tags: ['mystery', 'horror'], cover, favorite: true }));
  await S.saveScene(T.completeScene({ title: 'Cheguei cedo demais', summary: 'Você chega uma hora antes na festa surpresa e todo mundo ainda está arrumando.', text: '{user} chega uma hora antes na festa surpresa de {aniversariante}. {char} ainda estão pendurando balão e entram em pânico.', tags: ['comedy', 'amigos'] }));
  await S.saveScene(T.completeScene({ title: 'Baile de máscaras', summary: 'Um baile, uma máscara e alguém que parece conhecer você.', text: '{char} tira {user} para dançar no baile de máscaras e jura que já se conheceram.', rating: 'romance', tags: ['romance'] }));
  window.__farol = farol;
  if (${jogar}) {
    const St = await import('/src/scenes/start.ts');
    const G = await import('/src/dados/groups.ts');
    const sc = await S.getScene(farol);
    const gid = await St.startPlay({ scene: sc, slots: { char1: todos[1].id, char2: todos[4].id }, rest: [], fields: {}, profileId: '', narrator: true }, { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'x', openai: '' }, tamanho: 'normal', sugestoes: false, simular: true });
    const conv = (await G.groupLines(gid))[0];
    const a = todos[1], b = todos[4];
    const t0 = Date.now() - 300000;
    const add = (m, i) => R.adicionarMensagem({ conversaId: conv.id, criadoEm: t0 + i * 20000, presentIds: [a.id, b.id], ...m });
    await add({ papel: 'personagem', narrator: true, texto: 'O vento bate a porta do farol. Lá em cima, a lâmpada está apagada, e a escada de ferro range a cada degrau.' }, 0);
    await add({ papel: 'personagem', speakerId: a.id, texto: '*acendo a lanterna e aponto para a escada* São cento e doze degraus. Fica atrás de mim e não solta o corrimão.' }, 1);
    await add({ papel: 'usuario', texto: 'Quem apagaria um farol numa noite dessas?' }, 2);
    await add({ papel: 'personagem', speakerId: b.id, texto: '*grito lá de baixo, segurando a porta* Alguém que quer aquele navio nas pedras! Andem logo!' }, 3);
    window.__gid = gid;
  }
  location.hash = '${destino}'.replace('GID', String(window.__gid)).replace('ID', String(window.__farol));
  await new Promise(r => setTimeout(r, 1500));
  ${extra}
  } catch (e) { return String(e && e.stack || e); }
})()`;
// 8.2.1: the default scenes, seeded by the Cenas tab itself; KEY is a catalog key, and a play of it can be started.
const montarPadrao = (destino, key = '', jogar = false) => `(async () => {
  await new Promise(r => setTimeout(r, 1200));
  try {
  location.hash = '#/cenas';
  await new Promise(r => setTimeout(r, 2500));
  const S = await import('/src/dados/scenes.ts');
  const all = await S.listScenes();
  const sc = all.find((x) => x.catalogKey === '${key}');
  if (${jogar}) {
    const St = await import('/src/scenes/start.ts');
    const G = await import('/src/dados/groups.ts');
    const R = await import('/src/dados/repositorio.ts');
    const todos = await R.listarPersonagens();
    const emrys = todos.find((p) => p.nome === 'Emrys Calloway');
    const gid = await St.startPlay({ scene: sc, slots: {}, rest: [emrys.id], fields: {}, profileId: '', narrator: false }, { modelo: 'claude-haiku-5-5', reserva: null, chaves: { anthropic: 'x', openai: '' }, tamanho: 'normal', sugestoes: false, simular: true });
    const conv = (await G.groupLines(gid))[0];
    const t0 = Date.now() - 300000;
    const add = (m, i) => R.adicionarMensagem({ conversaId: conv.id, criadoEm: t0 + i * 20000, presentIds: [emrys.id], ...m });
    await add({ papel: 'personagem', speakerId: emrys.id, texto: '*viro a plaquinha para fechado e apago metade das luzes* Com essa chuva você não vai a lugar nenhum. Senta aí, vou fazer uma coisa que não está no cardápio.' }, 0);
    await add({ papel: 'usuario', texto: 'Você faz isso com todo cliente que fica preso aqui?' }, 1);
    await add({ papel: 'personagem', speakerId: emrys.id, texto: '*rio baixo, sem tirar os olhos da xícara* Só com quem fica até a última mesa ser limpa. Então... só com você, até hoje.' }, 2);
    window.__gid = gid;
  }
  location.hash = '${destino}'.replace('GID', String(window.__gid)).replace('ID', String(sc ? sc.id : ''));
  await new Promise(r => setTimeout(r, 1800));
  } catch (e) { return String(e && e.stack || e); }
})()`;
if (soPadrao) {
  for (const [rotulo, w, h] of [['390', 390, 844], ['monitor-em-pe', 1080, 1920], ['3440', 3440, 1440]]) {
    await tela({ nome: `p01-biblioteca-${rotulo}`, w, h, hash: '#/', depois: montarPadrao('#/cenas') });
    await tela({ nome: `p02-ver-${rotulo}`, w, h, hash: '#/', depois: montarPadrao('#/cena/ID', 'o-namoro-de-mentira') });
    await tela({ nome: `p03-comecar-${rotulo}`, w, h, hash: '#/', depois: montarPadrao('#/jogarcena/ID', 'o-namoro-de-mentira') });
    await tela({ nome: `p04-jogando-${rotulo}`, w, h, hash: '#/', depois: montarPadrao('#/grupo/GID', 'depois-que-o-cafe-fecha', true) });
  }
  await tela({ nome: 'p04b-jogando-claro-390', w: 390, h: 844, hash: '#/', tema: 'claro', depois: montarPadrao('#/grupo/GID', 'depois-que-o-cafe-fecha', true) });
  ws.close();
  edge.kill();
  process.exit(0);
}

const telasDaCena = [
  ['390', 390, 844],
  ['monitor-em-pe', 1080, 1920],
  ['3440', 3440, 1440],
];
if (soCena) {
  for (const [rotulo, w, h] of telasDaCena) {
    await tela({ nome: `c01-biblioteca-${rotulo}`, w, h, hash: '#/', depois: montarCenas('#/cenas') });
    await tela({ nome: `c02-ver-${rotulo}`, w, h, hash: '#/', depois: montarCenas('#/cena/ID') });
    await tela({ nome: `c03-criar-${rotulo}`, w, h, hash: '#/', depois: montarCenas('#/editarcena/ID') });
    await tela({ nome: `c04-comecar-${rotulo}`, w, h, hash: '#/', depois: montarCenas('#/jogarcena/ID') });
    await tela({ nome: `c05-cena-${rotulo}`, w, h, hash: '#/', depois: montarCenas('#/grupo/GID', '', true) });
  }
  await tela({ nome: 'c05b-cena-claro-390', w: 390, h: 844, hash: '#/', tema: 'claro', depois: montarCenas('#/grupo/GID', '', true) });
  await tela({ nome: 'c03b-criar-vazio-390', w: 390, h: 1700, hash: '#/', depois: montarCenas('#/novacena') });
  ws.close();
  edge.kill();
  process.exit(0);
}

const telasDoGrupo = [
  ['390', 390, 844],
  ['monitor-em-pe', 1080, 1920],
  ['3440', 3440, 1440],
];
for (const [rotulo, w, h] of telasDoGrupo) {
  await tela({ nome: `g01-lista-${rotulo}`, w, h, hash: '#/', depois: montarGrupo('#/', `await new Promise(r => setTimeout(r, 900)); [...document.querySelectorAll('h2.secao')].find((x) => x.textContent.includes('Continuar'))?.scrollIntoView({ block: 'start' });`) });
  await tela({ nome: `g02-criar-${rotulo}`, w, h, hash: '#/', depois: irPara('#/novogrupo', novoGrupo) });
  await tela({ nome: `g03-chat-${rotulo}`, w, h, hash: '#/', depois: montarGrupo('#/grupo/ID') });
  await tela({ nome: `g04-assistir-${rotulo}`, w, h, hash: '#/', depois: montarGrupo('#/grupo/ID', clicar('button[title="Assistir"]')) });
  await tela({ nome: `g05-ligacao-${rotulo}`, w, h, hash: '#/', depois: montarGrupo('#/grupo/ID', clicar('button[title="Ligação em grupo"]')) });
}
await tela({ nome: 'g01b-menu-criar-390', w: 390, h: 844, hash: '#/', depois: irPara('#/', clicar('button[data-tour="criar"]')) });
await tela({ nome: 'g03b-chat-claro-390', w: 390, h: 844, hash: '#/', tema: 'claro', depois: montarGrupo('#/grupo/ID') });
if (soGrupo) {
  ws.close();
  edge.kill();
  process.exit(0);
}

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
