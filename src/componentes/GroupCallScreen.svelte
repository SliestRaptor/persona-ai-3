<script lang="ts">
  // 8.0.0: a group call. Like the call with one character (CallScreen), but whoever the director picks
  // answers, each with their own voice, one voice at a time; saying a name first ("Ayla, ...") calls on
  // that one. "Interromper" cuts the voice and skips whoever was still going to talk.
  import { onDestroy, onMount } from 'svelte';
  import Icone from './Icone.svelte';
  import { config, opcoesDeIA } from '../estado/config.svelte';
  import { stripAudioTags, segmentos } from '../ai/formato';
  import { dividirEmPartes } from '../ai/blocos';
  import { speak, stopVoice, voice, waitVoiceIdle } from '../ai/voice/voice.svelte';
  import { hearWithBrowser, listening, openMicrophone, resolveListenEngine, transcribe, type ListenEngine, type Microphone } from '../ai/voice/listen.svelte';
  import { listarMensagens } from '../dados/repositorio';
  import { recordGroupEvent } from '../economia/wallet.svelte';
  import { answer, sendLine, type GroupSession } from '../group/engine';
  import { firstName, leadingName, present } from '../group/scene';
  import { playSound } from '../servicos/sounds';
  import type { Conversa, Group, Mensagem, Persona, Personagem } from '../dados/tipos';

  interface Props {
    group: Group;
    cast: Personagem[];
    persona: Persona;
    conversa: Conversa;
    onChanged: () => void | Promise<void>;
    onClose: () => void;
  }

  let { group, cast, persona, conversa, onChanged, onClose }: Props = $props();

  type Phase = 'calling' | 'her' | 'waiting' | 'hearing' | 'transcribing' | 'thinking' | 'muted' | 'error';
  let phase = $state<Phase>('calling');
  let error = $state('');
  let seconds = $state(0);
  let muted = $state(false);
  let typing = $state(false);
  let typed = $state('');
  let speaker = $state<Personagem | null>(null);
  let herLine = $state('');
  let myLine = $state('');
  let level = $state(0);
  let noMic = $state(false);
  let notice = $state('');

  const keys = $derived({ openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() });
  let engine: ListenEngine = 'local';
  let mic: Microphone | null = null;
  let browserStop: (() => void) | null = null;
  let ended = false;
  let skipRest = false;
  let clock: ReturnType<typeof setInterval> | null = null;
  let levelTimer: ReturnType<typeof setInterval> | null = null;
  let aborter: AbortController | null = null;
  let session: GroupSession | null = null;

  const here = $derived(cast.filter((p) => present(session?.group.scene ?? group.scene, p.id!)));
  const time = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
  const name = $derived(speaker ? firstName(speaker.nome) : group.name);
  const status = $derived(
    {
      calling: 'Chamando o grupo...',
      her: `${name} está falando`,
      waiting: noMic ? 'Responda pelo teclado' : 'Pode falar (diga o nome para chamar alguém)',
      hearing: 'Ouvindo você...',
      transcribing: 'Entendendo...',
      thinking: 'Alguém vai responder...',
      muted: 'Microfone desligado',
      error: 'A ligação travou',
    }[phase],
  );

  const userName = () => persona.nome.trim() || 'Você';

  /** What a line sounds like: the spoken parts, without actions or thoughts. */
  function spokenLine(text: string): string {
    const shown = stripAudioTags(text.replace(/\{user\}/gi, userName()));
    const lines: string[] = [];
    for (const part of dividirEmPartes(shown)) {
      if (part.tipo !== 'fala') continue;
      for (const s of segmentos(part.texto)) if (s.tipo === 'fala') lines.push(s.texto.trim());
    }
    return lines.join(' ').trim();
  }

  function newSession(): GroupSession {
    // Short and spoken; the narrator stays quiet in a call.
    session = { group: session?.group ?? group, conversa: session?.conversa ?? conversa, cast, persona, options: { ...opcoesDeIA(), tamanho: 'curta', sugestoes: false } };
    return session;
  }

  function fail(e: unknown) {
    if (ended) return;
    phase = 'error';
    error = e instanceof Error ? e.message : String(e);
  }

  /** Reads out, one at a time, the lines the characters said after `fromId`. */
  async function voices(fromId: number) {
    skipRest = false;
    const lines: Mensagem[] = (await listarMensagens(conversa.id!)).filter((m) => (m.id ?? 0) > fromId && m.speakerId != null && !m.event);
    for (const m of lines) {
      if (ended || skipRest) break;
      const p = cast.find((c) => c.id === m.speakerId);
      if (!p) continue;
      speaker = p;
      herLine = spokenLine(m.texto);
      phase = 'her';
      await speak(`ligacao-grupo-${m.id}`, stripAudioTags(m.texto.replace(/\{user\}/gi, userName())), p, config.voz, keys, { soundEffects: config.vozEfeitos });
      if (voice.error) throw new Error(voice.error);
      await waitVoiceIdle();
    }
  }

  async function lastId(): Promise<number> {
    return (await listarMensagens(conversa.id!)).at(-1)?.id ?? 0;
  }

  async function listen() {
    if (ended) return;
    if (noMic) {
      phase = 'waiting';
      typing = true;
      return;
    }
    if (muted) {
      phase = 'muted';
      return;
    }
    try {
      let text = '';
      if (engine === 'navegador') {
        phase = 'waiting';
        const h = hearWithBrowser();
        browserStop = h.stop;
        text = await h.result;
        browserStop = null;
      } else {
        mic ??= await openMicrophone({ endSilenceMs: 900 });
        const pcm = await mic.nextUtterance((s) => {
          if (!ended && !typing) phase = s;
        });
        if (!pcm || ended) return;
        if (pcm.length < 16000 * 0.35) return void listen();
        phase = 'transcribing';
        aborter = new AbortController();
        text = await transcribe(engine, pcm, keys, aborter.signal);
      }
      if (ended) return;
      if (!text.trim()) return void listen();
      await myTurn(text);
    } catch (e) {
      fail(e);
    }
  }

  async function myTurn(text: string) {
    if (ended) return;
    myLine = text.trim();
    phase = 'thinking';
    try {
      const s = newSession();
      const from = await lastId();
      // A name said first ("Ayla, ...") calls on that one, like an @ in the chat.
      const named = leadingName(text, here);
      aborter = new AbortController();
      await sendLine(s, { text, call: true, forced: named != null ? [named] : [] }, { signal: aborter.signal, onSaved: () => void onChanged() });
      await voices(from);
      if (!ended) void listen();
    } catch (e) {
      fail(e);
    }
  }

  async function start() {
    if (config.voz === 'off') {
      fail(new Error('a voz dos personagens está desligada. Ligue em Configurações, "Voz dos personagens", para fazer ligações.'));
      return;
    }
    recordGroupEvent('call');
    engine = resolveListenEngine(config.ouvir, keys, config.voz);
    clock = setInterval(() => (seconds += 1), 1000);
    levelTimer = setInterval(() => (level = mic && (phase === 'waiting' || phase === 'hearing') ? mic.level() : 0), 80);
    playSound('phone');
    if (engine !== 'navegador') {
      try {
        mic = await openMicrophone({ endSilenceMs: 900 });
      } catch (e) {
        noMic = true;
        typing = true;
        notice =
          e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError')
            ? 'O app não tem permissão para usar o microfone. Dá para conversar pelo teclado, ou liberar o microfone e ligar de novo.'
            : 'Não achei um microfone neste aparelho. Dá para conversar pelo teclado.';
      }
    }
    try {
      await new Promise((r) => setTimeout(r, 900));
      if (ended) return;
      const s = newSession();
      const msgs = await listarMensagens(conversa.id!);
      const from = msgs.at(-1)?.id ?? 0;
      const last = msgs.at(-1);
      aborter = new AbortController();
      // Someone picks up: answering the person's last line if it is still unanswered.
      await answer(
        s,
        last?.papel === 'usuario'
          ? { text: last.texto, whisperTo: last.whisperTo, call: true }
          : { text: '', call: true, direction: undefined },
        { signal: aborter.signal, onSaved: () => void onChanged() },
      );
      await voices(from);
      if (!ended) void listen();
    } catch (e) {
      fail(e);
    }
  }

  function interrupt() {
    skipRest = true;
    stopVoice();
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      mic?.pause();
      browserStop?.();
      if (phase === 'waiting' || phase === 'hearing') phase = 'muted';
    } else if (phase === 'muted') void listen();
  }

  async function sendTyped(e: Event) {
    e.preventDefault();
    const text = typed.trim();
    if (!text || phase === 'thinking' || phase === 'transcribing' || phase === 'calling') return;
    typed = '';
    typing = noMic;
    interrupt();
    mic?.pause();
    browserStop?.();
    await myTurn(text);
  }

  function shutdown() {
    ended = true;
    aborter?.abort();
    stopVoice();
    mic?.close();
    mic = null;
    browserStop?.();
    if (clock) clearInterval(clock);
    if (levelTimer) clearInterval(levelTimer);
  }

  function hangUp() {
    shutdown();
    playSound('delete');
    onClose();
  }

  onMount(() => {
    void start();
  });

  onDestroy(() => {
    if (!ended) shutdown();
  });
