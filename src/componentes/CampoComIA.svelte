<script lang="ts">
  // Um campo de texto da ficha com os botões "Gerar", "Aprimorar", "Acrescentar" e "Alterar" da IA.
  import { tick } from 'svelte';
  import Icone from './Icone.svelte';
  import { MAX_PEDIDO_DE_ACRESCIMO } from '../servicos/campos';

  let {
    id,
    rotulo,
    valor = $bindable(''),
    linhas = 3,
    maxlength = 3000,
    ajuda = '',
    placeholder = '',
    curto = false,
    semMaiuscula = false,
    podeGerar = true,
    ocupado = false,
    gerando = false,
    erro = '',
    aoGerar,
    aoAcrescentar,
    aoAlterar,
    aoDesfazer,
  }: {
    id: string;
    rotulo: string;
    valor?: string;
    linhas?: number;
    maxlength?: number;
    ajuda?: string;
    placeholder?: string;
    /** Campo de uma linha só. */
    curto?: boolean;
    /** 6.5.0: written in lowercase on purpose (the "Papel"): the autocorrect never capitalizes it. */
    semMaiuscula?: boolean;
    /** Sem chave de API não dá para gerar. */
    podeGerar?: boolean;
    /** Outro campo está sendo gerado: espera a vez. */
    ocupado?: boolean;
    gerando?: boolean;
    erro?: string;
    aoGerar?: (modo: 'gerar' | 'aprimorar') => void;
    /** "Acrescentar": a small box asks what to add; empty, the AI invents a detail. */
    aoAcrescentar?: (pedido: string) => void;
    /** "Alterar": the box asks what to change, and the AI rewrites the field around the change. */
    aoAlterar?: (pedido: string) => void;
    /** Aparece depois de a IA trocar o texto, para voltar ao que estava. */
    aoDesfazer?: () => void;
  } = $props();

  const temTexto = $derived(valor.trim().length > 0);
  const bloqueado = $derived(!podeGerar || ocupado || gerando);

  type Box = 'acrescentar' | 'alterar';
  const BOX_TEXT: Record<Box, { pergunta: string; exemplo: string; ajuda: string; botao: string }> = {
    acrescentar: {
      pergunta: 'O que você quer acrescentar?',
      exemplo: 'tem medo de altura, toca violão...',
      ajuda: 'Deixe em branco e a IA inventa um detalhe que combine com o personagem.',
      botao: 'Acrescentar',
    },
    alterar: {
      pergunta: 'O que você quer alterar?',
      exemplo: 'ela é ruiva em vez de loira, mora sozinha...',
      ajuda: 'A IA troca isso e ajusta o resto do texto para continuar fazendo sentido.',
      botao: 'Alterar',
    },
  };

  let box = $state<Box | null>(null);
  let boxText = $state('');
  let boxInput = $state<HTMLInputElement | null>(null);
  const precisaDeTexto = $derived(box === 'alterar' && !boxText.trim());

  async function openBox(qual: Box) {
    // The same button closes its box; the other one swaps it (and starts empty).
    boxText = box === qual ? boxText : '';
    box = box === qual ? null : qual;
    if (box) {
      await tick();
      boxInput?.focus();
    }
  }

  function sendBox() {
    if (bloqueado || precisaDeTexto || !box) return;
    (box === 'alterar' ? aoAlterar : aoAcrescentar)?.(boxText.trim());
    closeBox();
  }

  function closeBox() {
    box = null;
    boxText = '';
  }
</script>

