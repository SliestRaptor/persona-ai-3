<script lang="ts">
  // 8.1.0: one scene. What it is, who it asks for, how far it goes, and every play of it (each one a
  // conversation that goes on where it stopped). A default scene is copied to be changed.
  import { onMount } from 'svelte';
  import Avatar from '../componentes/Avatar.svelte';
  import Dialogo from '../componentes/Dialogo.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { groupLines } from '../dados/groups';
  import { listarMensagens, listarPersonagens } from '../dados/repositorio';
  import { chainBefore, deleteScene, duplicateScene, getScene, playsOf, setFavorite } from '../dados/scenes';
  import type { Group, Personagem, Scene } from '../dados/tipos';
  import { SO_GITHUB } from '../estado/loja';
  import { ir } from '../estado/rota.svelte';
  import { stageLabel } from '../scenes/prompt';
  import { castLabel, effectiveRating, fieldLabel, RATING_LABEL, sceneShape } from '../scenes/slots';
  import { baixarTexto } from '../servicos/baixar';
  import { GENRES } from '../servicos/genres';
  import { exportScenes, scenesFileName } from '../servicos/sceneFile';
  import { quandoFoi } from '../servicos/tempo';

  let { sceneId }: { sceneId: number } = $props();

  interface PlayRow {
    group: Group;
    faces: Personagem[];
    lines: number;
    when: number;
  }

  let scene = $state<Scene | null>(null);
  let next = $state<Scene | null>(null);
  let previous = $state<Scene | null>(null);
  let plays = $state<PlayRow[]>([]);
  let askDelete = $state(false);
  let now = $state(Date.now());

  const shape = $derived(scene ? sceneShape(scene) : null);
  const rating = $derived(scene ? effectiveRating(scene) : 'neutral');
  const genreName = (id: string) => GENRES.find((g) => g.id === id)?.name ?? id;

  async function load() {
    const s = await getScene(sceneId);
    if (!s) return ir({ tela: 'cenas' });
    scene = s;
    next = s.nextId != null ? ((await getScene(s.nextId)) ?? null) : null;
    const before = (await chainBefore(sceneId))[0];
    previous = before != null ? ((await getScene(before)) ?? null) : null;
    const all = await listarPersonagens();
    const rows: PlayRow[] = [];
    for (const g of await playsOf(sceneId)) {
      const c = (await groupLines(g.id!))[0];
      const msgs = c?.id != null ? await listarMensagens(c.id) : [];
      rows.push({ group: g, faces: g.characterIds.map((id) => all.find((p) => p.id === id)).filter((p): p is Personagem => !!p), lines: msgs.length, when: msgs.at(-1)?.criadoEm ?? g.updatedAt });
    }
    plays = rows.sort((a, b) => b.when - a.when);
    now = Date.now();
  }

  onMount(load);

  async function copy() {
    const id = await duplicateScene(sceneId);
    if (id != null) ir({ tela: 'editarcena', sceneId: id });
  }

  async function remove() {
    askDelete = false;
    await deleteScene(sceneId);
    ir({ tela: 'cenas' });
  }

  async function star() {
    if (!scene) return;
    await setFavorite(sceneId, !scene.favorite);
    await load();
  }
</script>

