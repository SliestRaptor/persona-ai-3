<script lang="ts">
  // The guided tour on screen (6.4.0): dims the app, rings the target and shows a balloon with an
  // arrow pointing at it. Back, Next and Skip; Esc skips, the arrows and Enter move. Clicking the dim
  // area goes to the next step. The app behind cannot be used while it is open.
  import { onDestroy, onMount, tick } from 'svelte';
  import { placeBalloon, TOURS, type TourId, type TourStep } from '../servicos/tour';

  let { id, onClose }: { id: TourId; onClose: () => void } = $props();

  // Steps whose target is not on this screen (the side menu on a phone, a warning that is not showing) are left out.
  const onScreen = (sel: string) => {
    const el = document.querySelector(sel);
    return el && el.getClientRects().length > 0 ? el : null;
  };
  // The tour is keyed by its id in App.svelte, so taking the id once is the intent.
  // svelte-ignore state_referenced_locally
  const steps: TourStep[] = TOURS[id].filter((s) => !s.target || onScreen(s.target));

  let index = $state(0);
  let balloon = $state<HTMLDivElement | null>(null);
  let nextButton = $state<HTMLButtonElement | null>(null);
  let ring = $state<{ left: number; top: number; width: number; height: number } | null>(null);
  let spot = $state<{ x: number; y: number; side: 'direita' | 'baixo' | 'cima'; arrow: number } | null>(null);

  const step = $derived(steps[index]);
  const last = $derived(index === steps.length - 1);

  function target(): Element | null {
    return step?.target ? onScreen(step.target) : null;
  }

  /** Brings the target into view, inside the box that scrolls (it may start below a header). */
  function bringIntoView(el: Element) {
    const r = el.getBoundingClientRect();
    let top = 0;
    let bottom = innerHeight;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) {
        const c = p.getBoundingClientRect();
        top = Math.max(0, c.top);
        bottom = Math.min(innerHeight, c.bottom);
        break;
      }
    }
    if (r.top < top + 16 || r.bottom > bottom - 16) el.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  function place() {
    const el = target();
    if (!balloon) return;
    const b = { width: balloon.offsetWidth, height: balloon.offsetHeight };
    if (!el) {
      ring = null;
      spot = { x: Math.max(16, (innerWidth - b.width) / 2), y: Math.max(16, (innerHeight - b.height) / 2.4), side: 'baixo', arrow: -1 };
      return;
    }
    const r = el.getBoundingClientRect();
    const margin = 8;
    // A target taller or wider than the screen (a long first message) is ringed only where it shows.
    const left = Math.max(4, r.left - margin);
    const top = Math.max(4, r.top - margin);
    const right = Math.min(innerWidth - 4, r.right + margin);
    const bottom = Math.min(innerHeight - 4, r.bottom + margin);
    ring = { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
    spot = placeBalloon({ left, top, right, bottom, width: right - left, height: bottom - top }, b, { width: innerWidth, height: innerHeight });
  }

  let frame = 0;
  function follow(bring: boolean) {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const el = target();
      if (bring && el) bringIntoView(el);
      place();
    });
  }

  async function show() {
    const el = target();
    if (el) bringIntoView(el);
    await tick();
    // Right away, and again on the next frame (a covered window may hold its frames for a while).
    place();
    requestAnimationFrame(place);
    nextButton?.focus({ preventScroll: true });
  }

  function go(d: number) {
    if (index + d >= steps.length) return onClose();
    index = Math.max(0, index + d);
    void show();
  }

  function keys(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  }

  // The screen keeps drawing after the tour opens (pictures, lists that arrive later): follow it.
  let changes: MutationObserver | null = null;
  const onScroll = () => follow(false);
  const onResize = () => follow(true);

  onMount(() => {
    if (!steps.length) {
      onClose();
      return;
    }
    changes = new MutationObserver((list) => {
      if (list.some((m) => !balloon?.parentElement?.contains(m.target))) follow(true);
    });
    changes.observe(document.body, { childList: true, subtree: true });
    addEventListener('scroll', onScroll, true);
    addEventListener('resize', onResize);
    addEventListener('keydown', keys, true);
    void show();
  });

  onDestroy(() => {
    changes?.disconnect();
    removeEventListener('scroll', onScroll, true);
    removeEventListener('resize', onResize);
    removeEventListener('keydown', keys, true);
    if (frame) cancelAnimationFrame(frame);
  });
