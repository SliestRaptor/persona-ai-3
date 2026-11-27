<script lang="ts">
  // 4.8.0: the screen over the editor while a character is saved and the AI writes its summary.
  // A ring fills as the answer arrives, with the part being written and its last words.
  // 4.9.0: glow and particles around the ring, and a last step that shows the summary to read and edit.
  import Avatar from './Avatar.svelte';
  import CampoComIA from './CampoComIA.svelte';
  import Icone from './Icone.svelte';
  import type { PackageProgress } from '../servicos/criacao';
  import { MAX_SUMMARY_CHARS } from '../servicos/criacao';

  let {
    name,
    photo = null,
    phase,
    progress = null,
    editing = false,
    showNames = (t: string) => t,
    summary = '',
    aiSummary = '',
    speech = '',
    aiSpeech = '',
    summaryError = '',
    summarySaving = false,
    onSummaryInput,
    onSpeechInput,
    onDone,
    aiReady = false,
    aiWorking = null,
    onAi,
    onUndo,
    undoable = {},
  }: {
    name: string;
    photo?: string | null;
    /** "saving": writing to the device; "ai": the AI is writing; "done": the summary to read and edit. */
    phase: 'saving' | 'ai' | 'done';
    progress?: PackageProgress | null;
    editing?: boolean;
    /** Puts the name in place of {char} and "você" in place of {user}. */
    showNames?: (t: string) => string;
    /** The summary as it is now (the person may have edited it). */
    summary?: string;
    /** The summary as the AI wrote it, to go back to (empty: no new summary this time). */
    aiSummary?: string;
    /** 5.0.0: the speech examples, as they are now and as the AI wrote them (empty: none this time). */
    speech?: string;
    aiSpeech?: string;
    summaryError?: string;
    summarySaving?: boolean;
    onSummaryInput?: (text: string) => void;
    onSpeechInput?: (text: string) => void;
    onDone?: () => void;
    /** 5.1.0: "Acrescentar" and "Alterar" on the summary and on the speech examples. */
    aiReady?: boolean;
    aiWorking?: 'cartao' | 'exemplosDeFala' | null;
    onAi?: (field: 'cartao' | 'exemplosDeFala', mode: 'acrescentar' | 'alterar', request: string) => void;
    onUndo?: (field: 'cartao' | 'exemplosDeFala') => void;
    undoable?: { cartao?: boolean; exemplosDeFala?: boolean };
  } = $props();

  // The same 1440px line as the CSS: on the big monitors the photo grows with the ring.
  let width = $state(typeof window === 'undefined' ? 0 : window.innerWidth);
  const scale = $derived(width >= 1440 ? 1.4 : 1);

  const RADIUS = 70;
  const LENGTH = 2 * Math.PI * RADIUS;

  const fraction = $derived(phase === 'done' ? 1 : phase === 'ai' ? (progress?.fraction ?? 0.02) : 0);
  const percent = $derived(Math.round(fraction * 100));
  // The bright point at the head of the arc (the svg is turned -90deg, so angle 0 is the top).
  const head = $derived({ x: 80 + RADIUS * Math.cos(2 * Math.PI * fraction), y: 80 + RADIUS * Math.sin(2 * Math.PI * fraction) });

  const STAGE_TEXT: Record<PackageProgress['stage'], string> = {
    cartao: 'Escrevendo o resumo',
    falas: 'Escrevendo os exemplos de fala',
    topicos: 'Separando a lore em tópicos',
    rituais: 'Pensando nos rituais de vocês',
    arco: 'Montando os passos do objetivo',
  };

  const title = $derived(
    phase === 'done'
      ? aiSummary && aiSpeech
        ? `O resumo e as falas de ${name} estão prontos`
        : aiSpeech
          ? `As falas de ${name} estão prontas`
          : `O resumo de ${name} está pronto`
      : phase === 'saving'
        ? editing
          ? `Salvando ${name}`
          : `Criando ${name}`
        : progress
          ? STAGE_TEXT[progress.stage]
          : 'A IA está começando',
  );

  const words = $derived(summary.split(/\s+/).filter(Boolean).length);
  const lines = $derived(speech.split(/\n\s*\n/).filter((x) => x.trim()).length);
  const edited = $derived(summary.trim() !== aiSummary.trim() || speech.trim() !== aiSpeech.trim());
  const both = $derived(!!aiSummary && !!aiSpeech);

  /** Sparks that leave the ring and drift out, each with its own angle, size, speed and start. */
  const SPARKS = Array.from({ length: 26 }, (_, i) => {
    const r = (n: number) => {
      const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return {
      angle: Math.round(r(1) * 360),
      spin: Math.round((r(2) - 0.5) * 70),
      size: (2 + r(3) * 3.5).toFixed(1),
      from: Math.round(78 + r(4) * 18),
      to: Math.round(130 + r(5) * 70),
      duration: (2.6 + r(6) * 2.8).toFixed(2),
      delay: (-r(7) * 5).toFixed(2),
      cream: r(8) > 0.65,
    };
  });
</script>

<svelte:window bind:innerWidth={width} />

<div class="tela" class:pronta={phase === 'done'} role="dialog" aria-modal="true" aria-labelledby="criando-titulo">
  <div class="miolo">
    <div class="anel" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} aria-label="Progresso da IA">
      <div class="brilho" aria-hidden="true"></div>
      <div class="faiscas" aria-hidden="true">
        {#each SPARKS as s, i (i)}
          <i
            class:creme={s.cream}
            style={`--a:${s.angle}deg;--spin:${s.spin}deg;--s:${s.size}px;--r0:${s.from};--r1:${s.to};--d:${s.duration}s;--delay:${s.delay}s`}
          ></i>
        {/each}
      </div>
      <svg viewBox="0 0 160 160" aria-hidden="true">
        <defs>
          <filter id="criando-luz" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle class="trilho" cx="80" cy="80" r={RADIUS} />
        <circle class="feito" cx="80" cy="80" r={RADIUS} stroke-dasharray={LENGTH} stroke-dashoffset={LENGTH * (1 - fraction)} filter="url(#criando-luz)" />
        {#if phase === 'ai'}
          <circle class="cabeca" cx={head.x} cy={head.y} r="5" filter="url(#criando-luz)" />
        {/if}
      </svg>
      <div class="rosto">
        <Avatar nome={name || '?'} tamanho={Math.round((phase === 'done' ? 72 : 96) * scale)} imagem={photo} />
        {#if phase === 'done'}<span class="selo" aria-hidden="true"><Icone nome="check" tamanho={18} /></span>{/if}
      </div>
    </div>

    {#if phase !== 'done'}
      <p class="numero" aria-hidden="true">{phase === 'ai' ? `${percent}%` : '...'}</p>
    {/if}
    <h2 id="criando-titulo" aria-live="polite">{title}</h2>

    {#if phase === 'done'}
      <p class="nota">
        Leia e, se quiser, mude o que não ficou do seu jeito: {'{char}'} é o personagem e {'{user}'} é você.
      </p>
      {#if aiSummary}
        <div class="bloco" class:metade={both}>
          <CampoComIA
            id="criando-resumo"
            rotulo="Resumo do personagem"
            ajuda={`${words} palavras, é o que a IA lê no lugar da ficha.`}
            bind:valor={() => summary, (v) => onSummaryInput?.(v)}
            maxlength={MAX_SUMMARY_CHARS}
            podeGerar={aiReady}
            ocupado={summarySaving || (aiWorking !== null && aiWorking !== 'cartao')}
            gerando={aiWorking === 'cartao'}
            aoAcrescentar={(p) => onAi?.('cartao', 'acrescentar', p)}
            aoAlterar={(p) => onAi?.('cartao', 'alterar', p)}
            aoDesfazer={undoable.cartao ? () => onUndo?.('cartao') : undefined}
          />
        </div>
      {/if}
      {#if aiSpeech}
        <div class="bloco" class:metade={both}>
          <CampoComIA
            id="criando-falas"
            rotulo="Exemplos de fala"
            ajuda={`${lines} ${lines === 1 ? 'exemplo' : 'exemplos'}, vão em todas as mensagens.`}
            bind:valor={() => speech, (v) => onSpeechInput?.(v)}
            maxlength={4000}
            podeGerar={aiReady}
            ocupado={summarySaving || (aiWorking !== null && aiWorking !== 'exemplosDeFala')}
            gerando={aiWorking === 'exemplosDeFala'}
            aoAcrescentar={(p) => onAi?.('exemplosDeFala', 'acrescentar', p)}
            aoAlterar={(p) => onAi?.('exemplosDeFala', 'alterar', p)}
            aoDesfazer={undoable.exemplosDeFala ? () => onUndo?.('exemplosDeFala') : undefined}
          />
        </div>
      {/if}
      {#if summaryError}<p class="ui-erro" role="alert">{summaryError}</p>{/if}
      <div class="acoes">
        {#if edited}
          <button
            class="ui-botao"
            type="button"
            disabled={summarySaving}
            onclick={() => {
              onSummaryInput?.(aiSummary);
              onSpeechInput?.(aiSpeech);
            }}>Voltar ao texto da IA</button
          >
        {/if}
        <button class="ui-botao principal" type="button" disabled={summarySaving || aiWorking !== null} onclick={() => onDone?.()}>
          <Icone nome="check" tamanho={18} />
          {summarySaving ? 'Salvando...' : edited ? 'Salvar e seguir' : editing ? 'Concluir' : 'Ir conversar'}
        </button>
      </div>
    {:else if phase === 'ai' && progress?.tail}
      <p class="rastro" aria-hidden="true">...{showNames(progress.tail)}</p>
    {:else if phase === 'ai'}
      <p class="rastro" aria-hidden="true">Lendo a ficha de {name}...</p>
    {/if}

    {#if phase !== 'done'}
      <p class="nota">
        {phase === 'ai' ? 'O personagem já está salvo. O resumo é o que a IA lê nas conversas, e leva uns 10 a 40 segundos, conforme o tamanho da ficha. Não feche a tela.' : 'Só um instante.'}
      </p>
    {/if}
  </div>
</div>

<style>
  .tela {
    --k: 1;
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    place-items: center;
    overflow-y: auto;
    padding: var(--e-6) var(--e-4);
    background: var(--fundo);
  }

  /* The project's rule: animation never hides text, it only slides. */
  .miolo {
    animation: sobe var(--mov-normal, 240ms) var(--curva-saida, ease-out);
    display: grid;
    justify-items: center;
    gap: var(--e-3);
    width: min(100%, 440px);
    text-align: center;
  }

  .pronta .miolo {
    width: min(100%, 720px);
  }

  .anel {
    position: relative;
    width: calc(208px * var(--k));
    height: calc(208px * var(--k));
    transition:
      width var(--mov-normal, 240ms) var(--curva-saida, ease-out),
      height var(--mov-normal, 240ms) var(--curva-saida, ease-out);
  }

  .pronta .anel {
    width: calc(148px * var(--k));
    height: calc(148px * var(--k));
  }

  /* A warm light behind the ring that breathes slowly. */
  .brilho {
    position: absolute;
    inset: -34%;
    border-radius: 50%;
    background: radial-gradient(circle, color-mix(in srgb, var(--acento) 34%, transparent) 0%, color-mix(in srgb, var(--acento) 12%, transparent) 38%, transparent 68%);
    animation: respira 2.8s ease-in-out infinite;
    pointer-events: none;
  }

  .faiscas {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .faiscas i {
    position: absolute;
    top: 50%;
    left: 50%;
    width: var(--s);
    height: var(--s);
    margin: calc(var(--s) / -2) 0 0 calc(var(--s) / -2);
    border-radius: 50%;
    background: var(--acento);
    box-shadow: 0 0 8px 1px var(--acento);
    opacity: 0;
    animation: voa var(--d) cubic-bezier(0.2, 0.6, 0.3, 1) var(--delay) infinite;
    will-change: transform, opacity;
  }

  .faiscas i.creme {
    background: var(--texto-1);
    box-shadow: 0 0 6px 1px color-mix(in srgb, var(--texto-1) 70%, transparent);
  }

  .pronta .faiscas i {
    animation-duration: calc(var(--d) * 1.8);
  }

  svg {
    position: relative;
    width: 100%;
    height: 100%;
    overflow: visible;
    transform: rotate(-90deg);
  }

  circle {
    fill: none;
    stroke-width: 8;
  }

  .trilho {
    stroke: var(--elevado);
  }

  .feito {
    stroke: var(--acento);
    stroke-linecap: round;
    transition: stroke-dashoffset 400ms var(--curva-saida, ease-out);
  }

  .cabeca {
    fill: var(--texto-1);
    stroke: none;
  }

  .rosto {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
  }

  .selo {
    position: absolute;
    right: 14%;
    bottom: 14%;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: var(--acento);
    color: var(--sobre-acento);
    box-shadow: 0 0 14px var(--acento);
  }

  .numero {
    margin: 0;
    color: var(--texto-1);
    font-family: var(--fonte-nome);
    font-size: var(--t-titulo);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-shadow: 0 0 18px color-mix(in srgb, var(--acento) 55%, transparent);
  }

  h2 {
    margin: 0;
    color: var(--texto-1);
    font-size: var(--t-grande);
    font-weight: 600;
    text-wrap: balance;
  }

  .rastro {
    display: -webkit-box;
    min-height: 3em;
    margin: 0;
    overflow: hidden;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    font-style: italic;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .nota {
    margin: var(--e-2) 0 0;
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .pronta .nota {
    margin: 0;
    color: var(--texto-2);
  }

  .bloco {
    display: grid;
    gap: var(--e-1);
    width: 100%;
    text-align: left;
  }

  .bloco :global(.campo-ia textarea) {
    width: 100%;
    min-height: 12rem;
    height: min(40vh, 34rem);
    resize: vertical;
    text-align: left;
    line-height: 1.55;
  }

  .bloco :global(.campo-ia .ui-ajuda) {
    margin-bottom: var(--e-2);
  }

  /* With the summary and the speech examples, each box takes about half the room. */
  .bloco.metade :global(.campo-ia textarea) {
    height: min(28vh, 22rem);
    min-height: 9rem;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--e-2);
    width: 100%;
  }

  /* On the big monitors the ring and the text grow with the screen, so it does not look lost. */
  @media (min-width: 1440px) {
    .tela {
      --k: 1.4;
    }

    .miolo {
      width: min(100%, 560px);
    }

    .pronta .miolo {
      width: min(100%, 880px);
    }

    h2 {
      font-size: calc(var(--t-grande) * 1.25);
    }

    .numero {
      font-size: var(--t-grande);
    }

    .rastro,
    .nota {
      font-size: var(--t-corpo);
    }

    .bloco :global(.campo-ia textarea) {
      height: min(48vh, 40rem);
    }

    .bloco.metade :global(.campo-ia textarea) {
      height: min(30vh, 24rem);
    }
  }

  @keyframes sobe {
    from {
      transform: translateY(12px);
    }
  }

  @keyframes respira {
    0%,
    100% {
      transform: scale(0.92);
      opacity: 0.75;
    }
    50% {
      transform: scale(1.06);
      opacity: 1;
    }
  }

  /* --k scales the whole ring (bigger on a wide screen); the radii are in ring units. */
  @keyframes voa {
    0% {
      transform: rotate(var(--a)) translateY(calc(var(--r0) * var(--k) * -1px)) scale(0.4);
      opacity: 0;
    }
    18% {
      opacity: 1;
    }
    100% {
      transform: rotate(calc(var(--a) + var(--spin))) translateY(calc(var(--r1) * var(--k) * -1px)) scale(1);
      opacity: 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .miolo,
    .brilho {
      animation: none;
    }

    .faiscas {
      display: none;
    }

    .feito,
    .anel {
      transition: none;
    }
  }
</style>
