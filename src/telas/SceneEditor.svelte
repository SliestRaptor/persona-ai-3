<script lang="ts">
  // 8.1.0: create or edit a scene. The text with {user}, {char}, {char1}... and free fields; the app
  // reads the slots and fields as you type and asks for each one's role or example. Rating (the text
  // only raises it), stages, end, rules, ambient, tags, cover (own picture or made by the image AI),
  // and the next scene of a sequence. "Gerar cena com IA" fills it all from one line, to review here.
  import { onMount } from 'svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { createSceneCover, type ImageEngine } from '../ai/image/characterImage';
  import { isLocalModel } from '../ai/local/models';
  import { ErroIA } from '../ai/tipos';
  import { chainBefore, getScene, listScenes, saveScene } from '../dados/scenes';
  import { completeScene, type Scene, type SceneRating } from '../dados/tipos';
  import { recordSceneEvent } from '../economia/wallet.svelte';
  import { adultOn, config, iaPronta, opcoesDeCriacao } from '../estado/config.svelte';
  import { HEAT_SCENE } from '../adult/heat';
  import { ir, voltar } from '../estado/rota.svelte';
  import { checarFoto, reduzirImagem } from '../moderacao/foto';
  import { descreverAchado, moderarCampos } from '../moderacao/palavras';
  import { MAX_IDEA, sceneFromIdea } from '../scenes/fromIdea';
  import { detectedRating, effectiveRating, fieldLabel, RATING_LABEL, sceneShape, sceneTexts } from '../scenes/slots';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { desktopApp } from '../servicos/desktop';
  import { GENRES } from '../servicos/genres';
  import { cleanTags, SCENE_LIMITS as L } from '../servicos/sceneFile';

  let { sceneId }: { sceneId?: number } = $props();

  let scene = $state<Scene>(completeScene({ title: '' }));
  let others = $state<Scene[]>([]);
  let blockedNext = $state<number[]>([]);
  let loaded = $state(false);
  let error = $state('');
  let saving = $state(false);
  let textField = $state<HTMLTextAreaElement>();
  let freeTag = $state('');

  const shape = $derived(sceneShape(scene));
  const detected = $derived(detectedRating(sceneTexts(scene)));
  const finalRating = $derived(effectiveRating(scene));
  const canSave = $derived(!!scene.title.trim() && !!scene.text.trim() && !saving);

  onMount(async () => {
    if (sceneId != null) {
      const s = await getScene(sceneId);
      if (!s) return ir({ tela: 'cenas' });
      // A default scene is never edited: it is copied first (on the scene's page).
      if (s.catalogKey) return ir({ tela: 'cena', sceneId });
      scene = s;
      blockedNext = [sceneId, ...(await chainBefore(sceneId))];
    }
    others = (await listScenes()).filter((s) => s.id !== sceneId);
    loaded = true;
  });

  /** Puts a token where the cursor is in the scene text. */
  function insert(token: string) {
    const el = textField;
    const text = scene.text;
    const at = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const before = text.slice(0, at);
    const pad = before && !/\s$/.test(before) ? ' ' : '';
    scene.text = `${before}${pad}${token} ${text.slice(end)}`.replace(/ {2,}/g, ' ');
    const caret = before.length + pad.length + token.length + 1;
    queueMicrotask(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  const nextSlot = $derived(`{char${shape.slots.length + 1}}`);

  function setList(key: 'stages' | 'rules', i: number, v: string) {
    scene[key] = scene[key].map((x, j) => (j === i ? v : x));
  }

  function toggleTag(id: string) {
    scene.tags = scene.tags.includes(id) ? scene.tags.filter((t) => t !== id) : cleanTags([...scene.tags, id]);
  }

  function addFreeTag() {
    const t = freeTag.trim();
    if (!t) return;
    if (moderarCampos([{ campo: 'Tag', texto: t }]).length) {
      error = 'Essa tag tem palavras que o app não aceita.';
      return;
    }
    scene.tags = cleanTags([...scene.tags, t]);
    freeTag = '';
  }

  // ---------- "Gerar cena com IA" ----------
  let idea = $state('');
  let ideaBusy = $state(false);
  let ideaError = $state('');
  let ideaNote = $state('');

  async function fromIdea() {
    if (ideaBusy) return;
    ideaBusy = true;
    ideaError = '';
    ideaNote = '';
    try {
      const s = await sceneFromIdea(idea, opcoesDeCriacao());
      scene = { ...scene, ...s, id: scene.id, cover: scene.cover, favorite: scene.favorite, nextId: scene.nextId, createdAt: scene.createdAt, updatedAt: scene.updatedAt };
      ideaNote = 'Pronta. Leia, mude o que quiser e salve.';
    } catch (e) {
      ideaError = e instanceof ErroIA || e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';
    } finally {
      ideaBusy = false;
    }
  }

  // ---------- cover ----------
  type CoverState = 'none' | 'checking' | 'ok' | 'blocked' | 'unchecked';
  let coverState = $state<CoverState>('none');
  let coverError = $state('');
  let coverInput = $state<HTMLInputElement>();
  let pending = '';

  const sdBridge = desktopApp()?.sd ?? null;
  const engine = $derived<ImageEngine | null>(
    config.imagemMotor === 'sd' && sdBridge ? 'sd' : !adultOn() && config.imagemMotor === 'gpt' && config.openai.trim() ? 'gpt' : sdBridge ? 'sd' : !adultOn() && config.openai.trim() ? 'gpt' : null,
  );
  let coverAsk = $state('');
  let coverBusy = $state(false);
  let coverStage = $state<'prompt' | 'desenho' | null>(null);

  $effect(() => {
    if (coverState === 'none' && scene.cover) coverState = 'ok';
  });

  async function checkCover(url: string, generated: boolean) {
    pending = url;
    coverState = 'checking';
    const o = opcoesDeCriacao();
    // Same rule as the character picture (7.9.0): a picture the app just drew goes in without the check when the text AI is the franco.
    const r = generated && isLocalModel(o.modelo) ? ({ ok: true } as const) : await checarFoto(url, { nome: scene.title || 'cena', papel: 'capa de uma cena' }, o);
    if (pending !== url) return;
    if (r.ok) {
      scene.cover = url;
      coverState = 'ok';
    } else {
      coverState = r.motivo === 'adulto' ? 'blocked' : 'unchecked';
    }
  }

  async function onCoverFile(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const f = el.files?.[0];
    el.value = '';
    coverError = '';
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      coverError = 'Esse arquivo não é uma imagem.';
      return;
    }
    try {
      await checkCover(await reduzirImagem(f, 1280), false);
    } catch {
      coverError = 'Não consegui abrir essa imagem. Tente outra.';
    }
  }

  async function drawCover() {
    if (coverBusy || !engine) return;
    const ask = coverAsk.trim() || [scene.ambient.place, scene.ambient.hour, scene.ambient.weather, scene.summary].filter(Boolean).join(', ');
    coverError = '';
    if (!ask) {
      coverError = 'Escreva como é a capa (o lugar, a hora, o clima).';
      return;
    }
    if (moderarCampos([{ campo: 'Pedido da capa', texto: ask }]).length) {
      coverError = 'Esse pedido tem palavras que o app não aceita.';
      return;
    }
    coverBusy = true;
    try {
      const r = await createSceneCover(engine, ask, scene.title, { ...opcoesDeCriacao(), sd: sdBridge, sdBase: config.sdUrl, onStage: (s) => (coverStage = s) });
      await checkCover(await reduzirImagem(r.imagem, 1280), true);
    } catch (e) {
      coverError = e instanceof Error ? e.message : 'Não deu para fazer a capa.';
    } finally {
      coverBusy = false;
      coverStage = null;
    }
  }

  function dropCover() {
    scene.cover = null;
    pending = '';
    coverState = 'none';
  }

  // ---------- save ----------
  async function save() {
    error = '';
    const clean: Scene = {
      ...scene,
      title: scene.title.trim().slice(0, L.title),
      summary: scene.summary.trim().slice(0, L.summary),
      text: scene.text.trim().slice(0, L.text),
      stages: scene.stages.map((x) => x.trim()).filter(Boolean).slice(0, L.stages),
      rules: scene.rules.map((x) => x.trim()).filter(Boolean).slice(0, L.rules),
      endCondition: scene.endCondition.trim(),
      roles: Object.fromEntries(shape.slots.map((k) => [k, (scene.roles[k] ?? '').trim()]).filter(([, v]) => v)),
      fieldExamples: Object.fromEntries(shape.fields.map((k) => [k, (scene.fieldExamples[k] ?? '').trim()]).filter(([, v]) => v)),
      rating: finalRating,
    };
    const found = moderarCampos([...sceneTexts(clean), ...Object.values(clean.fieldExamples), ...clean.tags].map((texto) => ({ campo: 'Cena', texto })));
    if (found.length) {
      error = `Não dá para salvar assim. ${found.map(descreverAchado).join(' ')}`;
      return;
    }
    saving = true;
    try {
      const isNew = clean.id == null;
      const id = await saveScene(clean);
      if (isNew) recordSceneEvent('created');
      ir({ tela: 'cena', sceneId: id });
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      saving = false;
    }
  }

  const HEAT_STARTS = [
    { value: HEAT_SCENE, name: 'Devagar', help: 'a cena esquenta aos poucos' },
    { value: 45, name: 'Já no clima', help: 'começa com a tensão no ar' },
    { value: 70, name: 'Pegando fogo', help: 'começa sem freio' },
  ];
  const RATINGS: { id: SceneRating; help: string }[] = [
    { id: 'neutral', help: 'Aventura, mistério, comédia, drama.' },
    { id: 'romance', help: 'Clima de romance. Ninguém com menos de 14 anos joga.' },
    { id: 'sensual', help: 'Tensão e flerte. Só entre adultos (com a chave, sem nada explícito).' },
  ];
</script>

<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar titulo={sceneId != null ? 'Editar cena' : 'Nova cena'} />

  {#if loaded}
    <form
      class="conteudo"
      onsubmit={(e) => {
        e.preventDefault();
        if (canSave) void save();
      }}
    >
      {#if iaPronta()}
        <section class="cartao-ia">
          <h2 class="secao"><Icone nome="magia" tamanho={18} /> Gerar cena com IA</h2>
          <label class="ui-rotulo" for="c-ideia">A ideia, numa linha</label>
          <div class="linha">
            <input id="c-ideia" class="ui-campo" type="text" maxlength={MAX_IDEA} bind:value={idea} placeholder="Dois rivais presos numa biblioteca durante uma nevasca" />
            <button class="ui-botao principal" type="button" disabled={ideaBusy || !idea.trim()} onclick={fromIdea}>{ideaBusy ? 'Escrevendo...' : 'Gerar'}</button>
          </div>
          {#if ideaError}<p class="ui-erro" role="alert">{ideaError}</p>{/if}
          {#if ideaNote}<p class="ui-ajuda" role="status">{ideaNote}</p>{/if}
        </section>
      {/if}

      <section>
        <h2 class="secao">A cena</h2>
        <label class="ui-rotulo" for="c-titulo">Título</label>
        <input id="c-titulo" class="ui-campo" type="text" maxlength={L.title} bind:value={scene.title} placeholder="Elevador parado" required />

        <label class="ui-rotulo" for="c-resumo">Descrição curta (aparece na lista)</label>
        <input id="c-resumo" class="ui-campo" type="text" maxlength={L.summary} bind:value={scene.summary} placeholder="Trinta andares, a luz piscando e alguém que você evitava há semanas." />

        <label class="ui-rotulo" for="c-texto">O que acontece</label>
        <textarea id="c-texto" class="ui-campo" rows="6" maxlength={L.text} bind:value={scene.text} bind:this={textField} placeholder={'{user} entra no elevador e {char} já está lá dentro. No décimo segundo andar, tudo para.'} required></textarea>
        <div class="fichas" aria-label="Pôr no texto">
          <button class="chip" type="button" onclick={() => insert('{user}')}>{'{user}'} (você)</button>
          <button class="chip" type="button" onclick={() => insert('{char}')}>{'{char}'} (os personagens)</button>
          <button class="chip" type="button" onclick={() => insert(nextSlot)}>{nextSlot} (uma vaga)</button>
          {#each shape.slots as k (k)}
            <button class="chip" type="button" onclick={() => insert(`{${k}}`)}>{`{${k}}`}</button>
          {/each}
        </div>
        <p class="ui-ajuda">
          {'{char}'} são todos os personagens escolhidos (ou os que sobram, quando há vagas). {'{char1}'}, {'{char2}'}... são vagas de quem você escolhe ao começar; vaga vazia vira alguém inventado pela IA. Qualquer outra palavra entre chaves, como {'{lugar}'}, vira um campo para preencher ao começar.
        </p>
      </section>

      {#if shape.slots.length}
        <section>
          <h2 class="secao">Papéis das vagas</h2>
          <p class="ui-ajuda">Aparecem na hora de escolher e vão para a IA. Opcional.</p>
          <ul class="pares">
            {#each shape.slots as k (k)}
              <li>
                <label for={`papel-${k}`}>{`{${k}}`}</label>
                <input id={`papel-${k}`} class="ui-campo" type="text" maxlength={L.role} value={scene.roles[k] ?? ''} oninput={(e) => (scene.roles = { ...scene.roles, [k]: e.currentTarget.value })} placeholder="o anfitrião" />
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if shape.fields.length}
        <section>
          <h2 class="secao">Campos para preencher</h2>
          <p class="ui-ajuda">Quem joga escolhe o valor ao começar. Deixe um exemplo.</p>
          <ul class="pares">
            {#each shape.fields as k (k)}
              <li>
                <label for={`campo-${k}`}>{fieldLabel(k)}</label>
                <input id={`campo-${k}`} class="ui-campo" type="text" maxlength={L.example} value={scene.fieldExamples[k] ?? ''} oninput={(e) => (scene.fieldExamples = { ...scene.fieldExamples, [k]: e.currentTarget.value })} placeholder="um exemplo" />
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section>
        <h2 class="secao">Até onde vai</h2>
        <div class="opcoes" role="radiogroup" aria-label="Classificação">
          {#each RATINGS as r (r.id)}
            <label class="opcao" class:marcada={scene.rating === r.id}>
              <input type="radio" name="classificacao" value={r.id} bind:group={scene.rating} />
              <span><strong>{RATING_LABEL[r.id]}</strong><small>{r.help}</small></span>
            </label>
          {/each}
        </div>
        {#if finalRating !== scene.rating}
          <p class="ui-ajuda" role="status">Pelo texto, esta cena fica como <strong>{RATING_LABEL[detected]}</strong>. A classificação só sobe, nunca desce.</p>
        {/if}
      </section>

      {#if adultOn()}
        <!-- 9.0.0: where the hidden arousal of a +18 scene starts -->
        <section>
          <h2 class="secao">Como a cena começa</h2>
          <div class="opcoes" role="radiogroup" aria-label="Como a cena começa">
            {#each HEAT_STARTS as h (h.value)}
              <label class="opcao" class:marcada={(scene.heatStart ?? HEAT_SCENE) === h.value}>
                <input type="radio" name="comeco" value={h.value} checked={(scene.heatStart ?? HEAT_SCENE) === h.value} onchange={() => (scene.heatStart = h.value)} />
                <span><strong>{h.name}</strong><small>{h.help}</small></span>
              </label>
            {/each}
          </div>
        </section>
      {/if}

      <section>
        <h2 class="secao">Etapas e fim (opcional)</h2>
        <p class="ui-ajuda">Etapas são passos que a cena segue em ordem; aparece um indicador discreto do progresso. O fim fecha a cena com um desfecho.</p>
        <ol class="lista-editavel">
          {#each scene.stages as st, i (i)}
            <li>
              <label class="visualmente-oculto" for={`etapa-${i}`}>Etapa {i + 1}</label>
              <input id={`etapa-${i}`} class="ui-campo" type="text" maxlength={L.stage} value={st} oninput={(e) => setList('stages', i, e.currentTarget.value)} />
              <button class="botao-icone" type="button" aria-label={`Tirar a etapa ${i + 1}`} onclick={() => (scene.stages = scene.stages.filter((_, j) => j !== i))}><Icone nome="x" tamanho={18} /></button>
            </li>
          {/each}
        </ol>
        {#if scene.stages.length < L.stages}
          <button class="ui-botao" type="button" onclick={() => (scene.stages = [...scene.stages, ''])}><Icone nome="mais" tamanho={16} /> Etapa</button>
        {/if}
        <label class="ui-rotulo" for="c-fim">A cena termina quando</label>
        <input id="c-fim" class="ui-campo" type="text" maxlength={L.end} bind:value={scene.endCondition} placeholder={'{char} chama {user} para um segundo encontro'} />
      </section>

      <section>
        <h2 class="secao">Regras da cena (opcional)</h2>
        <ul class="lista-editavel">
          {#each scene.rules as r, i (i)}
            <li>
              <label class="visualmente-oculto" for={`regra-${i}`}>Regra {i + 1}</label>
              <input id={`regra-${i}`} class="ui-campo" type="text" maxlength={L.rule} value={r} oninput={(e) => setList('rules', i, e.currentTarget.value)} />
              <button class="botao-icone" type="button" aria-label={`Tirar a regra ${i + 1}`} onclick={() => (scene.rules = scene.rules.filter((_, j) => j !== i))}><Icone nome="x" tamanho={18} /></button>
            </li>
          {/each}
        </ul>
        {#if scene.rules.length < L.rules}
          <button class="ui-botao" type="button" onclick={() => (scene.rules = [...scene.rules, ''])}><Icone nome="mais" tamanho={16} /> Regra</button>
        {/if}
      </section>

      <section>
        <h2 class="secao">Ambiente</h2>
        <p class="ui-ajuda">Onde e quando a cena começa. Vai para o estado escondido da conversa.</p>
        <div class="tripla">
          <div>
            <label class="ui-rotulo" for="c-local">Local</label>
            <input id="c-local" class="ui-campo" type="text" maxlength={L.ambient} bind:value={scene.ambient.place} placeholder="Elevador do prédio" />
          </div>
          <div>
            <label class="ui-rotulo" for="c-hora">Hora</label>
            <input id="c-hora" class="ui-campo" type="text" maxlength={L.ambient} bind:value={scene.ambient.hour} placeholder="22:40" />
          </div>
          <div>
            <label class="ui-rotulo" for="c-clima">Clima</label>
            <input id="c-clima" class="ui-campo" type="text" maxlength={L.ambient} bind:value={scene.ambient.weather} placeholder="Chuva forte" />
          </div>
        </div>
      </section>

      <section>
        <h2 class="secao">Tags</h2>
        <div class="fichas">
          {#each GENRES as g (g.id)}
            <button class="chip" type="button" aria-pressed={scene.tags.includes(g.id)} onclick={() => toggleTag(g.id)}>{g.name}</button>
          {/each}
          {#each scene.tags.filter((t) => !GENRES.some((g) => g.id === t)) as t (t)}
            <button class="chip" type="button" aria-pressed="true" onclick={() => toggleTag(t)}>{t}</button>
          {/each}
        </div>
        <div class="linha">
          <label class="visualmente-oculto" for="c-tag">Tag livre</label>
          <input id="c-tag" class="ui-campo" type="text" maxlength={L.tag} bind:value={freeTag} placeholder="Tag livre" onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), addFreeTag())} />
          <button class="ui-botao" type="button" onclick={addFreeTag} disabled={!freeTag.trim()}>Pôr</button>
        </div>
      </section>

      <section>
        <h2 class="secao">Capa</h2>
        <p class="ui-ajuda">Vira o fundo da cena, escurecido e desfocado.</p>
        {#if scene.cover}
          <img class="capa" src={scene.cover} alt="Capa da cena" />
        {/if}
        {#if coverState === 'checking'}<p class="ui-ajuda" role="status">Conferindo a imagem...</p>{/if}
        {#if coverState === 'blocked'}<p class="ui-erro" role="alert">A checagem barrou essa imagem. Escolha outra.</p>{/if}
        {#if coverState === 'unchecked'}<p class="ui-erro" role="alert">Não deu para conferir a imagem (a checagem precisa da chave da Anthropic ou da OpenAI). Ela não entrou.</p>{/if}
        {#if coverError}<p class="ui-erro" role="alert">{coverError}</p>{/if}
        <div class="linha">
          <button class="ui-botao" type="button" onclick={() => coverInput?.click()}><Icone nome="camera" tamanho={16} /> Escolher imagem</button>
          <input bind:this={coverInput} type="file" accept="image/*" hidden onchange={onCoverFile} />
          {#if scene.cover}<button class="ui-botao" type="button" onclick={dropCover}>Sem capa</button>{/if}
        </div>
        {#if engine}
          <label class="ui-rotulo" for="c-capa-pedido">Ou peça para a IA desenhar ({engine === 'sd' ? 'Stable Diffusion' : 'GPT'})</label>
          <div class="linha">
            <input id="c-capa-pedido" class="ui-campo" type="text" maxlength="400" bind:value={coverAsk} placeholder="Elevador antigo à noite, luz piscando" />
            <button class="ui-botao" type="button" disabled={coverBusy} onclick={drawCover}>{coverBusy ? (coverStage === 'prompt' ? 'Escrevendo o pedido...' : 'Desenhando...') : 'Desenhar'}</button>
          </div>
        {/if}
      </section>

      {#if others.length}
        <section>
          <h2 class="secao">Sequência (opcional)</h2>
          <label class="ui-rotulo" for="c-proxima">A cena que vem depois desta</label>
          <select id="c-proxima" class="ui-campo" value={scene.nextId ?? ''} onchange={(e) => (scene.nextId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">Nenhuma</option>
            {#each others.filter((o) => !blockedNext.includes(o.id!)) as o (o.id)}
              <option value={o.id}>{o.title}</option>
            {/each}
          </select>
          <p class="ui-ajuda">A próxima começa onde esta terminou: o mesmo elenco, o resumo do que aconteceu e o estado.</p>
        </section>
      {/if}

      {#if error}<p class="ui-erro" role="alert">{error}</p>{/if}

      <div class="rodape">
        <span class="espaco"></span>
        <button class="ui-botao" type="button" onclick={voltar}>Cancelar</button>
        <button class="ui-botao principal" type="submit" disabled={!canSave}>{saving ? 'Salvando...' : sceneId != null ? 'Salvar' : 'Criar cena'}</button>
      </div>
    </form>
  {/if}
</main>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 820px;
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

  .cartao-ia {
    padding: var(--e-4);
    border: 1px solid color-mix(in srgb, var(--acento) 40%, var(--borda));
    border-radius: var(--raio-card);
    background: color-mix(in srgb, var(--acento) 7%, var(--superficie));
  }

  .secao {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    margin: 0 0 var(--e-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .linha {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    align-items: center;
    margin-top: var(--e-2);
  }

  .linha .ui-campo {
    flex: 1 1 240px;
    margin: 0;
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

  .chip[aria-pressed='true'] {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 14%, var(--elevado));
  }

  .pares {
    display: grid;
    gap: var(--e-3);
    margin: var(--e-3) 0 0;
    padding: 0;
    list-style: none;
  }

  .pares label {
    display: block;
    margin-bottom: var(--e-1);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .opcoes {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  @media (min-width: 640px) {
    .opcoes {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .opcao {
    display: flex;
    gap: var(--e-2);
    align-items: flex-start;
    min-height: 44px;
    padding: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .opcao.marcada {
    border-color: var(--acento);
  }

  .opcao span {
    display: grid;
    gap: 2px;
  }

  .opcao small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .lista-editavel {
    display: grid;
    gap: var(--e-2);
    margin: var(--e-2) 0;
    padding-left: var(--e-6);
  }

  .lista-editavel li {
    display: flex;
    gap: var(--e-1);
    align-items: center;
  }

  .lista-editavel .ui-campo {
    flex: 1;
    margin: 0;
  }

  .botao-icone {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-2);
  }

  .tripla {
    display: grid;
    gap: 0 var(--e-3);
  }

  @media (min-width: 640px) {
    .tripla {
      grid-template-columns: 2fr 1fr 1fr;
    }
  }

  .capa {
    display: block;
    width: 100%;
    max-width: 420px;
    aspect-ratio: 16 / 9;
    object-fit: cover;
    border-radius: var(--raio-card);
    margin: var(--e-2) 0;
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

  .visualmente-oculto {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
