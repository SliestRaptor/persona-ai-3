<script lang="ts">
  // "Direção": uma folha com poucas opções para empurrar a história com um toque.
  import type { Direcao } from '../servicos/direcao';

  let {
    aberto,
    opcoes,
    aoEscolher,
    aoFechar,
  }: { aberto: boolean; opcoes: Direcao[]; aoEscolher: (id: string) => void; aoFechar: () => void } = $props();

  let el = $state<HTMLDialogElement>();

  $effect(() => {
    if (!el) return;
    if (aberto && !el.open) el.showModal();
    if (!aberto && el.open) el.close();
  });
</script>

<dialog bind:this={el} class="folha" oncancel={(e) => { e.preventDefault(); aoFechar(); }} onclick={(e) => { if (e.target === el) aoFechar(); }}>
  <h2>Direção</h2>
  <p class="ajuda">Escolha para onde a história vai. Vale só para a próxima resposta.</p>
  <ul>
    {#each opcoes as o (o.id)}
      <li><button type="button" onclick={() => aoEscolher(o.id)}>{o.nome}</button></li>
    {/each}
  </ul>
  <button class="fechar ui-botao" type="button" onclick={aoFechar}>Cancelar</button>
</dialog>

<style>
  .folha {
    width: min(92vw, 420px);
    margin: auto auto 0;
    padding: var(--e-4) var(--e-4) calc(var(--e-4) + var(--seguro-base));
    border: 1px solid var(--borda);
    border-radius: var(--raio-card) var(--raio-card) 0 0;
    background: var(--superficie);
    color: var(--texto-1);
  }

  .folha::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  h2 {
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .ajuda {
    margin: var(--e-1) 0 var(--e-3);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  ul {
    list-style: none;
    margin: 0 0 var(--e-3);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  li button {
    width: 100%;
    min-height: 48px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-corpo);
    text-align: left;
  }

  li button:hover {
    border-color: var(--acento);
  }

  .fechar {
    width: 100%;
  }
</style>
