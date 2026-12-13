<script lang="ts">
  // 8.1.0: the scene library. Each scene is a script to play with any characters; the list shows the
  // cover, what it is, how many characters it asks for and how far it goes. Search by text and tag,
  // favorites, create, import (one or several, word list and photo check) and export.
  import { onMount } from 'svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { listScenes, setFavorite } from '../dados/scenes';
  import type { Scene } from '../dados/tipos';
  import { isLocalModel } from '../ai/local/models';
  import { lerObjetoJson } from '../ai/json';
  import { adultOn, config, opcoesDeCriacao, temAlgumaChave } from '../estado/config.svelte';
  import { SO_GITHUB } from '../estado/loja';
  import { ir } from '../estado/rota.svelte';
  import { castLabel, effectiveRating, RATING_LABEL, sceneShape } from '../scenes/slots';
  import { seedAdultScenes, seedScenes } from '../scenes/seed';
  import { ErroDeArquivo } from '../servicos/arquivo';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { baixarTexto, lerArquivoLocal } from '../servicos/baixar';
  import { GENRES } from '../servicos/genres';
  import { exportScenes, importScenes, readScenesFile, scenesFileName } from '../servicos/sceneFile';

  let scenes = $state<Scene[]>([]);
  let loaded = $state(false);
  let query = $state('');
  let tag = $state('');
  let onlyFavorites = $state(false);
  let note = $state('');
  let input = $state<HTMLInputElement>();

  const genreName = (id: string) => GENRES.find((g) => g.id === id)?.name ?? id;
  const fold = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

  const allTags = $derived([...new Set(scenes.flatMap((s) => s.tags))].sort((a, b) => genreName(a).localeCompare(genreName(b))));
  const shown = $derived.by(() => {
    const q = fold(query.trim());
    return scenes.filter(
      (s) =>
        (!onlyFavorites || s.favorite) &&
        (!tag || s.tags.includes(tag)) &&
        (!q || fold(`${s.title} ${s.summary} ${s.text} ${s.tags.map(genreName).join(' ')}`).includes(q)),
    );
  });

  async function load() {
    scenes = (await listScenes()).sort((a, b) => Number(b.favorite) - Number(a.favorite) || b.updatedAt - a.updatedAt);
    loaded = true;
  }

  onMount(async () => {
    await seedScenes();
    // 9.0.0: the +18 default scenes enter only once the mode is on (and hide with it).
    if (adultOn()) await seedAdultScenes();
    await load();
  });

  async function star(s: Scene) {
    await setFavorite(s.id!, !s.favorite);
    await load();
  }

  async function onFile(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    note = '';
    try {
      const data = lerObjetoJson(new TextDecoder('utf-8').decode(await lerArquivoLocal(file)));
      if (!data) throw new ErroDeArquivo('Não consegui ler esse arquivo.');
      const read = readScenesFile(data);
      const o = opcoesDeCriacao();
      // The photo check needs an AI that sees images (the key's); the franco does not.
      const photo = temAlgumaChave() && !isLocalModel(o.modelo) ? o : null;
      const done = await importScenes(read, photo);
      await load();
      const parts = [`${done.ids.length === 1 ? 'Uma cena importada' : `${done.ids.length} cenas importadas`}.`];
      if (read.blocked.length) parts.push(`Ficaram de fora pela lista de palavras: ${read.blocked.join(', ')}.`);
      if (done.coversOut.length) parts.push(`Sem capa (a checagem de foto ${photo ? 'não aprovou' : 'precisa da chave da Anthropic ou da OpenAI'}): ${done.coversOut.join(', ')}.`);
      note = parts.join(' ');
      if (done.ids.length === 1 && !read.blocked.length && !done.coversOut.length) ir({ tela: 'cena', sceneId: done.ids[0]! });
    } catch (err) {
      note = err instanceof ErroDeArquivo ? err.message : 'Não consegui abrir esse arquivo.';
    }
  }

  function exportShown() {
    const list = shown;
    if (list.length) baixarTexto(scenesFileName(list), exportScenes(list), 'application/json');
  }
</script>

