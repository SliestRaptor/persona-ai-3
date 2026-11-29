<script lang="ts">
  // The Tutorial tab (7.3.0), like the one of P.AI 1: a summary of chips on top and one section per
  // system. The content lives in servicos/tutorial.ts; this only draws it. The chips scroll to the
  // section (no "#" links: the app's routes live in the hash).
  import Topo from '../componentes/Topo.svelte';
  import { boldParts, TUTORIAL, type TutorialSection } from '../servicos/tutorial';

  function goTo(id: string) {
    // Straight jump: smooth scrolling inside the app's scroll area stops halfway on long jumps.
    document.getElementById(`tut-${id}`)?.scrollIntoView({ block: 'start' });
  }

  function toTop() {
    document.getElementById('tut-topo')?.scrollIntoView({ block: 'start' });
  }
</script>

{#snippet rich(text: string)}{#each boldParts(text) as part}{#if part.bold}<strong>{part.text}</strong>{:else}{part.text}{/if}{/each}{/snippet}

{#snippet section(s: TutorialSection)}
  <section class="secao" id={`tut-${s.id}`} aria-labelledby={`tut-h-${s.id}`}>
    <h2 id={`tut-h-${s.id}`}>
      <span class="icone" aria-hidden="true">{s.icon}</span>{s.title}{#if s.isNew}<span class="novo">novo</span>{/if}
      <button class="topo-link" type="button" onclick={toTop}>topo</button>
    </h2>
    {#each s.blocks as b}
      {#if b.kind === 'p'}
        <p>{@render rich(b.text)}</p>
      {:else if b.kind === 'passos'}
        <ol>
          {#each b.items as item}<li>{@render rich(item)}</li>{/each}
        </ol>
      {:else if b.kind === 'ex'}
        <div class="ex"><span class={`tag ${b.tone}`}>{b.tag}</span><span>{@render rich(b.text)}</span></div>
      {:else}
        <p class="nota">{@render rich(b.text)}</p>
      {/if}
    {/each}
  </section>
{/snippet}

<main class="tela">
  <Topo comVoltar titulo="Tutorial" />

  <article class="conteudo" id="tut-topo">
    <p class="intro">Tudo o que o P.AI faz, explicado sem enrolação. Toque num assunto para ir direto a ele.</p>

    <nav class="resumo" aria-label="Assuntos do tutorial">
      {#each TUTORIAL as s (s.id)}
        <button class="chip" type="button" onclick={() => goTo(s.id)}>
          <span aria-hidden="true">{s.icon}</span>{s.title}{#if s.isNew}<span class="novo">novo</span>{/if}
        </button>
      {/each}
    </nav>

    {#each TUTORIAL as s (s.id)}
      {@render section(s)}
    {/each}
  </article>
</main>

<style>
  .tela {
    min-height: 100dvh;
    padding-bottom: var(--e-16);
  }

  .conteudo {
    max-width: 760px;
    margin: 0 auto;
    padding: var(--e-4);
  }

  .intro {
    margin: 0 0 var(--e-4);
    color: var(--texto-2);
  }

  .resumo {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    padding: var(--e-3);
    margin-bottom: var(--e-8);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 1px solid var(--borda);
    border-radius: 999px;
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    cursor: pointer;
  }

  .chip:hover {
    border-color: var(--acento);
  }

  .secao {
    scroll-margin-top: var(--e-16);
    margin-bottom: var(--e-8);
  }

  h2 {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    margin: 0 0 var(--e-3);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .icone {
    font-size: 1.1em;
  }

  .novo {
    margin-left: var(--e-1);
    padding: 2px 8px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--acento) 16%, transparent);
    color: var(--acento);
    font-family: var(--fonte-corpo);
    font-size: var(--t-mini);
    font-weight: 600;
  }

  .topo-link {
    margin-left: auto;
    min-height: 32px;
    padding: 0 var(--e-3);
    border: 1px solid var(--borda);
    border-radius: 999px;
    background: none;
    color: var(--texto-3);
    font-family: var(--fonte-corpo);
    font-size: var(--t-mini);
    font-weight: 400;
    cursor: pointer;
  }

  p,
  li {
    color: var(--texto-2);
    line-height: 1.6;
  }

  p {
    margin: 0 0 var(--e-3);
  }

  ol {
    margin: 0 0 var(--e-3);
    padding-left: var(--e-6);
  }

  li {
    margin-bottom: var(--e-2);
  }

  strong {
    color: var(--texto-1);
    font-weight: 600;
  }

  .ex {
    display: flex;
    gap: var(--e-3);
    align-items: baseline;
    padding: var(--e-2) var(--e-3);
    margin-bottom: var(--e-2);
    border: 1px solid var(--borda);
    border-radius: 10px;
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    line-height: 1.5;
  }

  .tag {
    flex: none;
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-mini);
    font-weight: 600;
    white-space: nowrap;
  }

  .tag.acao {
    color: var(--acento);
    font-style: italic;
  }

  .tag.pensamento {
    color: var(--texto-3);
  }

  .nota {
    padding: var(--e-2) var(--e-3);
    border-left: 2px solid var(--acento);
    border-radius: 0 10px 10px 0;
    background: var(--superficie);
    font-size: var(--t-pequeno);
  }

  @media (max-width: 480px) {
    .ex {
      flex-direction: column;
      gap: var(--e-1);
    }
  }
</style>
