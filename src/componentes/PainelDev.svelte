<script lang="ts">
  // Ferramentas de desenvolvedor (só aparecem com o modo dev ligado nas configurações):
  // o estado escondido da conversa, o gasto estimado, o interruptor da IA simulada e o
  // pedido exato que iria para a IA. As chaves de API nunca fazem parte do pedido.
  import type { MensagemIA } from '../ai/tipos';
  import { estadoDe } from '../dados/repositorio';
  import type { Conversa } from '../dados/tipos';
  import { config, salvarConfig } from '../estado/config.svelte';
  import { copiarTexto } from '../servicos/copiar';
  import { formatarUsd, lerGasto, type Gasto } from '../servicos/gasto';

  let {
    aberto,
    conversa,
    carregarPedido,
    aoFechar,
  }: { aberto: boolean; conversa: Conversa | null; carregarPedido: () => Promise<MensagemIA[]>; aoFechar: () => void } = $props();

  let el = $state<HTMLDialogElement>();
  let pedido = $state<MensagemIA[]>([]);
  let gasto = $state<Gasto | null>(null);
  let erro = $state('');
  let copiado = $state(false);

  async function carregar() {
    erro = '';
    try {
      pedido = await carregarPedido();
      gasto = conversa?.id != null ? await lerGasto(conversa.id) : null;
    } catch (e) {
      erro = e instanceof Error ? e.message : String(e);
    }
  }

  $effect(() => {
    if (!el) return;
    if (aberto && !el.open) {
      el.showModal();
      void carregar();
    }
    if (!aberto && el.open) el.close();
  });

  async function copiar() {
    copiado = await copiarTexto(JSON.stringify(pedido, null, 2));
    setTimeout(() => (copiado = false), 1500);
  }

  const estado = $derived(conversa ? estadoDe(conversa) : null);
</script>

<dialog bind:this={el} class="painel" oncancel={(e) => { e.preventDefault(); aoFechar(); }}>
  <header>
    <h2>Modo desenvolvedor</h2>
    <button class="ui-botao" type="button" onclick={aoFechar}>Fechar</button>
  </header>

  <label class="interruptor">
    <input type="checkbox" bind:checked={config.simularIA} onchange={salvarConfig} />
    <span>
      <strong>Simular a IA</strong>
      <small>As respostas vêm de um texto de teste: nenhum pedido sai do aparelho e nada é gasto.</small>
    </span>
  </label>

  <h3>Gasto estimado desta conversa</h3>
  {#if gasto && gasto.respostas > 0}
    <p class="linha">{formatarUsd(gasto.usd)} em {gasto.respostas} respostas ({gasto.entrada} tokens de entrada, {gasto.cacheRead} deles do cache, {gasto.saida} de saída). Estimativa: não conta a memória e a fatura manda.</p>
  {:else}
    <p class="linha">Nenhuma resposta com uso informado ainda.</p>
  {/if}

  <h3>Estado escondido</h3>
  <pre>{estado ? JSON.stringify(estado, null, 2) : ''}</pre>

  <h3>Pedido que iria para a IA agora</h3>
  {#if erro}
    <p class="ui-erro">{erro}</p>
  {:else}
    <button class="ui-botao" type="button" onclick={copiar}>{copiado ? 'Copiado' : 'Copiar o pedido'}</button>
    {#each pedido as m}
      <p class="papel">{m.role === 'system' ? 'Sistema' : m.role === 'user' ? 'Usuário' : 'Personagem'}</p>
      <pre>{m.content}</pre>
    {/each}
  {/if}
</dialog>

<style>
  .painel {
    width: min(94vw, 640px);
    max-height: 88vh;
    padding: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-1);
    overflow-y: auto;
  }

  .painel::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-3);
  }

  h2 {
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  h3 {
    margin: var(--e-6) 0 var(--e-2);
    font-size: var(--t-corpo);
    color: var(--texto-1);
    font-weight: 600;
  }

  .linha {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .papel {
    margin: var(--e-3) 0 var(--e-1);
    font-size: var(--t-mini);
    color: var(--acento);
  }

  pre {
    margin: 0;
    padding: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-2);
    font-size: var(--t-mini);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-height: 260px;
    overflow-y: auto;
  }

  .interruptor {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: var(--e-4) 0 0;
  }

  .interruptor input {
    flex: none;
    width: 22px;
    height: 22px;
    margin-top: 2px;
    accent-color: var(--acento);
  }

  .interruptor span {
    display: flex;
    flex-direction: column;
  }

  .interruptor small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }
</style>
