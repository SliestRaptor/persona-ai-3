<script lang="ts">
  import { onMount } from 'svelte';
  import { ladoDe, MODELOS } from '../ai/modelos';
  import { testarChave, type ResultadoDoTeste } from '../ai/teste-de-chave';
  import type { Tamanho } from '../ai/prompt';
  import type { Lado } from '../ai/tipos';
  import Dialogo from '../componentes/Dialogo.svelte';
  import LocalAiPanel from '../componentes/LocalAiPanel.svelte';
  import VoicePanel from '../componentes/VoicePanel.svelte';
  import DesktopUpdate from '../componentes/DesktopUpdate.svelte';
  import { desktopApp } from '../servicos/desktop';
  import { restartTours } from '../estado/tour.svelte';
  import { findLocalModel, isLocalModel, localIdOf } from '../ai/local/models';
  import { wipeEverything } from '../servicos/wipe';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { lerPersona } from '../dados/repositorio';
  import { completarPersona, type Persona } from '../dados/tipos';
  import { adultCanTurnOn, adultOn, adultTier, config, localTrocaModelo, salvarConfig } from '../estado/config.svelte';
  import { adultConfirmed } from '../estado/idade';
  import { personaEligible } from '../adult/eligibility';
  import { cleanLimits } from '../adult/guard';
  import { engineKind } from '../ai/local/engine';
  import { alternarTema, tema } from '../estado/tema.svelte';
  import { SO_GITHUB } from '../estado/loja';
  import { ErroDeArquivo } from '../servicos/arquivo';
  import { exportarBackup, nomeDoBackup, restaurarBackup, type ResultadoDaRestauracao } from '../servicos/backup';
  import { baixarTexto } from '../servicos/baixar';

  // O modo desenvolvedor fica escondido: cinco toques seguidos na versão ligam ou desligam.
  let toquesNaVersao = $state(0);
  let toqueTimer: ReturnType<typeof setTimeout> | undefined;
  function tocarNaVersao() {
    toquesNaVersao += 1;
    clearTimeout(toqueTimer);
    toqueTimer = setTimeout(() => (toquesNaVersao = 0), 1500);
    if (toquesNaVersao >= 5) {
      toquesNaVersao = 0;
      config.dev = !config.dev;
      if (!config.dev) config.simularIA = false;
      salvarConfig();
    }
  }

  let persona = $state<Persona>(completarPersona(undefined));
  let mostrar = $state<Record<Exclude<Lado, 'local'>, boolean>>({ claude: false, openai: false });
  let testando = $state<Record<Exclude<Lado, 'local'>, boolean>>({ claude: false, openai: false });
  let resultado = $state<Record<Exclude<Lado, 'local'>, ResultadoDoTeste | null>>({ claude: null, openai: null });
  let entradaBackup = $state<HTMLInputElement>();
  let backupPendente = $state<string | null>(null);
  let msgBackup = $state('');
  let erroBackup = $state('');
  let restaurado = $state<ResultadoDaRestauracao | null>(null);
  let ocupado = $state(false);

  const reservasPossiveis = $derived(MODELOS.filter((m) => m.lado !== ladoDe(config.modelo)));
  const tamanhos: { id: Tamanho; nome: string; nota: string }[] = [
    { id: 'curta', nome: 'Curta', nota: 'até 50 palavras' },
    { id: 'normal', nome: 'Normal', nota: 'até 90' },
    { id: 'longa', nome: 'Longa', nota: 'até 160' },
  ];

  const fundos: { id: 'dynamic' | 'portrait' | 'plain'; nome: string; nota: string }[] = [
    { id: 'dynamic', nome: 'Da cena', nota: 'muda com o lugar e o clima' },
    { id: 'portrait', nome: 'Retrato', nota: 'a foto borrada, no PC' },
    { id: 'plain', nome: 'Simples', nota: 'sem nada' },
  ];

  onMount(async () => {
    persona = await lerPersona();
  });

  async function testar(lado: Exclude<Lado, 'local'>) {
    testando[lado] = true;
    resultado[lado] = null;
    resultado[lado] = await testarChave(lado, lado === 'claude' ? config.anthropic : config.openai);
    testando[lado] = false;
  }

  async function baixarBackup() {
    msgBackup = '';
    erroBackup = '';
    try {
      baixarTexto(nomeDoBackup(), await exportarBackup());
      msgBackup = 'Backup baixado. Guarde o arquivo num lugar seguro.';
    } catch {
      erroBackup = 'Não consegui montar o backup.';
    }
  }

  async function escolherBackup(e: Event) {
    const campo = e.currentTarget as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    msgBackup = '';
    erroBackup = '';
    restaurado = null;
    if (arquivo.size > 60 * 1024 * 1024) {
      erroBackup = 'Esse arquivo é grande demais para ser um backup.';
      return;
    }
    backupPendente = await arquivo.text();
  }

  async function confirmarRestauracao() {
    const texto = backupPendente;
    backupPendente = null;
    if (texto == null) return;
    ocupado = true;
    try {
      restaurado = await restaurarBackup(texto, (t, nome) => baixarTexto(nome, t));
      persona = await lerPersona();
    } catch (err) {
      erroBackup = err instanceof ErroDeArquivo ? err.message : 'Não consegui restaurar esse backup.';
    } finally {
      ocupado = false;
    }
  }

  // 6.2.0: inside the desktop app's window, the update button.
  const desktop = desktopApp();

  // 6.0.0: "Apagar todos os dados".
  let confirmWipe = $state(false);
  let wiping = $state(false);
  async function wipe() {
    confirmWipe = false;
    wiping = true;
    await wipeEverything();
    // A clean start: the welcome steps show again, like on a new device.
    location.hash = '#/';
    location.reload();
  }

  // The franco models already on this device: the reserve and the takeover can use them (7.7.0).
  const localOptions = $derived(
    config.localBaixados.map((tier) => ({ id: localIdOf(tier), tier, nome: `${findLocalModel(tier)?.name ?? tier} (no aparelho, grátis)` })),
  );
  const notaDoModelo = $derived(MODELOS.find((m) => m.id === config.modelo)?.nota ?? '');

  // 7.7.0: the switch. Conversations never depend on it: they live in the database, whoever writes.
  const modos: { id: 'api' | 'local'; nome: string; nota: string }[] = [
    { id: 'api', nome: 'Sua chave', nota: 'Claude ou GPT, pela internet' },
    { id: 'local', nome: 'No aparelho', nota: 'o franco, grátis e sem corte' },
  ];
  function setMode(m: 'api' | 'local') {
    config.iaModo = m;
    // A franco already downloaded is picked on its own (the PC one first, when it is here).
    if (m === 'local' && (!config.localTier || !config.localBaixados.includes(config.localTier))) {
      config.localTier = config.localBaixados.includes('pc') ? 'pc' : (config.localBaixados[0] ?? '');
    }
    salvarConfig();
  }
  const localKind = engineKind();

  // ---------- 9.0.0: the +18 mode ----------
  let confirmAdultMode = $state(false);
  let newLimit = $state('');
  const adultPersonaOk = $derived(personaEligible(persona));
  function toggleAdult(on: boolean) {
    if (!on) {
      config.adultMode = false;
      salvarConfig();
      return;
    }
    if (!adultCanTurnOn()) return;
    confirmAdultMode = true;
  }
  function turnAdultOn() {
    confirmAdultMode = false;
    config.adultMode = true;
    salvarConfig();
  }
  function addLimit() {
    const t = newLimit.trim();
    if (!t) return;
    config.adultLimits = cleanLimits([...config.adultLimits, t]);
    newLimit = '';
    salvarConfig();
  }
  function removeLimit(i: number) {
    config.adultLimits = config.adultLimits.filter((_, j) => j !== i);
    salvarConfig();
  }
  function goToFranco() {
    if (config.iaModo !== 'local') setMode('local');
    requestAnimationFrame(() => document.getElementById('ia-local')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function mudouModelo() {
    // Reserva escolhida à mão que ficou do mesmo lado do novo modelo não serve mais.
    if (config.reserva && config.reserva !== 'nenhuma' && ladoDe(config.reserva) === ladoDe(config.modelo)) config.reserva = '';
    salvarConfig();
  }
</script>

<main class="tela">
  <Topo comVoltar titulo="Configurações" />

  <div class="conteudo">
    <!-- The scrolling box and the columns are two elements: columns inside a height-limited box spill sideways. -->
    <div class="colunas">
    <section class="bloco" id="ia-modo">
      <h2>Quem escreve</h2>
      <div class="opcoes duas" role="radiogroup" aria-label="Quem escreve as respostas">
        {#each modos as m (m.id)}
          <button class="opcao" class:ativa={config.iaModo === m.id} type="button" role="radio" aria-checked={config.iaModo === m.id} onclick={() => setMode(m.id)}>
            <strong>{m.nome}</strong>
            <span>{m.nota}</span>
          </button>
        {/each}
      </div>
      <p class="ajuda">
        {#if config.iaModo === 'api'}
          As respostas vêm do Claude (ou do GPT) com a sua chave. É o mais forte. Trocar de lado não mexe em nenhuma conversa.
        {:else if config.localTier && config.localBaixados.includes(config.localTier)}
          As respostas vêm do {findLocalModel(config.localTier)?.name}, neste aparelho, sem chave e sem corte entre adultos. Trocar de lado não mexe em nenhuma conversa.
        {:else}
          Baixe um franco logo abaixo para começar{localKind === 'webllm' ? ' (no navegador só o franco celular)' : ''}. Trocar de lado não mexe em nenhuma conversa.
        {/if}
      </p>
    </section>

    {#if config.iaModo === 'local'}<LocalAiPanel />{/if}

    <!-- 9.0.0: the +18 mode, only with the franco and only between written adults -->
    <section class="bloco" id="modo-adulto">
      <h2>Modo +18</h2>
      <label class="interruptor" class:desligado={!adultCanTurnOn() && !config.adultMode}>
        <input type="checkbox" checked={adultOn()} disabled={!adultCanTurnOn()} onchange={(e) => toggleAdult(e.currentTarget.checked)} />
        <span>
          <strong>Ligar o modo +18</strong>
          <small>
            Conversas, grupos e cenas próprios, só entre adultos com idade escrita na ficha, sempre com o franco neste aparelho. A sua chave não recebe nada deste modo. Desligado, tudo o que é +18 some da tela, sem apagar nada.
          </small>
        </span>
      </label>
      {#if !adultConfirmed()}
        <p class="ajuda">Precisa da confirmação de 18 anos ou mais, que o app pede na primeira abertura.</p>
      {:else if adultTier() == null}
        <p class="ajuda">O modo +18 só usa o franco{localKind === 'webllm' ? ' celular (no navegador)' : ''}, e ele ainda não está neste aparelho.</p>
        <button class="ui-botao" type="button" onclick={goToFranco}>Baixar o franco</button>
      {/if}
      {#if adultOn()}
        {#if !adultPersonaOk}
          <p class="ajuda aviso">O seu perfil precisa ter idade escrita, de 18 anos ou mais, para conversar neste modo. <a href="#/voce">Ajustar em Você</a>.</p>
        {/if}
        <label class="rotulo" for="novo-limite">Não quero</label>
        <p class="ajuda">O que nunca pode acontecer neste modo, em nenhuma conversa, grupo ou cena. Vale mais que os gostos, a cena e a Direção.</p>
        {#if config.adultLimits.length}
          <ul class="limites">
            {#each config.adultLimits as l, i (l)}
              <li>
                <span>{l}</span>
                <button type="button" aria-label={`Tirar "${l}"`} onclick={() => removeLimit(i)}><Icone nome="x" tamanho={16} /></button>
              </li>
            {/each}
          </ul>
        {/if}
        <form class="linha" onsubmit={(e) => { e.preventDefault(); addLimit(); }}>
          <input id="novo-limite" class="campo" type="text" maxlength="60" placeholder="Uma coisa por vez" bind:value={newLimit} />
          <button class="botao" type="submit" disabled={!newLimit.trim() || config.adultLimits.length >= 30}>Acrescentar</button>
        </form>
      {/if}
    </section>

    <section class="bloco">
      <h2>Sua chave de API</h2>
      <p class="ajuda">
        O P.AI 3 usa a sua própria chave, e ela fica só neste aparelho. A chave da Anthropic é a principal:
        <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">criar chave</a>.
      </p>

      <label class="rotulo" for="chave-claude">Anthropic (Claude)</label>
      <div class="linha">
        <input
          id="chave-claude"
          class="campo"
          type={mostrar.claude ? 'text' : 'password'}
          placeholder="sk-ant-..."
          autocomplete="off"
          spellcheck="false"
          bind:value={config.anthropic}
          oninput={salvarConfig}
        />
        <button class="icone" type="button" onclick={() => (mostrar.claude = !mostrar.claude)} aria-label={mostrar.claude ? 'Esconder a chave' : 'Mostrar a chave'}>
          <Icone nome={mostrar.claude ? 'olho-fechado' : 'olho'} />
        </button>
        <button class="botao" type="button" onclick={() => testar('claude')} disabled={testando.claude}>{testando.claude ? 'Testando...' : 'Testar'}</button>
      </div>
      {#if resultado.claude}<p class="resultado" class:ruim={!resultado.claude.ok}>{resultado.claude.mensagem}</p>{/if}

      <label class="rotulo" for="chave-openai">OpenAI (opcional, vira reserva)</label>
      <div class="linha">
        <input
          id="chave-openai"
          class="campo"
          type={mostrar.openai ? 'text' : 'password'}
          placeholder="sk-..."
          autocomplete="off"
          spellcheck="false"
          bind:value={config.openai}
          oninput={salvarConfig}
        />
        <button class="icone" type="button" onclick={() => (mostrar.openai = !mostrar.openai)} aria-label={mostrar.openai ? 'Esconder a chave' : 'Mostrar a chave'}>
          <Icone nome={mostrar.openai ? 'olho-fechado' : 'olho'} />
        </button>
        <button class="botao" type="button" onclick={() => testar('openai')} disabled={testando.openai}>{testando.openai ? 'Testando...' : 'Testar'}</button>
      </div>
      {#if resultado.openai}<p class="resultado" class:ruim={!resultado.openai.ok}>{resultado.openai.mensagem}</p>{/if}
      {#if config.iaModo === 'local'}<p class="ajuda">No modo do aparelho a chave é opcional: ela só entra na checagem de foto e onde o franco não alcança.</p>{/if}
    </section>

    <VoicePanel />

    {#if config.iaModo === 'api'}
    <section class="bloco">
      <h2>Modelo</h2>
      <label class="rotulo" for="modelo">Quem escreve as respostas</label>
      <select id="modelo" class="campo" bind:value={config.modelo} onchange={mudouModelo}>
        {#each MODELOS as m (m.id)}
          <option value={m.id}>{m.nome}</option>
        {/each}
      </select>
      <p class="ajuda">{notaDoModelo}</p>

      <label class="rotulo" for="reserva">Se o modelo falhar</label>
      <select id="reserva" class="campo" bind:value={config.reserva} onchange={salvarConfig}>
        <option value="">Automática (GPT-6 luna)</option>
        <option value="nenhuma">Nenhuma: mostrar o erro</option>
        {#each reservasPossiveis as m (m.id)}
          <option value={m.id}>{m.nome}</option>
        {/each}
        {#each localOptions as m (m.id)}
          <option value={m.id}>{m.nome}</option>
        {/each}
      </select>
      <p class="ajuda">A reserva só assume quando o modelo principal cai, demora demais ou fica sem crédito. A do outro lado precisa da chave de lá; o franco não precisa de nada, mas escreve mais simples.</p>

      {#if !isLocalModel(config.modelo)}
        <!-- 7.5.0: refusals and sex scenes go to the AI on the device -->
        <label class="interruptor">
          <input
            type="checkbox"
            checked={config.localTroca && localOptions.length > 0}
            onchange={(e) => {
              config.localTroca = e.currentTarget.checked;
              salvarConfig();
            }}
            disabled={!localOptions.length}
          />
          <span>
            <strong>IA do aparelho na recusa</strong>
            <small>
              {#if localOptions.length}
                Quando o Claude ou o GPT recusar ou cortar uma parte, o franco escreve essa resposta. Depois a conversa volta para a IA principal, que nunca recebe esse texto. Nunca vale com personagem menor de idade.
              {:else}
                Baixe um franco (em "IA no aparelho", aqui embaixo) para ligar.
              {/if}
            </small>
          </span>
        </label>
        {#if config.localTroca && localOptions.length > 1}
          <label class="rotulo" for="local-troca">Qual franco escreve essas partes</label>
          <select id="local-troca" class="campo" bind:value={config.localModeloTroca} onchange={salvarConfig}>
            {#each localOptions as m (m.id)}
              <option value={m.tier}>{m.nome}</option>
            {/each}
          </select>
        {:else if config.localTroca && localTrocaModelo()}
          <p class="ajuda">Quem escreve: {localOptions.find((m) => m.id === localTrocaModelo())?.nome}.</p>
        {/if}
      {/if}
    </section>

    <LocalAiPanel />
    {/if}

    <section class="bloco">
      <h2>Conversa</h2>
      <p class="rotulo">Tamanho das respostas</p>
      <div class="opcoes" role="radiogroup" aria-label="Tamanho das respostas">
        {#each tamanhos as t (t.id)}
          <button
            class="opcao"
            class:ativa={config.tamanho === t.id}
            type="button"
            role="radio"
            aria-checked={config.tamanho === t.id}
            onclick={() => {
              config.tamanho = t.id;
              salvarConfig();
            }}
          >
            <strong>{t.nome}</strong>
            <span>{t.nota}</span>
          </button>
        {/each}
      </div>

      <label class="interruptor">
        <input type="checkbox" bind:checked={config.autocorrect} onchange={salvarConfig} />
        <span>
          <strong>Corretor automático</strong>
          <small>Enquanto você digita no chat e no editor, troca "vc" por "você", põe o acento que faltou e a letra maiúscula no começo da frase. Apagar logo depois de uma troca desfaz.</small>
        </span>
      </label>

      <label class="interruptor">
        <input type="checkbox" bind:checked={config.sons} onchange={salvarConfig} />
        <span>
          <strong>Sons</strong>
          <small>Um som baixinho ao enviar, quando chega resposta ou mensagem de celular, e nas conquistas e diamantes.</small>
        </span>
      </label>
      {#if config.sons}
        <label class="interruptor">
          <input type="checkbox" bind:checked={config.sonsGravados} onchange={salvarConfig} />
          <span>
            <strong>Sons gravados</strong>
            <small>Sons de verdade (um sininho, uma página virando, um trovão) em vez dos bipes sintetizados. Desligado, voltam os sons de antes.</small>
          </span>
        </label>
      {/if}

      <label class="interruptor">
        <input type="checkbox" bind:checked={config.sugestoes} onchange={salvarConfig} />
        <span>
          <strong>Sugestões de resposta</strong>
          <small>Três botões com o que você poderia dizer, embaixo de cada fala.</small>
        </span>
      </label>
    </section>

    <section class="bloco">
      <h2>Você</h2>
      <a class="cartao-link" href="#/voce">
        <span>
          <strong>{persona.nome.trim() || 'Seu perfil'}</strong>
          <small>Nome, traços, apelidos e perfis. É assim que os personagens conhecem você.</small>
        </span>
        <Icone nome="direita" />
      </a>
    </section>

    {#if SO_GITHUB}
      <section class="bloco">
        <h2>Backup</h2>
        <p class="ajuda">Seus personagens, conversas, memórias e o seu perfil ficam só neste aparelho. O backup é um arquivo para você guardar. As chaves de API não entram nele, então você cola de novo se trocar de aparelho. No iPhone o sistema pode apagar os dados de um site que fica uma semana sem abrir: instalar o app na tela inicial ajuda, e o backup garante.</p>
        <div class="linha quebra">
          <button class="botao largo" type="button" onclick={baixarBackup}><Icone nome="baixar" /> Baixar backup</button>
          <button class="botao largo" type="button" onclick={() => entradaBackup?.click()} disabled={ocupado}><Icone nome="subir" /> Restaurar backup</button>
        </div>
        <input bind:this={entradaBackup} type="file" accept=".json" hidden onchange={escolherBackup} />
        {#if msgBackup}<p class="resultado">{msgBackup}</p>{/if}
        {#if erroBackup}<p class="resultado ruim" role="alert">{erroBackup}</p>{/if}
        {#if restaurado}
          <p class="resultado">
            Restaurado: {restaurado.personagens} personagem(ns), {restaurado.conversas} conversa(s), {restaurado.mensagens} mensagem(ns), {restaurado.memorias} memória(s) e {restaurado.grupos} grupo(s).
          </p>
          {#if restaurado.ignorados.length}
            <p class="ajuda">Não entraram, por causa do filtro de conteúdo: {restaurado.ignorados.join(', ')}.</p>
          {/if}
        {/if}
      </section>
    {/if}

    <section class="bloco">
      <h2>Aparência</h2>
      <button class="botao largo" type="button" onclick={alternarTema}>
        <Icone nome={tema.atual === 'escuro' ? 'sol' : 'lua'} />
        {tema.atual === 'escuro' ? 'Mudar para o tema claro' : 'Mudar para o tema escuro'}
      </button>

      <p class="rotulo">Fundo da conversa</p>
      <div class="opcoes" role="radiogroup" aria-label="Fundo da conversa">
        {#each fundos as f (f.id)}
          <button
            class="opcao"
            class:ativa={config.background === f.id}
            type="button"
            role="radio"
            aria-checked={config.background === f.id}
            onclick={() => {
              config.background = f.id;
              salvarConfig();
            }}
          >
            <strong>{f.nome}</strong>
            <span>{f.nota}</span>
          </button>
        {/each}
      </div>

      <label class="interruptor" class:desligado={config.background !== 'dynamic'}>
        <input type="checkbox" bind:checked={config.effects} onchange={salvarConfig} disabled={config.background !== 'dynamic'} />
        <span>
          <strong>Efeitos no fundo</strong>
          <small>Chuva, neve, neblina, vaga-lumes e outros, conforme a cena. Só com o fundo da cena; some se o sistema estiver com "reduzir animações".</small>
        </span>
      </label>
    </section>

    {#if desktop}
      <DesktopUpdate bridge={desktop} />
    {/if}

    <section class="bloco">
      <h2>Guia do app</h2>
      <p class="ajuda">O passeio pelas telas que aparece na primeira vez: o início, a primeira conversa e a criação de personagem.</p>
      <button class="botao largo" type="button" onclick={restartTours}><Icone nome="restart" /> Ver o guia de novo</button>
      <a class="botao largo" href="#/tutorial"><Icone nome="livro" /> Abrir o tutorial completo</a>
    </section>

    <section class="bloco">
      <button class="versao" type="button" onclick={tocarNaVersao}>P.AI 3, versão {__VERSAO__}</button>
      {#if config.dev}
        <p class="ajuda">
          Modo desenvolvedor ligado: o botão "dev" aparece no topo de cada conversa, com o estado escondido, o gasto estimado, o pedido enviado à IA e a IA simulada. Toque cinco vezes na versão para desligar.
        </p>
      {/if}
    </section>

    <section class="bloco">
      <h2>Seus dados</h2>
      <p class="ajuda">Tudo fica só neste aparelho: não existe conta nem servidor. Apagar tira daqui as conversas, os personagens, a memória, o seu perfil, os diamantes e os itens, as configurações e as chaves, e as IAs baixadas. Não dá para desfazer{SO_GITHUB ? ': se quiser guardar algo, baixe um backup antes' : ''}.</p>
      <button class="botao largo perigo" type="button" disabled={wiping} onclick={() => (confirmWipe = true)}><Icone nome="lixeira" /> {wiping ? 'Apagando...' : 'Apagar todos os dados'}</button>
    </section>
    </div>
  </div>
</main>

<Dialogo
  aberto={confirmAdultMode}
  titulo="Ligar o modo +18?"
  texto="Você confirma que tem 18 anos ou mais. Neste modo só aparecem personagens adultos com idade escrita, tudo é escrito pelo franco neste aparelho e nada vai para a sua chave. Dá para desligar quando quiser."
  confirmar="Ligar"
  aoConfirmar={turnAdultOn}
  aoCancelar={() => (confirmAdultMode = false)}
/>

<Dialogo
  aberto={confirmWipe}
  titulo="Apagar todos os dados deste aparelho?"
  texto="Somem as conversas, os personagens, a memória, o seu perfil, os diamantes e os itens, as configurações, as chaves de API e as IAs baixadas. Isso não dá para desfazer."
  confirmar="Apagar tudo"
  perigo
  aoConfirmar={wipe}
  aoCancelar={() => (confirmWipe = false)}
/>

<Dialogo
  aberto={backupPendente !== null}
  titulo="Restaurar este backup?"
  texto="Tudo o que está neste aparelho (personagens, conversas, memórias e o seu perfil) será trocado pelo conteúdo do backup. Antes, o app baixa um backup do que existe agora, para você poder voltar atrás."
  confirmar="Restaurar"
  perigo
  aoConfirmar={confirmarRestauracao}
  aoCancelar={() => (backupPendente = null)}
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

  .ajuda a {
    color: var(--acento);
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

  .linha.quebra {
    flex-wrap: wrap;
  }

  .campo {
    width: 100%;
    min-width: 0;
    height: 48px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
    font: inherit;
    font-size: 16px; /* 16px evita o zoom automático do iPhone ao focar o campo */
  }

  .campo::placeholder {
    color: var(--texto-3);
  }

  .linha .campo {
    flex: 1;
  }

  .icone,
  .botao {
    flex: none;
    height: 48px;
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
  }

  .icone {
    width: 48px;
    display: grid;
    place-items: center;
    color: var(--texto-2);
  }

  .botao {
    padding: 0 var(--e-4);
  }

  .botao:disabled {
    opacity: 0.55;
  }

  .cartao-link {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-3);
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: inherit;
    text-decoration: none;
  }

  .cartao-link span {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .cartao-link small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .versao {
    padding: var(--e-2) 0;
    border: 0;
    background: transparent;
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .botao.perigo {
    color: var(--erro);
  }

  .botao.largo {
    display: inline-flex;
    align-items: center;
    gap: var(--e-2);
  }

  .resultado {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
    color: var(--sucesso);
  }

  .resultado.ruim {
    color: var(--erro);
  }

  select.campo {
    appearance: none;
    background-image: linear-gradient(45deg, transparent 50%, var(--texto-2) 50%), linear-gradient(135deg, var(--texto-2) 50%, transparent 50%);
    background-position:
      calc(100% - 22px) 21px,
      calc(100% - 16px) 21px;
    background-size: 6px 6px;
    background-repeat: no-repeat;
    padding-right: var(--e-8);
  }

  .opcoes {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--e-2);
    margin-bottom: var(--e-4);
  }

  .opcao {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    min-height: 56px;
    padding: var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-mini);
  }

  .opcao strong {
    font-size: var(--t-corpo);
    font-weight: 600;
    color: var(--texto-1);
  }

  .opcao.ativa {
    border-color: var(--acento);
  }

  .opcoes.duas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .interruptor {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: var(--e-3) 0;
  }

  .interruptor.desligado {
    opacity: 0.5;
  }

  .interruptor span {
    display: flex;
    flex-direction: column;
  }

  .interruptor small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .ajuda.aviso {
    color: var(--texto-1);
  }

  .limites {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin: 0 0 var(--e-3);
    padding: 0;
    list-style: none;
  }

  .limites li {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 0 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    font-size: var(--t-pequeno);
  }

  .limites button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--texto-2);
  }

  /* ---------- computer: the sections become cards in columns instead of one long strip ---------- */
  @media (min-width: 1024px) {
    .tela {
      max-width: none;
      margin: 0;
    }

    .tela :global(.topo) {
      padding-inline: max(var(--e-8), calc((100% - 1640px) / 2));
    }

    .conteudo {
      padding: var(--e-8) max(var(--e-8), calc((100% - 1640px) / 2));
    }

    .colunas {
      columns: 2 440px;
      column-gap: var(--e-6);
    }

    /* :global so the sections that live in their own component (local AI, app update) get the card too. */
    .conteudo :global(section.bloco) {
      break-inside: avoid;
      margin: 0 0 var(--e-6);
      padding: var(--e-6);
      border: 1px solid var(--borda);
      border-radius: var(--raio-card);
      background: var(--superficie);
    }
  }

  @media (min-width: 1800px) {
    .colunas {
      columns: 3 440px;
    }
  }
</style>
