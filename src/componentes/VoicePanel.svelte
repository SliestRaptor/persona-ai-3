<script lang="ts">
  // "Voz dos personagens" in the settings (6.6.0): which engine reads the lines out loud, the download
  // of the local voice, reading replies on its own, and a sample to hear.
  import { onMount } from 'svelte';
  import Icone from './Icone.svelte';
  import { config, salvarConfig } from '../estado/config.svelte';
  import { SUPERTONIC_TOTAL_BYTES } from '../ai/voice/catalog';
  import { checkLocalVoice, deleteLocalVoice, downloadLocalVoice, speak, stopVoice, voice, type VoiceEngine } from '../ai/voice/voice.svelte';
  import { browserRecognizer, deleteLocalListener, listening, loadLocalListener, localListenerDownloaded, resolveListenEngine, type ListenChoice } from '../ai/voice/listen.svelte';

  const ENGINES: { id: VoiceEngine; name: string; note: string }[] = [
    { id: 'local', name: 'No aparelho', note: 'Grátis, sem chave. Baixa uns 400 MB uma vez e funciona sem internet.' },
    { id: 'openai', name: 'OpenAI', note: 'A mais expressiva, com o jeito de cada personagem. Usa a sua chave da OpenAI: uns 2 centavos de dólar por minuto de fala (estimativa).' },
    { id: 'elevenlabs', name: 'ElevenLabs', note: 'A voz mais natural, com o modelo Eleven v4. Usa a sua chave da ElevenLabs e gasta os créditos do seu plano de lá.' },
    { id: 'sistema', name: 'Do sistema', note: 'Sem baixar nada. No computador é robótica; no celular costuma ser boa.' },
    { id: 'off', name: 'Desligada', note: 'Ninguém fala.' },
  ];

  const sizeMb = Math.round(SUPERTONIC_TOTAL_BYTES / 1e6);
  const percent = $derived(Math.round(voice.progress * 100));

  // 7.3.0: how calls hear the person.
  const LISTEN_CHOICES: { id: ListenChoice; name: string; note: string; show: boolean }[] = [
    { id: 'auto', name: 'Automático', note: 'Usa a sua chave da ElevenLabs ou da OpenAI, se tiver; senão, o do aparelho.', show: true },
    { id: 'local', name: 'No aparelho', note: 'Grátis e sem chave. Baixa uns 565 MB uma vez (Whisper) e roda na placa de vídeo.', show: true },
    { id: 'elevenlabs', name: 'ElevenLabs', note: 'Com a sua chave da ElevenLabs (Scribe). Gasta créditos de lá.', show: true },
    { id: 'openai', name: 'OpenAI', note: 'Com a sua chave da OpenAI. Uns 0,5 centavo de dólar por minuto falado.', show: true },
    { id: 'navegador', name: 'Do navegador', note: 'Sem baixar nada. Funciona no celular; no app do PC não existe.', show: !!browserRecognizer() },
  ];
  let listenerDownloaded = $state<boolean | null>(null);
  const listenPercent = $derived(Math.round(listening.progress * 100));
  const listenNow = $derived(resolveListenEngine(config.ouvir, { openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() }, config.voz));

  function chooseListen(id: ListenChoice) {
    config.ouvir = id;
    salvarConfig();
  }

  async function downloadListener() {
    await loadLocalListener().catch(() => {});
    listenerDownloaded = await localListenerDownloaded();
  }

  async function removeListener() {
    await deleteLocalListener();
    listenerDownloaded = false;
  }

  onMount(() => {
    void checkLocalVoice();
    void localListenerDownloaded().then((v) => (listenerDownloaded = v));
    return () => stopVoice();
  });

  function choose(id: VoiceEngine) {
    config.voz = id;
    salvarConfig();
    stopVoice();
  }

  // Two short lines to hear the engine with a female and a male character.
  const SAMPLES = [
    // 7.1.0: with an action in the middle, to hear the pause (and the sound, with ElevenLabs).
    { key: 'amostra-f', label: 'Ouvir uma voz feminina', who: { id: -1, nome: 'Amostra', genero: 'Feminino' }, text: '[softly] Oi... você demorou. Achei que não vinha mais. *empurro a xícara pra você [sfx: ceramic cup sliding on wooden table]* Senta aí, o café ainda está quente.' },
    { key: 'amostra-m', label: 'Ouvir uma voz masculina', who: { id: -2, nome: 'Amostra', genero: 'Masculino' }, text: 'Calma. *fecho a porta [sfx: wooden door closing softly]* [whispers] Eu sei o que vi ontem na biblioteca, e você também sabe.' },
  ];

  const canHear = $derived(
    config.voz !== 'off' &&
      (config.voz !== 'local' || voice.downloaded === true) &&
      (config.voz !== 'openai' || !!config.openai.trim()) &&
      (config.voz !== 'elevenlabs' || !!config.elevenlabs.trim()),
  );
  const keys = $derived({ openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() });

  // 6.9.0: the ElevenLabs key lives here, next to the voice it is for (kept only on this device).
  let showElevenKey = $state(false);
