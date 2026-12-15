<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { dividirEmPartes } from '../ai/blocos';
  import { segmentos, stripAudioTags } from '../ai/formato';
  import { acharModelo } from '../ai/modelos';
  import { resolverNomes } from '../ai/prompt';
  import { ErroIA, type MensagemIA } from '../ai/tipos';
  import Avatar from '../componentes/Avatar.svelte';
  import ChatBackdrop from '../componentes/ChatBackdrop.svelte';
  import { tema } from '../estado/tema.svelte';
  import Dialogo from '../componentes/Dialogo.svelte';
  import FolhaDeDirecao from '../componentes/FolhaDeDirecao.svelte';
  import Icone from '../componentes/Icone.svelte';
  import PainelDev from '../componentes/PainelDev.svelte';
  import ChatMenu from '../componentes/ChatMenu.svelte';
  import CallScreen from '../componentes/CallScreen.svelte';
  import StoryLines from '../componentes/StoryLines.svelte';
  import Topo from '../componentes/Topo.svelte';
  import {
    branchLine,
    conversaDoPersonagem,
    deleteLine,
    estadoDe,
    lerPersona,
    listarMensagens,
    listLines,
    obterConversa,
    obterPersonagem,
    renameLine,
    restartStory,
    useLine,
    type StoryLine,
  } from '../dados/repositorio';
  import { completarPersona, type Conversa, type Mensagem, type Persona, type Personagem } from '../dados/tipos';
  import { config, iaPronta, opcoesDeIA, salvarConfig } from '../estado/config.svelte';
  import { finishText } from '../servicos/autocorrect';
  import { speak, stopVoice, voice } from '../ai/voice/voice.svelte';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { recordReply } from '../economia/wallet.svelte';
  import { playSound, soundForReply, storySound } from '../servicos/sounds';
  import { ir } from '../estado/rota.svelte';
  import { sideNav, togglePanel } from '../estado/sideNav.svelte';
  import {
    afterClimax,
    editarFalaDoUsuario,
    escolherVersao,
    garantirSecundarios,
    guardarFalaDoUsuario,
    montarPedido,
    organizarMemoriaLonga,
    podeRegerar,
    regerar,
    responder,
    tomarIniciativa,
    voltarUmaMensagem,
    type PedidoDeResposta,
    type RedoKind,
    type RedoStyle,
    type Resposta,
    MAX_REDO_REQUEST,
  } from '../servicos/conversa';
  import { copiarTexto } from '../servicos/copiar';
  import { acharDirecao, direcoesPermitidas } from '../servicos/direcao';
  import { deveCutucar, deveTomarIniciativa } from '../servicos/iniciativa';
  import { estagioAtual, estagiosDe } from '../servicos/relacionamento';
  import { searchMessages } from '../servicos/search';

  let { personagemId }: { personagemId: number } = $props();

  let personagem = $state<Personagem | null>(null);
  let conversa = $state<Conversa | null>(null);
  let persona = $state<Persona>(completarPersona(undefined));
  let mensagens = $state<Mensagem[]>([]);
  let texto = $state('');
  let gerando = $state(false);
  let parcial = $state('');
  let erro = $state<ErroIA | null>(null);
  // 9.0.3: what failed, so "Tentar de novo" repeats it (a refused +18 opening has no line of the person to answer).
  let falhou: ((p: PedidoDeResposta) => Promise<Resposta>) | null = null;
  let aviso = $state('');
  let nota = $state('');
  let memoriaNova = $state(false);
  let carregou = $state(false);
  let selecionada = $state<number | null>(null);
  let editando = $state<{ id: number; texto: string } | null>(null);
  let confirmacao = $state<{ tipo: 'editar' | 'voltar' | 'restart'; titulo: string; texto: string; confirmar: string } | null>(null);
  let devAberto = $state(false);
  let direcoesAberta = $state(false);
  /** A Direção escolhida e ainda não enviada: vai junto da próxima fala. */
  let direcaoPendente = $state<string | null>(null);
  let controle: AbortController | null = null;
  let rolagem: HTMLElement | undefined = $state();
  let campo: HTMLTextAreaElement | undefined = $state();
  let notaTimer: ReturnType<typeof setTimeout> | undefined;

  // ---------- long stories (3.0.0): only a slice of the messages is drawn ----------
  /** How many messages the screen draws at first, and how many more each time it reaches an end. */
  const PAGE = 80;
  const MORE = 60;
  /** First and last (exclusive) message drawn; `ate` null = up to the newest. */
  let de = $state(0);
  let ate = $state<number | null>(null);
  const fim = $derived(ate ?? mensagens.length);
  const visiveis = $derived(mensagens.slice(de, fim));
  let topo: HTMLElement | undefined = $state();
  let base: HTMLElement | undefined = $state();
  let carregandoMais = false;
  /** A message the search jumped to glows for a moment. */
  let achada = $state<number | null>(null);

  // Search in the history.
  let buscando = $state(false);
  let busca = $state('');
  let campoBusca: HTMLInputElement | undefined = $state();
  const resultados = $derived(buscando && busca.trim().length >= 2 ? searchMessages(mensagens, busca, (t) => nomeNaTela(t)) : []);

  // Lines of the story.
  let linhas = $state<StoryLine[]>([]);
  let linhasAbertas = $state(false);
  let menuAberto = $state(false);

  const ultima = $derived(mensagens.at(-1));
  const sugestoes = $derived(!gerando && !editando && ate === null && ultima?.papel === 'personagem' ? (ultima.sugestoes ?? []) : []);
  const pendente = $derived(!gerando && !editando && ultima?.papel === 'usuario');
  const partesAoVivo = $derived(parcial ? dividirEmPartes(parcial) : []);
  const regerarAgora = $derived(!gerando && !erro && !editando && podeRegerar(mensagens));
  const estado = $derived(conversa ? estadoDe(conversa) : null);
  const mostrarFaixa = $derived(!!personagem && personagem.relacionamento.ativo && personagem.relacionamento.visivel);
  const estagios = $derived(personagem ? estagiosDe(personagem) : []);
  const estagio = $derived(personagem && estado ? estagioAtual(personagem, estado) : null);
  const indiceDoEstagio = $derived(estagio ? estagios.findIndex((e) => e.nome === estagio.nome) : 0);
  const precisaDeChave = $derived(erro?.tipo === 'chave' || erro?.tipo === 'sem-chave');
  const direcoes = $derived(personagem ? direcoesPermitidas(personagem, persona) : []);
  const nomeDaDirecaoPendente = $derived(direcaoPendente ? (acharDirecao(direcaoPendente)?.nome ?? '') : '');

  // 7.0.0: the audio tags for the voice ([whispers]) never show on screen.
  const nomeNaTela = (t: string) => stripAudioTags(personagem ? resolverNomes(t, personagem, persona) : t);
  const podeResponder = () => iaPronta() || (config.dev && config.simularIA);
  /** A question near the end of her last line (a phone message counts too). */
  const endsAsking = (t: string) => /\?/.test(dividirEmPartes(t).map((p) => p.texto).join(' ').trim().slice(-140));

  // The stage bar glows once when the relationship moves forward.
  let stageFlash = $state(false);
  let stageFlashTimer: ReturnType<typeof setTimeout> | undefined;
  function flashStage() {
    stageFlash = false;
    clearTimeout(stageFlashTimer);
    requestAnimationFrame(() => {
      stageFlash = true;
      stageFlashTimer = setTimeout(() => (stageFlash = false), 1600);
    });
  }

  function avisarNota(t: string) {
    nota = t;
    clearTimeout(notaTimer);
    notaTimer = setTimeout(() => (nota = ''), 3500);
  }

  async function rolar() {
    await tick();
    if (rolagem) rolagem.scrollTop = rolagem.scrollHeight;
  }

  async function recarregar() {
    if (conversa?.id == null) return;
    const antes = mensagens.length;
    mensagens = await listarMensagens(conversa.id);
    if (ate === null) {
      // Following the newest: keep the slice short so a long session never draws thousands
      // (but never while the person is reading further up).
      const noFim = !rolagem || rolagem.scrollHeight - rolagem.scrollTop - rolagem.clientHeight < 240;
      if (antes === 0 || de > mensagens.length || (noFim && mensagens.length - de > PAGE * 2)) de = Math.max(0, mensagens.length - PAGE);
    } else if (ate > mensagens.length) ate = null;
  }

  async function carregarLinhas() {
    if (personagem?.id == null) return;
    linhas = await listLines(personagem.id);
  }

  /** Back to the newest messages (after a search jump, or when sending). */
  async function irParaOFim() {
    ate = null;
    de = Math.max(0, mensagens.length - PAGE);
    await rolar();
  }

  /** Draws older messages above, keeping what is on screen in place. */
  async function carregarAnteriores() {
    if (carregandoMais || de === 0 || !rolagem) return;
    carregandoMais = true;
    const altura = rolagem.scrollHeight;
    const pos = rolagem.scrollTop;
    de = Math.max(0, de - MORE);
    await tick();
    rolagem.scrollTop = pos + (rolagem.scrollHeight - altura);
    carregandoMais = false;
  }

  /** After a search jump: draws newer messages below. */
  async function carregarPosteriores() {
    if (carregandoMais || ate === null) return;
    carregandoMais = true;
    const novo = ate + MORE;
    ate = novo >= mensagens.length ? null : novo;
    await tick();
    carregandoMais = false;
  }

  // Reaching the top (or the bottom, after a jump) loads more on its own.
  $effect(() => {
    if (!rolagem) return;
    const alvoTopo = topo;
    const alvoBase = base;
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          if (e.target === alvoTopo) void carregarAnteriores();
          else if (e.target === alvoBase) void carregarPosteriores();
        }
      },
      { root: rolagem, rootMargin: '400px 0px' },
    );
    if (alvoTopo) obs.observe(alvoTopo);
    if (alvoBase) obs.observe(alvoBase);
    return () => obs.disconnect();
  });

  function abrirBusca() {
    buscando = true;
    void tick().then(() => campoBusca?.focus());
  }

  function fecharBusca() {
    buscando = false;
    busca = '';
  }

  /** Jumps to a message found by the search: draws the messages around it and scrolls there. */
  async function irPara(index: number, id: number | undefined) {
    fecharBusca();
    de = Math.max(0, index - 30);
    const ateNovo = index + 50;
    ate = ateNovo >= mensagens.length ? null : ateNovo;
    await tick();
    const el = rolagem?.querySelector(`[data-id="${id}"]`);
    el?.scrollIntoView({ block: 'center' });
    achada = id ?? null;
    setTimeout(() => {
      if (achada === id) achada = null;
    }, 2200);
  }

  onMount(async () => {
    const p = await obterPersonagem(personagemId);
    if (!p) {
      ir({ tela: 'lista' });
      return;
    }
    personagem = p;
    persona = await lerPersona();
    conversa = await conversaDoPersonagem(p);
    await recarregar();
    carregou = true;
    await rolar();
    void carregarLinhas();
    await talvezVolta();
    // 9.0.0: a +18 conversation starts empty and the character writes first.
    if (conversa.adult && !mensagens.length && podeResponder()) await executar((p) => tomarIniciativa(p, 'abertura'));
    // As pessoas ao redor da história nascem uma vez por conversa, em segundo plano.
    if (podeResponder() && conversa.secundarios === undefined) void garantirSecundarios({ personagem: p, conversa, opcoes: opcoesDeIA() });
    // Old or imported stories get their chapters written in the background (3.0.0).
    if (podeResponder()) void organizarMemoriaLonga({ personagem: p, conversa, opcoes: opcoesDeIA() });
  });

  // Quem fala sozinha: depois de umas horas parada a personagem escreve ao abrir (acima),
  // e com o app aberto e a conversa esfriando ela puxa assunto uma vez só (aqui).
  onMount(() => {
    const relogio = setInterval(() => {
      if (!personagem || !conversa) return;
      const pode = deveCutucar({
        agora: Date.now(),
        falas: mensagens.map((m) => ({ id: m.id, papel: m.papel, criadoEm: m.criadoEm, iniciativa: m.iniciativa, asked: m.papel === 'personagem' && endsAsking(m.texto) })),
        iniciativaEm: estadoDe(conversa).iniciativaEm,
        declinedAfterId: estadoDe(conversa).declinedAfterId,
        abaVisivel: document.visibilityState === 'visible',
        podeResponder: podeResponder(),
        gerando: gerando || emLigacao,
        digitando: texto.trim().length > 0 || editando !== null,
      });
      if (pode) void executar((p) => tomarIniciativa(p, 'cutucada'), { silencioso: true });
    }, 10_000);
    return () => clearInterval(relogio);
  });

  async function climaxChoice(choice: 'round' | 'end') {
    if (!conversa) return;
    await afterClimax(conversa, choice);
    conversa = { ...conversa };
    avisarNota(choice === 'round' ? 'Mais uma rodada.' : 'Encerrado. A conversa continua quando você quiser.');
  }

  async function talvezVolta() {
    if (!personagem || !conversa || !podeResponder()) return;
    const quando = deveTomarIniciativa({
      agora: Date.now(),
      atualizadaEm: conversa.atualizadaEm,
      iniciativaEm: estadoDe(conversa).iniciativaEm,
      declinedAfterId: estadoDe(conversa).declinedAfterId,
      falas: mensagens.map((m) => ({ id: m.id, papel: m.papel, criadoEm: m.criadoEm, iniciativa: m.iniciativa })),
    });
    if (quando) await executar((p) => tomarIniciativa(p, 'volta'), { silencioso: true });
  }

  /** 9.0.3: answers the person's last line; otherwise opens the +18 chat again, or repeats what failed. */
  function tentarDeNovo() {
    if (ultima?.papel === 'usuario') void executar((p) => responder(p));
    else if (conversa?.adult && !mensagens.length) void executar((p) => tomarIniciativa(p, 'abertura'));
    else if (falhou) void executar(falhou);
    else erro = null;
  }

  /** O que toda geração tem em comum: marcar que está gerando, tratar erro, recarregar e avisar. */
  async function executar(fazer: (p: PedidoDeResposta) => Promise<Resposta>, opcoes: { silencioso?: boolean } = {}) {
    if (!personagem || !conversa || gerando) return;
    gerando = true;
    parcial = '';
    selecionada = null;
    if (!opcoes.silencioso) {
      erro = null;
      aviso = '';
    }
    controle = new AbortController();
    rolar();
    const effectBefore = estado?.sceneEffect ?? '';
    try {
      const r = await fazer({
        personagem,
        conversa,
        opcoes: opcoesDeIA(),
        signal: controle.signal,
        onTexto: (p) => {
          parcial = p;
          rolar();
        },
        aoAtualizarMemoria: () => {
          memoriaNova = true;
        },
      });
      await recarregar();
      playSound(soundForReply(r.mensagem.texto, !!r.mensagem.iniciativa));
      // 6.8.0: the story moved (closer, more distant, a storm came in)? A second sound right after.
      const after = storySound(mostrarFaixa ? r.passo : 0, effectBefore, estado?.sceneEffect ?? '');
      if (after) playSound(after, 0.38);
      // 6.6.0: the new reply already comes out loud, if the person asked for it.
      if (config.vozAuto && config.voz !== 'off' && personagem) void ouvir(r.mensagem);
      // 6.0.0: today's missions and the achievements count on the device.
      recordReply(personagem?.id);
      if (r.trocou) aviso = `Esta resposta veio do ${acharModelo(r.modelo)?.nome ?? r.modelo}. ${r.motivoDaTroca ?? ''}`.trim();
      if (r.passo !== 0 && mostrarFaixa && estagio) {
        avisarNota(r.passo > 0 ? `Vocês agora são: ${estagio.nome}` : `Voltaram a ser: ${estagio.nome}`);
        if (r.passo > 0) flashStage();
      }
    } catch (e) {
      if (e instanceof ErroIA && e.tipo === 'cancelado') {
        // O usuário parou: a fala dele continua guardada e dá para tentar de novo.
      } else if (opcoes.silencioso) {
        // Ninguém pediu esta fala: se falhar, a conversa segue como estava.
        console.warn('[chat] a iniciativa da personagem falhou:', e);
      } else {
        console.warn('[chat] erro ao gerar resposta:', e);
        erro = e instanceof ErroIA ? e : new ErroIA('pedido', 'Algo deu errado ao responder. Tente de novo.');
        falhou = fazer;
        playSound('error');
      }
    } finally {
      gerando = false;
      parcial = '';
      controle = null;
      rolar();
    }
  }

  async function enviar(fala: string) {
    const t = fala.trim();
    // Só a Direção, sem fala nenhuma, também vale: a fala vira reticências e a história segue.
    if ((!t && !direcaoPendente) || gerando || !personagem || !conversa) return;
    const direcao = direcaoPendente ?? undefined;
    texto = '';
    direcaoPendente = null;
    ajustarAltura();
    if (ate !== null) await irParaOFim();
    await guardarFalaDoUsuario(conversa, t || '...', direcao);
    playSound('send');
    await recarregar();
    await executar((p) => responder(p));
  }

  function escolherDirecao(id: string) {
    direcaoPendente = id;
    direcoesAberta = false;
    campo?.focus();
  }

  function parar() {
    controle?.abort();
  }

  // ---------- ações sobre as mensagens ----------

  function selecionar(m: Mensagem) {
    if (m.id == null || editando) return;
    selecionada = selecionada === m.id ? null : m.id;
  }

  function aoTeclarNaMensagem(e: KeyboardEvent, m: Mensagem) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selecionar(m);
    }
  }

  // Leaving the conversation stops the voice.
  onMount(() => () => stopVoice());

  /** 6.6.0: reads a character's message out loud with the voice chosen in the settings. */
  function ouvir(m: Mensagem) {
    if (!personagem) return;
    // The voice gets the text with the audio tags (ElevenLabs reads them; the others drop them).
    return speak(`msg-${m.id}`, resolverNomes(m.texto, personagem, persona), personagem, config.voz, { openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() }, { soundEffects: config.vozEfeitos });
  }

  async function copiar(m: Mensagem) {
    const t = dividirEmPartes(nomeNaTela(m.texto))
      .map((p) => p.texto)
      .join('\n\n');
    selecionada = null;
    avisarNota((await copiarTexto(t)) ? 'Copiado.' : 'Não consegui copiar neste navegador.');
  }

  function comecarEdicao(m: Mensagem) {
    if (m.id == null || gerando) return;
    editando = { id: m.id, texto: m.texto };
    selecionada = null;
  }

  function salvarEdicao() {
    if (!editando || !editando.texto.trim()) return;
    const i = mensagens.findIndex((m) => m.id === editando!.id);
    const depois = i < 0 ? 0 : mensagens.length - 1 - i;
    if (depois > 0) {
      confirmacao = {
        tipo: 'editar',
        titulo: 'Reescrever esta fala?',
        texto: `As ${depois} mensagens que vieram depois dela vão ser apagadas, e ${personagem?.nome ?? 'a personagem'} responde de novo a partir daqui.`,
        confirmar: 'Reescrever',
      };
    } else {
      void aplicarEdicao();
    }
  }

  async function aplicarEdicao() {
    const e = editando;
    confirmacao = null;
    if (!e || !conversa) return;
    editando = null;
    try {
      await editarFalaDoUsuario(conversa, e.id, e.texto);
    } catch (x) {
      avisarNota(x instanceof Error ? x.message : 'Não consegui editar a fala.');
      return;
    }
    await recarregar();
    await executar((p) => responder(p));
  }

  function pedirVoltar() {
    if (gerando) return;
    confirmacao = {
      tipo: 'voltar',
      titulo: 'Apagar a última mensagem?',
      texto: 'Ela some da conversa, e o que ela tinha mudado (lugar, clima, relação) volta ao que era.',
      confirmar: 'Apagar',
    };
  }

  async function aplicarVoltar() {
    confirmacao = null;
    selecionada = null;
    if (!conversa) return;
    await voltarUmaMensagem(conversa);
    playSound('delete');
    erro = null;
    aviso = '';
    await recarregar();
  }

  function askRestart() {
    if (gerando || !personagem) return;
    confirmacao = {
      tipo: 'restart',
      titulo: 'Recomeçar a história?',
      texto: `A conversa inteira com ${personagem.nome} e o que ela sabe de você são apagados, e a história abre de novo do começo. A ficha do personagem continua igual.`,
      confirmar: 'Recomeçar',
    };
  }

  async function applyRestart() {
    confirmacao = null;
    if (!personagem) return;
    selecionada = null;
    editando = null;
    direcaoPendente = null;
    erro = null;
    aviso = '';
    conversa = await restartStory(personagem);
    mensagens = [];
    ate = null;
    await recarregar();
    await rolar();
    void carregarLinhas();
    if (conversa.adult && !mensagens.length && podeResponder()) await executar((p) => tomarIniciativa(p, 'abertura'));
    if (podeResponder()) void garantirSecundarios({ personagem, conversa, opcoes: opcoesDeIA() });
  }

  function confirmar() {
    if (confirmacao?.tipo === 'editar') void aplicarEdicao();
    else if (confirmacao?.tipo === 'restart') void applyRestart();
    else void aplicarVoltar();
  }

  // ---------- lines of the story (3.0.0) ----------

  /**
   * "Try something different from here": a new line that shares the story up to this message.
   * From one of her lines, the person writes the next move; from one of the person's lines, the
   * line starts right before it and the old text comes back in the field to be rewritten.
   */
  async function tentarDiferente(m: Mensagem) {
    if (!conversa || gerando || m.id == null) return;
    selecionada = null;
    const i = mensagens.findIndex((x) => x.id === m.id);
    const corte = m.papel === 'usuario' ? mensagens[i - 1] : m;
    if (!corte?.id) return;
    const n = linhas.length + 1;
    try {
      conversa = await branchLine(conversa, corte.id, `Linha ${n}`);
    } catch (e) {
      avisarNota(e instanceof Error ? e.message : 'Não consegui abrir a linha nova.');
      return;
    }
    mensagens = [];
    ate = null;
    erro = null;
    aviso = '';
    await recarregar();
    await carregarLinhas();
    await rolar();
    if (m.papel === 'usuario') {
      texto = m.texto;
      await tick();
      ajustarAltura();
      campo?.focus();
    }
    avisarNota(`Linha ${n} aberta a partir daqui. A outra continua salva em Linhas.`);
  }

  async function usarLinha(id: number) {
    linhasAbertas = false;
    const c = await obterConversa(id);
    if (!c || !personagem) return;
    await useLine(id);
    conversa = c;
    mensagens = [];
    ate = null;
    erro = null;
    aviso = '';
    selecionada = null;
    await recarregar();
    await carregarLinhas();
    await rolar();
    if (podeResponder()) void organizarMemoriaLonga({ personagem, conversa, opcoes: opcoesDeIA() });
  }

  async function renomearLinha(id: number, title: string) {
    await renameLine(id, title);
    if (conversa?.id === id) conversa = { ...conversa, title: title.trim() || undefined };
    await carregarLinhas();
  }

  async function apagarLinha(id: number) {
    if (linhas.length <= 1) return;
    await deleteLine(id);
    await carregarLinhas();
    if (conversa?.id === id) {
      const proxima = linhas[0]?.conversa.id;
      if (proxima != null) await usarLinha(proxima);
    }
    avisarNota('Linha apagada.');
  }

  // 6.7.0: the redo choices (another version, shorter, longer, more feeling, the person's own way).
  const REDO_CHOICES: { kind: RedoKind; label: string }[] = [
    { kind: 'outra', label: 'Outra versão' },
    { kind: 'curta', label: 'Mais curta' },
    { kind: 'longa', label: 'Mais longa' },
    { kind: 'emocao', label: 'Com mais emoção' },
    { kind: 'personalizada', label: 'Do meu jeito...' },
  ];
  let redoOpen = $state(false);
  let redoAsking = $state(false);
  let redoText = $state('');

  function pedirRegerar(style?: RedoStyle) {
    if (!regerarAgora) return;
    redoOpen = false;
    redoAsking = false;
    redoText = '';
    void executar((p) => regerar(p, {}, style));
  }

  function escolherRegerar(kind: RedoKind) {
    if (kind === 'personalizada') {
      redoAsking = true;
      return;
    }
    pedirRegerar({ kind });
  }

  /** 6.7.0: back to the first version, the one that came before any redo. */
  async function voltarAOriginal(m: Mensagem) {
    if (!(m.variantes?.length)) return;
    await escolherVersao(m, 0);
    playSound('version');
    await recarregar();
  }

  // 7.3.0: a voice call with the character (CallScreen).
  let emLigacao = $state(false);

  function ligar() {
    if (!personagem || !conversa || gerando || emLigacao) return;
    stopVoice();
    emLigacao = true;
  }

  async function desligar() {
    emLigacao = false;
    await recarregar();
  }

  /** 6.7.0: the speaker in the top bar turns reading the replies out loud on and off. */
  function alternarVozAuto() {
    config.vozAuto = !config.vozAuto;
    if (config.vozAuto && config.voz === 'off') config.voz = 'local';
    if (!config.vozAuto) stopVoice();
    salvarConfig();
  }

  async function trocarVersao(m: Mensagem, passo: -1 | 1) {
    const lista = m.variantes ?? [];
    const atual = lista.lastIndexOf(m.texto);
    const novo = atual + passo;
    if (novo < 0 || novo >= lista.length) return;
    await escolherVersao(m, novo);
    playSound('version');
    await recarregar();
  }

  // ---------- campo de texto ----------

  function aoTeclar(e: KeyboardEvent) {
    // No computador, Enter envia e Shift+Enter quebra a linha; no celular, Enter quebra a linha.
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      enviar(texto);
    }
  }

  function ajustarAltura() {
    if (!campo) return;
    campo.style.height = 'auto';
    campo.style.height = `${Math.min(campo.scrollHeight, 140)}px`;
  }

  async function pedidoParaOPainel(): Promise<MensagemIA[]> {
    if (!personagem || !conversa) return [];
    return montarPedido({ personagem, conversa, opcoes: opcoesDeIA() });
  }
