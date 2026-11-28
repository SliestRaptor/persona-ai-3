<script lang="ts">
  // "Atualização do app" (6.2.0): only inside the desktop app's window. Looks for a new version in the
  // GitHub releases, downloads it (the SHA-256 is checked by the app) and reopens to swap it in.
  // 6.2.1: it always looks first without asking anything. Only when GitHub hides the releases (private
  // repository) or refuses the saved token does it ask for a read-only token, kept encrypted by the app.
  import { onMount } from 'svelte';
  import Icone from './Icone.svelte';
  import type { CheckResult, DesktopBridge, UpdateState } from '../servicos/desktop';

  let { bridge }: { bridge: DesktopBridge } = $props();

  let info = $state<UpdateState | null>(null);
  let checking = $state(false);
  let found = $state<Extract<CheckResult, { ok: true }> | null>(null);
  let error = $state('');
  let downloading = $state(false);
  let ready = $state('');
  let token = $state('');
  let savingToken = $state(false);
  let tokenError = $state('');
  let needsToken = $state(false);
  const repoName = $derived(info?.repositorio.split('/')[1] ?? '');

  async function refresh() {
    info = await bridge.atualizacao.estado();
  }

  onMount(refresh);

  async function check() {
    checking = true;
    error = '';
    found = null;
    try {
      const r = await bridge.atualizacao.checar();
      if (r.ok) {
        found = r;
        needsToken = false;
      } else {
        error = r.erro;
        needsToken = !!r.precisaToken;
      }
    } finally {
      checking = false;
    }
  }

  async function download() {
    downloading = true;
    error = '';
    try {
      const r = await bridge.atualizacao.baixar();
      if (r.ok) {
        ready = r.versao;
      } else {
        error = r.erro;
        needsToken = !!r.precisaToken;
      }
    } finally {
      downloading = false;
    }
  }

  async function saveToken() {
    savingToken = true;
    tokenError = '';
    try {
      const r = await bridge.atualizacao.salvarToken(token);
      if (r.ok) {
        token = '';
        needsToken = false;
        await refresh();
        await check();
      } else {
        tokenError = r.erro;
      }
    } finally {
      savingToken = false;
    }
  }

  async function forgetToken() {
    await bridge.atualizacao.apagarToken();
    found = null;
    await refresh();
  }

  // The release notes are the CHANGELOG section in Markdown: shown as plain text, without the marks.
  const notes = $derived(
    (found?.notas ?? '')
      .replace(/^#+\s*/gm, '')
      .replace(/\*\*/g, '')
      .trim(),
  );
</script>

<section class="bloco">
  <h2>Atualização do app</h2>
  {#if !info}
    <p class="ajuda">Lendo a versão...</p>
  {:else}
    {#if info.acabouDeAtualizar}
      <p class="ui-ok">Atualizado para a versão {info.acabouDeAtualizar}.</p>
    {/if}
    {#if info.revertida}
      <p class="ui-erro">A versão {info.revertida.de} não abriu ({info.revertida.motivo}), então a anterior voltou. Seus dados não foram tocados.</p>
    {/if}
    <p class="ajuda">
      Você está na versão {info.versao}.
      {#if !info.instalado}
        Este app está rodando da pasta do projeto: ele mostra se há versão nova, mas quem atualiza aqui é o git. O atalho do menu Iniciar se atualiza por este botão.
      {/if}
    </p>

    <div class="acoes">
      <button class="ui-botao principal" type="button" disabled={checking || downloading || !!ready} onclick={check}>
        <Icone nome="tentar" /> {checking ? 'Procurando...' : 'Procurar atualização'}
      </button>
      {#if info.temToken}
        <button class="ui-botao" type="button" onclick={forgetToken}>Esquecer o token</button>
      {/if}
    </div>

    {#if error}<p class="ui-erro">{error}</p>{/if}

    {#if needsToken}
      <p class="ajuda">
        Para enxergar as versões, o app precisa de um token só de leitura do GitHub: fine-grained, só o repositório {repoName}, com "Contents: Read". Ele fica guardado cifrado pelo Windows, fora da pasta do projeto.
      </p>
      <form
        class="linha"
        onsubmit={(e) => {
          e.preventDefault();
          saveToken();
        }}
      >
        <input class="ui-campo" type="password" autocomplete="off" spellcheck="false" placeholder="github_pat_..." aria-label="Token de leitura do GitHub" bind:value={token} />
        <button class="ui-botao" type="submit" disabled={savingToken || !token.trim()}>{savingToken ? 'Conferindo...' : 'Guardar'}</button>
      </form>
      {#if tokenError}<p class="ui-erro">{tokenError}</p>{/if}
    {/if}

    {#if found && !ready}
      {#if !found.nova}
        <p class="ui-ok">Você já está na versão mais nova ({found.atual}).</p>
      {:else}
        <div class="nova">
          <p class="titulo">Versão {found.ultima} disponível</p>
          {#if notes}<p class="notas">{notes}</p>{/if}
          {#if info.instalado}
            <button class="ui-botao principal" type="button" disabled={downloading || !found.temPacote} onclick={download}>
              <Icone nome="baixar" /> {downloading ? 'Baixando e conferindo...' : 'Baixar e instalar'}
            </button>
            {#if !found.temPacote}<p class="ui-erro">Essa versão foi publicada sem o pacote do app.</p>{/if}
          {:else}
            <p class="ajuda">Na pasta do projeto: git pull, e depois o instalar.bat se quiser levar para o atalho.</p>
          {/if}
        </div>
      {/if}
    {/if}

    {#if ready}
      <div class="nova">
        <p class="titulo">Versão {ready} pronta</p>
        <p class="ajuda">Ela entra quando o app reabrir. Se não abrir direito, a versão de agora volta sozinha.</p>
        <button class="ui-botao principal" type="button" onclick={() => bridge.atualizacao.reabrir()}>Reabrir agora</button>
      </div>
    {/if}
  {/if}
</section>

<style>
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

  .linha {
    display: flex;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .linha .ui-campo {
    flex: 1;
    min-width: 0;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
  }

  .nova {
    display: grid;
    gap: var(--e-2);
    justify-items: start;
    margin-top: var(--e-4);
    padding: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .titulo {
    margin: 0;
    color: var(--texto-1);
    font-weight: 600;
  }

  .notas {
    margin: 0;
    max-height: 240px;
    overflow-y: auto;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    white-space: pre-wrap;
  }
</style>
