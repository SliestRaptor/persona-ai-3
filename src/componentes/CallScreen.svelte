<script lang="ts">
  // A voice call with the character (7.3.0), like the calls of c.ai. She picks up and talks out loud;
  // the person talks back (or types, with the keyboard button). Turn by turn: while she talks the
  // microphone rests (so her own voice is not heard as the person's), and "Interromper" cuts her off.
  // Everything said goes into the conversation, marked as said in the call.
  import { onDestroy, onMount } from 'svelte';
  import Icone from './Icone.svelte';
  import { config, opcoesDeIA } from '../estado/config.svelte';
  import { resolverNomes } from '../ai/prompt';
  import { stripAudioTags, segmentos } from '../ai/formato';
  import { dividirEmPartes } from '../ai/blocos';
  import { speak, stopVoice, voice, waitVoiceIdle } from '../ai/voice/voice.svelte';
  import { hearWithBrowser, listening, openMicrophone, resolveListenEngine, transcribe, type ListenEngine, type Microphone } from '../ai/voice/listen.svelte';
  import { guardarFalaDoUsuario, responder, tomarIniciativa, type Resposta } from '../servicos/conversa';
  import { listarMensagens } from '../dados/repositorio';
  import { playSound } from '../servicos/sounds';
  import type { Conversa, Persona, Personagem } from '../dados/tipos';

  interface Props {
    personagem: Personagem;
    conversa: Conversa;
    persona: Persona;
    /** The conversation changed (a line was saved): the chat reloads. */
    onChanged: () => void | Promise<void>;
    onClose: () => void;
  }

  let { personagem, conversa, persona, onChanged, onClose }: Props = $props();

  type Phase = 'calling' | 'her' | 'waiting' | 'hearing' | 'transcribing' | 'thinking' | 'muted' | 'error';
  let phase = $state<Phase>('calling');
  let error = $state('');
  let seconds = $state(0);
  let muted = $state(false);
  let typing = $state(false);
  let typed = $state('');
  let herLine = $state('');
  let myLine = $state('');
  let level = $state(0);
  /** No microphone (refused, or none on this device): the call goes on by keyboard. */
  let noMic = $state(false);
  let notice = $state('');

  const keys = $derived({ openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() });
  let engine: ListenEngine = 'local';
  let mic: Microphone | null = null;
  let browserStop: (() => void) | null = null;
  let ended = false;
  let clock: ReturnType<typeof setInterval> | null = null;
  let levelTimer: ReturnType<typeof setInterval> | null = null;
  let aborter: AbortController | null = null;

  const name = $derived(personagem.nome);
  const time = $derived(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
  const status = $derived(
    {
      calling: 'Chamando...',
      her: `${name} está falando`,
      waiting: noMic ? 'Responda pelo teclado' : 'Pode falar',
      hearing: 'Ouvindo você...',
      transcribing: 'Entendendo...',
      thinking: `${name} está pensando...`,
      muted: 'Microfone desligado',
      error: 'A ligação travou',
    }[phase],
  );

  /** What she says, as it would be heard: the spoken parts, without actions or thoughts. */
  function spokenLine(text: string): string {
    const shown = stripAudioTags(resolverNomes(text, personagem, persona));
    const lines: string[] = [];
    for (const part of dividirEmPartes(shown)) {
      if (part.tipo !== 'fala') continue;
      for (const s of segmentos(part.texto)) if (s.tipo === 'fala') lines.push(s.texto.trim());
    }
    return lines.join(' ').trim();
  }

  function callOptions() {
    // Short and spoken; no reply suggestions in the middle of a call.
    return { ...opcoesDeIA(), call: true, tamanho: 'curta' as const, sugestoes: false };
  }

  function fail(e: unknown) {
    if (ended) return;
    phase = 'error';
    error = e instanceof Error ? e.message : String(e);
  }

  /** She talks: show the line, read it out loud with the character's voice, wait until she is done. */
  async function herTurn(r: Resposta) {
    if (ended) return;
    await onChanged();
    herLine = spokenLine(r.mensagem.texto);
    phase = 'her';
    await speak(`ligacao-${r.mensagem.id}`, resolverNomes(r.mensagem.texto, personagem, persona), personagem, config.voz, keys, { soundEffects: config.vozEfeitos });
    if (voice.error) throw new Error(voice.error);
    await waitVoiceIdle();
    if (!ended) void listen();
  }

  /** The person's turn: wait for speech (or typing), turn it into text, send it. */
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
        // Less than a third of a second is a cough or a click, not a line.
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
      await guardarFalaDoUsuario(conversa, text, undefined, true);
      await onChanged();
      const r = await responder({ personagem, conversa, opcoes: callOptions() });
      await herTurn(r);
    } catch (e) {
      fail(e);
    }
  }

  async function start() {
    if (config.voz === 'off') {
      fail(new Error('a voz dos personagens está desligada. Ligue em Configurações, "Voz dos personagens", para fazer ligações.'));
      return;
    }
    engine = resolveListenEngine(config.ouvir, keys, config.voz);
    clock = setInterval(() => (seconds += 1), 1000);
    levelTimer = setInterval(() => (level = mic && (phase === 'waiting' || phase === 'hearing') ? mic.level() : 0), 80);
    playSound('phone');
    // Ask for the microphone right away (the browser asks the person once), unless it is the browser's
    // own recognizer. Without one, the call still happens, by keyboard.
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
      const msgs = await listarMensagens(conversa.id!);
      // A line of the person still unanswered: she picks up answering it. Otherwise she just picks up.
      const r =
        msgs.at(-1)?.papel === 'usuario'
          ? await responder({ personagem, conversa, opcoes: callOptions() })
          : await tomarIniciativa({ personagem, conversa, opcoes: callOptions() }, 'ligacao');
      await herTurn(r);
    } catch (e) {
      fail(e);
    }
  }

  function interrupt() {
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

  function openKeyboard() {
    typing = !typing;
  }

  async function sendTyped(e: Event) {
    e.preventDefault();
    const text = typed.trim();
    if (!text || phase === 'thinking' || phase === 'transcribing' || phase === 'calling') return;
    typed = '';
    typing = false;
    stopVoice();
    mic?.pause();
    browserStop?.();
    await myTurn(text);
  }

  function hangUp() {
    ended = true;
    aborter?.abort();
    stopVoice();
    mic?.close();
    mic = null;
    browserStop?.();
    if (clock) clearInterval(clock);
    if (levelTimer) clearInterval(levelTimer);
    playSound('delete');
    onClose();
  }

  onMount(() => {
    void start();
  });

  onDestroy(() => {
    if (!ended) {
      ended = true;
      aborter?.abort();
      stopVoice();
      mic?.close();
      browserStop?.();
      if (clock) clearInterval(clock);
      if (levelTimer) clearInterval(levelTimer);
    }
  });
</script>

<div class="ligacao" role="dialog" aria-modal="true" aria-label={`Ligação com ${name}`}>
  <header>
    <span class="rotulo">Ligação</span>
    <span class="tempo" aria-label={`Duração ${time}`}>{time}</span>
  </header>

  <div class="centro">
    <div class="retrato" class:falando={phase === 'her'} style:--nivel={level}>
      {#if personagem.avatar}
        <img src={personagem.avatar} alt="" />
      {:else}
        <span class="inicial" aria-hidden="true">{name.slice(0, 1)}</span>
      {/if}
    </div>
    <h2>{name}</h2>
    <p class="estado" aria-live="polite">{status}</p>
    {#if notice}<p class="carregando" role="status">{notice}</p>{/if}
    {#if listening.loading}
      <p class="carregando">Preparando o reconhecimento de voz: {Math.round(listening.progress * 100)}%. Na primeira vez baixa uns 565 MB.</p>
    {/if}

    <div class="falas">
      {#if herLine}<p class="dela"><span>{name}</span>{herLine}</p>{/if}
      {#if myLine}<p class="minha"><span>Você</span>{myLine}</p>{/if}
    </div>

    {#if phase === 'error'}
      <p class="erro" role="alert">{error}</p>
      <button class="ui-botao" type="button" onclick={() => { error = ''; void listen(); }}>Tentar de novo</button>
    {/if}
  </div>

  {#if typing}
    <form class="digitar" onsubmit={sendTyped}>
      <input class="ui-campo" type="text" bind:value={typed} placeholder={`Escreva para ${name}`} aria-label={`Escreva para ${name}`} autocomplete="off" />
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
    <button class="controle" type="button" onclick={openKeyboard} aria-pressed={typing}><span class="bola" class:ativo={typing}><Icone nome="teclado" /></span>Teclado</button>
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

  h2 {
    margin: var(--e-2) 0 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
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
</style>