</script>

<!-- *action* in italics, (thought) softer, {outside the story} as a small tag: same on both sides. -->
{#snippet falaDesenhada(texto: string)}{#each segmentos(texto) as s}{#if s.tipo === 'acao'}<em>{s.texto}</em>{:else if s.tipo === 'pensamento'}<span class="pensamento">{s.texto}</span>{:else if s.tipo === 'fora'}<span class="fora" title="Fora da história">{s.texto}</span>{:else}{s.texto}{/if}{/each}{/snippet}

<main class="tela" class:painel-fechado={sideNav.panelCollapsed} use:autocorrect={() => config.autocorrect}>
  <div class="coluna">
  <ChatBackdrop mode={config.background} effects={config.effects} avatar={personagem?.avatar ?? null} {estado} genres={personagem?.genres ?? []} theme={tema.atual} />
  <Topo comVoltar>
    {#snippet esquerda()}
      {#if personagem}
        <Avatar nome={personagem.nome} tamanho={44} online imagem={personagem.avatar} />
        <div class="quem">
          <h1 class="nome">{personagem.nome}</h1>
          <p class="papel">{personagem.papel}</p>
        </div>
      {/if}
    {/snippet}
    {#snippet acoes()}
      {#if config.dev}
        <button class="botao-icone dev" type="button" onclick={() => (devAberto = true)} aria-label="Ferramentas de desenvolvedor">dev</button>
      {/if}
      <!-- Search stays in the top bar on every screen size; the rest is in the "more" sheet (phone) or the side panel (wide screens). -->
      <button class="botao-icone" data-tour="ligar" type="button" onclick={ligar} aria-label={`Ligar para ${personagem?.nome ?? 'o personagem'}`} title="Ligar" disabled={!carregou || gerando || !podeResponder()}><Icone nome="telefone" /></button>
      <button class="botao-icone voz-auto" class:ligada={config.vozAuto && config.voz !== 'off'} type="button" onclick={alternarVozAuto} aria-pressed={config.vozAuto && config.voz !== 'off'} aria-label={config.vozAuto && config.voz !== 'off' ? 'Parar de falar as respostas sozinho' : 'Falar as respostas sozinho'} title={config.vozAuto && config.voz !== 'off' ? 'Falando as respostas sozinho (toque para desligar)' : 'Falar as respostas sozinho'}><Icone nome="falar" /></button>
      <button class="botao-icone so-largo" data-tour="buscar" type="button" onclick={abrirBusca} aria-label="Procurar na conversa" title="Procurar na conversa" disabled={!carregou}><Icone nome="lupa" /></button>
      <span class="acoes-do-topo">
        <button class="botao-icone" data-tour="mais" class:novo={memoriaNova} type="button" onclick={() => { void carregarLinhas(); menuAberto = true; }} aria-label="Mais opções" title="Mais opções"><Icone nome="pontos" /></button>
      </span>
    {/snippet}
  </Topo>

  {#if mostrarFaixa && estagio}
    <div class="faixa" class:brilha={stageFlash} aria-label={`Estágio da relação: ${estagio.nome}`}>
      <span class="estagio">{estagio.nome}</span>
      <span class="pontos" aria-hidden="true">
        {#each estagios as _, i}<i class:aceso={i <= indiceDoEstagio}></i>{/each}
      </span>
    </div>
  {/if}

  {#if buscando}
    <div class="busca" role="search">
      <Icone nome="lupa" tamanho={18} />
      <input
        class="busca-campo"
        type="search"
        bind:value={busca}
        bind:this={campoBusca}
        placeholder="Procurar na conversa"
        aria-label="Procurar na conversa"
        onkeydown={(e) => {
          if (e.key === 'Escape') fecharBusca();
        }}
      />
      <button class="fechar-busca" type="button" onclick={fecharBusca} aria-label="Fechar a busca"><Icone nome="x" /></button>
    </div>
    {#if busca.trim().length >= 2}
      <div class="resultados" aria-label="Resultados da busca">
        {#if resultados.length === 0}
          <p class="sem-resultado">Nada com "{busca.trim()}" nesta linha da história.</p>
        {:else}
          <p class="contagem">{resultados.length >= 60 ? 'As 60 mais recentes' : `${resultados.length} ${resultados.length === 1 ? 'mensagem' : 'mensagens'}`}</p>
          <ul>
            {#each resultados as r (r.mensagem.id)}
              <li>
                <button type="button" onclick={() => irPara(r.index, r.mensagem.id)}>
                  <span class="quem-disse">{r.mensagem.papel === 'usuario' ? (persona.nome.trim() || 'Você') : personagem?.nome}</span>
                  <span class="trecho">{#each r.parts as part}{#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}</span>
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}
  {/if}

  <section class="conversa" bind:this={rolagem} role="log" aria-live="polite" aria-label={personagem ? `Conversa com ${personagem.nome}` : 'Conversa'}>
    {#if de > 0}
      <div bind:this={topo} class="mais">
        <button class="botao-texto" type="button" onclick={carregarAnteriores}>Mensagens anteriores ({de})</button>
      </div>
    {:else if carregou && mensagens.some((m) => m.papel === 'usuario')}
      <!-- On the phone the top bar has no room left: restarting lives at the beginning of the story. -->
      <button class="recomecar-inicio" type="button" onclick={askRestart} disabled={gerando}><Icone nome="restart" tamanho={16} /> Recomeçar a história</button>
    {/if}
    {#if de === 0 && carregou}
      <!-- Anthropic's usage policy asks consumer chatbots to say it is an AI, at least at the start of each chat. -->
      <p class="aviso-ia">Você está conversando com uma IA. Tudo aqui é ficção.</p>
    {/if}
    {#each visiveis as m, j (m.id)}
      {@const i = de + j}
      {@const ehUltima = i === mensagens.length - 1}
      {@const aberta = selecionada === m.id}
      <div class="msg {m.papel}" class:achada={achada === m.id} data-id={m.id}>
        {#if editando && editando.id === m.id}
          <div class="edicao">
            <textarea class="ui-campo" rows="3" bind:value={editando.texto} aria-label="Editar a sua fala"></textarea>
            <div class="acoes">
              <button class="acao principal" type="button" onclick={salvarEdicao} disabled={!editando.texto.trim()}>Reenviar</button>
              <button class="acao" type="button" onclick={() => (editando = null)}>Cancelar</button>
            </div>
          </div>
        {:else}
          <div class="grupo" data-tour={m.papel !== 'usuario' && !visiveis.slice(0, j).some((x) => x.papel !== 'usuario') ? 'mensagem' : undefined} role="button" tabindex="0" aria-label="Opções desta mensagem" aria-expanded={aberta} onclick={() => selecionar(m)} onkeydown={(e) => aoTeclarNaMensagem(e, m)}>
            {#if m.papel === 'usuario'}
              <div class="balao usuario">
                {#if m.ligacao}<span class="rotulo-direcao">Na ligação</span>{/if}{#if m.direcao && acharDirecao(m.direcao)}<span class="rotulo-direcao">Direção: {acharDirecao(m.direcao)?.nome}</span>{/if}{@render falaDesenhada(nomeNaTela(m.texto))}
              </div>
            {:else}
              {#if m.ligacao}<span class="rotulo-ligacao"><Icone nome="telefone" tamanho={14} /> Na ligação</span>{/if}
              {#each dividirEmPartes(nomeNaTela(m.texto)) as parte}
                {#if parte.tipo === 'celular'}
                  <div class="balao celular">
                    <span class="rotulo">Mensagem de celular</span>{parte.texto}
                  </div>
                {:else if parte.tipo === 'foto'}
                  <div class="balao foto">
                    <span class="rotulo"><Icone nome="camera" tamanho={14} /> Foto</span>{parte.texto}
                  </div>
                {:else}
                  <div class="balao bot">
                    {@render falaDesenhada(parte.texto)}
                  </div>
                {/if}
              {/each}
            {/if}
          </div>

          {#if aberta || (ehUltima && m.papel === 'personagem' && regerarAgora)}
            <div class="acoes">
              {#if m.papel === 'personagem' && (m.variantes?.length ?? 0) > 1}
                {@const lista = m.variantes ?? []}
                {@const atual = lista.lastIndexOf(m.texto)}
                <span class="versoes">
                  <button class="acao" type="button" onclick={() => trocarVersao(m, -1)} disabled={atual <= 0} aria-label="Versão anterior">‹</button>
                  <span>{atual + 1}/{lista.length}</span>
                  <button class="acao" type="button" onclick={() => trocarVersao(m, 1)} disabled={atual >= lista.length - 1} aria-label="Próxima versão">›</button>
                </span>
                {#if atual > 0}
                  <button class="acao" type="button" onclick={() => voltarAOriginal(m)} disabled={gerando}>Voltar à original</button>
                {/if}
              {/if}
              {#if ehUltima && m.papel === 'personagem' && regerarAgora}
                <button class="acao" class:principal={redoOpen} type="button" aria-expanded={redoOpen} aria-controls="regerar-opcoes" onclick={() => { redoOpen = !redoOpen; redoAsking = false; }}><Icone nome="tentar" tamanho={16} /> Regerar</button>
              {/if}
              {#if aberta}
                {#if m.papel === 'personagem' && config.voz !== 'off'}
                  {#if voice.speaking === `msg-${m.id}` || voice.preparing === `msg-${m.id}`}
                    <button class="acao" type="button" onclick={stopVoice}><Icone nome="parar" tamanho={16} /> {voice.preparing === `msg-${m.id}` ? 'Preparando a voz...' : 'Parar'}</button>
                  {:else}
                    <button class="acao" type="button" onclick={() => ouvir(m)}><Icone nome="falar" tamanho={16} /> Ouvir</button>
                  {/if}
                {/if}
                <button class="acao" type="button" onclick={() => copiar(m)}>Copiar</button>
                {#if m.papel === 'usuario'}
                  <button class="acao" type="button" onclick={() => comecarEdicao(m)} disabled={gerando}>Editar</button>
                {/if}
                {#if ehUltima && mensagens.length > 1}
                  <button class="acao" type="button" onclick={pedirVoltar} disabled={gerando}>Voltar uma mensagem</button>
                {/if}
                {#if !ehUltima && (m.papel === 'personagem' || i > 0)}
                  <button class="acao" type="button" onclick={() => tentarDiferente(m)} disabled={gerando}><Icone nome="ramo" tamanho={16} /> Tentar diferente daqui</button>
                {/if}
              {/if}
            </div>
            {#if redoOpen && ehUltima && m.papel === 'personagem' && regerarAgora}
              <div class="regerar-opcoes" id="regerar-opcoes">
                {#if !redoAsking}
                  <p class="regerar-titulo">Como você quer a nova versão? A de agora fica guardada.</p>
                  <div class="acoes">
                    {#each REDO_CHOICES as c (c.kind)}
                      <button class="acao" type="button" onclick={() => escolherRegerar(c.kind)}>{c.label}</button>
                    {/each}
                  </div>
                {:else}
                  <form
                    class="regerar-pedido"
                    onsubmit={(e) => {
                      e.preventDefault();
                      if (redoText.trim()) pedirRegerar({ kind: 'personalizada', request: redoText });
                    }}
                  >
                    <label class="regerar-titulo" for="regerar-texto">Do seu jeito: como deve ser a nova versão?</label>
                    <input id="regerar-texto" class="ui-campo" type="text" bind:value={redoText} maxlength={MAX_REDO_REQUEST} placeholder="mais ciumenta, fala do passado dela, termina com uma pergunta..." autocomplete="off" />
                    <div class="acoes">
                      <button class="acao" type="button" onclick={() => (redoAsking = false)}>Voltar</button>
                      <button class="acao principal" type="submit" disabled={!redoText.trim()}><Icone nome="tentar" tamanho={16} /> Regerar assim</button>
                    </div>
                  </form>
                {/if}
              </div>
            {/if}
          {/if}
        {/if}
      </div>
    {/each}

    {#if ate !== null}
      <div bind:this={base} class="mais">
        <button class="botao-texto" type="button" onclick={carregarPosteriores}>Mensagens seguintes</button>
      </div>
    {/if}

    {#if gerando}
      <div class="msg personagem">
        <div class="grupo">
          {#each partesAoVivo as parte}
            {#if parte.tipo === 'celular'}
              <div class="balao celular">
                <span class="rotulo">Mensagem de celular</span>{nomeNaTela(parte.texto)}
              </div>
            {:else if parte.tipo === 'foto'}
              <div class="balao foto">
                <span class="rotulo"><Icone nome="camera" tamanho={14} /> Foto</span>{nomeNaTela(parte.texto)}
              </div>
            {:else}
              <div class="balao bot">
                {@render falaDesenhada(nomeNaTela(parte.texto))}
              </div>
            {/if}
          {/each}
          {#if partesAoVivo.length === 0}
            <div class="digitando" aria-label={`${personagem?.nome ?? 'O personagem'} está digitando`}><i></i><i></i><i></i></div>
          {/if}
        </div>
      </div>
    {/if}

    {#if aviso}
      <p class="aviso-troca">{aviso}</p>
    {/if}
    {#if voice.error}
      <p class="aviso-troca" role="status">{voice.error} <a href="#/config">Abrir as configurações</a></p>
    {/if}

    {#if erro || pendente}
      <div class="erro" role="alert">
        <p>{erro ? erro.message : `${personagem?.nome ?? 'O personagem'} ainda não respondeu.`}</p>
        <div class="erro-acoes">
          {#if precisaDeChave}
            <a class="botao-texto" href="#/config">Abrir configurações</a>
          {/if}
          <button class="botao-texto" type="button" onclick={tentarDeNovo}><Icone nome="tentar" tamanho={16} /> Tentar de novo</button>
        </div>
      </div>
    {/if}
  </section>

  {#if ate !== null}
    <button class="ir-fim ui-botao" type="button" onclick={irParaOFim}>Ir para as mais recentes</button>
  {/if}

  {#if nota}
    <p class="nota" role="status">{nota}</p>
  {/if}

  {#if conversa?.adult && estado?.climax && !gerando}
    <!-- 9.0.0: after the climax and the aftermath, the person picks what comes next -->
    <div class="depois" role="group" aria-label="Depois do clímax">
      <button class="ui-botao principal" type="button" onclick={() => climaxChoice('round')}>Mais uma rodada</button>
      <button class="ui-botao" type="button" onclick={() => climaxChoice('end')}>Encerrar</button>
    </div>
  {/if}

  {#if sugestoes.length}
    <div class="sugestoes" data-tour="sugestoes" aria-label="Sugestões do que dizer">
      {#each sugestoes as s}
        <button class="chip" type="button" onclick={() => enviar(s)}>{nomeNaTela(s)}</button>
      {/each}
    </div>
  {/if}

  {#if direcaoPendente}
    <div class="pendente">
      <span>Direção: {nomeDaDirecaoPendente}</span>
      <button type="button" aria-label="Tirar a direção" onclick={() => (direcaoPendente = null)}><Icone nome="x" tamanho={16} /></button>
    </div>
  {/if}

  <form
    class="entrada"
    onsubmit={(e) => {
      e.preventDefault();
      // 6.5.0: the send button may not take the focus away (phones), so the last word is fixed here too.
      enviar(config.autocorrect ? finishText(texto) : texto);
    }}
  >
    <button class="direcao" data-tour="direcao" type="button" onclick={() => (direcoesAberta = true)} aria-label="Direção: empurrar a história" disabled={!carregou || gerando}><Icone nome="magia" /></button>
    <textarea
      class="campo"
      data-tour="chat-texto"
      data-corretor-enviar
      rows="1"
      placeholder={personagem ? `Escreva para ${personagem.nome}` : 'Escreva'}
      bind:value={texto}
      bind:this={campo}
      oninput={ajustarAltura}
      onkeydown={aoTeclar}
      aria-label="Sua mensagem"
      disabled={!carregou}
    ></textarea>
    {#if gerando}
      <button class="enviar" type="button" onclick={parar} aria-label="Parar a resposta"><Icone nome="parar" /></button>
    {:else}
      <button class="enviar" type="submit" aria-label="Enviar mensagem" disabled={!texto.trim() && !direcaoPendente}><Icone nome="enviar" /></button>
    {/if}
  </form>
  <p class="dica">Entre (parênteses) vai o que você pensa: {personagem?.nome ?? 'ela'} não ouve. Entre {'{chaves}'}, você fala com a IA fora da história.</p>
  </div>

  {#if personagem}
    <!-- Desktop only: who she is and where the story stands, beside the conversation. -->
    <aside class="painel" class:recolhido={sideNav.panelCollapsed} aria-label={`Sobre ${personagem.nome}`}>
      <div class="painel-cabeca">
        {#if !sideNav.panelCollapsed}<span>Detalhes</span>{/if}
        <button class="dobrar" type="button" onclick={togglePanel} aria-expanded={!sideNav.panelCollapsed} aria-label={sideNav.panelCollapsed ? 'Abrir os detalhes do personagem' : 'Recolher os detalhes do personagem'} title={sideNav.panelCollapsed ? 'Abrir os detalhes' : 'Recolher os detalhes'}>
          <Icone nome={sideNav.panelCollapsed ? 'voltar' : 'direita'} />
        </button>
      </div>

      {#if sideNav.panelCollapsed}
        <!-- Folded: the portrait and the shortcuts as icons. -->
        <div class="painel-icones">
          <button class="painel-avatar" type="button" onclick={togglePanel} aria-label="Abrir os detalhes do personagem" title={personagem.nome}>
            <Avatar nome={personagem.nome} tamanho={44} imagem={personagem.avatar} />
          </button>
          <a class="botao-redondo" href={`#/memoria/${personagemId}`} onclick={() => (memoriaNova = false)} aria-label="O que ela sabe de você" title="O que ela sabe de você"><Icone nome="caderno" /></a>
          <a class="botao-redondo" href={`#/editar/${personagemId}`} aria-label="Editar personagem" title="Editar personagem"><Icone nome="lapis" /></a>
          <button class="botao-redondo" type="button" onclick={askRestart} disabled={!carregou || gerando} aria-label="Recomeçar a história" title="Recomeçar a história"><Icone nome="restart" /></button>
        </div>
      {:else}
      <div class="retrato">
        {#if personagem.avatar}
          <img src={personagem.avatar} alt={`Retrato de ${personagem.nome}`} />
        {:else}
          <span aria-hidden="true">{personagem.nome.trim().charAt(0).toUpperCase()}</span>
        {/if}
      </div>
      <h2 class="painel-nome">{personagem.nome}</h2>
      <p class="painel-papel">{personagem.papel}</p>

      {#if estado && (estado.local || estado.clima || (personagem.tempoNarrativo && estado.hora))}
        <dl class="cena">
          {#if estado.local}<div><dt>Onde</dt><dd>{estado.local}</dd></div>{/if}
          {#if estado.clima}<div><dt>Clima</dt><dd>{estado.clima}</dd></div>{/if}
          {#if personagem.tempoNarrativo && estado.hora}<div><dt>Quando</dt><dd>Dia {estado.dia}, {estado.hora}</dd></div>{/if}
          {#if mostrarFaixa && estagio}<div><dt>Vocês</dt><dd>{estagio.nome}</dd></div>{/if}
        </dl>
      {/if}

      {#if personagem.descricao.trim()}
        <div class="objetivo">
          <h3>A história</h3>
          <p class="historia">{nomeNaTela(personagem.descricao)}</p>
        </div>
      {/if}

      {#if personagem.objetivo.trim()}
        <div class="objetivo">
          <h3>Seu objetivo</h3>
          <p>{nomeNaTela(personagem.objetivo)}</p>
        </div>
      {/if}

      <div class="painel-acoes">
        <a class="ui-botao" href={`#/memoria/${personagemId}`} onclick={() => (memoriaNova = false)}><Icone nome="caderno" tamanho={18} /> O que ela sabe de você</a>
        <a class="ui-botao" href={`#/editar/${personagemId}`}><Icone nome="lapis" tamanho={18} /> Editar personagem</a>
        {#if linhas.length > 1}
          <button class="ui-botao" type="button" onclick={() => { void carregarLinhas(); linhasAbertas = true; }}><Icone nome="ramo" tamanho={18} /> Linhas da história</button>
        {/if}
        <button class="ui-botao" type="button" onclick={askRestart} disabled={!carregou || gerando}><Icone nome="restart" tamanho={18} /> Recomeçar a história</button>
      </div>
      {/if}
    </aside>
  {/if}
</main>

<Dialogo
  aberto={!!confirmacao}
  titulo={confirmacao?.titulo ?? ''}
  texto={confirmacao?.texto ?? ''}
  confirmar={confirmacao?.confirmar ?? 'Confirmar'}
  perigo
  aoConfirmar={confirmar}
  aoCancelar={() => (confirmacao = null)}
/>

<ChatMenu
  aberto={menuAberto}
  {personagemId}
  {memoriaNova}
  comLinhas={linhas.length > 1}
  podeRecomecar={carregou && !gerando}
  aoLinhas={() => { menuAberto = false; linhasAbertas = true; }}
  aoBuscar={() => { menuAberto = false; abrirBusca(); }}
  aoRecomecar={() => { menuAberto = false; askRestart(); }}
  aoFechar={() => (menuAberto = false)}
/>

<StoryLines
  aberto={linhasAbertas}
  {linhas}
  atualId={conversa?.id ?? null}
  show={nomeNaTela}
  aoUsar={usarLinha}
  aoRenomear={renomearLinha}
  aoApagar={apagarLinha}
  aoFechar={() => (linhasAbertas = false)}
/>

<FolhaDeDirecao aberto={direcoesAberta} opcoes={direcoes} aoEscolher={escolherDirecao} aoFechar={() => (direcoesAberta = false)} />

<PainelDev aberto={devAberto} {conversa} carregarPedido={pedidoParaOPainel} aoFechar={() => (devAberto = false)} />

{#if emLigacao && personagem && conversa}
  <CallScreen {personagem} {conversa} {persona} onChanged={recarregar} onClose={desligar} />
{/if}

<style>
  .tela {
    height: 100%;
    max-width: 760px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .coluna {
    position: relative;
    isolation: isolate;
    display: flex;
    flex-direction: column;
    height: 100%;
    min-width: 0;
    overflow: hidden;
  }

  .acoes-do-topo {
    display: contents;
  }

  .so-pc,
  .painel {
    display: none;
  }

  .aviso-ia {
    margin: 0 auto var(--e-2);
    max-width: 34ch;
    text-align: center;
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .recomecar-inicio {
    align-self: center;
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px dashed var(--borda);
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .recomecar-inicio:hover:not(:disabled) {
    color: var(--texto-1);
    border-color: var(--texto-3);
  }

  .quem {
    flex: 1;
    min-width: 0;
  }

  .nome {
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
    line-height: 1.15;
  }

  .papel {
    margin: 0;
    font-size: var(--t-mini);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--texto-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .novo {
    border-color: var(--acento) !important;
    color: var(--acento) !important;
  }

  .dev {
    font-size: var(--t-mini);
    letter-spacing: 0.04em;
  }

  .faixa {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-3);
    padding: var(--e-2) var(--e-4);
    border-bottom: 1px solid var(--borda);
    font-size: var(--t-mini);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--texto-2);
  }

  .pontos {
    display: flex;
    gap: 5px;
  }

  .pontos i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    border: 1px solid var(--texto-3);
  }

  .pontos i.aceso {
    background: var(--acento);
    border-color: var(--acento);
  }

  /* ---------- search and long stories (3.0.0) ---------- */
  .busca {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-2) var(--e-2) var(--e-4);
    border-bottom: 1px solid var(--borda);
    background: var(--superficie);
    color: var(--texto-2);
    animation: entra-subindo 220ms var(--curva-saida) backwards;
  }

  .busca-campo {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    border: 0;
    background: transparent;
    color: var(--texto-1);
    font: inherit;
    font-size: 16px;
    outline: none;
  }

  .fechar-busca {
    flex: none;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--texto-2);
  }

  .fechar-busca:hover {
    background: var(--elevado);
    color: var(--texto-1);
  }

  .resultados {
    position: relative;
    z-index: 2;
    max-height: min(52dvh, 460px);
    overflow-y: auto;
    padding: var(--e-2) var(--e-3) var(--e-3);
    border-bottom: 1px solid var(--borda);
    background: var(--superficie);
    box-shadow: 0 12px 24px -12px rgb(0 0 0 / 0.45);
  }

  .resultados ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-1);
  }

  .resultados li button {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    min-height: 44px;
    padding: var(--e-2) var(--e-3);
    border: 0;
    border-radius: var(--raio-card);
    background: transparent;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    text-align: left;
  }

  .resultados li button:hover {
    background: var(--elevado);
  }

  .quem-disse {
    font-size: var(--t-mini);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--texto-3);
  }

  .trecho mark {
    background: color-mix(in srgb, var(--acento) 30%, transparent);
    color: var(--texto-1);
    border-radius: 3px;
  }

  .contagem,
  .sem-resultado {
    margin: var(--e-1) var(--e-3) var(--e-2);
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .mais {
    display: flex;
    justify-content: center;
  }

  .ir-fim {
    align-self: center;
    margin: 0 0 var(--e-2);
    animation: entra-subindo 220ms var(--curva-saida) backwards;
  }

  .msg .balao {
    outline: 3px solid transparent;
    outline-offset: 3px;
    transition: outline-color 600ms var(--curva-saida);
  }

  .msg.achada .balao {
    outline-color: var(--acento);
    transition-duration: 120ms;
  }

  .conversa {
    flex: 1;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--e-3);
    padding: var(--e-4);
    overscroll-behavior: contain;
  }

  .msg {
    display: flex;
    flex-direction: column;
    gap: var(--e-1);
    max-width: 84%;
  }

  .msg.usuario {
    align-self: flex-end;
    align-items: flex-end;
  }

  .msg.personagem {
    align-self: flex-start;
    align-items: flex-start;
  }

  .grupo {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    max-width: 100%;
    cursor: pointer;
  }

  .msg.usuario .grupo {
    align-items: flex-end;
  }

  .balao {
    max-width: 100%;
    padding: var(--e-3) var(--e-4);
    border-radius: var(--balao-raio);
    font-size: var(--t-corpo);
    line-height: 1.45;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    animation: entra var(--mov-normal) var(--curva) both;
  }

  /* Colours and corners come from app.css, where the bubble style bought in the shop changes them. */
  .balao.bot {
    background: var(--balao-bot-fundo);
    border: 1px solid var(--borda);
    border-bottom-left-radius: var(--balao-ponta);
  }

  .balao.usuario {
    background: var(--balao-usuario-fundo);
    color: var(--balao-usuario-texto);
    border: var(--balao-usuario-borda);
    border-bottom-right-radius: var(--balao-ponta);
  }

  .balao.celular {
    border: 1.5px dashed var(--texto-2);
    background: transparent;
  }

  /* 9.0.0: a photo described in text: a print-like card, the description where the picture would be. */
  .balao.foto {
    border: 1px solid var(--borda);
    border-top: 3px solid var(--acento);
    background: var(--elevado);
    font-style: italic;
  }

  .balao.foto .rotulo {
    display: flex;
    align-items: center;
    gap: 6px;
    font-style: normal;
  }

  .balao em {
    color: var(--texto-2);
  }

  .balao.usuario em,
  .balao.usuario .pensamento {
    color: inherit;
    opacity: 0.8;
  }

  .pensamento {
    font-style: italic;
    opacity: 0.8;
  }

  /* Her thoughts: upright and softer, so they don't read like an *action*. */
  .balao.bot .pensamento {
    font-style: normal;
    opacity: 1;
    color: var(--texto-2);
  }

  /* Talk outside the story ({...}): a small tag, not part of the scene. */
  .fora {
    padding: 0 0.3em;
    border-radius: 6px;
    background: color-mix(in srgb, currentColor 12%, transparent);
    font-size: 0.92em;
  }

  .rotulo {
    display: block;
    margin-bottom: var(--e-1);
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2);
  }

  .msg.usuario .acoes {
    justify-content: flex-end;
  }

  .acao {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
  }

  .acao:disabled {
    opacity: 0.45;
  }

  .acao.principal {
    border-color: var(--acento);
  }

  /* 6.7.0: the redo choices, under the last reply. */
  .regerar-opcoes {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-2);
    padding: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .regerar-titulo {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .regerar-pedido {
    display: grid;
    gap: var(--e-2);
  }

  :global(.topo .botao-icone.voz-auto.ligada) {
    color: var(--acento);
    border-color: var(--acento);
  }

  .versoes {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .edicao {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    width: min(80vw, 560px);
  }

  .digitando {
    display: flex;
    gap: 5px;
    padding: var(--e-3) var(--e-4);
    border-radius: var(--raio-balao);
    border-bottom-left-radius: var(--raio-ponta);
    background: var(--superficie);
    border: 1px solid var(--borda);
  }

  .digitando i {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--texto-3);
    animation: ponto 1.2s ease-in-out infinite;
  }

  .digitando i:nth-child(2) {
    animation-delay: 0.15s;
  }

  .digitando i:nth-child(3) {
    animation-delay: 0.3s;
  }

  .aviso-troca {
    align-self: flex-start;
    margin: 0;
    max-width: 84%;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .erro {
    align-self: stretch;
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--erro);
    border-radius: var(--raio-card);
    background: var(--superficie);
    font-size: var(--t-pequeno);
  }

  .erro p {
    margin: 0 0 var(--e-2);
    color: var(--texto-1);
  }

  .erro-acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-3);
  }

  .botao-texto {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    padding: var(--e-2) var(--e-3);
    min-height: 44px;
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    text-decoration: none;
  }

  .nota {
    margin: 0;
    padding: 0 var(--e-4) var(--e-2);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
    text-align: center;
  }

  .depois {
    display: flex;
    gap: var(--e-2);
    padding: 0 var(--e-4) var(--e-2);
  }

  .depois .ui-botao {
    flex: 1;
    min-height: 44px;
  }

  .sugestoes {
    display: flex;
    gap: var(--e-2);
    padding: 0 var(--e-4) var(--e-2);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chip {
    flex: none;
    max-width: 80%;
    min-height: 44px;
    padding: var(--e-2) var(--e-4);
    border: 1px solid var(--acento);
    border-radius: var(--raio-pilula);
    background: color-mix(in srgb, var(--fundo) 70%, transparent);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    text-align: left;
    transition: background var(--mov-rapido) var(--curva);
  }

  .chip:hover {
    background: var(--elevado);
  }

  .entrada {
    display: flex;
    align-items: flex-end;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-4) 0;
  }

  .campo {
    flex: 1;
    min-width: 0;
    min-height: 48px;
    max-height: 140px;
    padding: 13px var(--e-4);
    border: 0;
    border-radius: 24px;
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
    font-size: 16px; /* 16px evita o zoom automático do iPhone ao focar o campo */
    line-height: 1.3;
    resize: none;
  }

  .campo::placeholder {
    color: var(--texto-3);
  }

  /* 7.3.0: on a phone the top bar keeps the name readable: the search moves into "Mais opções". */
  @media (max-width: 480px) {
    :global(.topo .botao-icone.so-largo) {
      display: none;
    }
  }

  /* 7.3.0: a line said during a call. */
  .rotulo-ligacao {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    margin: 0 0 var(--e-1) var(--e-1);
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .rotulo-direcao {
    display: block;
    margin-bottom: var(--e-1);
    font-size: var(--t-mini);
    opacity: 0.75;
  }

  .pendente {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-2);
    margin: 0 var(--e-4);
    padding: var(--e-1) var(--e-3);
    border: 1px solid var(--acento);
    border-radius: var(--raio-pilula);
    font-size: var(--t-pequeno);
    color: var(--texto-1);
  }

  .pendente button {
    width: 32px;
    height: 32px;
    border: 0;
    background: transparent;
    color: var(--texto-2);
    display: grid;
    place-items: center;
  }

  .direcao {
    flex: none;
    width: 48px;
    height: 48px;
    border: 1px solid var(--borda);
    border-radius: 50%;
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
  }

  .direcao:hover:not(:disabled) {
    color: var(--acento);
    border-color: var(--acento);
  }

  .direcao:disabled {
    opacity: 0.45;
  }

  .enviar {
    flex: none;
    width: 48px;
    height: 48px;
    border: 0;
    border-radius: 50%;
    background: var(--acento);
    color: var(--sobre-acento);
    display: grid;
    place-items: center;
    transition:
      transform var(--mov-rapido) var(--curva),
      opacity var(--mov-rapido) var(--curva);
  }

  .enviar:disabled {
    opacity: 0.45;
  }

  .enviar:not(:disabled):active {
    transform: scale(0.94);
  }

  .dica {
    margin: 0;
    padding: var(--e-1) var(--e-4) calc(var(--e-2) + var(--seguro-base));
    font-size: var(--t-mini);
    color: var(--texto-3);
    text-align: center;
  }

  /* ---------- computer: the conversation centred at reading width, the portrait as ambient light ---------- */
  @media (min-width: 1024px) {
    .tela {
      --miolo: 920px;
      max-width: none;
      margin: 0;
    }

    .recomecar-inicio {
      display: none;
    }

    .so-pc {
      display: grid;
    }

    .tela .coluna :global(.topo),
    .faixa,
    .conversa,
    .sugestoes,
    .entrada,
    .dica,
    .nota {
      padding-inline: max(var(--e-6), calc((100% - var(--miolo)) / 2));
    }

    .tela .coluna :global(.topo) {
      background: color-mix(in srgb, var(--fundo) 70%, transparent);
    }

    .pendente {
      margin-inline: max(var(--e-6), calc((100% - var(--miolo)) / 2));
    }

    .conversa {
      padding-block: var(--e-6);
      gap: var(--e-4);
    }

    .balao {
      font-size: 1.0625rem;
      line-height: 1.55;
    }

    .balao.bot {
      background: color-mix(in srgb, var(--superficie) 92%, transparent);
    }

    .dica {
      padding-bottom: var(--e-3);
    }
  }

  /* ---------- wide screen: a panel about the character next to the conversation ---------- */
  @media (min-width: 1440px) {
    .tela {
      display: grid;
      grid-template-columns: minmax(0, 1fr) clamp(320px, 20vw, 440px);
    }

    .tela.painel-fechado {
      grid-template-columns: minmax(0, 1fr) 76px;
    }

    .painel.recolhido {
      align-items: center;
      padding: var(--e-4) var(--e-2);
    }

    .painel-cabeca {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--e-2);
      margin: calc(var(--e-4) * -1) 0 0;
      font-size: var(--t-pequeno);
      font-weight: 600;
      color: var(--texto-3);
    }

    .painel.recolhido .painel-cabeca {
      margin: 0;
      justify-content: center;
    }

    .dobrar,
    .botao-redondo {
      flex: none;
      width: 44px;
      height: 44px;
      border: 1px solid var(--borda);
      border-radius: 50%;
      background: transparent;
      color: var(--texto-2);
      display: grid;
      place-items: center;
      text-decoration: none;
      transition:
        color var(--mov-rapido) var(--curva),
        border-color var(--mov-rapido) var(--curva);
    }

    .dobrar:hover,
    .botao-redondo:hover:not(:disabled) {
      color: var(--texto-1);
      border-color: var(--texto-3);
    }

    .botao-redondo:disabled {
      opacity: 0.45;
    }

    .painel-icones {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: var(--e-3);
      padding-top: var(--e-3);
      border-top: 1px solid var(--borda);
    }

    .painel-avatar {
      padding: 0;
      border: 0;
      background: transparent;
      border-radius: 50%;
    }

    .acoes-do-topo {
      display: none;
    }

    .painel {
      display: flex;
      flex-direction: column;
      gap: var(--e-4);
      min-height: 0;
      overflow-y: auto;
      padding: var(--e-8) var(--e-6);
      border-left: 1px solid var(--borda);
      background: var(--superficie);
    }

    .retrato {
      aspect-ratio: 1;
      width: 100%;
      border-radius: var(--raio-card);
      overflow: hidden;
      background: var(--elevado);
      display: grid;
      place-items: center;
      box-shadow: 0 0 0 1px var(--borda);
    }

    .retrato img {
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .retrato span {
      font-family: var(--fonte-nome);
      font-weight: 600;
      font-size: 6rem;
      color: var(--texto-3);
    }

    .painel-nome {
      margin: var(--e-2) 0 0;
      font-family: var(--fonte-nome);
      font-weight: 600;
      font-size: var(--t-grande);
      line-height: 1.1;
    }

    .painel-papel {
      margin: calc(var(--e-3) * -1) 0 0;
      font-size: var(--t-pequeno);
      color: var(--texto-2);
    }

    .cena {
      display: grid;
      gap: var(--e-2);
      margin: 0;
      padding: var(--e-4);
      border-radius: var(--raio-card);
      background: var(--elevado);
    }

    .cena div {
      display: grid;
      grid-template-columns: 72px 1fr;
      gap: var(--e-3);
      font-size: var(--t-pequeno);
    }

    .cena dt {
      color: var(--texto-3);
    }

    .cena dd {
      margin: 0;
      color: var(--texto-1);
    }

    .objetivo h3 {
      margin: 0 0 var(--e-1);
      font-size: var(--t-pequeno);
      font-weight: 600;
      color: var(--texto-3);
    }

    .objetivo p {
      margin: 0;
      font-size: var(--t-corpo);
      line-height: 1.45;
    }

    .objetivo .historia {
      font-size: var(--t-pequeno);
      line-height: 1.55;
      color: var(--texto-2);
    }

    .painel-acoes {
      display: flex;
      flex-direction: column;
      gap: var(--e-2);
      margin-top: auto;
    }

    .painel-acoes .ui-botao {
      justify-content: flex-start;
    }
  }

  /* Só desliza: o texto nunca nasce invisível, então a leitura não espera a animação. */
  @keyframes entra {
    from {
      transform: translateY(calc(8px * var(--desloc)));
    }
  }

  @keyframes ponto {
    0%,
    60%,
    100% {
      transform: translateY(0);
      opacity: 0.5;
    }
    30% {
      transform: translateY(calc(-4px * var(--desloc)));
      opacity: 1;
    }
  }

  /* ---------- motion (2.0.0) ---------- */
  /* Suggestions come in one after the other, after her reply has landed. */
  .sugestoes .chip {
    animation: entra-subindo 320ms var(--curva-saida) backwards;
  }

  .sugestoes .chip:nth-child(1) { animation-delay: 80ms; }
  .sugestoes .chip:nth-child(2) { animation-delay: 140ms; }
  .sugestoes .chip:nth-child(3) { animation-delay: 200ms; }

  /* The newest phone message buzzes once when it arrives. */
  .msg:last-of-type .balao.celular {
    animation:
      entra var(--mov-normal) var(--curva) both,
      vibra 520ms 260ms linear both;
  }

  @keyframes vibra {
    0%, 100% { transform: translateX(0) rotate(0); }
    12% { transform: translateX(calc(-3px * var(--desloc))) rotate(calc(-1.2deg * var(--desloc))); }
    25% { transform: translateX(calc(3px * var(--desloc))) rotate(calc(1.2deg * var(--desloc))); }
    37% { transform: translateX(calc(-3px * var(--desloc))) rotate(calc(-1deg * var(--desloc))); }
    50% { transform: translateX(calc(2px * var(--desloc))) rotate(calc(0.8deg * var(--desloc))); }
    62% { transform: translateX(calc(-1px * var(--desloc))); }
    75% { transform: translateX(0); }
  }

  /* The stage bar when the relationship moves forward: a sweep of light and the new dot pops. */
  .faixa {
    position: relative;
    overflow: hidden;
  }

  .faixa.brilha::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(100deg, transparent 30%, color-mix(in srgb, var(--acento) 35%, transparent) 50%, transparent 70%);
    animation: varre 1100ms var(--curva-saida) both;
    pointer-events: none;
  }

  .faixa.brilha .estagio {
    animation: estagio-acende 1400ms var(--curva-saida) both;
  }

  .faixa.brilha .pontos i.aceso:last-of-type,
  .faixa.brilha .pontos i.aceso:has(+ i:not(.aceso)) {
    animation: ponto-acende 600ms 200ms var(--curva-saida) backwards;
  }

  @keyframes varre {
    from { transform: translateX(-100%); opacity: 1; }
    to { transform: translateX(100%); opacity: 0.4; }
  }

  @keyframes estagio-acende {
    0% { color: var(--acento); }
    100% { color: var(--texto-2); }
  }

  @keyframes ponto-acende {
    from { transform: scale(calc(1 + 0.8 * var(--desloc))); box-shadow: 0 0 0 4px color-mix(in srgb, var(--acento) 40%, transparent); }
  }

  /* The panel's content settles in when it opens. */
  .painel > :not(.painel-cabeca) {
    animation: entra-subindo 300ms var(--curva-saida) backwards;
  }

  @media (min-width: 1440px) {
    .tela {
      transition: grid-template-columns 280ms var(--curva-movimento);
    }
  }
</style>
