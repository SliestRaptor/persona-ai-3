<script lang="ts">
  // The 18+ confirmation (6.1.0): covers the whole app until the person says they are an adult.
  // Saying no keeps the app closed. The terms and the privacy pages stay readable from here.
  import Icone from './Icone.svelte';

  let { onConfirm }: { onConfirm: () => void } = $props();

  let refused = $state(false);
</script>

<div class="portao" role="dialog" aria-modal="true" aria-labelledby="portao-titulo">
  <div class="caixa">
    <p class="marca">P.AI 3</p>
    {#if !refused}
      <h1 id="portao-titulo">O P.AI é só para maiores de 18 anos</h1>
      <p>
        É um app de histórias com personagens escritos por inteligência artificial, com romance e flerte. Tudo é ficção: os personagens não são pessoas reais e podem errar.
      </p>
      <p class="ajuda">
        Ao continuar, você confirma que tem 18 anos ou mais e concorda com os <a href="#/termos">termos de uso</a> e a <a href="#/privacidade">privacidade</a>.
      </p>
      <div class="acoes">
        <button class="ui-botao principal" type="button" onclick={onConfirm}><Icone nome="check" tamanho={18} /> Tenho 18 anos ou mais</button>
        <button class="ui-botao" type="button" onclick={() => (refused = true)}>Ainda não tenho 18</button>
      </div>
    {:else}
      <h1 id="portao-titulo">Então o P.AI ainda não é para você</h1>
      <p>O app é só para maiores de 18 anos. Quando fizer 18, é só voltar.</p>
      <div class="acoes">
        <button class="ui-botao" type="button" onclick={() => (refused = false)}>Voltar</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .portao {
    position: fixed;
    inset: 0;
    z-index: 300;
    display: grid;
    place-items: center;
    overflow-y: auto;
    padding: var(--e-6) var(--e-4);
    background: var(--fundo);
  }

  .caixa {
    display: grid;
    gap: var(--e-3);
    width: min(100%, 480px);
  }

  .marca {
    margin: 0;
    color: var(--acento);
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  h1 {
    margin: 0;
    color: var(--texto-1);
    font-family: var(--fonte-nome);
    font-size: var(--t-grande);
    font-weight: 600;
    line-height: 1.15;
    text-wrap: balance;
  }

  p {
    margin: 0;
    color: var(--texto-2);
  }

  .ajuda {
    font-size: var(--t-pequeno);
  }

  .ajuda a {
    color: var(--acento);
  }

  .acoes {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-3);
  }
</style>
