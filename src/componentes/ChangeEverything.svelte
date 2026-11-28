<script lang="ts">
  // "Alterar o personagem todo" (4.7.0): a small box asks what to change, and the AI rewrites
  // every field the change touches. The editor does the call; this is only the button and the box.
  import { tick } from 'svelte';
  import Icone from './Icone.svelte';
  import { MAX_ALTER_REQUEST } from '../servicos/alterAll';

  let {
    canUse = true,
    busy = false,
    working = false,
    error = '',
    onAlter,
  }: {
    /** Without an AI (no account, no key) the button stays off. */
    canUse?: boolean;
    /** Something else is being generated: wait. */
    busy?: boolean;
    /** This change is running. */
    working?: boolean;
    error?: string;
    onAlter: (request: string) => void;
  } = $props();

  let open = $state(false);
  let request = $state('');
  let input = $state<HTMLInputElement | null>(null);
  const blocked = $derived(!canUse || busy || working);

  async function toggle() {
    open = !open;
    if (open) {
      await tick();
      input?.focus();
    }
  }

  function send() {
    if (blocked || !request.trim()) return;
    onAlter(request.trim());
    open = false;
    request = '';
  }

  function close() {
    open = false;
    request = '';
  }
</script>

<div class="alterar-tudo">
  <div class="linha">
    <p>{working ? 'Alterando o personagem em todos os campos...' : 'Quer mudar algo no personagem inteiro?'}</p>
    <button
      class="gerar"
      type="button"
      aria-expanded={open}
      aria-controls="alterar-tudo-caixa"
      disabled={blocked}
      title={canUse ? '' : 'Para usar a IA, coloque a sua chave ou baixe uma IA grátis nas configurações.'}
      onclick={toggle}
    >
      <Icone nome="lapis" tamanho={16} />
      {working ? 'Alterando...' : 'Alterar o personagem todo'}
    </button>
  </div>
  {#if open}
    <form
      id="alterar-tudo-caixa"
      class="caixa"
      onsubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <label class="ui-rotulo" for="alterar-tudo-pedido">O que você quer alterar no personagem?</label>
      <input
        bind:this={input}
        id="alterar-tudo-pedido"
        class="ui-campo"
        type="text"
        bind:value={request}
        maxlength={MAX_ALTER_REQUEST}
        placeholder="ela é ruiva, mora em Lisboa, é chef de cozinha..."
        autocomplete="off"
        onkeydown={(e) => e.key === 'Escape' && close()}
      />
      <p class="ui-ajuda">A IA muda isso em todos os campos onde aparece (descrição, personalidade, aparência, falas, abertura, lore, fases, rituais) e deixa o resto como está. Dá para desfazer.</p>
      <div class="acoes">
        <button class="ui-botao" type="button" onclick={close}>Cancelar</button>
        <button class="ui-botao principal" type="submit" disabled={blocked || !request.trim()}>
          <Icone nome="magia" tamanho={18} />Alterar tudo
        </button>
      </div>
    </form>
  {/if}
  {#if error}<p class="ui-erro" role="alert">{error}</p>{/if}
</div>

<style>
  .alterar-tudo {
    margin-bottom: var(--e-4);
  }

  .linha {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    column-gap: var(--e-2);
  }

  .linha p {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .gerar {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    border: none;
    background: none;
    color: var(--acento);
    font-size: var(--t-pequeno);
  }

  .gerar:disabled {
    color: var(--texto-3);
    cursor: default;
  }

  .caixa {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-2);
    padding: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .caixa :global(.ui-rotulo),
  .caixa :global(.ui-ajuda) {
    margin: 0;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--e-2);
  }
</style>
