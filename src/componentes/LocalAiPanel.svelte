<script lang="ts">
  // "IA no aparelho" (6.0.0; the franco since 7.7.0): the two franco models, the one that fits this
  // device marked, download with a progress bar, use or delete. In the desktop app the franco runs with
  // llama.cpp (both models); in the browser and on the phone with WebLLM (franco celular only).
  // Also offers to delete the four stock models from before 7.7.0, if they are still in the browser.
  // 7.9.2: in the desktop app a folder on the PC that already has the GGUF files can be used instead.
  import { onMount } from 'svelte';
  import { cancelDownload, deleteModel, deleteOldModels, desktopFranco, downloadedTiers, downloadModel, engineKind, oldModelsHere, setFrancoFolder, type DownloadProgress } from '../ai/local/engine';
  import type { FrancoState } from '../servicos/desktop';
  import { detectHardware, FRANCO_RELEASE_BASE, LOCAL_MODELS, modelsFor, recommendTier, webllmBlocker, weightsBase, type Hardware, type LocalModel, type LocalTier } from '../ai/local/models';
  import { config, FRANCO_URL_PADRAO, salvarConfig } from '../estado/config.svelte';
  import Icone from './Icone.svelte';

  const kind = engineKind();
  const models = modelsFor(kind);

  let hw = $state<Hardware | null>(null);
  let recommended = $state<LocalTier | null>(null);
  let working = $state<LocalTier | null>(null);
  let progress = $state<DownloadProgress | null>(null);
  let error = $state('');
  let freeGb = $state<number | null>(null);
  let oldIds = $state<string[]>([]);
  let deletingOld = $state(false);
  let urlField = $state(config.francoUrl);
  let desk = $state<FrancoState | null>(null);
  let pickingFolder = $state(false);

  const gb = (bytes: number) => (bytes / 2 ** 30).toFixed(1).replace('.', ',');
  const sizeOf = (m: LocalModel) => (kind === 'llama' ? m.gguf.bytes : m.webllm!.bytes);
  const noRoom = (m: LocalModel) => kind === 'webllm' && freeGb !== null && sizeOf(m) / 2 ** 30 > freeGb;
  const has = (m: LocalModel) => config.localBaixados.includes(m.tier);
  const inUse = (m: LocalModel) => config.iaModo === 'local' && config.localTier === m.tier;
  /** It runs from the PC folder: nothing to download or delete, only the engine if it is missing. */
  const fromPc = (m: LocalModel) => !!desk?.locais.includes(m.tier);
  const needsEngine = (m: LocalModel) => fromPc(m) && !desk?.llama;
  const blocker = $derived(kind === 'webllm' && hw ? webllmBlocker(hw) : null);
  const address = $derived(weightsBase(kind));

  /** WebLLM reports in English ("Fetching param cache[21/22]: 633MB fetched..."): said in Portuguese here. */
  function progressText(p: DownloadProgress): string {
    const pct = `${Math.round(p.fraction * 100)}%`;
    if (kind === 'llama') return `${pct} · ${p.text}`;
    const mb = p.text.match(/(\d+)\s*MB fetched/i);
    if (mb) return `${pct} · ${mb[1]} MB baixados`;
    if (/loading model from cache|shader|gpu|compil|pipeline/i.test(p.text)) return `${pct} · carregando na placa de vídeo...`;
    if (/finish|ready|complete/i.test(p.text) && p.fraction >= 1) return 'Pronto.';
    return `${pct} · preparando...`;
  }

  const deviceText = $derived.by(() => {
    if (!hw) return 'Vendo o que este aparelho aguenta...';
    const rec = recommended ? ` Recomendado aqui: ${LOCAL_MODELS.find((m) => m.tier === recommended)!.name}.` : '';
    if (kind === 'llama') return `No app de janela o franco roda com o llama.cpp, na placa de vídeo quando dá.${rec}`;
    return blocker ?? `No navegador só cabe o franco celular; o franco PC roda no app de janela do P.AI 3.${rec}`;
  });

  onMount(async () => {
    hw = await detectHardware();
    recommended = recommendTier(hw, kind);
    await refresh();
    if (kind === 'webllm') {
      try {
        const e = await navigator.storage?.estimate?.();
        if (e?.quota) freeGb = Math.max(0, (e.quota - (e.usage ?? 0)) / 2 ** 30);
      } catch {
        freeGb = null;
      }
    }
    oldIds = await oldModelsHere().catch(() => []);
  });

  async function refresh() {
    config.localBaixados = await downloadedTiers().catch(() => config.localBaixados);
    desk = await desktopFranco().catch(() => desk);
    if (config.localTier && !config.localBaixados.includes(config.localTier)) config.localTier = '';
    salvarConfig();
  }

  function use(m: LocalModel) {
    config.localTier = m.tier;
    salvarConfig();
  }

  function saveUrl() {
    config.francoUrl = urlField.trim();
    salvarConfig();
    void refresh();
  }

  async function download(m: LocalModel) {
    if (working) return;
    working = m.tier;
    progress = { fraction: 0, text: 'Começando...' };
    error = '';
    try {
      // Gigabytes the browser could throw away when space runs low: ask it to keep them.
      if (kind === 'webllm') await navigator.storage?.persist?.().catch(() => false);
      await downloadModel(m.tier, (p) => (progress = p));
      await refresh();
      if (!config.localTier || config.iaModo === 'api') use(m);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Não deu para baixar. Tente de novo.';
    } finally {
      working = null;
      progress = null;
    }
  }

  async function remove(m: LocalModel) {
    if (working) return;
    working = m.tier;
    error = '';
    try {
      await deleteModel(m.tier);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Não deu para apagar. Tente de novo.';
    } finally {
      working = null;
    }
  }

  async function folder(pick: boolean) {
    if (working || pickingFolder) return;
    pickingFolder = true;
    error = '';
    try {
      await setFrancoFolder(pick);
      await refresh();
      const first = models.find((m) => desk?.locais.includes(m.tier));
      if (first && !config.localTier) use(first);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Não deu para usar essa pasta.';
    } finally {
      pickingFolder = false;
    }
  }

  const folderText = $derived.by(() => {
    if (!desk?.pasta) return '';
    if (!desk.locais.length) return `Nenhum arquivo do franco nessa pasta. Os nomes precisam ser ${models.map((m) => m.gguf.file).join(' e ')}.`;
    const names = models.filter((m) => desk!.locais.includes(m.tier)).map((m) => m.name).join(' e ');
    return `Usando daqui: ${names}.${desk.llama ? '' : ' Falta só o motor (o llama.cpp, uns 37 MB), que vem da página dele no GitHub: o botão está no modelo.'}`;
  });

  async function removeOld() {
    deletingOld = true;
    try {
      await deleteOldModels();
      oldIds = await oldModelsHere().catch(() => []);
    } finally {
      deletingOld = false;
    }
  }
