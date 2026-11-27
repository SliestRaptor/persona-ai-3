<script lang="ts">
  // A small notice when an achievement or a daily mission pays (6.0.0: counted on the device).
  // Shows one at a time, never over the message box: it sits at the top, and goes away by itself
  // or with a tap.
  import { dismissReward, rewards } from '../economia/wallet.svelte';
  import Icone from './Icone.svelte';
  import { playSound } from '../servicos/sounds';

  const atual = $derived(rewards[0]);

  $effect(() => {
    if (!atual) return;
    const key = atual.key;
    playSound('achievement');
    const t = setTimeout(() => dismissReward(key), 6000);
    return () => clearTimeout(t);
  });
</script>

{#if atual}
  {#key atual.key}
    <a class="nova" href="#/conquistas" aria-live="polite" onclick={() => dismissReward(atual.key)}>
      <span class="selo"><Icone nome={atual.kind === 'missao' ? 'check' : 'trofeu'} tamanho={20} /></span>
      <span class="texto">
        <strong>{atual.kind === 'missao' ? 'Missão' : 'Conquista'}: {atual.name}</strong>
        <small>+{atual.diamonds} diamantes</small>
      </span>
    </a>
  {/key}
{/if}

<style>
  .nova {
    position: fixed;
    z-index: 50;
    /* Just below the top bar (68px), so it never covers the title or the buttons there. */
    top: calc(68px + var(--e-2) + var(--seguro-topo));
    left: 50%;
    display: flex;
    align-items: center;
    gap: var(--e-3);
    max-width: min(92vw, 420px);
    padding: var(--e-2) var(--e-4) var(--e-2) var(--e-2);
    border: 1px solid color-mix(in srgb, var(--acento) 50%, var(--borda));
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    text-decoration: none;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.35);
    transform: translateX(-50%);
    animation: desce var(--mov-normal) var(--curva-saida) both;
  }

  .selo {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--acento);
    color: var(--sobre-acento);
  }

  .texto {
    display: grid;
  }

  small {
    color: var(--texto-2);
  }

  @keyframes desce {
    from {
      opacity: 0;
      transform: translate(-50%, calc(-12px * var(--desloc)));
    }
  }
</style>