<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar titulo={adultOn() ? "Cenas +18" : "Cenas"}>
    {#snippet acoes()}
      {#if SO_GITHUB}
        <button class="botao-icone" type="button" aria-label="Importar cenas de um arquivo" onclick={() => input?.click()}><Icone nome="subir" /></button>
        <input bind:this={input} type="file" accept=".json,application/json" hidden onchange={onFile} />
        <button class="botao-icone" type="button" aria-label="Exportar as cenas da lista" disabled={!shown.length} onclick={exportShown}><Icone nome="baixar" /></button>
      {/if}
      <a class="botao-icone" href="#/novacena" aria-label="Criar cena"><Icone nome="mais" /></a>
    {/snippet}
  </Topo>

  <div class="conteudo">
    <p class="intro">Uma cena é um roteiro que você joga com quem quiser: escolha os personagens, a IA conduz o que acontece e cada um continua sendo quem é.</p>

    <div class="busca">
      <label class="visualmente-oculto" for="cenas-busca">Buscar cena</label>
      <span class="lupa"><Icone nome="lupa" tamanho={18} /></span>
      <input id="cenas-busca" class="ui-campo" type="search" placeholder="Buscar por título, texto ou tag" bind:value={query} />
    </div>

    <div class="filtros" role="group" aria-label="Filtrar">
      <button class="chip" type="button" aria-pressed={onlyFavorites} onclick={() => (onlyFavorites = !onlyFavorites)}><Icone nome="estrela" tamanho={16} /> Favoritas</button>
      <button class="chip" type="button" aria-pressed={!tag} onclick={() => (tag = '')}>Todas</button>
      {#each allTags as t (t)}
        <button class="chip" type="button" aria-pressed={tag === t} onclick={() => (tag = tag === t ? '' : t)}>{genreName(t)}</button>
      {/each}
    </div>

    {#if note}<p class="nota" role="status">{note}</p>{/if}

    {#if loaded && !scenes.length}
      <p class="vazio">Nenhuma cena ainda. <a href="#/novacena">Criar a primeira</a></p>
    {:else if loaded && !shown.length}
      <p class="vazio">Nada com esse filtro.</p>
    {/if}

    <ul class="lista">
      {#each shown as s (s.id)}
        {@const rating = effectiveRating(s)}
        <li class="cartao">
          <a class="abrir" href={`#/cena/${s.id}`}>
            <span class="capa" style:background-image={s.cover ? `url(${s.cover})` : undefined} class:sem-capa={!s.cover} aria-hidden="true">
              {#if !s.cover}<Icone nome="cena" tamanho={28} />{/if}
            </span>
            <span class="corpo">
              <span class="titulo">{s.title}</span>
              <span class="resumo">{s.summary || s.text}</span>
              <span class="meta">
                <span>{castLabel(sceneShape(s))}</span>
                <span class="selo" class:quente={rating !== 'neutral'}>{RATING_LABEL[rating]}</span>
                {#if s.catalogKey}<span class="selo">Padrão</span>{/if}
                {#if s.nextId}<span class="selo">Sequência</span>{/if}
              </span>
            </span>
          </a>
          <button class="favorito" class:ligado={s.favorite} type="button" aria-pressed={s.favorite} aria-label={s.favorite ? `Tirar ${s.title} das favoritas` : `Marcar ${s.title} como favorita`} onclick={() => star(s)}>
            <Icone nome="estrela" tamanho={20} />
          </button>
        </li>
      {/each}
    </ul>
  </div>
</main>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    width: 100%;
    max-width: 1500px;
    margin: 0 auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  .intro {
    max-width: 62ch;
    margin: 0 0 var(--e-4);
    color: var(--texto-2);
  }

  .botao-icone {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-1);
  }

  .botao-icone:disabled {
    opacity: 0.4;
  }

  .busca {
    position: relative;
    max-width: 560px;
  }

  .busca .ui-campo {
    padding-left: 42px;
  }

  .lupa {
    position: absolute;
    left: 14px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--texto-3);
    pointer-events: none;
  }

  .filtros {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin: var(--e-3) 0 var(--e-4);
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
  }

  .chip[aria-pressed='true'] {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 14%, var(--superficie));
  }

  .nota {
    color: var(--texto-2);
  }

  .vazio {
    color: var(--texto-2);
  }

  .vazio a {
    color: var(--acento);
  }

  .lista {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr));
    gap: var(--e-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .cartao {
    position: relative;
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    overflow: hidden;
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .cartao:hover {
    border-color: color-mix(in srgb, var(--acento) 50%, var(--borda));
  }

  .abrir {
    display: grid;
    grid-template-columns: 112px 1fr;
    min-height: 132px;
    color: inherit;
    text-decoration: none;
  }

  .capa {
    display: grid;
    place-items: center;
    background-size: cover;
    background-position: center;
    color: var(--texto-3);
  }

  .capa.sem-capa {
    background: linear-gradient(160deg, color-mix(in srgb, var(--acento) 26%, var(--elevado)), var(--elevado));
  }

  .corpo {
    display: grid;
    align-content: start;
    gap: var(--e-1);
    padding: var(--e-3) 52px var(--e-3) var(--e-3);
    min-width: 0;
  }

  .titulo {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: 1.05rem;
    text-wrap: balance;
  }

  .resumo {
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 8px;
    margin-top: var(--e-1);
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .selo {
    padding: 2px 8px;
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    color: var(--texto-2);
  }

  .selo.quente {
    border-color: color-mix(in srgb, var(--acento) 60%, var(--borda));
    color: var(--acento);
  }

  .favorito {
    position: absolute;
    top: 4px;
    right: 4px;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-3);
  }

  .favorito.ligado {
    color: var(--acento);
  }

  .favorito.ligado :global(path) {
    fill: currentColor;
  }

  .visualmente-oculto {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