</script>

{#if step}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="camada" class:sem-alvo={!ring} onclick={(e) => e.target === e.currentTarget && go(1)}>
    {#if ring}
      <div class="destaque" style:left="{ring.left}px" style:top="{ring.top}px" style:width="{ring.width}px" style:height="{ring.height}px"></div>
    {/if}
    <div
      bind:this={balloon}
      class="balao"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-titulo"
      aria-describedby="tour-texto"
      style:left="{spot?.x ?? -9999}px"
      style:top="{spot?.y ?? -9999}px"
    >
      {#if spot && spot.arrow >= 0}
        <span
          class="seta {spot.side}"
          style:top={spot.side === 'direita' ? `${spot.arrow}px` : undefined}
          style:left={spot.side !== 'direita' ? `${spot.arrow}px` : undefined}
        ></span>
      {/if}
      <h2 id="tour-titulo">{step.title}</h2>
      <p id="tour-texto">{step.text}</p>
      <div class="acoes">
        <span class="contador">{index + 1} de {steps.length}</span>
        <button class="pular" type="button" onclick={onClose}>Pular o guia</button>
        {#if index > 0}
          <button class="ui-botao" type="button" onclick={() => go(-1)}>Voltar</button>
        {/if}
        <button bind:this={nextButton} class="ui-botao principal" type="button" onclick={() => go(1)}>{last ? 'Concluir' : 'Próximo'}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .camada {
    position: fixed;
    inset: 0;
    z-index: 400;
  }

  .camada.sem-alvo {
    background: rgb(8 5 7 / 0.62);
  }

  /* The ring and, around it, the dim: one huge shadow, so the target stays bright and touchable to the eye. */
  .destaque {
    position: fixed;
    border-radius: var(--raio-card);
    box-shadow:
      0 0 0 3px var(--acento),
      0 0 0 9999px rgb(8 5 7 / 0.62);
    pointer-events: none;
    transition:
      left var(--mov-normal, 220ms) var(--curva-movimento, ease),
      top var(--mov-normal, 220ms) var(--curva-movimento, ease),
      width var(--mov-normal, 220ms) var(--curva-movimento, ease),
      height var(--mov-normal, 220ms) var(--curva-movimento, ease);
  }

  .balao {
    position: fixed;
    width: min(340px, calc(100vw - 24px));
    padding: var(--e-4) var(--e-4) var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.45);
    transition:
      left var(--mov-normal, 220ms) var(--curva-movimento, ease),
      top var(--mov-normal, 220ms) var(--curva-movimento, ease);
  }

  h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-size: var(--t-titulo);
    font-weight: 600;
    line-height: 1.2;
  }

  p {
    margin: 0 0 var(--e-3);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    line-height: 1.5;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--e-2);
  }

  .contador {
    margin-right: auto;
    color: var(--texto-3);
    font-size: var(--t-mini);
    font-variant-numeric: tabular-nums;
  }

  .pular {
    min-height: 44px;
    padding: 0 var(--e-2);
    border: none;
    background: none;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .pular:hover {
    color: var(--texto-1);
  }

  /* A small square turned 45 degrees, half of it under the balloon. */
  .seta {
    position: absolute;
    width: 16px;
    height: 16px;
    background: var(--elevado);
    border: 1px solid var(--borda);
    transform: rotate(45deg);
  }

  .seta.direita {
    left: -9px;
    border-top-color: transparent;
    border-right-color: transparent;
  }

  .seta.baixo {
    top: -9px;
    border-right-color: transparent;
    border-bottom-color: transparent;
  }

  .seta.cima {
    bottom: -9px;
    border-left-color: transparent;
    border-top-color: transparent;
  }

  @media (prefers-reduced-motion: reduce) {
    .destaque,
    .balao {
      transition: none;
    }
  }
</style>
