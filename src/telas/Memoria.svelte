<script lang="ts">
  import { onMount } from 'svelte';
  import { resolverNomes } from '../ai/prompt';
  import { stripAudioTags } from '../ai/formato';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import {
    adicionarMemoria,
    apagarMemoria,
    lerPersona,
    listChapters,
    listarMemorias,
    listarMensagens,
    obterConversa,
    obterPersonagem,
    saveStorySoFar,
    ultimaConversaDe,
    updateChapter,
  } from '../dados/repositorio';
  import { completarPersona, type Chapter, type Conversa, type Memoria, type Persona, type Personagem } from '../dados/tipos';
  import { opcoesDeIA, iaPronta, config } from '../estado/config.svelte';
  import { ir } from '../estado/rota.svelte';
  import { chapterBacklog, chaptersOf, isOrganizing, onMemoryChange, openChapters, PART_SIZE, partsOf, resetOrganizer, unsummarized } from '../servicos/chapters';
  import { organizarMemoriaLonga } from '../servicos/conversa';

  let { personagemId }: { personagemId: number } = $props();

  let personagem = $state<Personagem | null>(null);
  let persona = $state<Persona>(completarPersona(undefined));
  let memorias = $state<Memoria[]>([]);
  let nova = $state('');

  // Long memory of the line of the story in use (3.0.0).
  let conversa = $state<Conversa | null>(null);
  let capitulos = $state<Chapter[]>([]);
  let faltam = $state(0);
  let organizando = $state(false);
  let editandoHistoria = $state<string | null>(null);
  let editandoCap = $state<{ id: number; title: string; summary: string } | null>(null);

  const partes = $derived(partsOf(capitulos).reverse());
  const soltos = $derived(openChapters(capitulos).reverse());
  const todosOsCapitulos = $derived(chaptersOf(capitulos));
  // 7.0.0: a summary written from the replies never shows the voice's audio tags.
  const nomes = (t: string) => stripAudioTags(personagem ? resolverNomes(t, personagem, persona) : t);
  const podeOrganizar = () => iaPronta() || (config.dev && config.simularIA);
  /** The chapters of one part, newest first. */
  const capitulosDa = (parte: Chapter) => todosOsCapitulos.filter((c) => c.index >= parte.index * PART_SIZE && c.index < (parte.index + 1) * PART_SIZE).reverse();

  async function carregarMemoriaLonga() {
    if (!personagem?.id) return;
    const c = await ultimaConversaDe(personagem.id);
    if (c?.id == null) return;
    conversa = (await obterConversa(c.id)) ?? c;
    capitulos = await listChapters(c.id);
    faltam = chapterBacklog(unsummarized(await listarMensagens(c.id), capitulos).length);
    organizando = isOrganizing(c.id);
  }

  onMount(() => {
    const parar = onMemoryChange((id) => {
      if (id === conversa?.id) void carregarMemoriaLonga();
    });
    void (async () => {
      const p = await obterPersonagem(personagemId);
      if (!p) {
        ir({ tela: 'lista' });
        return;
      }
      personagem = p;
      persona = await lerPersona();
      memorias = await listarMemorias(personagemId);
      await carregarMemoriaLonga();
    })();
    return parar;
  });

  async function organizarAgora() {
    if (!personagem || !conversa) return;
    resetOrganizer(conversa.id);
    organizando = true;
    await organizarMemoriaLonga({ personagem, conversa, opcoes: opcoesDeIA() });
    await carregarMemoriaLonga();
    organizando = false;
  }

  async function salvarHistoria() {
    if (editandoHistoria === null || conversa?.id == null) return;
    const t = editandoHistoria.trim();
    await saveStorySoFar(conversa.id, t, conversa.storyParts ?? partsOf(capitulos).length, true);
    conversa = { ...conversa, storySoFar: t, storyEdited: true };
    editandoHistoria = null;
  }

  async function salvarCapitulo() {
    const e = editandoCap;
    if (!e || !e.summary.trim()) return;
    await updateChapter(e.id, { title: e.title.trim() || 'Sem título', summary: e.summary.trim(), edited: true });
    capitulos = capitulos.map((c) => (c.id === e.id ? { ...c, title: e.title.trim() || 'Sem título', summary: e.summary.trim(), edited: true } : c));
    editandoCap = null;
  }

  async function apagar(m: Memoria) {
    if (m.id == null) return;
    await apagarMemoria(m.id);
    memorias = memorias.filter((x) => x.id !== m.id);
  }

  async function acrescentar() {
    const texto = nova.trim();
    if (!texto) return;
    const base = { personagemId, texto, criadaEm: Date.now(), origem: 'usuario' as const };
    const id = await adicionarMemoria(base);
    memorias = [...memorias, { ...base, id }];
    nova = '';
  }