</script>

<div class="ligacao" role="dialog" aria-modal="true" aria-label={`Ligação em grupo: ${group.name}`}>
  <header>
    <span class="rotulo">Ligação em grupo</span>
    <span class="tempo" aria-label={`Duração ${time}`}>{time}</span>
  </header>

  <div class="centro">
    <div class="roda">
      {#each here as p (p.id)}
        <div class="retrato" class:falando={phase === 'her' && speaker?.id === p.id} class:quieto={phase === 'her' && speaker?.id !== p.id}>
          {#if p.avatar}
            <img src={p.avatar} alt="" />
          {:else}
            <span class="inicial" aria-hidden="true">{p.nome.slice(0, 1)}</span>
          {/if}
          <span class="nome-roda">{firstName(p.nome)}</span>
        </div>
      {/each}
    </div>
    <div class="nivel" style:--nivel={level} aria-hidden="true"></div>
    <p class="estado" aria-live="polite">{status}</p>
    {#if notice}<p class="carregando" role="status">{notice}</p>{/if}
    {#if listening.loading}
      <p class="carregando">Preparando o reconhecimento de voz: {Math.round(listening.progress * 100)}%. Na primeira vez baixa uns 565 MB.</p>
    {/if}

    <div class="falas">
      {#if herLine && speaker}<p class="dela"><span>{speaker.nome}</span>{herLine}</p>{/if}
      {#if myLine}<p class="minha"><span>Você</span>{myLine}</p>{/if}
    </div>

    {#if phase === 'error'}
      <p class="erro" role="alert">{error}</p>
      <button class="ui-botao" type="button" onclick={() => { error = ''; void listen(); }}>Tentar de novo</button>
    {/if}
  </div>

  {#if typing}
    <form class="digitar" onsubmit={sendTyped}>
      <input class="ui-campo" type="text" bind:value={typed} placeholder="Fale com o grupo" aria-label="Escreva para o grupo" autocomplete="off" />
      <button class="botao-icone enviar" type="submit" aria-label="Enviar" disabled={!typed.trim()}><Icone nome="enviar" /></button>
    </form>
  {/if}

  <footer>
    {#if phase === 'her'}
      <button class="controle" type="button" onclick={interrupt}><span class="bola"><Icone nome="parar" /></span>Interromper</button>
    {:else}
      <button class="controle" type="button" onclick={toggleMute} aria-pressed={muted}>
        <span class="bola" class:ativo={muted}><Icone nome={muted ? 'microfone-mudo' : 'microfone'} /></span>{muted ? 'Ligar microfone' : 'Microfone'}
      </button>
    {/if}
    <button class="controle" type="button" onclick={() => (typing = !typing)} aria-pressed={typing}><span class="bola" class:ativo={typing}><Icone nome="teclado" /></span>Teclado</button>
    <button class="controle desligar" type="button" onclick={hangUp}><span class="bola"><Icone nome="desligar" /></span>Desligar</button>
  </footer>
</div>

<style>
  .ligacao {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    grid-template-rows: auto 1fr auto auto;
    padding: var(--e-6) var(--e-4) calc(var(--e-6) + env(safe-area-inset-bottom));
    background: radial-gradient(120% 70% at 50% 25%, var(--elevado), var(--fundo) 70%);
    color: var(--texto-1);
  }

  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    max-width: 560px;
    width: 100%;
    margin: 0 auto;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .tempo {
    font-variant-numeric: tabular-nums;
  }

  .centro {
    display: grid;
    align-content: center;
    justify-items: center;
    gap: var(--e-3);
    max-width: 560px;
    width: 100%;
    margin: 0 auto;
    text-align: center;
  }

  .retrato {
    --nivel: 0;
    width: 168px;
    height: 168px;
    border-radius: 50%;
    overflow: hidden;
    display: grid;
    place-items: center;
    background: var(--superficie);
    /* The ring follows the person's voice while it listens. */
    box-shadow:
      0 0 0 calc(3px + var(--nivel) * 14px) color-mix(in srgb, var(--acento) 35%, transparent),
      0 0 0 1px var(--borda);
    transition: box-shadow 90ms linear;
  }

  .retrato.falando {
    animation: falando 1.4s ease-in-out infinite;
  }

  @keyframes falando {
    0%,
    100% {
      box-shadow:
        0 0 0 4px color-mix(in srgb, var(--acento) 45%, transparent),
        0 0 0 1px var(--borda);
    }
    50% {
      box-shadow:
        0 0 0 16px color-mix(in srgb, var(--acento) 12%, transparent),
        0 0 0 1px var(--borda);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .retrato.falando {
      animation: none;
      box-shadow:
        0 0 0 6px color-mix(in srgb, var(--acento) 40%, transparent),
        0 0 0 1px var(--borda);
    }
  }

  .retrato img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .inicial {
    font-family: var(--fonte-nome);
    font-size: 4rem;
    font-weight: 600;
    color: var(--texto-2);
  }


  .estado {
    margin: 0;
    color: var(--texto-2);
  }

  .carregando {
    margin: 0;
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .falas {
    display: grid;
    gap: var(--e-2);
    width: 100%;
    margin-top: var(--e-4);
    text-align: left;
  }

  .falas p {
    margin: 0;
    padding: var(--e-3);
    border-radius: var(--raio-card);
    background: color-mix(in srgb, var(--superficie) 80%, transparent);
    border: 1px solid var(--borda);
    font-size: var(--t-pequeno);
    line-height: 1.5;
  }

  .falas span {
    display: block;
    color: var(--texto-3);
    font-size: var(--t-mini);
    margin-bottom: 2px;
  }

  .erro {
    margin: var(--e-2) 0 0;
    color: var(--erro);
  }

  .digitar {
    display: flex;
    gap: var(--e-2);
    max-width: 560px;
    width: 100%;
    margin: 0 auto var(--e-4);
  }

  .digitar input {
    flex: 1;
    min-width: 0;
  }

  footer {
    display: flex;
    justify-content: center;
    gap: var(--e-8);
  }

  .controle {
    display: grid;
    justify-items: center;
    gap: var(--e-2);
    min-width: 72px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--texto-2);
    font-size: var(--t-mini);
    cursor: pointer;
  }

  .bola {
    display: grid;
    place-items: center;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    border: 1px solid var(--borda);
    background: var(--superficie);
    color: var(--texto-1);
  }

  .bola.ativo {
    border-color: var(--acento);
    color: var(--acento);
  }

  .desligar .bola {
    background: var(--erro);
    border-color: var(--erro);
    color: var(--fundo);
  }

  .controle:focus-visible .bola {
    outline: 2px solid var(--acento);
    outline-offset: 3px;
  }
  .roda {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--e-4);
  }

  .roda .retrato {
    position: relative;
    width: 104px;
    height: 104px;
    overflow: visible;
  }

  .roda .retrato img,
  .roda .retrato .inicial {
    border-radius: 50%;
  }

  .roda .retrato.quieto {
    opacity: 0.55;
  }

  .nome-roda {
    position: absolute;
    bottom: -22px;
    left: 50%;
    transform: translateX(-50%);
    font-size: var(--t-mini);
    color: var(--texto-2);
    white-space: nowrap;
  }

  .nivel {
    --nivel: 0;
    width: 120px;
    height: 4px;
    margin-top: var(--e-6);
    border-radius: 2px;
    background: linear-gradient(90deg, var(--acento) calc(var(--nivel) * 100%), var(--borda) 0);
  }
</style>
