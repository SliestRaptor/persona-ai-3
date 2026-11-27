<script lang="ts">
  // What sits behind the conversation. Three modes (Settings): the character's portrait blurred
  // (computer only), the dynamic scene background, or nothing. The dynamic one fades between
  // colours as the story moves; the optional effects layer draws the weather on top of it.
  import type { EstadoDaConversa } from '../dados/tipos';
  import { backdropFor } from '../servicos/backdrop';
  import type { GenreId } from '../servicos/genres';
  import SceneEffects from './SceneEffects.svelte';

  let {
    mode,
    effects,
    avatar,
    estado,
    genres,
    theme,
  }: {
    mode: 'dynamic' | 'portrait' | 'plain';
    effects: boolean;
    avatar: string | null;
    estado: EstadoDaConversa | null;
    genres: GenreId[];
    theme: 'escuro' | 'claro';
  } = $props();

  let reduceMotion = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  $effect(() => {
    const q = matchMedia('(prefers-reduced-motion: reduce)');
    const on = () => (reduceMotion = q.matches);
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  });

  const scene = $derived(
    estado ? backdropFor(estado, genres, theme, new Date()) : backdropFor({ sceneAmbient: '', sceneLight: '', sceneMood: '', sceneEffect: '', hora: '' }, genres, theme, new Date()),
  );
  const style = $derived(
    `--bd-top:${scene.top};--bd-bottom:${scene.bottom};--bd-glow:${scene.glow};--bd-spot:${scene.spot};--bd-glow-a:${scene.glowStrength};--bd-tint:${scene.tint};--bd-tint-a:${scene.tintStrength};--bd-dim:${scene.dim}`,
  );
</script>

{#if mode === 'portrait' && avatar}
  <img class="retrato" src={avatar} alt="" aria-hidden="true" />
{:else if mode === 'dynamic'}
  <div class="cena" {style} aria-hidden="true">
    <!-- Patches of the place's colours spread over the base gradient, drifting very slowly. -->
    <div class="manchas"></div>
    {#if effects && !reduceMotion && scene.effect !== 'nenhum'}
      <SceneEffects effect={scene.effect} {theme} />
    {/if}
  </div>
{/if}

<style>
  .retrato,
  .cena {
    position: absolute;
    z-index: -1;
    pointer-events: none;
  }

  /* The blurred portrait is a computer-only ambience, as before 1.6.0. */
  .retrato {
    display: none;
  }

  @media (min-width: 1024px) {
    .retrato {
      display: block;
      inset: -15%;
      width: 130%;
      height: 130%;
      object-fit: cover;
      filter: blur(90px) saturate(1.2);
      opacity: 0.22;
    }

    :global([data-tema='claro']) .retrato {
      opacity: 0.14;
    }
  }

  .cena {
    inset: 0;
    overflow: hidden;
    background:
      radial-gradient(ellipse 90% 60% at 50% 115%, color-mix(in srgb, var(--bd-tint) calc(var(--bd-tint-a) * 100%), transparent), transparent 75%),
      linear-gradient(color-mix(in srgb, var(--bd-tint) calc(var(--bd-tint-a) * 45%), transparent), color-mix(in srgb, var(--bd-tint) calc(var(--bd-tint-a) * 45%), transparent)),
      radial-gradient(ellipse 75% 55% at 22% -5%, color-mix(in srgb, var(--bd-glow) calc(var(--bd-glow-a) * 100%), transparent), transparent 72%),
      linear-gradient(172deg, var(--bd-top), var(--bd-bottom));
    /* The custom properties are registered in app.css, so the colours fade instead of jumping. */
    transition:
      --bd-spot 1.8s var(--curva),
      --bd-top 1.8s var(--curva),
      --bd-bottom 1.8s var(--curva),
      --bd-glow 1.8s var(--curva),
      --bd-glow-a 1.8s var(--curva),
      --bd-tint 1.8s var(--curva),
      --bd-tint-a 1.8s var(--curva),
      --bd-dim 1.8s var(--curva);
  }

  /* Night and fear darken the colours (the effects stay on top, at full strength). The value is
     inherited from .cena while it fades, so no transition here. */
  .cena::after {
    content: '';
    position: absolute;
    inset: 0;
    background: rgb(0 0 0 / calc(var(--bd-dim) * 75%));
  }

  /* The colour patches: seven soft blobs of the glow, the second colour and the mood, larger than the
     screen so their slow drift never shows an edge. Only transform moves, so it costs nothing. */

  .manchas {
    position: absolute;
    inset: -25%;
    background:
      radial-gradient(circle 30vmax at 14% 18%, color-mix(in srgb, var(--bd-glow) calc(30% + var(--bd-glow-a) * 60%), transparent), transparent),
      radial-gradient(circle 26vmax at 42% 8%, color-mix(in srgb, var(--bd-spot) calc(22% + var(--bd-glow-a) * 50%), transparent), transparent),
      radial-gradient(circle 32vmax at 80% 24%, color-mix(in srgb, var(--bd-spot) calc(34% + var(--bd-glow-a) * 60%), transparent), transparent),
      radial-gradient(circle 24vmax at 58% 56%, color-mix(in srgb, var(--bd-glow) calc(16% + var(--bd-glow-a) * 40%), transparent), transparent),
      radial-gradient(circle 30vmax at 22% 80%, color-mix(in srgb, var(--bd-spot) calc(26% + var(--bd-glow-a) * 50%), transparent), transparent),
      radial-gradient(circle 26vmax at 66% 92%, color-mix(in srgb, var(--bd-glow) calc(14% + var(--bd-glow-a) * 36%), transparent), transparent),
      radial-gradient(circle 34vmax at 92% 78%, color-mix(in srgb, var(--bd-tint) calc(var(--bd-tint-a) * 130%), transparent), transparent);
    animation: deriva 60s ease-in-out infinite alternate;
  }

  @keyframes deriva {
    0% {
      transform: translate(0, 0) rotate(0deg) scale(1);
    }
    50% {
      transform: translate(4%, -3%) rotate(6deg) scale(1.06);
    }
    100% {
      transform: translate(-3%, 4%) rotate(-5deg) scale(1.02);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .manchas {
      animation: none;
    }
  }
</style>