</script>

<main class="tela">
  <Topo comVoltar titulo={personagem ? `O que ${personagem.nome} sabe` : 'Memória'} />

  <section class="conteudo">
    <p class="intro">
      {personagem?.nome ?? 'Ela'} anota o que você conta nas conversas. Apague o que estiver errado e acrescente o que ela precisa lembrar.
    </p>

    {#if memorias.length === 0}
      <p class="vazio">Ainda não anotou nada. Depois de algumas conversas, o que você contar aparece aqui.</p>
    {:else}
      <ul class="lista">
        {#each memorias as m (m.id)}
          <li class="item">
            <span class="texto">{m.texto}</span>
            {#if m.origem === 'usuario'}<span class="selo">escrito por você</span>{/if}
            <button class="apagar" type="button" onclick={() => apagar(m)} aria-label={`Apagar: ${m.texto}`}><Icone nome="lixeira" tamanho={18} /></button>
          </li>
        {/each}
      </ul>
    {/if}

    <form
      class="novo"
      onsubmit={(e) => {
        e.preventDefault();
        acrescentar();
      }}
    >
      <input class="campo" type="text" bind:value={nova} placeholder="Algo para ela lembrar" maxlength="160" aria-label="Novo fato para a memória" />
      <button class="adicionar" type="submit" disabled={!nova.trim()}><Icone nome="mais" /> Adicionar</button>
    </form>

    <h2 class="secao">A história até aqui</h2>
    <p class="intro">
      Conversa longa vira capítulos: a cada 40 mensagens, {personagem?.nome ?? 'ela'} resume o que aconteceu, e é assim que lembra do começo mesmo depois de milhares de mensagens. Corrija o que estiver errado.
    </p>

    {#if faltam > 0 || organizando}
      <div class="status" role="status">
        <span>{organizando ? 'Organizando a memória' : 'Memória atrasada'}{faltam > 0 ? `: ${faltam === 1 ? 'falta 1 capítulo' : `faltam ${faltam} capítulos`}` : ''}.</span>
        {#if !organizando && podeOrganizar()}
          <button class="ui-botao" type="button" onclick={organizarAgora}>Organizar agora</button>
        {:else if !podeOrganizar()}
          <span class="dica">Precisa de uma chave de IA nas configurações.</span>
        {/if}
      </div>
    {/if}

    {#if conversa?.storySoFar || editandoHistoria !== null}
      <article class="historia">
        {#if editandoHistoria !== null}
          <textarea class="ui-campo" rows="9" bind:value={editandoHistoria} aria-label="A história até aqui"></textarea>
          <div class="botoes">
            <button class="ui-botao" type="button" onclick={() => (editandoHistoria = null)}>Cancelar</button>
            <button class="ui-botao principal" type="button" onclick={salvarHistoria} disabled={!editandoHistoria.trim()}>Salvar</button>
          </div>
        {:else}
          <p class="corrido">{nomes(conversa?.storySoFar ?? '')}</p>
          <div class="botoes">
            {#if conversa?.storyEdited}<span class="selo">corrigida por você</span>{/if}
            <button class="ui-botao" type="button" onclick={() => (editandoHistoria = conversa?.storySoFar ?? '')}><Icone nome="lapis" tamanho={16} /> Corrigir</button>
          </div>
        {/if}
      </article>
    {/if}

    {#snippet capitulo(c: Chapter)}
      <li class="cap">
        {#if editandoCap && editandoCap.id === c.id}
          <input class="ui-campo" bind:value={editandoCap.title} maxlength="80" aria-label="Título do capítulo" />
          <textarea class="ui-campo" rows="6" bind:value={editandoCap.summary} aria-label="Resumo do capítulo"></textarea>
          <div class="botoes">
            <button class="ui-botao" type="button" onclick={() => (editandoCap = null)}>Cancelar</button>
            <button class="ui-botao principal" type="button" onclick={salvarCapitulo} disabled={!editandoCap.summary.trim()}>Salvar</button>
          </div>
        {:else}
          <div class="cap-cabeca">
            <span class="cap-numero">Capítulo {c.index + 1}</span>
            <span class="cap-titulo">{nomes(c.title)}</span>
            <button class="apagar" type="button" onclick={() => (editandoCap = { id: c.id!, title: c.title, summary: c.summary })} aria-label={`Corrigir o capítulo ${c.index + 1}`}><Icone nome="lapis" tamanho={16} /></button>
          </div>
          <p class="corrido">{nomes(c.summary)}</p>
          {#if c.milestones.length}<p class="marcos">{c.milestones.map(nomes).join(' · ')}</p>{/if}
        {/if}
      </li>
    {/snippet}

    {#if capitulos.length === 0}
      <p class="vazio">Ainda não tem capítulo: o primeiro sai depois de umas 60 mensagens.</p>
    {:else}
      {#if soltos.length}
        <ul class="caps">
          {#each soltos as c (c.id)}{@render capitulo(c)}{/each}
        </ul>
      {/if}
      {#each partes as parte (parte.id)}
        <details class="parte">
          <summary>
            <span class="cap-numero">Parte {parte.index + 1}</span>
            <span class="cap-titulo">{nomes(parte.title)}</span>
          </summary>
          <p class="corrido">{nomes(parte.summary)}</p>
          <ul class="caps">
            {#each capitulosDa(parte) as c (c.id)}{@render capitulo(c)}{/each}
          </ul>
        </details>
      {/each}
    {/if}
  </section>
</main>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 760px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-6) + var(--seguro-base));
  }

  .intro {
    margin: 0 0 var(--e-4);
    color: var(--texto-2);
  }

  .vazio {
    color: var(--texto-3);
    text-align: center;
    margin: var(--e-8) 0;
  }

  .lista {
    list-style: none;
    margin: 0 0 var(--e-6);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  .item {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .texto {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .selo {
    flex: none;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .apagar {
    flex: none;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--texto-3);
    display: grid;
    place-items: center;
  }

  .apagar:hover {
    color: var(--erro);
  }

  .novo {
    display: flex;
    gap: var(--e-2);
    flex-wrap: wrap;
  }

  .campo {
    flex: 1 1 200px;
    min-width: 0;
    height: 48px;
    padding: 0 var(--e-4);
    border: 0;
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
    font-size: 16px;
  }

  .campo::placeholder {
    color: var(--texto-3);
  }

  .adicionar {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    height: 48px;
    padding: 0 var(--e-4);
    border: 0;
    border-radius: var(--raio-pilula);
    background: var(--acento);
    color: var(--sobre-acento);
    font-weight: 600;
  }

  .adicionar:disabled {
    opacity: 0.45;
  }

  /* ---------- long memory (3.0.0) ---------- */
  .secao {
    margin: var(--e-8) 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2) var(--e-3);
    margin-bottom: var(--e-4);
    padding: var(--e-3) var(--e-4);
    border: 1px dashed var(--borda);
    border-radius: var(--raio-card);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .dica {
    color: var(--texto-3);
  }

  .historia,
  .cap,
  .parte {
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .historia {
    margin-bottom: var(--e-4);
  }

  .corrido {
    margin: var(--e-2) 0 0;
    color: var(--texto-1);
    line-height: 1.55;
    white-space: pre-line;
    overflow-wrap: anywhere;
  }

  .botoes {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--e-2);
    margin-top: var(--e-3);
  }

  .historia textarea,
  .cap textarea,
  .cap input {
    width: 100%;
    margin-top: var(--e-2);
  }

  .caps {
    list-style: none;
    margin: 0 0 var(--e-3);
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  .parte {
    margin-bottom: var(--e-3);
  }

  .parte summary {
    display: flex;
    align-items: baseline;
    gap: var(--e-2);
    min-height: 44px;
    align-content: center;
    flex-wrap: wrap;
    cursor: pointer;
    list-style: none;
  }

  .parte summary::-webkit-details-marker {
    display: none;
  }

  .parte[open] .caps {
    margin-top: var(--e-3);
  }

  .parte .cap {
    background: var(--elevado);
  }

  .cap-cabeca {
    display: flex;
    align-items: center;
    gap: var(--e-2);
  }

  .cap-numero {
    flex: none;
    font-size: var(--t-mini);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--texto-3);
  }

  .cap-titulo {
    flex: 1;
    min-width: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  .marcos {
    margin: var(--e-2) 0 0;
    font-size: var(--t-mini);
    color: var(--acento);
  }
</style>
