<script lang="ts">
  // 8.0.0: a group chat. Each line has who said it; the narrator and whispers have their own look;
  // who is in the scene sits under the top bar; typing @ lists who is there (to call on someone or
  // whisper to them); watch mode lets the characters talk among themselves; the call is a group call.
  import { onMount, tick } from 'svelte';
  import { segmentos, stripAudioTags } from '../ai/formato';
  import { ErroIA, type MensagemIA } from '../ai/tipos';
  import Avatar from '../componentes/Avatar.svelte';
  import Dialogo from '../componentes/Dialogo.svelte';
  import FolhaDeDirecao from '../componentes/FolhaDeDirecao.svelte';
  import GroupCallScreen from '../componentes/GroupCallScreen.svelte';
  import Icone from '../componentes/Icone.svelte';
  import PainelDev from '../componentes/PainelDev.svelte';
  import SceneCover from '../componentes/SceneCover.svelte';
  import { getScene } from '../dados/scenes';
  import { tema } from '../estado/tema.svelte';
  import { stageLabel } from '../scenes/prompt';
  import Topo from '../componentes/Topo.svelte';
  import { getGroup, groupConversation, isReadOnly, newGroupLine, personaForGroup, saveGroup } from '../dados/groups';
  import { branchLine, listarMensagens, obterPersonagem } from '../dados/repositorio';
  import { completarPersona, type Conversa, type Group, type Mensagem, type Persona, type Personagem } from '../dados/tipos';
  import { recordGroupEvent } from '../economia/wallet.svelte';
  import { config, iaPronta, opcoesDeIA } from '../estado/config.svelte';
  import { ir } from '../estado/rota.svelte';
  import { speak, stopVoice, voice } from '../ai/voice/voice.svelte';
  import { isLocalModel } from '../ai/local/models';
  import { GAME_NAMES, type GameKind } from '../adult/games';
  import {
    afterGroupClimax,
    endGame,
    nextGameRound,
    startGame,
    answer,
    canRegenerate,
    chooseVersion,
    DEFAULT_WATCH_ROUNDS,
    editUserLine,
    estimateWatchCost,
    groupDirections,
    MAX_WATCH_ROUNDS,
    openScene,
    regenerate,
    sendLine,
    setPresence,
    undoLast,
    watchRound,
    groupMemory,
    promptContext,
    extrasForPanel,
    type GroupSession,
    type TurnHooks,
    type UserLine,
  } from '../group/engine';
  import { affinityOf, affinityWords, firstName, present } from '../group/scene';
  import { nameOf, speakerRequest } from '../group/prompt';
  import { acharDirecao } from '../servicos/direcao';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { finishText } from '../servicos/autocorrect';
  import { copiarTexto } from '../servicos/copiar';
  import { playSound } from '../servicos/sounds';

  let { groupId }: { groupId: number } = $props();

  let group = $state<Group | null>(null);
  let cast = $state<Personagem[]>([]);
  let persona = $state<Persona>(completarPersona(undefined));
  let conversa = $state<Conversa | null>(null);
  let mensagens = $state<Mensagem[]>([]);
  let loaded = $state(false);
  let texto = $state('');
  let busy = $state(false);
  let live = $state<{ who: number | 'narrator'; text: string } | null>(null);
  let erro = $state<string>('');
  let retry = $state<UserLine | null>(null);
  let selected = $state<number | null>(null);
  let editing = $state<{ m: Mensagem; text: string } | null>(null);
  let whisperTo = $state<number | null>(null);
  let forced = $state<number[]>([]);
  let caret = $state(0);
  let profileOf = $state<Personagem | null>(null);
  let watchSheet = $state(false);
  let watchRounds = $state(DEFAULT_WATCH_ROUNDS);
  let watching = $state<{ done: number; total: number } | null>(null);
  let stopWatching = false;
  let queued: UserLine | null = null;
  let calling = $state(false);
  let directionsOpen = $state(false);
  let direction = $state<string | null>(null);
  let devOpen = $state(false);
  let menuOpen = $state(false);
  let askNewScene = $state(false);
  let aborter: AbortController | null = null;
  let scroller = $state<HTMLElement>();
  let field = $state<HTMLTextAreaElement>();
  let session: GroupSession | null = null;
  // 8.1.0: a play of a scene: its cover (the background) and the scene that comes next, if any.
  let cover = $state<string | null>(null);
  let nextSceneId = $state<number | null>(null);

  const readOnly = $derived(!!group && isReadOnly(group));
  const play = $derived(group?.play ?? null);
  /** A scene with one character works like a one-on-one chat: no @, whispers, watching or presence row. */
  const solo = $derived(!!play && cast.length === 1);
  const presentCast = $derived(group ? cast.filter((p) => present(group!.scene, p.id!)) : []);
  const userName = $derived(persona.nome.trim() || 'Você');
  const directions = $derived(groupDirections({ cast, persona }));
  const watchCost = $derived(session && watchSheet ? estimateWatchCost(session, watchRounds) : 0);
  const usesKey = $derived(!isLocalModel(opcoesDeIA().modelo) && !opcoesDeIA().simular);

  /** The @word being typed right before the cursor, if any. */
  const mention = $derived.by(() => {
    const m = /(^|\s)@([\p{L}\p{M}]*)$/u.exec(texto.slice(0, caret));
    return m ? { start: caret - m[2]!.length - 1, query: m[2]!.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase() } : null;
  });
  const mentionList = $derived(
    mention ? presentCast.filter((p) => p.nome.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(mention.query)) : [],
  );

  function personOf(id: number | undefined): Personagem | undefined {
    return cast.find((p) => p.id === id);
  }

  // Without a persona name, {user} reads "você", capitalized only where a sentence starts.
  const shown = (t: string) =>
    stripAudioTags(t.replace(/\{user\}/gi, (_m, at: number, all: string) => persona.nome.trim() || (/(^|[.!?:\n*]\s*)$/.test(all.slice(0, at)) ? 'Você' : 'você')));

  async function load() {
    const g = await getGroup(groupId);
    if (!g) return ir({ tela: 'lista' });
    const people: Personagem[] = [];
    for (const id of g.characterIds) {
      const p = await obterPersonagem(id);
      if (p) people.push(p);
    }
    group = g;
    cast = people;
    persona = await personaForGroup(g);
    if (g.play) {
      const sc = await getScene(g.play.sceneId);
      cover = sc?.cover ?? null;
      nextSceneId = sc?.nextId ?? null;
    }
    conversa ??= await groupConversation(groupId);
    session = { group: g, conversa, cast: people, persona, options: opcoesDeIA() };
    await reload();
    loaded = true;
  }

  async function reload() {
    if (session) {
      group = session.group;
      conversa = session.conversa;
    }
    const id = conversa?.id;
    if (id == null) return;
    mensagens = await listarMensagens(id);
    await tick();
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
  }

  function freshSession(): GroupSession {
    session = { group: group!, conversa: conversa!, cast, persona, options: opcoesDeIA() };
    return session;
  }

  const hooks = (): TurnHooks => ({
    signal: aborter?.signal,
    onLive: (who, text) => (live = { who, text }),
    onSaved: () => {
      live = null;
      void reload();
      playSound('receive');
    },
  });

  async function run(work: (s: GroupSession, h: TurnHooks) => Promise<void>, again: UserLine | null = null) {
    if (busy || !group || !conversa) return;
    busy = true;
    erro = '';
    retry = null;
    aborter = new AbortController();
    const s = freshSession();
    try {
      await work(s, hooks());
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) {
        erro = e instanceof ErroIA || e instanceof Error ? e.message : String(e);
        retry = again;
      }
    } finally {
      live = null;
      busy = false;
      aborter = null;
      await reload();
    }
  }

  function stop() {
    aborter?.abort();
    stopWatching = true;
  }

  // ---------- 9.0.0: the +18 group ----------
  let gameSheet = $state(false);
  const adultGroup = $derived(!!group?.adult);
  const game = $derived(group?.scene.game ?? null);
  const climaxBy = $derived(group?.scene.climaxBy ?? null);
  const GAME_NOTES: Record<GameKind, string> = {
    verdade: 'O app sorteia quem pergunta e quem responde, e se é verdade ou desafio.',
    strip: 'Quem perde a rodada tira uma peça de roupa.',
    roleta: 'O app sorteia quem faz o quê com quem, dentro dos gostos e dos seus limites.',
  };
  async function playGame(kind: GameKind) {
    gameSheet = false;
    await run((s, h) => startGame(s, kind, h));
  }
  async function leaveGame() {
    if (busy) return;
    const s = freshSession();
    await endGame(s);
    await reload();
  }
  async function groupClimaxChoice(choice: 'round' | 'end') {
    if (busy) return;
    const s = freshSession();
    await afterGroupClimax(s, choice);
    await reload();
  }

  onMount(async () => {
    await load();
    // A new scene opens by itself: the characters react to the person arriving.
    if (loaded && !readOnly && mensagens.length === 0 && iaPronta()) await run((s, h) => openScene(s, h));
  });

  // ---------- writing ----------

  async function send() {
    const text = (config.autocorrect ? finishText(texto) : texto).trim();
    if ((!text && !direction) || readOnly) return;
    const line: UserLine = { text: text || '*fico em silêncio, esperando*', whisperTo: whisperTo ?? undefined, forced: [...forced], direction: direction ?? undefined };
    texto = '';
    whisperTo = null;
    forced = [];
    direction = null;
    if (field) field.style.height = 'auto';
    playSound('send');
    if (watching) {
      // The person joined in the middle of watch mode: the round ends, then the line goes.
      queued = line;
      stopWatching = true;
      return;
    }
    await run((s, h) => sendLine(s, line, h), line);
  }

  function onKey(e: KeyboardEvent) {
    if (mention && mentionList.length && (e.key === 'Enter' || e.key === 'Tab')) {
      e.preventDefault();
      pick(mentionList[0]!, false);
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && window.matchMedia('(pointer: fine)').matches) {
      e.preventDefault();
      void send();
    }
  }

  function onInput() {
    caret = field?.selectionStart ?? texto.length;
    if (!field) return;
    field.style.height = 'auto';
    field.style.height = `${Math.min(field.scrollHeight, 140)}px`;
  }

  /** From the @ list: call on someone (@Name stays in the text) or whisper to them. */
  function pick(p: Personagem, whisper: boolean) {
    if (!mention) return;
    const before = texto.slice(0, mention.start);
    const after = texto.slice(caret);
    if (whisper) {
      whisperTo = p.id!;
      forced = [];
      texto = `${before}${after}`.trimStart();
    } else {
      if (!forced.includes(p.id!)) forced = [...forced, p.id!];
      texto = `${before}@${firstName(p.nome)} ${after}`;
    }
    const at = whisper ? before.length : before.length + firstName(p.nome).length + 2;
    caret = at;
    void tick().then(() => {
      field?.focus();
      field?.setSelectionRange(at, at);
    });
  }

  function whisperFromProfile(p: Personagem) {
    profileOf = null;
    whisperTo = p.id!;
    void tick().then(() => field?.focus());
  }

  function mentionFromProfile(p: Personagem) {
    profileOf = null;
    if (!forced.includes(p.id!)) forced = [...forced, p.id!];
    texto = `@${firstName(p.nome)} ${texto}`;
    void tick().then(() => field?.focus());
  }

  async function togglePresence(p: Personagem) {
    profileOf = null;
    if (busy) return;
    await run(async (s) => setPresence(s, p.id!, !present(s.group.scene, p.id!)));
  }

  // ---------- watch mode ----------

  async function startWatching() {
    watchSheet = false;
    const total = Math.max(1, Math.min(MAX_WATCH_ROUNDS, Math.round(watchRounds)));
    watching = { done: 0, total };
    stopWatching = false;
    let finished = true;
    for (let i = 0; i < total; i++) {
      if (stopWatching) {
        finished = false;
        break;
      }
      await run((s, h) => watchRound(s, h));
      if (erro) {
        finished = false;
        break;
      }
      watching = { done: i + 1, total };
    }
    if (finished && !stopWatching) recordGroupEvent('watched');
    watching = null;
    const next = queued;
    queued = null;
    if (next) await run((s, h) => sendLine(s, next, h), next);
  }

  // ---------- the line's actions ----------

  const lastId = $derived(mensagens.at(-1)?.id);
  const regenerable = $derived(canRegenerate(mensagens));

  function select(m: Mensagem) {
    if (m.event) return;
    selected = selected === m.id ? null : (m.id ?? null);
  }

  async function regen() {
    selected = null;
    await run((s, h) => regenerate(s, undefined, h));
  }

  async function version(m: Mensagem, step: -1 | 1) {
    const list = m.variantes ?? [];
    const next = list.lastIndexOf(m.texto) + step;
    if (next < 0 || next >= list.length) return;
    await chooseVersion(m, list[next]!);
    playSound('version');
    await reload();
  }

  async function undo() {
    selected = null;
    await run(async (s) => undoLast(s));
  }

  async function saveEdit() {
    if (!editing) return;
    const { m, text } = editing;
    editing = null;
    selected = null;
    await run((s, h) => editUserLine(s, m, text, h));
  }

  async function branchFrom(m: Mensagem) {
    if (!conversa || m.id == null) return;
    selected = null;
    const i = mensagens.findIndex((x) => x.id === m.id);
    const next = mensagens[i + 1];
    conversa = await branchLine(conversa, m.id);
    // The scene goes back to how it was right after this line.
    if (next?.sceneBefore && group) {
      group = { ...group, scene: next.sceneBefore };
      await saveGroup(group);
    }
    freshSession();
    await reload();
  }

  async function newScene() {
    askNewScene = false;
    menuOpen = false;
    const gid = group?.id;
    if (!group || gid == null) return;
    // Everyone is back for a new scene; affinity stays, it is what they feel about the person.
    group = { ...group, scene: { ...group.scene, presentIds: [...group.characterIds] } };
    await saveGroup(group);
    conversa = await newGroupLine(gid);
    freshSession();
    await reload();
    if (iaPronta()) await run((s, h) => openScene(s, h));
  }

  async function listen(m: Mensagem) {
    const p = personOf(m.speakerId);
    if (!p) return;
    await speak(`grupo-${m.id}`, shown(m.texto), p, config.voz, { openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() }, { soundEffects: config.vozEfeitos });
  }

  async function endCall() {
    calling = false;
    await load();
    // What was said in the call counts for the group's memory like the rest.
    if (session) void groupMemory(session).catch(() => {});
  }

  async function panelRequest(): Promise<MensagemIA[]> {
    if (!session || !presentCast[0]) return [];
    const p = presentCast[0];
    const extras = await extrasForPanel(session, p, mensagens);
    return speakerRequest(promptContext(session, isLocalModel(session.options.modelo)), p, extras, mensagens, {}, null);
  }

  function whisperLabel(m: Mensagem): string {
    if (m.papel === 'usuario') return `Cochicho para ${firstName(nameOf({ cast, group: group! }, m.whisperTo))}`;
    return `${firstName(nameOf({ cast, group: group! }, m.speakerId))} cochichou para você`;
  }

  function fmtUsd(v: number): string {
    return v < 0.01 ? 'menos de 1 centavo de dólar' : `uns US$ ${v.toFixed(2).replace('.', ',')}`;
  }
