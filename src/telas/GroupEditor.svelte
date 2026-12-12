<script lang="ts">
  // 8.0.0: create or edit a group chat. Who is in it (2 to 6, in order), the situation with {user}
  // and the names a tap away, where and when, the person's role, how each pair gets along (the app
  // suggests from the sheets), which persona, and the narrator and cross-memory switches.
  import { onMount } from 'svelte';
  import Avatar from '../componentes/Avatar.svelte';
  import Dialogo from '../componentes/Dialogo.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { deleteGroup, getGroup, groupConversation, personaForGroup, saveGroup } from '../dados/groups';
  import { lerPerfis, listarMensagens, listarPersonagens } from '../dados/repositorio';
  import { completeGroup, MAX_GROUP, MIN_GROUP, type Group, type GroupRelation, type PerfilDePersona, type Personagem } from '../dados/tipos';
  import { recordGroupEvent } from '../economia/wallet.svelte';
  import { config, iaPronta, opcoesDeIA } from '../estado/config.svelte';
  import { ir, voltar } from '../estado/rota.svelte';
  import { changeSituation, suggestRelations } from '../group/engine';
  import { firstName } from '../group/scene';
  import { descreverAchado, moderarCampos } from '../moderacao/palavras';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { baixarTexto } from '../servicos/baixar';
  import { exportGroup, groupFileName } from '../servicos/groupFile';
  import { SO_GITHUB } from '../estado/loja';

  let { groupId }: { groupId?: number } = $props();

  let all = $state<Personagem[]>([]);
  let profiles = $state<PerfilDePersona[]>([]);
  let group = $state<Group>(completeGroup({ name: '', characterIds: [] }));
  let originalSituation = '';
  let loaded = $state(false);
  let error = $state('');
  let saving = $state(false);
  let suggesting = $state(false);
  let suggestNote = $state('');
  let askDelete = $state(false);
  let situationField = $state<HTMLTextAreaElement>();

  const chosen = $derived(group.characterIds.map((id) => all.find((p) => p.id === id)).filter((p): p is Personagem => !!p));
  const pairs = $derived.by(() => {
    const out: [Personagem, Personagem][] = [];
    for (let i = 0; i < chosen.length; i++) for (let j = i + 1; j < chosen.length; j++) out.push([chosen[i]!, chosen[j]!]);
    return out;
  });
  const canSave = $derived(chosen.length >= MIN_GROUP && group.situation.trim().length > 0 && !saving);

  onMount(async () => {
    all = await listarPersonagens();
    const store = await lerPerfis();
    profiles = store.lista;
    if (groupId != null) {
      const g = await getGroup(groupId);
      if (!g) return ir({ tela: 'lista' });
      group = g;
      originalSituation = g.situation;
    } else {
      group = completeGroup({ name: '', profileId: store.ativo, characterIds: [] });
    }
    loaded = true;
  });

  function toggle(p: Personagem) {
    const id = p.id!;
    if (group.characterIds.includes(id)) {
      group.characterIds = group.characterIds.filter((x) => x !== id);
      group.relations = group.relations.filter((r) => r.a !== id && r.b !== id);
      group.scene = { ...group.scene, presentIds: group.scene.presentIds.filter((x) => x !== id) };
    } else if (group.characterIds.length < MAX_GROUP) {
      group.characterIds = [...group.characterIds, id];
      group.scene = { ...group.scene, presentIds: [...group.scene.presentIds, id] };
    }
  }

  /** Puts {user} or a name where the cursor is in the situation. */
  function insert(token: string) {
    const el = situationField;
    const text = group.situation;
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const before = text.slice(0, at);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    group.situation = `${before}${pad}${token} ${text.slice(end)}`.replace(/ {2,}/g, ' ');
    const caret = before.length + pad.length + token.length + 1;
    queueMicrotask(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function relationOf(a: number, b: number): string {
    return group.relations.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))?.kind ?? '';
  }

  function setRelation(a: number, b: number, kind: string) {
    const rest = group.relations.filter((r) => !((r.a === a && r.b === b) || (r.a === b && r.b === a)));
    group.relations = kind.trim() ? [...rest, { a, b, kind }] : rest;
  }

  async function suggest() {
    suggesting = true;
    suggestNote = '';
    try {
      const got: GroupRelation[] = await suggestRelations(chosen, opcoesDeIA());
      for (const r of got) if (!relationOf(r.a, r.b)) setRelation(r.a, r.b, r.kind);
      suggestNote = got.length ? 'Sugestões prontas. Mude o que quiser.' : 'A IA não sugeriu nada desta vez. Escreva à mão ou tente de novo.';
    } catch (e) {
      suggestNote = e instanceof Error ? e.message : String(e);
    } finally {
      suggesting = false;
    }
  }

  function autoName(): string {
    const names = chosen.map((p) => firstName(p.nome));
    return names.length <= 3 ? names.join(', ').replace(/, ([^,]*)$/, ' e $1') : `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
  }

  async function save() {
    error = '';
    const found = moderarCampos([
      { campo: 'Nome do grupo', texto: group.name },
      { campo: 'Situação', texto: group.situation },
      { campo: 'Onde', texto: group.where },
      { campo: 'Quando', texto: group.when },
      { campo: 'Seu papel', texto: group.userRole },
      ...group.relations.map((r) => ({ campo: 'Relações', texto: r.kind })),
    ]);
    if (found.length) {
      error = `Não dá para salvar assim. ${found.map(descreverAchado).join(' ')}`;
      return;
    }
    saving = true;
    try {
      const isNew = group.id == null;
      const ready: Group = { ...group, name: group.name.trim() || autoName(), situation: group.situation.trim() };
      if (!isNew && originalSituation.trim() && ready.situation !== originalSituation.trim()) {
        // The situation changed in a scene that already happened: it goes in as a twist.
        const conversa = await groupConversation(ready.id!);
        if ((await listarMensagens(conversa.id!)).length) {
          const persona = await personaForGroup(ready);
          const session = { group: { ...ready, situation: originalSituation }, conversa, cast: chosen, persona, options: opcoesDeIA() };
          await changeSituation(session, ready.situation);
          ready.situationChanges = session.group.situationChanges;
        }
      }
      const id = await saveGroup(ready);
      if (isNew) recordGroupEvent('created', ready.characterIds.length);
      else recordGroupEvent('size', ready.characterIds.length);
      ir({ tela: 'grupo', groupId: id });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      saving = false;
    }
  }

  async function remove() {
    askDelete = false;
    if (group.id == null) return;
    await deleteGroup(group.id);
    ir({ tela: 'lista' });
  }
</script>

<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar titulo={groupId != null ? 'Editar grupo' : 'Novo grupo'} />

  {#if loaded}
    <form
      class="conteudo"
      onsubmit={(e) => {
        e.preventDefault();
        if (canSave) void save();
      }}
    >
      <section>
        <h2 class="secao">Quem está no grupo</h2>
        <p class="ui-ajuda">De {MIN_GROUP} a {MAX_GROUP} personagens. A ordem do toque é a ordem do grupo.</p>
        {#if all.length < MIN_GROUP}
          <p class="vazio">Você precisa de pelo menos dois personagens. <a href="#/novo">Criar um personagem</a></p>
        {/if}
        <ul class="elenco">
          {#each all as p (p.id)}
            {@const order = group.characterIds.indexOf(p.id!)}
            <li>
              <button type="button" class="pessoa" class:escolhida={order >= 0} aria-pressed={order >= 0} disabled={order < 0 && group.characterIds.length >= MAX_GROUP} onclick={() => toggle(p)}>
                <Avatar nome={p.nome} tamanho={56} imagem={p.avatar} />
                <span class="pessoa-nome">{p.nome}</span>
                {#if order >= 0}<span class="ordem" aria-label={`${order + 1}º no grupo`}>{order + 1}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </section>

      <section>
        <h2 class="secao">A situação</h2>
        <label class="ui-rotulo" for="g-situacao">O que está acontecendo quando você chega</label>
        <textarea id="g-situacao" class="ui-campo" rows="4" maxlength="1500" bind:value={group.situation} bind:this={situationField} placeholder="{'{user}'} chega na festa de aniversário da Ayla e o Bruno já está discutindo com a Íris." required></textarea>
        <div class="fichas" aria-label="Pôr no texto">
          <button class="chip" type="button" onclick={() => insert('{user}')}>{'{user}'} (você)</button>
          {#each chosen as p (p.id)}
            <button class="chip" type="button" onclick={() => insert(p.nome)}>{p.nome}</button>
          {/each}
        </div>
        {#if groupId != null}
          <p class="ui-ajuda">Mudar a situação depois vira uma reviravolta: o que já aconteceu fica.</p>
        {/if}

        <div class="dupla">
          <div>
            <label class="ui-rotulo" for="g-onde">Onde</label>
            <input id="g-onde" class="ui-campo" type="text" maxlength="120" bind:value={group.where} placeholder="O apartamento da Ayla" />
          </div>
          <div>
            <label class="ui-rotulo" for="g-quando">Quando</label>
            <input id="g-quando" class="ui-campo" type="text" maxlength="120" bind:value={group.when} placeholder="Sábado à noite" />
          </div>
        </div>
        <label class="ui-rotulo" for="g-papel">Seu papel na cena (opcional)</label>
        <input id="g-papel" class="ui-campo" type="text" maxlength="200" bind:value={group.userRole} placeholder="O amigo de infância que voltou de viagem" />
      </section>

      {#if pairs.length}
        <section>
          <h2 class="secao">Relações</h2>
          <p class="ui-ajuda">Como cada par se dá. Vai junto da ficha de cada um.</p>
          {#if iaPronta()}
            <button class="ui-botao" type="button" onclick={suggest} disabled={suggesting}><Icone nome="magia" tamanho={16} /> {suggesting ? 'Lendo as fichas...' : 'Sugerir pelas fichas'}</button>
          {/if}
          {#if suggestNote}<p class="ui-ajuda" role="status">{suggestNote}</p>{/if}
          <ul class="relacoes">
            {#each pairs as [a, b] (`${a.id}-${b.id}`)}
              <li>
                <label for={`rel-${a.id}-${b.id}`}>{firstName(a.nome)} e {firstName(b.nome)}</label>
                <input id={`rel-${a.id}-${b.id}`} class="ui-campo" type="text" maxlength="80" value={relationOf(a.id!, b.id!)} oninput={(e) => setRelation(a.id!, b.id!, e.currentTarget.value)} placeholder="rivais de infância" />
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section>
        <h2 class="secao">Detalhes</h2>
        <label class="ui-rotulo" for="g-nome">Nome do grupo</label>
        <input id="g-nome" class="ui-campo" type="text" maxlength="60" bind:value={group.name} placeholder={chosen.length >= 2 ? autoName() : 'A turma'} />

        {#if profiles.length > 1}
          <label class="ui-rotulo" for="g-perfil">Quem você é neste grupo</label>
          <select id="g-perfil" class="ui-campo" bind:value={group.profileId}>
            {#each profiles as p (p.id)}
              <option value={p.id}>{p.rotulo || p.nome || 'Perfil sem nome'}</option>
            {/each}
          </select>
        {/if}

        <label class="interruptor">
          <input type="checkbox" bind:checked={group.narrator} />
          <span>
            <strong>Narrador</strong>
            <small>Uma voz de fora descreve a cena quando ela pede (alguém chega, o lugar muda). Nunca diz o que você faz ou sente.</small>
          </span>
        </label>
      </section>

      {#if error}<p class="ui-erro" role="alert">{error}</p>{/if}

      <div class="rodape">
        {#if groupId != null && SO_GITHUB}
          <button class="ui-botao" type="button" onclick={() => baixarTexto(groupFileName(group.name), exportGroup(group, chosen), 'application/json')}><Icone nome="baixar" tamanho={16} /> Exportar grupo</button>
        {/if}
        {#if groupId != null}
          <button class="ui-botao perigo" type="button" onclick={() => (askDelete = true)}><Icone nome="lixeira" tamanho={16} /> Apagar grupo</button>
        {/if}
        <span class="espaco"></span>
        <button class="ui-botao" type="button" onclick={voltar}>Cancelar</button>
        <button class="ui-botao principal" type="submit" disabled={!canSave}>{saving ? 'Salvando...' : groupId != null ? 'Salvar' : 'Criar grupo'}</button>
      </div>
    </form>
  {/if}
</main>

<Dialogo
  aberto={askDelete}
  titulo="Apagar este grupo?"
  texto="As conversas do grupo somem. Os personagens e as conversas de cada um com você ficam."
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
    max-width: 760px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  section + section {
    margin-top: var(--e-6);
  }

  .secao {
    margin: 0 0 var(--e-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo, 1.15rem);
  }

  .vazio {
    color: var(--texto-2);
  }

  .vazio a {
    color: var(--acento);
  }

  .elenco {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: var(--e-2);
    margin: var(--e-3) 0 0;
    padding: 0;
    list-style: none;
  }

  .pessoa {
    position: relative;
    display: grid;
    justify-items: center;
    gap: var(--e-2);
    width: 100%;
    min-height: 44px;
    padding: var(--e-3) var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-1);
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .pessoa.escolhida {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 10%, var(--superficie));
  }

  .pessoa:disabled {
    opacity: 0.45;
  }

  .pessoa-nome {
    font-size: var(--t-pequeno);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .ordem {
    position: absolute;
    top: 6px;
    right: 6px;
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border-radius: 50%;
    background: var(--acento);
    color: var(--sobre-acento);
    font-size: var(--t-mini);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .fichas {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .chip {
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
  }

  .dupla {
    display: grid;
    gap: 0 var(--e-3);
  }

  @media (min-width: 560px) {
    .dupla {
      grid-template-columns: 1fr 1fr;
    }
  }

  .relacoes {
    display: grid;
    gap: var(--e-3);
    margin: var(--e-3) 0 0;
    padding: 0;
    list-style: none;
  }

  .relacoes label {
    display: block;
    margin-bottom: var(--e-1);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .interruptor {
    display: flex;
    gap: var(--e-3);
    align-items: flex-start;
    margin-top: var(--e-4);
  }

  .interruptor span {
    display: grid;
    gap: 2px;
  }

  .interruptor small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .rodape {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    align-items: center;
    margin-top: var(--e-6);
  }

  .espaco {
    flex: 1;
  }
</style>
