<script lang="ts">
  import type { Snippet } from 'svelte';
  import { voltar } from '../estado/rota.svelte';
  import Icone from './Icone.svelte';

  let {
    titulo = '',
    comVoltar = false,
    esquerda,
    acoes,
  }: { titulo?: string; comVoltar?: boolean; esquerda?: Snippet; acoes?: Snippet } = $props();
</script>

<header class="topo">
  {#if comVoltar}
    <button class="botao" type="button" onclick={voltar} aria-label="Voltar"><Icone nome="voltar" /></button>
  {/if}
  {#if esquerda}
    {@render esquerda()}
  {:else}
    <h1 class="titulo">{titulo}</h1>
  {/if}
  <div class="acoes">{#if acoes}{@render acoes()}{/if}</div>
</header>

<style>
  .topo {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    padding: calc(var(--e-3) + var(--seguro-topo)) var(--e-4) var(--e-3);
    border-bottom: 1px solid var(--borda);
    min-height: 68px;
  }

  .titulo {
    flex: 1;
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
    line-height: 1.1;
  }

  .acoes {
    display: flex;
    gap: var(--e-2);
    margin-left: auto;
  }

  .botao {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1px solid var(--borda);
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
    transition:
      color var(--mov-rapido) var(--curva),
      border-color var(--mov-rapido) var(--curva);
  }

  .botao:hover {
    color: var(--texto-1);
    border-color: var(--texto-3);
  }

  :global(.topo .botao-icone) {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1px solid var(--borda);
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
    text-decoration: none;
    transition:
      color var(--mov-rapido) var(--curva),
      border-color var(--mov-rapido) var(--curva);
  }

  :global(.topo .botao-icone:hover) {
    color: var(--texto-1);
    border-color: var(--texto-3);
  }
</style>