</script>

{#snippet speech(t: string)}<span class="fala">{#each segmentos(t) as s}{#if s.tipo === 'acao'}<em>{s.texto}</em>{:else if s.tipo === 'pensamento'}<span class="pensamento">{s.texto}</span>{:else if s.tipo === 'fora'}<span class="fora" title="Fora da história">{s.texto}</span>{:else}{s.texto}{/if}{/each}</span>{/snippet}

<div class="moldura" class:com-capa={!!cover}>
{#if cover}<SceneCover {cover} theme={tema.atual} />{/if}
<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar>
    {#snippet esquerda()}
      {#if group}
        <button class="quem" type="button" onclick={() => (play ? ir({ tela: 'cena', sceneId: play.sceneId }) : ir({ tela: 'editargrupo', groupId }))} aria-label={play ? `Ver a cena ${group.name}` : `Editar o grupo ${group.name}`}>
          <span class="pilha" aria-hidden="true">
            {#each cast.slice(0, 3) as p (p.id)}<Avatar nome={p.nome} tamanho={32} imagem={p.avatar} />{/each}
          </span>
          <span class="quem-texto">
            <span class="nome">{group.name.trim() || cast.map((p) => firstName(p.nome)).join(', ')}</span>
            <span class="papel">{play ? ['cena', stageLabel(play)].filter(Boolean).join(' · ') : `${cast.length} personagens`}</span>
          </span>
        </button>
      {/if}
    {/snippet}
    {#snippet acoes()}
      {#if config.dev}
        <button class="botao-icone dev" type="button" onclick={() => (devOpen = true)} aria-label="Ferramentas de desenvolvedor">dev</button>
      {/if}
      <button class="botao-icone" type="button" onclick={() => (calling = true)} aria-label="Ligação em grupo" title="Ligação em grupo" disabled={!loaded || busy || readOnly || !!watching || !iaPronta()}><Icone nome="telefone" /></button>
      {#if adultGroup && !play && !solo}
      <button class="botao-icone" type="button" onclick={() => (gameSheet = true)} aria-label="Jogos" title="Jogos" disabled={!loaded || busy || readOnly || !!watching || !!game || !iaPronta()}><Icone nome="dado" /></button>
      {/if}
      {#if !solo}
      <button class="botao-icone" type="button" onclick={() => (watchSheet = true)} aria-label="Assistir: eles conversam entre si" title="Assistir" disabled={!loaded || busy || readOnly || !!watching || presentCast.length < 2 || !iaPronta()}><Icone nome="assistir" /></button>
      {/if}
      <button class="botao-icone" type="button" onclick={() => (menuOpen = !menuOpen)} aria-expanded={menuOpen} aria-label="Mais opções"><Icone nome="pontos" /></button>
    {/snippet}
  </Topo>

  {#if menuOpen}
    <div class="menu" role="menu">
      {#if play}
        <a class="menu-item" role="menuitem" href={`#/cena/${play.sceneId}`}><Icone nome="cena" tamanho={18} /> Ver a cena e as jogadas</a>
        <a class="menu-item" role="menuitem" href={`#/jogarcena/${play.sceneId}`}><Icone nome="restart" tamanho={18} /> Jogar de novo, do começo</a>
      {:else}
        <a class="menu-item" role="menuitem" href={`#/editargrupo/${groupId}`}><Icone nome="lapis" tamanho={18} /> Editar o grupo e a situação</a>
        <button class="menu-item" role="menuitem" type="button" onclick={() => { menuOpen = false; askNewScene = true; }} disabled={busy || readOnly}><Icone nome="restart" tamanho={18} /> Começar uma cena nova</button>
      {/if}
    </div>
  {/if}

  {#if group && !solo}
    <nav class="presenca" aria-label="Quem está na cena">
      {#each cast as p (p.id)}
        {@const here = present(group.scene, p.id!)}
        <button class="presente" class:fora={!here} type="button" onclick={() => (profileOf = p)} aria-label={`${p.nome}${here ? '' : ', fora da cena'}`}>
          <Avatar nome={p.nome} tamanho={36} imagem={p.avatar} online={here} />
          <span>{firstName(p.nome)}</span>
        </button>
      {/each}
    </nav>
  {/if}

  {#if watching}
    <div class="assistindo" role="status">
      <span>Assistindo: {watching.done} de {watching.total}</span>
      <button class="ui-botao" type="button" onclick={stop}>Parar</button>
    </div>
  {/if}

  <section class="conversa" bind:this={scroller} role="log" aria-live="polite" aria-label="Conversa do grupo">
    {#if loaded}
      <p class="aviso-ia">Você está conversando com uma IA. Tudo aqui é ficção.</p>
      {#if group}<p class="situacao"><strong>{play ? 'A cena:' : 'A situação:'}</strong> {shown(group.situation)}</p>{/if}
      {#if play?.extras.length}
        <p class="situacao extras"><strong>Também na cena:</strong> {play.extras.map((e) => `${e.name}${e.role ? ` (${e.role})` : ''}`).join(', ')}.</p>
      {/if}
    {/if}

    {#each mensagens as m (m.id)}
      {@const p = personOf(m.speakerId)}
      {@const isLast = m.id === lastId}
      {#if m.event}
        <p class="evento">{shown(m.texto)}</p>
      {:else if m.narrator}
        <div class="narrador" role="button" tabindex="0" onclick={() => select(m)} onkeydown={(e) => e.key === 'Enter' && select(m)}>
          <span class="rotulo">Narrador</span>
          <p>{@render speech(shown(m.texto))}</p>
        </div>
      {:else if m.papel === 'usuario'}
        <div class="msg usuario">
          {#if editing && editing.m.id === m.id}
            <textarea class="ui-campo" rows="3" bind:value={editing.text} aria-label="Editar a sua fala"></textarea>
            <div class="acoes">
              <button class="acao principal" type="button" onclick={saveEdit} disabled={!editing.text.trim()}>Reenviar</button>
              <button class="acao" type="button" onclick={() => (editing = null)}>Cancelar</button>
            </div>
          {:else}
            <div class="balao usuario" class:cochicho={m.whisperTo != null} role="button" tabindex="0" onclick={() => select(m)} onkeydown={(e) => e.key === 'Enter' && select(m)}>
              {#if m.whisperTo != null}<span class="rotulo"><Icone nome="cochicho" tamanho={14} /> {whisperLabel(m)}</span>{/if}
              {#if m.ligacao}<span class="rotulo">Na ligação</span>{/if}
              {#if m.direcao && acharDirecao(m.direcao)}<span class="rotulo">Direção: {acharDirecao(m.direcao)?.nome}</span>{/if}
              {@render speech(shown(m.texto))}
            </div>
          {/if}
        </div>
      {:else}
        <div class="msg personagem">
          <span class="autor">
            <Avatar nome={p?.nome ?? nameOf({ cast, group: group! }, m.speakerId)} tamanho={28} imagem={p?.avatar ?? null} />
            <span>{p?.nome ?? nameOf({ cast, group: group! }, m.speakerId)}</span>
          </span>
          <div class="balao bot" class:cochicho={m.whisperTo != null} role="button" tabindex="0" onclick={() => select(m)} onkeydown={(e) => e.key === 'Enter' && select(m)}>
            {#if m.whisperTo != null}<span class="rotulo"><Icone nome="cochicho" tamanho={14} /> {whisperLabel(m)}</span>{/if}
            {#if m.ligacao}<span class="rotulo">Na ligação</span>{/if}
            {@render speech(shown(m.texto))}
          </div>
        </div>
      {/if}

      {#if !m.event && (selected === m.id || (isLast && regenerable && !busy && !watching && m.papel === 'personagem'))}
        <div class="acoes" class:direita={m.papel === 'usuario'}>
          {#if (m.variantes?.length ?? 0) > 1}
            {@const list = m.variantes ?? []}
            {@const at = list.lastIndexOf(m.texto)}
            <span class="versoes">
              <button class="acao" type="button" onclick={() => version(m, -1)} disabled={at <= 0} aria-label="Versão anterior">‹</button>
              <span>{at + 1}/{list.length}</span>
              <button class="acao" type="button" onclick={() => version(m, 1)} disabled={at >= list.length - 1} aria-label="Próxima versão">›</button>
            </span>
          {/if}
          {#if isLast && regenerable && m.papel === 'personagem'}
            <button class="acao" type="button" onclick={regen} disabled={busy}><Icone nome="tentar" tamanho={16} /> Regerar</button>
          {/if}
          {#if selected === m.id}
            {#if m.speakerId != null && config.voz !== 'off'}
              {#if voice.speaking === `grupo-${m.id}`}
                <button class="acao" type="button" onclick={stopVoice}><Icone nome="parar" tamanho={16} /> Parar</button>
              {:else}
                <button class="acao" type="button" onclick={() => listen(m)}><Icone nome="falar" tamanho={16} /> Ouvir</button>
              {/if}
            {/if}
            <button class="acao" type="button" onclick={() => { void copiarTexto(shown(m.texto)); selected = null; }}>Copiar</button>
            {#if m.papel === 'usuario' && !readOnly}
              <button class="acao" type="button" onclick={() => (editing = { m, text: m.texto })} disabled={busy}>Editar</button>
            {/if}
            {#if isLast && mensagens.length > 1}
              <button class="acao" type="button" onclick={undo} disabled={busy}>Voltar uma mensagem</button>
            {/if}
            {#if !isLast && !readOnly}
              <button class="acao" type="button" onclick={() => branchFrom(m)} disabled={busy}><Icone nome="ramo" tamanho={16} /> Tentar diferente daqui</button>
            {/if}
          {/if}
        </div>
      {/if}
    {/each}

    {#if busy && live}
      {#if live.who === 'narrator'}
        <div class="narrador"><span class="rotulo">Narrador</span><p>{@render speech(shown(live.text))}</p></div>
      {:else}
        {@const p = personOf(live.who)}
        <div class="msg personagem">
          <span class="autor"><Avatar nome={p?.nome ?? '?'} tamanho={28} imagem={p?.avatar ?? null} /><span>{p?.nome}</span></span>
          <div class="balao bot">{@render speech(shown(live.text.replace(/\[ESTADO\][\s\S]*$/, '').replace(/^\[COCHICHO\]\s*/, '')))}</div>
        </div>
      {/if}
    {:else if busy}
      <div class="digitando" aria-label="Alguém está digitando"><i></i><i></i><i></i></div>
    {/if}

    {#if erro}
      <div class="erro" role="alert">
        <p>{erro}</p>
        <div class="erro-acoes">
          {#if !iaPronta()}<a class="botao-texto" href="#/config">Abrir configurações</a>{/if}
          {#if retry}
            {@const again = retry}
            <button class="botao-texto" type="button" onclick={() => run((s, h) => answer(s, again, h), again)}><Icone nome="tentar" tamanho={16} /> Tentar de novo</button>
          {:else if mensagens.length === 0}
            <button class="botao-texto" type="button" onclick={() => run((s, h) => openScene(s, h))}><Icone nome="tentar" tamanho={16} /> Tentar de novo</button>
          {/if}
        </div>
      </div>
    {/if}

    {#if play?.done && !busy}
      <div class="fim-da-cena" role="status">
        <p><strong>Cena concluída.</strong> Dá para continuar conversando, ou seguir para a próxima.</p>
        {#if nextSceneId != null}
          <a class="ui-botao principal" href={`#/jogarcena/${nextSceneId}/${groupId}`}>Próxima cena</a>
        {/if}
      </div>
    {/if}
  </section>

  {#if readOnly}
    {#if play}
    <p class="somente-leitura">Os personagens desta cena foram apagados. Dá para ler a conversa; para jogar de novo, <a href={`#/jogarcena/${play.sceneId}`}>comece a cena com outro elenco</a>.</p>
    {:else}
    <p class="somente-leitura">Este grupo ficou com menos de dois personagens. Dá para ler a conversa; para continuar, <a href={`#/editargrupo/${groupId}`}>ponha mais alguém no grupo</a>.</p>
    {/if}
  {:else}
    {#if mention && mentionList.length && !solo}
      <ul class="mencoes" aria-label="Quem está na cena">
        {#each mentionList as p (p.id)}
          <li>
            <button class="mencao" type="button" onclick={() => pick(p, false)}><Avatar nome={p.nome} tamanho={28} imagem={p.avatar} /> {p.nome}</button>
            <button class="acao" type="button" onclick={() => pick(p, true)}><Icone nome="cochicho" tamanho={16} /> Cochichar</button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if adultGroup && climaxBy != null && !busy}
      <div class="jogo" role="group" aria-label="Depois do clímax">
        <button class="ui-botao principal" type="button" onclick={() => groupClimaxChoice('round')}>Mais uma rodada</button>
        <button class="ui-botao" type="button" onclick={() => groupClimaxChoice('end')}>Encerrar</button>
      </div>
    {:else if adultGroup && game}
      <div class="jogo" role="group" aria-label={GAME_NAMES[game.kind]}>
        <span class="jogo-nome">{GAME_NAMES[game.kind]} · rodada {game.round}</span>
        <button class="ui-botao principal" type="button" onclick={() => run((s, h) => nextGameRound(s, h))} disabled={busy}>Próxima rodada</button>
        <button class="ui-botao" type="button" onclick={leaveGame} disabled={busy}>Sair do jogo</button>
      </div>
    {/if}

    {#if whisperTo != null || forced.length || direction}
      <div class="pendentes">
        {#if whisperTo != null}
          <span class="pendente cochicho">Cochichando com {firstName(personOf(whisperTo)?.nome ?? '')}<button type="button" aria-label="Parar de cochichar" onclick={() => (whisperTo = null)}><Icone nome="x" tamanho={16} /></button></span>
        {/if}
        {#each forced as id (id)}
          <span class="pendente">@{firstName(personOf(id)?.nome ?? '')}<button type="button" aria-label="Tirar a menção" onclick={() => (forced = forced.filter((x) => x !== id))}><Icone nome="x" tamanho={16} /></button></span>
        {/each}
        {#if direction}
          <span class="pendente">Direção: {acharDirecao(direction)?.nome}<button type="button" aria-label="Tirar a direção" onclick={() => (direction = null)}><Icone nome="x" tamanho={16} /></button></span>
        {/if}
      </div>
    {/if}

    <form
      class="entrada"
      onsubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <button class="direcao" type="button" onclick={() => (directionsOpen = true)} aria-label="Direção: empurrar a história" disabled={!loaded || busy}><Icone nome="magia" /></button>
      <textarea
        class="campo"
        data-corretor-enviar
        rows="1"
        placeholder={whisperTo != null ? `Cochiche para ${firstName(personOf(whisperTo)?.nome ?? '')}` : solo ? `Escreva para ${firstName(cast[0]?.nome ?? '')}` : 'Escreva para o grupo'}
        bind:value={texto}
        bind:this={field}
        oninput={onInput}
        onkeyup={() => (caret = field?.selectionStart ?? texto.length)}
        onclick={() => (caret = field?.selectionStart ?? texto.length)}
        onkeydown={onKey}
        aria-label="Sua mensagem para o grupo"
        disabled={!loaded}
      ></textarea>
      {#if busy && !watching}
        <button class="enviar" type="button" onclick={stop} aria-label="Parar"><Icone nome="parar" /></button>
      {:else}
        <button class="enviar" type="submit" aria-label="Enviar mensagem" disabled={!texto.trim() && !direction}><Icone nome="enviar" /></button>
      {/if}
    </form>
    {#if !solo}<p class="dica">Digite @ para chamar alguém ou cochichar. Quem está fora da cena não ouve nada.</p>{/if}
  {/if}
</main>
</div>

{#if profileOf && group}
  {@const p = profileOf}
  {@const here = present(group.scene, p.id!)}
  <div class="perfil-fundo" role="presentation" onclick={() => (profileOf = null)}></div>
  <div class="perfil" role="dialog" aria-modal="true" aria-label={p.nome}>
    <Avatar nome={p.nome} tamanho={72} imagem={p.avatar} online={here} />
    <h2>{p.nome}</h2>
    {#if p.papel}<p class="perfil-papel">{p.papel}</p>{/if}
    <p class="perfil-clima">{here ? `Agora ${firstName(p.nome)} ${affinityWords(affinityOf(group.scene, p.id!))}.` : 'Fora da cena agora: não ouve o que é dito.'}</p>
    <div class="perfil-acoes">
      {#if here && !readOnly}
        <button class="ui-botao" type="button" onclick={() => mentionFromProfile(p)}>Chamar com @</button>
        <button class="ui-botao" type="button" onclick={() => whisperFromProfile(p)}><Icone nome="cochicho" tamanho={16} /> Cochichar</button>
      {/if}
      {#if !readOnly}
        <button class="ui-botao" type="button" onclick={() => togglePresence(p)} disabled={busy || (here && presentCast.length <= 1)}>{here ? 'Tirar da cena' : 'Trazer para a cena'}</button>
      {/if}
      <button class="ui-botao" type="button" onclick={() => (profileOf = null)}>Fechar</button>
    </div>
  </div>
{/if}

{#if gameSheet}
  <div class="perfil-fundo" role="presentation" onclick={() => (gameSheet = false)}></div>
  <div class="perfil" role="dialog" aria-modal="true" aria-label="Jogos">
    <h2>Jogar com o grupo</h2>
    <p class="perfil-papel">O app sorteia e conduz as rodadas; o franco narra. O jogo acaba quando você sai ou quando alguém chega lá.</p>
    <div class="jogos">
      {#each Object.keys(GAME_NAMES) as k (k)}
        {@const kind = k as GameKind}
        <button class="jogo-opcao" type="button" onclick={() => playGame(kind)}>
          <strong>{GAME_NAMES[kind]}</strong>
          <span>{GAME_NOTES[kind]}</span>
        </button>
      {/each}
    </div>
    <div class="perfil-acoes">
      <button class="ui-botao" type="button" onclick={() => (gameSheet = false)}>Cancelar</button>
    </div>
  </div>
{/if}

{#if watchSheet}
  <div class="perfil-fundo" role="presentation" onclick={() => (watchSheet = false)}></div>
  <div class="perfil" role="dialog" aria-modal="true" aria-label="Assistir">
    <h2>Assistir a cena</h2>
    <p class="perfil-papel">Eles conversam entre si. Você pode parar ou entrar na conversa quando quiser.</p>
    <label class="rodadas" for="rodadas">Falas: <strong>{watchRounds}</strong></label>
    <input id="rodadas" type="range" min="1" max={MAX_WATCH_ROUNDS} step="1" bind:value={watchRounds} />
    {#if usesKey && watchCost > 0}
      <p class="gasto" role="note">Com a sua chave, isso deve gastar {fmtUsd(watchCost)} (estimativa).</p>
    {/if}
    <div class="perfil-acoes">
      <button class="ui-botao" type="button" onclick={() => (watchSheet = false)}>Cancelar</button>
      <button class="ui-botao principal" type="button" onclick={startWatching}><Icone nome="assistir" tamanho={16} /> Assistir</button>
    </div>
  </div>
{/if}

<Dialogo
  aberto={askNewScene}
  titulo="Começar uma cena nova?"
  texto="A cena de agora fica guardada como outra linha da história. Todo mundo volta para a cena, e a situação é a do grupo."
  confirmar="Começar"
  aoConfirmar={newScene}
  aoCancelar={() => (askNewScene = false)}
/>

<FolhaDeDirecao aberto={directionsOpen} opcoes={directions} aoEscolher={(id) => { direction = id; directionsOpen = false; }} aoFechar={() => (directionsOpen = false)} />

<PainelDev aberto={devOpen} {conversa} carregarPedido={panelRequest} aoFechar={() => (devOpen = false)} />

{#if calling && group && conversa}
  <GroupCallScreen {group} {cast} {persona} {conversa} onChanged={reload} onClose={endCall} />
{/if}

<style>
  .moldura {
    position: relative;
    isolation: isolate;
    height: 100%;
  }

  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 860px;
    margin: 0 auto;
    background: var(--fundo);
    position: relative;
  }

  /* 8.1.0: with a cover, the cover is the background, across the whole width (very wide screens too). */
  .com-capa .tela {
    background: transparent;
  }

  .extras {
    margin-top: var(--e-2);
  }

  .fim-da-cena {
    display: grid;
    justify-items: center;
    gap: var(--e-2);
    margin: var(--e-4) auto 0;
    max-width: 52ch;
    padding: var(--e-4);
    border: 1px solid color-mix(in srgb, var(--acento) 50%, var(--borda));
    border-radius: var(--raio-card);
    background: var(--superficie);
    text-align: center;
  }

  .fim-da-cena p {
    margin: 0;
  }

  .quem {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--e-3);
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    text-align: left;
  }

  .pilha {
    display: flex;
    flex: none;
  }

  .pilha > :global(.avatar + .avatar) {
    margin-left: -12px;
  }

  /* On a phone the faces are already in the strip below the bar: the name gets the room. */
  @media (max-width: 480px) {
    .pilha {
      display: none;
    }
  }

  .quem-texto {
    display: grid;
    min-width: 0;
  }

  .nome {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo, 1.1rem);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .papel {
    font-size: var(--t-mini);
    color: var(--texto-3);
    font-variant: small-caps;
    letter-spacing: 0.03em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dev {
    font-size: var(--t-mini);
  }

  .menu {
    position: absolute;
    top: calc(68px + var(--seguro-topo, 0px));
    right: var(--e-4);
    z-index: 20;
    display: grid;
    min-width: 260px;
    padding: var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.35);
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 0;
    border-radius: var(--raio-card);
    background: none;
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    text-decoration: none;
    text-align: left;
  }

  .menu-item:hover {
    background: var(--elevado);
  }

  .presenca {
    display: flex;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-4);
    overflow-x: auto;
    border-bottom: 1px solid var(--borda);
  }

  .presente {
    flex: none;
    display: grid;
    justify-items: center;
    gap: 2px;
    min-width: 56px;
    min-height: 44px;
    padding: var(--e-1);
    border: 0;
    border-radius: var(--raio-card);
    background: none;
    color: var(--texto-2);
    font-size: var(--t-mini);
    transition: opacity var(--mov-rapido) var(--curva);
  }

  .presente.fora {
    opacity: 0.45;
  }

  .presente.fora span {
    text-decoration: line-through;
  }

  .assistindo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-3);
    padding: var(--e-2) var(--e-4);
    background: color-mix(in srgb, var(--acento) 12%, var(--fundo));
    color: var(--texto-1);
    font-size: var(--t-pequeno);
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

  .aviso-ia {
    margin: 0 auto;
    max-width: 34ch;
    font-size: var(--t-mini);
    color: var(--texto-3);
    text-align: center;
  }

  .situacao {
    margin: 0 auto;
    max-width: 52ch;
    padding: var(--e-3) var(--e-4);
    border-radius: var(--raio-card);
    background: var(--superficie);
    border: 1px solid var(--borda);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    line-height: 1.5;
  }

  .situacao strong {
    color: var(--texto-1);
    font-weight: 600;
  }

  .evento {
    align-self: center;
    margin: 0;
    padding: 2px var(--e-3);
    border-radius: var(--raio-pilula);
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  /* The narrator: no bubble, a line of prose across the scene. */
  .narrador {
    align-self: center;
    width: min(100%, 60ch);
    padding: var(--e-2) var(--e-4);
    border-left: 2px solid var(--acento);
    color: var(--texto-2);
    cursor: pointer;
  }

  .narrador p {
    margin: 0;
    font-style: italic;
    line-height: 1.55;
    white-space: pre-wrap;
  }

  .narrador .rotulo {
    font-variant: small-caps;
    letter-spacing: 0.04em;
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

  .autor {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .balao {
    max-width: 100%;
    padding: var(--e-3) var(--e-4);
    border-radius: var(--balao-raio);
    font-size: var(--t-corpo);
    line-height: 1.45;
    overflow-wrap: anywhere;
    cursor: pointer;
    animation: entra var(--mov-normal) var(--curva) both;
  }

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

  /* A whisper: quieter, with a dotted edge, like something said close to the ear. */
  .balao.cochicho {
    background: transparent;
    color: var(--texto-1);
    border: 1.5px dotted var(--acento);
    font-size: 0.95em;
  }

  .balao em {
    color: var(--texto-2);
  }

  .balao.usuario:not(.cochicho) em,
  .balao.usuario:not(.cochicho) .pensamento {
    color: inherit;
    opacity: 0.8;
  }

  .pensamento {
    font-style: italic;
    opacity: 0.8;
  }

  .fora {
    padding: 0 0.3em;
    border-radius: 6px;
    background: color-mix(in srgb, currentColor 12%, transparent);
    font-size: 0.92em;
  }

  /* Only the text keeps its line breaks: the markup around it would add spaces at the start. */
  .fala {
    white-space: pre-wrap;
  }

  .rotulo {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-bottom: var(--e-1);
    font-size: var(--t-mini);
    color: var(--texto-3);
    font-style: normal;
  }

  .balao.usuario:not(.cochicho) .rotulo {
    color: inherit;
    opacity: 0.8;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2);
  }

  .acoes.direita {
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

  .versoes {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
    font-variant-numeric: tabular-nums;
  }

  .digitando {
    align-self: flex-start;
    display: flex;
    gap: 5px;
    padding: var(--e-3) var(--e-4);
    border-radius: var(--raio-balao);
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
    min-height: 44px;
    padding: var(--e-2) var(--e-3);
    border: 0;
    background: none;
    color: var(--acento);
    font-size: var(--t-pequeno);
    text-decoration: none;
  }

  .somente-leitura {
    margin: 0;
    padding: var(--e-3) var(--e-4) calc(var(--e-3) + var(--seguro-base));
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    text-align: center;
    border-top: 1px solid var(--borda);
  }

  .somente-leitura a {
    color: var(--acento);
  }

  .mencoes {
    display: grid;
    gap: var(--e-1);
    margin: 0 var(--e-4);
    padding: var(--e-2);
    list-style: none;
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .mencoes li {
    display: flex;
    align-items: center;
    gap: var(--e-2);
  }

  .mencao {
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 44px;
    padding: 0 var(--e-2);
    border: 0;
    border-radius: var(--raio-card);
    background: none;
    color: var(--texto-1);
    text-align: left;
  }

  .mencao:hover {
    background: var(--elevado);
  }

  .jogo {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-4) 0;
  }

  .jogo .ui-botao {
    min-height: 44px;
  }

  .jogo-nome {
    flex: 1 1 100%;
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .jogos {
    display: grid;
    gap: var(--e-2);
    margin: var(--e-3) 0;
  }

  .jogo-opcao {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 56px;
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    text-align: left;
  }

  .jogo-opcao strong {
    color: var(--texto-1);
    font-size: var(--t-corpo);
  }

  .pendentes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-4) 0;
  }

  .pendente {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    padding-left: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    font-size: var(--t-pequeno);
  }

  .pendente.cochicho {
    border: 1.5px dotted var(--acento);
  }

  .pendente button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 36px;
    border: 0;
    background: none;
    color: var(--texto-2);
  }

  .entrada {
    display: flex;
    align-items: flex-end;
    gap: var(--e-2);
    padding: var(--e-2) var(--e-4) 0;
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

  .direcao:disabled {
    opacity: 0.45;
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
    font-size: 16px;
    line-height: 1.3;
    resize: none;
  }

  .campo::placeholder {
    color: var(--texto-3);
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
  }

  .enviar:disabled {
    opacity: 0.45;
  }

  .dica {
    margin: 0;
    padding: var(--e-1) var(--e-4) calc(var(--e-2) + var(--seguro-base));
    font-size: var(--t-mini);
    color: var(--texto-3);
    text-align: center;
  }

  .perfil-fundo {
    position: fixed;
    inset: 0;
    z-index: 40;
    background: rgb(0 0 0 / 0.5);
  }

  .perfil {
    position: fixed;
    z-index: 41;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    width: min(100%, 480px);
    display: grid;
    justify-items: center;
    gap: var(--e-2);
    padding: var(--e-6) var(--e-4) calc(var(--e-6) + var(--seguro-base));
    border: 1px solid var(--borda);
    border-radius: var(--raio-card) var(--raio-card) 0 0;
    background: var(--superficie);
    text-align: center;
  }

  @media (min-width: 720px) {
    .perfil {
      bottom: auto;
      top: 50%;
      transform: translate(-50%, -50%);
      border-radius: var(--raio-card);
    }
  }

  .perfil h2 {
    margin: var(--e-2) 0 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  .perfil-papel {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .perfil-clima {
    margin: var(--e-2) 0;
    color: var(--texto-1);
  }

  .perfil-acoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .rodadas {
    margin-top: var(--e-3);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  input[type='range'] {
    width: 100%;
    min-height: 44px;
    accent-color: var(--acento);
  }

  .gasto {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  @media (min-width: 1024px) {
    .msg {
      max-width: 72%;
    }
  }
</style>