<div class="campo-ia" data-sem-maiuscula={semMaiuscula ? '' : undefined}>
  <div class="cabeca">
    <label class="ui-rotulo" for={id}>{rotulo}</label>
    <!-- One group: on a narrow screen it drops under the label as a whole, never one button alone. -->
    <div class="botoes">
      {#if aoDesfazer}
        <button class="gerar desfazer" type="button" onclick={aoDesfazer}>Desfazer</button>
      {/if}
      {#if aoAcrescentar && temTexto && !curto}
        <button class="gerar" type="button" aria-expanded={box === 'acrescentar'} aria-controls={`${id}-caixa`} disabled={bloqueado} onclick={() => openBox('acrescentar')}>
          <Icone nome="mais" tamanho={16} />
          Acrescentar
        </button>
      {/if}
      {#if aoAlterar && temTexto && !curto}
        <button class="gerar" type="button" aria-expanded={box === 'alterar'} aria-controls={`${id}-caixa`} disabled={bloqueado} onclick={() => openBox('alterar')}>
          <Icone nome="lapis" tamanho={16} />
          Alterar
        </button>
      {/if}
      {#if aoGerar}
        <button
          class="gerar"
          data-tour="gerar"
          type="button"
          disabled={!podeGerar || ocupado || gerando}
          title={podeGerar ? '' : 'Cole a chave de API nas configurações para usar a IA.'}
          onclick={() => aoGerar?.(temTexto ? 'aprimorar' : 'gerar')}
        >
          <Icone nome="magia" tamanho={16} />
          {gerando ? 'Escrevendo...' : temTexto ? 'Aprimorar' : 'Gerar'}
        </button>
      {/if}
    </div>
  </div>
  {#if box}
    {@const txt = BOX_TEXT[box]}
    <form
      id={`${id}-caixa`}
      class="caixa"
      onsubmit={(e) => {
        e.preventDefault();
        sendBox();
      }}
    >
      <label class="ui-rotulo" for={`${id}-o-que`}>{txt.pergunta}</label>
      <input
        bind:this={boxInput}
        id={`${id}-o-que`}
        class="ui-campo"
        type="text"
        bind:value={boxText}
        maxlength={MAX_PEDIDO_DE_ACRESCIMO}
        placeholder={txt.exemplo}
        autocomplete="off"
        onkeydown={(e) => e.key === 'Escape' && closeBox()}
      />
      <p class="ui-ajuda">{txt.ajuda}</p>
      <div class="acoes">
        <button class="ui-botao" type="button" onclick={closeBox}>Cancelar</button>
        <button class="ui-botao principal" type="submit" disabled={bloqueado || precisaDeTexto}>
          <Icone nome="magia" tamanho={18} />{box === 'acrescentar' && !boxText.trim() ? 'Deixar a IA inventar' : txt.botao}
        </button>
      </div>
    </form>
  {/if}
  {#if ajuda}<p class="ui-ajuda">{ajuda}</p>{/if}
  {#if curto}
    <input {id} class="ui-campo" type="text" bind:value={valor} {maxlength} {placeholder} autocomplete="off" disabled={gerando} />
  {:else}
    <textarea {id} class="ui-campo" rows={linhas} bind:value={valor} {maxlength} {placeholder} disabled={gerando}></textarea>
  {/if}
  {#if erro}<p class="ui-erro" role="alert">{erro}</p>{/if}
</div>

<style>
  .cabeca {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: flex-end;
    column-gap: var(--e-1);
  }

  /* The label takes the free space on the left; the buttons stay on the right (and wrap under it on a narrow screen). */
  .cabeca :global(.ui-rotulo) {
    margin-right: auto;
  }

  .botoes {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    column-gap: var(--e-1);
  }

  .cabeca :global(.ui-rotulo) {
    margin-bottom: var(--e-2);
  }

  .gerar {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    margin-bottom: 0;
    border: none;
    background: none;
    color: var(--acento);
    font-size: var(--t-pequeno);
  }

  .desfazer {
    color: var(--texto-2);
  }

  .caixa {
    display: grid;
    gap: var(--e-2);
    margin-bottom: var(--e-3);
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

  .gerar:disabled {
    color: var(--texto-3);
    cursor: default;
  }

  .campo-ia :global(.ui-ajuda) {
    margin-top: 0;
  }
</style>
