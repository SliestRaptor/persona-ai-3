<script lang="ts">
  // The chat's "more" sheet on phones and small windows (3.0.0): the top bar has room only for the
  // name, the search and this button, so editing, memory, lines and restarting live here.
  // On wide screens the side panel already shows all of it.
  import Icone from './Icone.svelte';

  let {
    aberto,
    personagemId,
    memoriaNova,
    comLinhas,
    podeRecomecar,
    aoLinhas,
    aoRecomecar,
    aoBuscar,
    aoFechar,
  }: {
    aberto: boolean;
    personagemId: number;
    memoriaNova: boolean;
    comLinhas: boolean;
    podeRecomecar: boolean;
    aoLinhas: () => void;
    aoRecomecar: () => void;
    /** 7.3.0: on narrow screens the search lives here (the call button took its place on top). */
    aoBuscar: () => void;
    aoFechar: () => void;
  } = $props();

  let el = $state<HTMLDialogElement>();

  $effect(() => {
    if (!el) return;
    if (aberto && !el.open) el.showModal();
    if (!aberto && el.open) el.close();
  });
</script>

<dialog bind:this={el} class="folha" aria-label="Mais opções da conversa" oncancel={(e) => { e.preventDefault(); aoFechar(); }} onclick={(e) => { if (e.target === el) aoFechar(); }}>
  <ul>
    <li class="so-estreito"><button type="button" onclick={aoBuscar}><Icone nome="lupa" /> Procurar na conversa</button></li>
    <li><a href={`#/memoria/${personagemId}`} class:novo={memoriaNova} onclick={aoFechar}><Icone nome="caderno" /> O que ela sabe de você{#if memoriaNova}<span class="ponto" aria-label="(novo)"></span>{/if}</a></li>
    <li><a href={`#/editar/${personagemId}`} onclick={aoFechar}><Icone nome="lapis" /> Editar personagem</a></li>
    {#if comLinhas}
      <li><button type="button" onclick={aoLinhas}><Icone nome="ramo" /> Linhas da história</button></li>
    {/if}
    <li><button type="button" onclick={aoRecomecar} disabled={!podeRecomecar}><Icone nome="restart" /> Recomeçar a história</button></li>
  </ul>
  <button class="fechar ui-botao" type="button" onclick={aoFechar}>Fechar</button>
</dialog>

<style>
  /* Shown only where the top bar has no room for the search button. */
  @media (min-width: 481px) {
    .so-estreito {
      display: none;
    }
  }

  .folha {
    width: min(92vw, 420px);
    margin: auto auto 0;
    padding: var(--e-4) var(--e-4) calc(var(--e-4) + var(--seguro-base));
    border: 1px solid var(--borda);
    border-radius: var(--raio-card) var(--raio-card) 0 0;
    background: var(--superficie);
    color: var(--texto-1);
  }

  .folha[open] {
    animation: entra-subindo 260ms var(--curva-saida) backwards;
  }

  .folha::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  ul {
    list-style: none;
    margin: 0 0 var(--e-3);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  li a,
  li button {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    width: 100%;
    min-height: 52px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
    font-size: var(--t-corpo);
    text-align: left;
    text-decoration: none;
  }

  li a:hover,
  li button:hover:not(:disabled) {
    border-color: var(--acento);
  }

  li button:disabled {
    opacity: 0.45;
  }

  .ponto {
    width: 8px;
    height: 8px;
    margin-left: auto;
    border-radius: 50%;
    background: var(--acento);
  }

  .fechar {
    width: 100%;
  }
</style>