</script>

<section class="bloco local" id="ia-local">
  <h2>IA no aparelho: o franco</h2>
  <p class="ajuda">
    O franco roda neste aparelho, sem chave e sem internet depois de baixado, e escreve qualquer ficção entre adultos. Ele é mais fraco que o Claude: segue menos as regras da história e erra conta e número, então não serve para nada de verdade fora da ficção. Usa a placa de vídeo, então o aparelho esquenta e a bateria vai mais rápido.
  </p>
  <p class="ajuda hw">{deviceText}{#if freeGb !== null}{' '}Espaço livre para o navegador: uns {freeGb.toFixed(1).replace('.', ',')} GB.{/if}</p>

  <label class="rotulo" for="franco-url">Endereço dos pesos</label>
  <div class="linha">
    <input id="franco-url" class="campo" type="url" inputmode="url" spellcheck="false" autocomplete="off" placeholder={FRANCO_URL_PADRAO || (kind === 'llama' ? FRANCO_RELEASE_BASE : 'https://...')} bind:value={urlField} onchange={saveUrl} />
  </div>
  <p class="ajuda">
    {#if kind === 'llama'}
      De onde o franco é baixado. Vazio, ele vem da página pública do franco no GitHub.
    {:else if address}
      De onde o franco é baixado.
    {:else}
      No navegador o franco precisa de um endereço aqui: o GitHub, onde os pesos estão, não deixa o navegador baixar de lá. No app de janela ele baixa sozinho.
    {/if}
  </p>

  {#if kind === 'llama'}
    <div class="pasta-pc">
      <p class="rotulo">Arquivos do franco que já estão no PC</p>
      {#if desk?.pasta}
        <p class="caminho">{desk.pasta}</p>
        <p class="ajuda">{folderText}</p>
      {:else}
        <p class="ajuda">Se você já tem os arquivos do franco ({models.map((m) => m.gguf.file).join(', ')}), escolha a pasta deles: o app usa os arquivos de lá, sem baixar nem copiar, e nunca apaga nada dela.</p>
      {/if}
      <div class="acoes">
        <button class="botao" type="button" disabled={working !== null || pickingFolder} onclick={() => folder(true)}>{desk?.pasta ? 'Trocar a pasta' : 'Escolher a pasta'}</button>
        {#if desk?.pasta}<button class="botao" type="button" disabled={working !== null || pickingFolder} onclick={() => folder(false)}>Não usar mais</button>{/if}
      </div>
    </div>
  {/if}

  {#if !blocker}
    <ul class="modelos">
      {#each models as m (m.tier)}
        <li class="modelo" class:usando={inUse(m)}>
          <div class="cabeca">
            <strong>{m.name}</strong>
            <span class="faixa">uns {gb(sizeOf(m))} GB</span>
            {#if m.tier === recommended}<span class="selo">Recomendado</span>{/if}
            {#if fromPc(m)}<span class="selo aviso">Do seu PC</span>{/if}
            {#if !has(m) && noRoom(m)}<span class="selo aviso">Falta espaço</span>{/if}
          </div>
          <p>{m.about}</p>
          <p class="licenca">Licença: <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">{m.license}</a></p>
          {#if working === m.tier && progress}
            <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress.fraction * 100)} aria-label={`Baixando ${m.name}`}>
              <span style:width={`${Math.round(progress.fraction * 100)}%`}></span>
            </div>
            <p class="estado">{progressText(progress)}</p>
            <p class="nota-baixando">Na primeira vez baixa tudo; depois abre direto, mesmo sem internet. Não feche a tela.</p>
            {#if kind === 'llama'}<button class="botao" type="button" onclick={cancelDownload}>Cancelar</button>{/if}
          {:else}
            <div class="acoes">
              {#if needsEngine(m)}
                <button class="botao" type="button" disabled={working !== null} onclick={() => download(m)}><Icone nome="baixar" tamanho={16} /> Baixar o motor (37 MB)</button>
              {:else if inUse(m)}
                <span class="em-uso"><Icone nome="check" tamanho={16} /> Em uso</span>
              {:else if has(m) && config.iaModo === 'local'}
                <button class="botao" type="button" disabled={working !== null} onclick={() => use(m)}>Usar</button>
              {:else if has(m)}
                <span class="em-uso baixado"><Icone nome="check" tamanho={16} /> {fromPc(m) ? 'Pronto' : 'Baixado'}</span>
              {:else}
                <button class="botao" type="button" disabled={working !== null || noRoom(m) || !address} onclick={() => download(m)}><Icone nome="baixar" tamanho={16} /> Baixar</button>
              {/if}
              {#if has(m) && !fromPc(m)}
                <button class="botao perigo" type="button" disabled={working !== null} onclick={() => remove(m)}><Icone nome="lixeira" tamanho={16} /> Apagar</button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="ajuda">A checagem de foto do personagem e o "Personagem que já existe" funcionam melhor com uma chave: o franco não enxerga imagens e conhece menos obras.</p>
  {/if}

  {#if oldIds.length}
    <div class="antigos">
      <p>Os modelos que o P.AI 3 usava antes (Llama, Gemma e Qwen) ainda ocupam espaço neste navegador e não são mais usados.</p>
      <button class="botao perigo" type="button" disabled={deletingOld} onclick={removeOld}><Icone nome="lixeira" tamanho={16} /> {deletingOld ? 'Apagando...' : 'Apagar os modelos antigos'}</button>
    </div>
  {/if}
  {#if error}<p class="resultado ruim" role="alert">{error}</p>{/if}
</section>

<style>
  /* The same section look as the rest of the settings screen. */
  .bloco {
    margin-bottom: var(--e-8);
  }

  h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .ajuda {
    margin: var(--e-1) 0 var(--e-3);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .rotulo {
    display: block;
    margin: var(--e-4) 0 var(--e-2);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .linha {
    display: flex;
    gap: var(--e-2);
  }

  .campo {
    flex: 1;
    width: 100%;
    min-width: 0;
    height: 48px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
    font-size: 16px; /* 16px: the iPhone zooms in on smaller fields */
  }

  .campo::placeholder {
    color: var(--texto-3);
  }

  .resultado {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
  }

  .pasta-pc {
    margin-top: var(--e-2);
  }

  .pasta-pc .rotulo {
    margin-top: var(--e-2);
  }

  .caminho {
    margin: 0;
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    overflow-wrap: anywhere;
  }

  .modelos {
    display: grid;
    gap: var(--e-3);
    margin: var(--e-3) 0;
    padding: 0;
    list-style: none;
  }

  .modelo {
    display: grid;
    gap: var(--e-1);
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .modelo.usando {
    border-color: var(--acento);
  }

  .cabeca {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--e-1) var(--e-2);
  }

  .cabeca strong {
    color: var(--texto-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  .faixa {
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .selo {
    padding: 0 var(--e-2);
    border-radius: var(--raio-pilula);
    background: var(--acento);
    color: var(--sobre-acento);
    font-size: var(--t-mini);
    font-weight: 600;
  }

  .selo.aviso {
    background: var(--elevado);
    color: var(--texto-2);
  }

  .modelo p {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .licenca a {
    color: var(--texto-2);
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .botao {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
  }

  .botao.perigo {
    color: var(--erro);
  }

  .botao:disabled {
    opacity: 0.6;
    cursor: default;
  }

  .em-uso {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    color: var(--acento);
    font-weight: 600;
  }

  .em-uso.baixado {
    color: var(--texto-2);
  }

  .antigos {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-3);
    padding: var(--e-3) var(--e-4);
    border: 1px dashed var(--borda);
    border-radius: var(--raio-card);
  }

  .antigos p {
    margin: 0;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .progresso {
    height: 8px;
    margin-top: var(--e-2);
    overflow: hidden;
    border-radius: var(--raio-pilula);
    background: var(--elevado);
  }

  .progresso span {
    display: block;
    height: 100%;
    background: var(--acento);
    transition: width var(--mov-rapido, 150ms) linear;
  }

  .estado {
    font-variant-numeric: tabular-nums;
  }

  .nota-baixando {
    color: var(--texto-3);
  }

  .resultado.ruim {
    color: var(--erro);
  }

  @media (prefers-reduced-motion: reduce) {
    .progresso span {
      transition: none;
    }
  }
</style>
