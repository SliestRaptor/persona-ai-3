<script lang="ts">
  // 8.1.0: starting a scene. Who takes each slot (or nobody, and the AI makes someone up), who else
  // comes in as {char}, the free fields, the persona and the narrator. The age lock is shown here,
  // with the reason, on every character that cannot take part; the scene itself stays in the list.
  import { onMount } from 'svelte';
  import Avatar from '../componentes/Avatar.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { getGroup } from '../dados/groups';
  import { lerPerfis, listarPersonagens } from '../dados/repositorio';
  import { getScene } from '../dados/scenes';
  import { completarPersona, type Group, type PerfilDePersona, type Personagem, type Scene } from '../dados/tipos';
  import { config, iaPronta, opcoesDeIA } from '../estado/config.svelte';
  import { ir } from '../estado/rota.svelte';
  import { descreverAchado, moderarCampos } from '../moderacao/palavras';
  import { startPlay, StartError } from '../scenes/start';
  import { canPlay, effectiveRating, fieldLabel, MAX_SCENE_CAST, RATING_LABEL, sceneShape, whyNot } from '../scenes/slots';
  import { autocorrect } from '../servicos/autocorrectDom';

  let { sceneId, after }: { sceneId: number; after?: number } = $props();

  let scene = $state<Scene | null>(null);
  let all = $state<Personagem[]>([]);
  let profiles = $state<PerfilDePersona[]>([]);
  let profileId = $state('');
  let slots = $state<Record<string, number | null>>({});
  let rest = $state<number[]>([]);
  let fields = $state<Record<string, string>>({});
  let narrator = $state(true);
  let previous = $state<Group | null>(null);
  let busy = $state(false);
  let error = $state('');

  const shape = $derived(scene ? sceneShape(scene) : { slots: [], usesRest: false, fields: [] });
  const rating = $derived(scene ? effectiveRating(scene) : 'neutral');
  const inSlots = $derived(Object.values(slots).filter((x): x is number => x != null));
  const castIds = $derived([...new Set([...inSlots, ...rest])]);
  const cast = $derived(castIds.map((id) => all.find((p) => p.id === id)).filter((p): p is Personagem => !!p));
  const persona = $derived.by(() => {
    const p = profiles.find((x) => x.id === profileId) ?? profiles[0];
    return completarPersona({ nome: p?.nome ?? '', idade: p?.idade ?? null });
  });
  const check = $derived(canPlay(rating, cast, persona));
  const restOpen = $derived(shape.usesRest || !shape.slots.length);
  const canStart = $derived(!busy && castIds.length > 0 && castIds.length <= MAX_SCENE_CAST && check.ok && iaPronta());

  onMount(async () => {
    const s = await getScene(sceneId);
    if (!s) return ir({ tela: 'cenas' });
    scene = s;
    all = await listarPersonagens();
    const store = await lerPerfis();
    profiles = store.lista;
    profileId = store.ativo;
    const sh = sceneShape(s);
    const r = effectiveRating(s);
    const byName = (names: string[] | undefined) => (names ?? []).map((n) => all.find((p) => p.nome.trim().toLowerCase() === n.trim().toLowerCase())).filter((p): p is Personagem => !!p && !whyNot(r, p));

    // A sequence starts with the cast of the scene before, slot by slot.
    previous = after != null ? ((await getGroup(after)) ?? null) : null;
    const prevPlay = previous?.play;
    const next: Record<string, number | null> = {};
    const used = new Set<number>();
    for (const k of sh.slots) {
      const fromPrev = prevPlay?.slots[k];
      const pick = fromPrev != null && all.some((p) => p.id === fromPrev) ? fromPrev : byName(s.suggested[k]).find((p) => !used.has(p.id!))?.id ?? null;
      next[k] = pick;
      if (pick != null) used.add(pick);
    }
    slots = next;
    if (sh.usesRest || !sh.slots.length) {
      const prevRest = previous ? previous.characterIds.filter((id) => !Object.values(prevPlay?.slots ?? {}).includes(id)) : [];
      rest = (prevRest.length ? prevRest : byName(s.suggested.char).map((p) => p.id!)).filter((id) => !used.has(id) && all.some((p) => p.id === id)).slice(0, MAX_SCENE_CAST - used.size);
    }
    if (previous) {
      profileId = previous.profileId || store.ativo;
      narrator = previous.narrator;
      fields = { ...(prevPlay?.fields ?? {}) };
    }
  });

  function pickSlot(k: string, id: number | null) {
    const out = { ...slots };
    // A character sits in one slot only.
    if (id != null) for (const key of Object.keys(out)) if (out[key] === id) out[key] = null;
    out[k] = out[k] === id ? null : id;
    slots = out;
    if (id != null) rest = rest.filter((x) => x !== id);
  }

  function toggleRest(id: number) {
    if (rest.includes(id)) rest = rest.filter((x) => x !== id);
    else if (castIds.length < MAX_SCENE_CAST) rest = [...rest, id];
  }

  async function start() {
    if (!scene || !canStart) return;
    error = '';
    const found = moderarCampos(Object.entries(fields).map(([k, texto]) => ({ campo: fieldLabel(k), texto })));
    if (found.length) {
      error = `Não dá para começar assim. ${found.map(descreverAchado).join(' ')}`;
      return;
    }
    busy = true;
    try {
      const clean = Object.fromEntries(shape.fields.map((k) => [k, (fields[k] ?? '').trim() || scene!.fieldExamples[k] || '']));
      const id = await startPlay({ scene, slots, rest: rest.filter((id) => !inSlots.includes(id)), fields: clean, profileId, narrator, previousGroupId: previous?.id }, opcoesDeIA());
      ir({ tela: 'grupo', groupId: id });
    } catch (e) {
      error = e instanceof StartError || e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
</script>

<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar titulo={scene ? `Jogar: ${scene.title}` : 'Jogar cena'} />

  {#if scene}
    <form
      class="conteudo"
      onsubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <p class="resumo">{scene.summary || scene.text}</p>
      <p class="ui-ajuda">
        Classificação: <strong>{RATING_LABEL[rating]}</strong>.
        {#if rating === 'romance'}Ninguém com menos de 14 anos entra.{/if}
        {#if rating === 'sensual'}Só adultos, inclusive você.{/if}
        {#if previous}Continua de onde a cena anterior parou: o mesmo elenco e o resumo do que aconteceu.{/if}
      </p>

      {#each shape.slots as k (k)}
        <section>
          <h2 class="secao">{`Vaga ${k.slice(4)}`}{scene.roles[k] ? `: ${scene.roles[k]}` : ''}</h2>
          <ul class="elenco">
            <li>
              <button type="button" class="pessoa" class:escolhida={slots[k] == null} aria-pressed={slots[k] == null} onclick={() => pickSlot(k, null)}>
                <span class="ninguem" aria-hidden="true"><Icone nome="magia" tamanho={22} /></span>
                <span class="pessoa-nome">Ninguém: a IA inventa{rating !== 'neutral' ? ' (adulto)' : ''}</span>
              </button>
            </li>
            {#each all as p (p.id)}
              {@const why = whyNot(rating, p)}
              <li>
                <button type="button" class="pessoa" class:escolhida={slots[k] === p.id} aria-pressed={slots[k] === p.id} disabled={!!why} aria-describedby={why ? `por-${k}-${p.id}` : undefined} onclick={() => pickSlot(k, p.id!)}>
                  <Avatar nome={p.nome} tamanho={52} imagem={p.avatar} />
                  <span class="pessoa-nome">{p.nome}</span>
                </button>
                {#if why}<small class="motivo" id={`por-${k}-${p.id}`}>{why}</small>{/if}
              </li>
            {/each}
          </ul>
        </section>
      {/each}

      {#if restOpen}
        <section>
          <h2 class="secao">{shape.slots.length ? 'Quem mais entra ({char})' : 'Quem está na cena'}</h2>
          <p class="ui-ajuda">{shape.slots.length ? 'Opcional.' : 'Um ou mais.'} Até {MAX_SCENE_CAST} personagens na cena.</p>
          <ul class="elenco">
            {#each all.filter((p) => !inSlots.includes(p.id!)) as p (p.id)}
              {@const why = whyNot(rating, p)}
              {@const on = rest.includes(p.id!)}
              <li>
                <button type="button" class="pessoa" class:escolhida={on} aria-pressed={on} disabled={!!why || (!on && castIds.length >= MAX_SCENE_CAST)} aria-describedby={why ? `por-resto-${p.id}` : undefined} onclick={() => toggleRest(p.id!)}>
                  <Avatar nome={p.nome} tamanho={52} imagem={p.avatar} />
                  <span class="pessoa-nome">{p.nome}</span>
                </button>
                {#if why}<small class="motivo" id={`por-resto-${p.id}`}>{why}</small>{/if}
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if shape.fields.length}
        <section>
          <h2 class="secao">Detalhes da cena</h2>
          {#each shape.fields as k (k)}
            <label class="ui-rotulo" for={`f-${k}`}>{fieldLabel(k)}</label>
            <input id={`f-${k}`} class="ui-campo" type="text" maxlength="120" value={fields[k] ?? ''} oninput={(e) => (fields = { ...fields, [k]: e.currentTarget.value })} placeholder={scene.fieldExamples[k] ? `Ex.: ${scene.fieldExamples[k]}` : ''} />
          {/each}
          <p class="ui-ajuda">Vazio usa o exemplo de quem criou a cena.</p>
        </section>
      {/if}

      <section>
        <h2 class="secao">Você</h2>
        {#if profiles.length > 1}
          <label class="ui-rotulo" for="s-perfil">Quem você é nesta cena</label>
          <select id="s-perfil" class="ui-campo" bind:value={profileId}>
            {#each profiles as p (p.id)}
              <option value={p.id}>{p.rotulo || p.nome || 'Perfil sem nome'}</option>
            {/each}
          </select>
        {/if}
        <label class="interruptor">
          <input type="checkbox" bind:checked={narrator} />
          <span>
            <strong>Narrador</strong>
            <small>Descreve a cena quando ela pede. Fica ligado sozinho quando há alguém inventado pela IA, porque é ele quem dá voz a essa pessoa.</small>
          </span>
        </label>
      </section>

      {#if !check.ok}<p class="ui-erro" role="alert">{check.reason}</p>{/if}
      {#if !iaPronta()}<p class="ui-erro" role="alert">Configure a IA nas Configurações para jogar.</p>{/if}
      {#if error}<p class="ui-erro" role="alert">{error}</p>{/if}

      <div class="rodape">
        <span class="contagem">{castIds.length} de {MAX_SCENE_CAST} personagens{shape.slots.some((k) => slots[k] == null) ? ', mais quem a IA inventar' : ''}</span>
        <span class="espaco"></span>
        <button class="ui-botao principal" type="submit" disabled={!canStart}>{busy ? 'Preparando a cena...' : 'Começar a cena'}</button>
      </div>
    </form>
  {/if}
</main>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 860px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  .resumo {
    max-width: 68ch;
    margin: 0 0 var(--e-2);
  }

  section {
    margin-top: var(--e-6);
  }

  .secao {
    margin: 0 0 var(--e-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .elenco {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
    gap: var(--e-2);
    margin: var(--e-3) 0 0;
    padding: 0;
    list-style: none;
  }

  .elenco li {
    display: grid;
    gap: 4px;
    align-content: start;
  }

  .pessoa {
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
    background: color-mix(in srgb, var(--acento) 12%, var(--superficie));
  }

  .pessoa:disabled {
    opacity: 0.5;
  }

  .ninguem {
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border: 1px dashed var(--texto-3);
    border-radius: 50%;
    color: var(--texto-2);
  }

  .pessoa-nome {
    font-size: var(--t-pequeno);
    text-align: center;
    overflow-wrap: anywhere;
  }

  .motivo {
    color: var(--texto-2);
    font-size: var(--t-mini);
    line-height: 1.3;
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
    position: sticky;
    bottom: 0;
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    align-items: center;
    margin-top: var(--e-6);
    padding: var(--e-3) 0 var(--seguro-base);
    background: var(--fundo);
  }

  .contagem {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .espaco {
    flex: 1;
  }
</style>
