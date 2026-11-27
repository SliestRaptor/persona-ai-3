<script lang="ts">
  // Lines of the story (3.0.0): every time the person tries something different from an old
  // message, a new line starts there and the old one stays saved. This sheet switches, renames
  // and deletes them.
  import type { StoryLine } from '../dados/repositorio';
  import { previewOf } from '../dados/recent';

  let {
    aberto,
    linhas,
    atualId,
    show,
    aoUsar,
    aoRenomear,
    aoApagar,
    aoFechar,
  }: {
    aberto: boolean;
    linhas: StoryLine[];
    atualId: number | null;
    show: (t: string) => string;
    aoUsar: (id: number) => void;
    aoRenomear: (id: number, title: string) => void;
    aoApagar: (id: number) => void;
    aoFechar: () => void;
  } = $props();

  let el = $state<HTMLDialogElement>();
  let renomeando = $state<{ id: number; title: string } | null>(null);
  let apagando = $state<number | null>(null);

  $effect(() => {
    if (!el) return;
    if (aberto && !el.open) el.showModal();
    if (!aberto && el.open) el.close();
    if (!aberto) {
      renomeando = null;
      apagando = null;
    }
  });

  // Numbered by age, so "Linha 1" is always the first story, whatever was touched last.
  const numero = $derived(new Map([...linhas].sort((a, b) => a.conversa.criadaEm - b.conversa.criadaEm).map((l, i) => [l.conversa.id, i + 1])));
  const nomeDe = (l: StoryLine) => l.conversa.title?.trim() || `Linha ${numero.get(l.conversa.id) ?? 1}`;

  function quando(ms: number | undefined): string {
    if (!ms) return '';
    const d = new Date(ms);
    const hoje = new Date();
    const mesmoDia = d.toDateString() === hoje.toDateString();
    return mesmoDia ? `hoje, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
  }

  function salvarNome() {
    if (!renomeando) return;
    aoRenomear(renomeando.id, renomeando.title);
    renomeando = null;
  }
</script>

<dialog bind:this={el} class="folha" aria-labelledby="titulo-linhas" oncancel={(e) => { e.preventDefault(); aoFechar(); }} onclick={(e) => { if (e.target === el) aoFechar(); }}>
  <h2 id="titulo-linhas">Linhas da história</h2>
  <p class="ajuda">Cada "Tentar diferente daqui" abre uma linha nova a partir daquela mensagem. As outras continuam salvas aqui.</p>
  <ul>
    {#each linhas as l (l.conversa.id)}
      {@const id = l.conversa.id!}
      {@const atual = id === atualId}
      <li class="item-linha" class:atual>
        {#if renomeando?.id === id}
          <form class="renomear" onsubmit={(e) => { e.preventDefault(); salvarNome(); }}>
            <input class="ui-campo" bind:value={renomeando.title} maxlength="40" aria-label="Nome da linha" placeholder={nomeDe(l)} />
            <button class="ui-botao principal" type="submit">Salvar</button>
          </form>
        {:else}
          <div class="cabeca">
            <span class="nome">{nomeDe(l)}</span>
            {#if atual}<span class="selo">em uso</span>{/if}
          </div>
          <p class="meta">{l.messages} mensagens · {quando(l.last?.criadoEm ?? l.conversa.atualizadaEm)}</p>
          {#if l.last}<p class="previa">{previewOf(show(l.last.texto), 110)}</p>{/if}
          {#if apagando === id}
            <div class="botoes">
              <span class="confirma">Apagar esta linha e as mensagens dela?</span>
              <button class="ui-botao" type="button" onclick={() => (apagando = null)}>Cancelar</button>
              <button class="ui-botao principal perigo" type="button" onclick={() => { apagando = null; aoApagar(id); }}>Apagar</button>
            </div>
          {:else}
            <div class="botoes">
              {#if !atual}<button class="ui-botao principal" type="button" onclick={() => aoUsar(id)}>Continuar esta</button>{/if}
              <button class="ui-botao" type="button" onclick={() => (renomeando = { id, title: l.conversa.title ?? '' })}>Renomear</button>
              {#if linhas.length > 1}<button class="ui-botao" type="button" onclick={() => (apagando = id)}>Apagar</button>{/if}
            </div>
          {/if}
        {/if}
      </li>
    {/each}
  </ul>
  <button class="fechar ui-botao" type="button" onclick={aoFechar}>Fechar</button>
</dialog>

<style>
  .folha {
    width: min(92vw, 520px);
    max-height: 86dvh;
    margin: auto auto 0;
    padding: var(--e-4) var(--e-4) calc(var(--e-4) + var(--seguro-base));
    border: 1px solid var(--borda);
    border-radius: var(--raio-card) var(--raio-card) 0 0;
    background: var(--superficie);
    color: var(--texto-1);
    overflow-y: auto;
  }

  .folha[open] {
    animation: entra-subindo 280ms var(--curva-saida) backwards;
  }

  .folha::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  @media (min-width: 1024px) {
    .folha {
      margin: auto;
      border-radius: var(--raio-card);
    }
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

  .item-linha {
    display: block;
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
  }

  .item-linha.atual {
    border-color: var(--acento);
  }

  .cabeca {
    display: flex;
    align-items: center;
    gap: var(--e-2);
  }

  .nome {
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  .selo {
    padding: 2px var(--e-2);
    border-radius: var(--raio-pilula);
    background: color-mix(in srgb, var(--acento) 18%, transparent);
    color: var(--texto-1);
    font-size: var(--t-mini);
  }

  .meta {
    margin: 2px 0 0;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .previa {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .botoes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2);
    margin-top: var(--e-3);
  }

  .confirma {
    flex-basis: 100%;
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .renomear {
    display: flex;
    gap: var(--e-2);
  }

  .renomear input {
    flex: 1;
    min-width: 0;
  }

  .fechar {
    width: 100%;
  }
</style>
