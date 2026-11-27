<script lang="ts">
  // "IA grátis no aparelho" (6.0.0): finds out what this device can run, offers the four models
  // with the one that fits marked, downloads with a progress bar, and lets the person use or
  // delete each one. The model runs in the browser (WebLLM, WebGPU); nothing goes to a server.
  import { onMount } from 'svelte';
  import { MODELO_PADRAO } from '../ai/modelos';
  import { deleteModel, isDownloaded, loadModel, type DownloadProgress } from '../ai/local/engine';
  import { bigNeedsCheck, detectHardware, LOCAL_MODELS, LOCAL_PREFIX, recommendTier, TIER_NAMES, tierFits, webllmId, type Hardware, type LocalModel, type LocalTier } from '../ai/local/models';
  import { config, salvarConfig } from '../estado/config.svelte';
  import Icone from './Icone.svelte';

  let hw = $state<Hardware | null>(null);
  let recommended = $state<LocalTier | null>(null);
  let downloaded = $state<string[]>([]);
  let working = $state<string | null>(null);
  let progress = $state<DownloadProgress | null>(null);
  let error = $state('');
  let freeGb = $state<number | null>(null);

  const idOf = (m: LocalModel) => (hw ? webllmId(m, hw) : m.ids.f16);
  /** The f32 builds are about a fifth bigger. */
  const sizeOf = (m: LocalModel) => (hw?.f16 === false ? m.downloadGb * 1.2 : m.downloadGb);
  /** The browser said how much room it has; a bigger download would fail halfway. */
  const noRoom = (m: LocalModel) => freeGb !== null && sizeOf(m) > freeGb;
  const inUse = (m: LocalModel) => config.modelo === LOCAL_PREFIX + idOf(m);

  /** WebLLM reports in English ("Fetching param cache[21/22]: 633MB fetched..."): said in Portuguese here. */
  function progressText(p: DownloadProgress): string {
    const pct = `${Math.round(p.fraction * 100)}%`;
    const mb = p.text.match(/(\d+)\s*MB fetched/i);
    if (mb) return `${pct} · ${mb[1]} MB baixados`;
    if (/loading model from cache|shader|gpu|compil|pipeline/i.test(p.text)) return `${pct} · carregando na placa de vídeo...`;
    if (/finish|ready|complete/i.test(p.text) && p.fraction >= 1) return 'Pronto.';
    return `${pct} · preparando...`;
  }

  const gpuText = $derived.by(() => {
    if (!hw) return 'Vendo o que este aparelho aguenta...';
    if (!hw.webgpu) return 'Este navegador não consegue rodar IA no aparelho (falta WebGPU). Use o Chrome ou o Edge atualizados.';
    const brand = hw.vendor ? hw.vendor.replace(/^./, (c) => c.toUpperCase()) : 'desconhecida';
    return `Placa de vídeo: ${brand}${hw.f16 ? '' : ' (sem precisão curta, então os modelos ficam um pouco maiores)'}. ${recommended ? `Recomendado para este aparelho: ${TIER_NAMES[recommended]}.` : ''}`;
  });

  onMount(async () => {
    hw = await detectHardware();
    recommended = recommendTier(hw);
    await refresh();
    try {
      const e = await navigator.storage?.estimate?.();
      if (e?.quota) freeGb = Math.max(0, (e.quota - (e.usage ?? 0)) / 2 ** 30);
    } catch {
      freeGb = null;
    }
  });

  async function refresh() {
    if (!hw?.webgpu) return;
    const have: string[] = [];
    for (const m of LOCAL_MODELS) if (await isDownloaded(idOf(m))) have.push(idOf(m));
    downloaded = have;
    config.localBaixados = have;
    salvarConfig();
  }

  function use(m: LocalModel) {
    config.modelo = LOCAL_PREFIX + idOf(m);
    // A reserve picked by hand stays; the automatic one needs an OpenAI key anyway.
    salvarConfig();
  }

  async function download(m: LocalModel) {
    if (working) return;
    working = idOf(m);
    progress = { fraction: 0, text: 'Começando...' };
    error = '';
    try {
      // Gigabytes the browser could throw away when space runs low: ask it to keep them.
      await navigator.storage?.persist?.().catch(() => false);
      await loadModel(idOf(m), (p) => (progress = p));
      await refresh();
      use(m);
    } catch (e) {
      error = e instanceof Error ? e.message : 'Não deu para baixar. Tente de novo.';
    } finally {
      working = null;
      progress = null;
    }
  }

  async function remove(m: LocalModel) {
    if (working) return;
    working = idOf(m);
    error = '';
    try {
      await deleteModel(idOf(m));
      if (inUse(m)) config.modelo = MODELO_PADRAO;
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : 'Não deu para apagar. Tente de novo.';
    } finally {
      working = null;
    }
  }