</script>

<section class="bloco" id="voz">
  <h2>Voz dos personagens</h2>
  <p class="ajuda">Os personagens leem em voz alta o que falam. As *ações*, os (pensamentos) e as mensagens de celular ficam de fora. Cada personagem tem a voz dele, conforme o gênero da ficha.</p>

  <div class="motores" role="radiogroup" aria-label="Quem faz a voz">
    {#each ENGINES as e (e.id)}
      <button class="motor" class:ativa={config.voz === e.id} type="button" role="radio" aria-checked={config.voz === e.id} onclick={() => choose(e.id)}>
        <strong>{e.name}</strong>
        <span>{e.note}</span>
      </button>
    {/each}
  </div>

  {#if config.voz === 'local'}
    {#if voice.downloading}
      <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={percent} aria-label="Baixando a voz">
        <span style:width={`${percent}%`}></span>
      </div>
      <p class="estado">Baixando a voz: {percent}% de uns {sizeMb} MB. Pode continuar usando o app; não feche a janela.</p>
    {:else if voice.downloaded === false}
      <p class="ajuda">A voz do aparelho ainda não está aqui. São uns {sizeMb} MB, baixados uma vez.</p>
      <button class="botao" type="button" onclick={downloadLocalVoice}><Icone nome="baixar" tamanho={16} /> Baixar a voz</button>
    {:else if voice.downloaded}
      <p class="ajuda">Voz baixada{voice.device ? `, rodando ${voice.device === 'webgpu' ? 'na placa de vídeo' : 'no processador'}` : ''}. A primeira fala depois de abrir o app demora uns segundos a mais, enquanto ela carrega.</p>
    {/if}
  {:else if config.voz === 'openai' && !config.openai.trim()}
    <p class="ajuda">Falta a chave da OpenAI, no campo "OpenAI" de "Sua chave de API", aqui em cima.</p>
  {:else if config.voz === 'elevenlabs'}
    <label class="chave" for="chave-elevenlabs">
      <strong>Chave da ElevenLabs</strong>
      <small>Crie em elevenlabs.io, em "Developers" e depois "API Keys", com permissão de leitura em Text to Speech e Voices. Ela fica só neste aparelho e só vai para a ElevenLabs.</small>
    </label>
    <div class="linha-chave">
      <input
        id="chave-elevenlabs"
        class="ui-campo"
        type={showElevenKey ? 'text' : 'password'}
        bind:value={config.elevenlabs}
        onchange={salvarConfig}
        placeholder="sk_..."
        autocomplete="off"
        spellcheck="false"
      />
      <button class="botao" type="button" onclick={() => (showElevenKey = !showElevenKey)} aria-pressed={showElevenKey}>{showElevenKey ? 'Esconder' : 'Mostrar'}</button>
    </div>
    <p class="ajuda">Cada personagem usa uma voz da sua conta, conforme o gênero da ficha (as em português primeiro, se você tiver alguma salva).</p>
    <label class="interruptor">
      <input type="checkbox" bind:checked={config.vozEfeitos} onchange={salvarConfig} />
      <span>
        <strong>Efeitos sonoros nas ações</strong>
        <small>Quando o personagem faz algo com som (abrir uma mochila, fechar uma porta), a ElevenLabs toca o som no meio da fala. Cada som novo gasta créditos de lá; um som que já tocou fica guardado e não gasta de novo.</small>
      </span>
    </label>
  {/if}

  {#if config.voz !== 'off'}
    <label class="interruptor">
      <input type="checkbox" bind:checked={config.vozAuto} onchange={salvarConfig} />
      <span>
        <strong>Ler as respostas sozinho</strong>
        <small>Cada resposta nova já sai falada. Desligado, é só tocar numa fala e escolher "Ouvir".</small>
      </span>
    </label>

    <div class="acoes">
      {#each SAMPLES as s (s.key)}
        {#if voice.speaking === s.key || voice.preparing === s.key}
          <button class="botao" type="button" onclick={stopVoice}><Icone nome="parar" tamanho={16} /> {voice.preparing === s.key ? 'Preparando...' : 'Parar'}</button>
        {:else}
          <button class="botao" type="button" disabled={!canHear} onclick={() => speak(s.key, s.text, s.who, config.voz, keys, { soundEffects: config.vozEfeitos })}><Icone nome="falar" tamanho={16} /> {s.label}</button>
        {/if}
      {/each}
    </div>
  {/if}

  {#if config.voz === 'local' && voice.downloaded}
    <button class="botao perigo" type="button" onclick={deleteLocalVoice}><Icone nome="lixeira" tamanho={16} /> Apagar a voz do aparelho</button>
  {/if}

  {#if voice.error}<p class="resultado ruim" role="alert">{voice.error}</p>{/if}

  <h3 class="subtitulo">Ouvir você nas ligações</h3>
  <p class="ajuda">Nas ligações você pode falar em vez de escrever. Escolha quem transforma a sua voz em texto. Agora: <strong>{LISTEN_CHOICES.find((c) => c.id === listenNow)?.name}</strong>.</p>
  <div class="motores" role="radiogroup" aria-label="Quem ouve você">
    {#each LISTEN_CHOICES.filter((c) => c.show) as c (c.id)}
      <button class="motor" class:ativa={config.ouvir === c.id} type="button" role="radio" aria-checked={config.ouvir === c.id} onclick={() => chooseListen(c.id)}>
        <strong>{c.name}</strong>
        <span>{c.note}</span>
      </button>
    {/each}
  </div>
  {#if listenNow === 'local'}
    {#if listening.loading}
      <div class="progresso" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow={listenPercent} aria-label="Baixando o reconhecimento de voz">
        <span style:width={`${listenPercent}%`}></span>
      </div>
      <p class="estado">Baixando e carregando: {listenPercent}% de uns 565 MB. Pode continuar usando o app.</p>
    {:else if listenerDownloaded === false}
      <p class="ajuda">O reconhecimento de voz do aparelho ainda não está aqui. Ele também baixa sozinho na primeira ligação.</p>
      <button class="botao" type="button" onclick={downloadListener}><Icone nome="baixar" tamanho={16} /> Baixar agora</button>
    {:else if listenerDownloaded}
      <p class="ajuda">Reconhecimento de voz baixado{listening.device ? `, rodando ${listening.device === 'webgpu' ? 'na placa de vídeo' : 'no processador'}` : ''}.</p>
      <button class="botao perigo" type="button" onclick={removeListener}><Icone nome="lixeira" tamanho={16} /> Apagar o reconhecimento de voz</button>
    {/if}
    {#if listening.error}<p class="resultado ruim" role="alert">{listening.error}</p>{/if}
  {/if}
  <p class="licenca">A voz do aparelho é o Supertonic 3 (código MIT, modelo <a href="https://huggingface.co/supertone-oss-archive/supertonic-3" target="_blank" rel="noopener noreferrer">OpenRAIL-M</a>), que roda inteiro aqui.</p>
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

  .motores {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--e-2);
    margin-bottom: var(--e-3);
  }

  .motor {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 88px;
    padding: var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-mini);
    text-align: left;
  }

  .motor strong {
    color: var(--texto-1);
    font-size: var(--t-corpo);
    font-weight: 600;
  }

  .motor.ativa {
    border-color: var(--acento);
  }

  .subtitulo {
    margin: var(--e-6) 0 var(--e-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-corpo);
  }

  .chave {
    display: grid;
    gap: 2px;
    margin: var(--e-2) 0 var(--e-2);
  }

  .chave strong {
    color: var(--texto-1);
    font-weight: 600;
  }

  .chave small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .linha-chave {
    display: flex;
    gap: var(--e-2);
    align-items: center;
  }

  .linha-chave input {
    flex: 1;
    min-width: 0;
  }

  .interruptor {
    display: flex;
    gap: var(--e-3);
    align-items: flex-start;
    margin: var(--e-3) 0;
  }

  /* The switch itself comes from app.css (.interruptor input[type='checkbox']); 7.1.0 took out the
     20px override that squeezed the track and let the knob slide over the text. */

  .interruptor span {
    display: grid;
    gap: 2px;
  }

  .interruptor small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-bottom: var(--e-3);
  }

  .botao {
    display: inline-flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
  }

  .botao.perigo {
    color: var(--erro);
  }

  .botao:disabled {
    opacity: 0.55;
  }

  .progresso {
    height: 8px;
    margin: var(--e-2) 0;
    overflow: hidden;
    border-radius: var(--raio-pilula);
    background: var(--elevado);
  }

  .progresso span {
    display: block;
    height: 100%;
    background: var(--acento);
    transition: width var(--mov-rapido) var(--curva);
  }

  .estado {
    margin: 0 0 var(--e-3);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    font-variant-numeric: tabular-nums;
  }

  .resultado.ruim {
    margin: var(--e-2) 0;
    color: var(--erro);
    font-size: var(--t-pequeno);
  }

  .licenca {
    margin: var(--e-3) 0 0;
    color: var(--texto-3);
    font-size: var(--t-mini);
  }

  .licenca a {
    color: var(--texto-2);
  }

  @media (prefers-reduced-motion: reduce) {
    .progresso span {
      transition: none;
    }
  }
</style>