<main class="tela">
  <Topo comVoltar titulo={scene?.title ?? 'Cena'}>
    {#snippet acoes()}
      {#if scene}
        <button class="botao-icone" class:ligado={scene.favorite} type="button" aria-pressed={scene.favorite} aria-label={scene.favorite ? 'Tirar das favoritas' : 'Marcar como favorita'} onclick={star}><Icone nome="estrela" /></button>
      {/if}
    {/snippet}
  </Topo>

  {#if scene && shape}
    <div class="conteudo">
      <header class="cabeca" style:--capa={scene.cover ? `url(${scene.cover})` : undefined} class:com-capa={!!scene.cover}>
        <div class="cabeca-texto">
          <p class="selos">
            <span class="selo" class:quente={rating !== 'neutral'}>{RATING_LABEL[rating]}</span>
            <span class="selo">{castLabel(shape)}</span>
            {#if scene.catalogKey}<span class="selo">Padrão</span>{/if}
            {#each scene.tags as t (t)}<span class="selo">{genreName(t)}</span>{/each}
          </p>
          <h2 class="titulo">{scene.title}</h2>
          {#if scene.summary}<p class="resumo">{scene.summary}</p>{/if}
        </div>
      </header>

      <div class="acoes">
        <a class="ui-botao principal" href={`#/jogarcena/${sceneId}`}><Icone nome="cena" tamanho={18} /> Jogar esta cena</a>
        {#if scene.catalogKey}
          <button class="ui-botao" type="button" onclick={copy}><Icone nome="copiar" tamanho={16} /> Duplicar para editar</button>
        {:else}
          <a class="ui-botao" href={`#/editarcena/${sceneId}`}><Icone nome="lapis" tamanho={16} /> Editar</a>
          <button class="ui-botao" type="button" onclick={copy}><Icone nome="copiar" tamanho={16} /> Duplicar</button>
        {/if}
        {#if SO_GITHUB}
          <button class="ui-botao" type="button" onclick={() => scene && baixarTexto(scenesFileName([scene]), exportScenes([scene]), 'application/json')}><Icone nome="baixar" tamanho={16} /> Exportar</button>
        {/if}
        <button class="ui-botao perigo" type="button" onclick={() => (askDelete = true)}><Icone nome="lixeira" tamanho={16} /> Apagar</button>
      </div>

      <section>
        <h3 class="secao">A cena</h3>
        <p class="texto">{scene.text}</p>
        {#if shape.slots.length}
          <ul class="vagas">
            {#each shape.slots as k (k)}
              <li><strong>{`{${k}}`}</strong>{scene.roles[k] ? `: ${scene.roles[k]}` : ''}</li>
            {/each}
          </ul>
        {/if}
        {#if shape.fields.length}
          <p class="ui-ajuda">Ao começar você escolhe: {shape.fields.map((f) => fieldLabel(f)).join(', ')}.</p>
        {/if}
        {#if scene.stages.length}
          <h4 class="sub">Etapas</h4>
          <ol class="etapas">
            {#each scene.stages as st, i (i)}<li>{st}</li>{/each}
          </ol>
        {/if}
        {#if scene.endCondition}
          <p class="ui-ajuda"><strong>Termina quando:</strong> {scene.endCondition}</p>
        {/if}
        {#if scene.rules.length}
          <h4 class="sub">Regras da cena</h4>
          <ul class="regras">{#each scene.rules as r, i (i)}<li>{r}</li>{/each}</ul>
        {/if}
        {#if previous || next}
          <p class="ui-ajuda">
            {#if previous}Continua de <a href={`#/cena/${previous.id}`}>{previous.title}</a>. {/if}
            {#if next}Depois vem <a href={`#/cena/${next.id}`}>{next.title}</a>.{/if}
          </p>
        {/if}
      </section>

      <section>
        <h3 class="secao">Suas jogadas</h3>
        {#if !plays.length}
          <p class="ui-ajuda">Nenhuma ainda. Cada vez que você joga vira uma conversa própria, que continua de onde parou.</p>
        {/if}
        <ul class="jogadas">
          {#each plays as row (row.group.id)}
            <li>
              <a class="jogada" href={`#/grupo/${row.group.id}`}>
                <span class="rostos" aria-hidden="true">
                  {#each row.faces.slice(0, 4) as p (p.id)}<Avatar nome={p.nome} tamanho={36} imagem={p.avatar} />{/each}
                </span>
                <span class="jogada-texto">
                  <span>{row.faces.map((p) => p.nome.split(/\s+/)[0]).join(', ') || 'Sem personagens'}</span>
                  <small>{row.lines} {row.lines === 1 ? 'mensagem' : 'mensagens'} · {quandoFoi(row.when, now)}{row.group.play?.stages.length || row.group.play?.done ? ` · ${stageLabel(row.group.play!)}` : ''}</small>
                </span>
              </a>
              {#if row.group.play?.done && next}
                <a class="ui-botao" href={`#/jogarcena/${next.id}/${row.group.id}`}>Próxima cena</a>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    </div>
  {/if}
</main>

<Dialogo
  aberto={askDelete}
  titulo="Apagar esta cena?"
  texto={plays.length ? `As ${plays.length === 1 ? 'conversa desta cena some' : `${plays.length} conversas desta cena somem`} junto. Os personagens ficam.${scene?.catalogKey ? ' Uma cena padrão apagada não volta.' : ''}` : `Os personagens ficam.${scene?.catalogKey ? ' Uma cena padrão apagada não volta.' : ''}`}
  confirmar="Apagar"
  perigo
  aoConfirmar={remove}
  aoCancelar={() => (askDelete = false)}
/>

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
    max-width: 860px;
    margin: 0 auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  .botao-icone {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-2);
  }

  .botao-icone.ligado {
    color: var(--acento);
  }

  .botao-icone.ligado :global(path) {
    fill: currentColor;
  }

  .cabeca {
    position: relative;
    display: grid;
    align-items: end;
    min-height: 180px;
    border-radius: var(--raio-card);
    background: linear-gradient(160deg, color-mix(in srgb, var(--acento) 22%, var(--elevado)), var(--elevado));
    overflow: hidden;
  }

  .cabeca.com-capa {
    min-height: 240px;
    background: var(--capa) center / cover;
  }

  /* The text sits on a dark fade, so it reads on any cover (the cover is always under #0a0709 at 78%+ there). */
  .cabeca.com-capa::before {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, rgb(10 7 9 / 0.94) 0%, rgb(10 7 9 / 0.86) 55%, rgb(10 7 9 / 0.15) 100%);
  }

  .cabeca-texto {
    position: relative;
    padding: var(--e-4);
  }

  .com-capa .cabeca-texto {
    color: #f6ebdd;
  }

  .titulo {
    margin: var(--e-2) 0 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
    line-height: 1.1;
    text-wrap: balance;
  }

  .resumo {
    margin: var(--e-2) 0 0;
    max-width: 62ch;
    opacity: 0.88;
  }

  .selos {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
  }

  .selo {
    padding: 2px 10px;
    border: 1px solid color-mix(in srgb, currentColor 30%, transparent);
    border-radius: var(--raio-pilula);
    font-size: var(--t-mini);
  }

  .selo.quente {
    border-color: var(--acento);
    color: var(--acento);
  }

  .com-capa .selo.quente {
    color: #ffb08f;
    border-color: #ffb08f;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin: var(--e-4) 0 var(--e-6);
  }

  section + section {
    margin-top: var(--e-6);
  }

  .secao {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .sub {
    margin: var(--e-4) 0 var(--e-1);
    font-size: var(--t-corpo);
  }

  .texto {
    max-width: 68ch;
    white-space: pre-line;
  }

  .vagas,
  .regras,
  .etapas {
    max-width: 68ch;
    margin: var(--e-2) 0;
    padding-left: var(--e-6);
    color: var(--texto-2);
  }

  .ui-ajuda a {
    color: var(--acento);
  }

  .jogadas {
    display: grid;
    gap: var(--e-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .jogadas li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--e-2);
  }

  .jogada {
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--e-3);
    min-height: 56px;
    padding: var(--e-2) var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: inherit;
    text-decoration: none;
  }

  .rostos {
    display: flex;
  }

  .rostos :global(> *:not(:first-child)) {
    margin-left: -10px;
  }

  .jogada-texto {
    display: grid;
    min-width: 0;
  }

  .jogada-texto small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }
</style>