</script>

<section class="bloco local" id="ia-local">
  <h2>IA grátis no aparelho</h2>
  <p class="ajuda">
    Uma IA que roda neste aparelho, sem chave e sem internet depois de baixada. Ela é bem mais fraca que o Claude: escreve mais simples, erra mais e segue menos as regras da história. Usa a placa de vídeo, então o aparelho esquenta e a bateria vai mais rápido.
  </p>
  <p class="ajuda hw">{gpuText}{#if freeGb !== null}{' '}Espaço livre para o navegador: uns {freeGb.toFixed(1).replace('.', ',')} GB.{/if}</p>

  {#if hw?.webgpu}
    <ul class="modelos">
      {#each LOCAL_MODELS as m (m.tier)}
        {@const id = idOf(m)}
        {@const has = downloaded.includes(id)}
        {@const fits = tierFits(m.tier, recommended)}
        <li class="modelo" class:usando={inUse(m)}>
          <div class="cabeca">
            <strong>{m.name}</strong>
            <span class="faixa">{TIER_NAMES[m.tier]} · uns {sizeOf(m).toFixed(1).replace('.', ',')} GB</span>
            {#if m.tier === recommended}<span class="selo">Recomendado</span>{:else if m.tier === 'grande' && hw && bigNeedsCheck(hw)}<span class="selo">Se a placa tiver 8 GB ou mais</span>{:else if !fits}<span class="selo aviso">Pode não caber</span>{/if}
            {#if !has && noRoom(m)}<span class="selo aviso">Falta espaço</span>{/if}
          </div>
          <p>{m.about}</p>
          <p class="licenca">Licença: <a href={m.licenseUrl} target="_blank" rel="noopener noreferrer">{m.license}</a></p>
          {#if working === id && progress}
            <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(progress.fraction * 100)} aria-label={`Baixando ${m.name}`}>
              <span style:width={`${Math.round(progress.fraction * 100)}%`}></span>
            </div>
            <p class="estado">{progressText(progress)}</p>
            <p class="nota-baixando">Na primeira vez baixa tudo; depois abre direto, mesmo sem internet. Não feche a tela.</p>
          {:else}
            <div class="acoes">
              {#if inUse(m)}
                <span class="em-uso"><Icone nome="check" tamanho={16} /> Em uso</span>
              {:else if has}
                <button class="botao" type="button" disabled={working !== null} onclick={() => use(m)}>Usar</button>
              {:else}
                <button class="botao" type="button" disabled={working !== null || noRoom(m)} onclick={() => download(m)}><Icone nome="baixar" tamanho={16} /> Baixar e usar</button>
              {/if}
              {#if has}
                <button class="botao perigo" type="button" disabled={working !== null} onclick={() => remove(m)}><Icone nome="lixeira" tamanho={16} /> Apagar</button>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="ajuda">A checagem de foto do personagem e o "Personagem que já existe" funcionam melhor com uma chave: a IA do aparelho não enxerga imagens e conhece menos obras.</p>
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

  .resultado {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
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
