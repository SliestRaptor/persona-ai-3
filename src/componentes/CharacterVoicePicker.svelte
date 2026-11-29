<script lang="ts">
  // The voice of one character (7.0.0), in the editor's "Opções": which voice it uses in the engine
  // chosen in the settings, how it sounds for the OpenAI voice, and a line to hear it. Nothing picked =
  // the automatic voice, by the gender of the sheet.
  import { onMount } from 'svelte';
  import Icone from './Icone.svelte';
  import { config } from '../estado/config.svelte';
  import { ALL_LOCAL, FEMALE_OPENAI, MALE_OPENAI, OTHER_OPENAI } from '../ai/voice/catalog';
  import type { ElevenVoice } from '../ai/voice/elevenlabs';
  import { elevenVoiceList, speak, stopVoice, systemVoices, voice as voiceState } from '../ai/voice/voice.svelte';
  import type { CharacterVoice } from '../dados/tipos';

  interface Props {
    voice: CharacterVoice | undefined;
    character: { id?: number; nome: string; genero: string; papel?: string; personalidade?: string };
  }

  let { voice = $bindable(), character }: Props = $props();

  const ENGINE_NAME: Record<string, string> = { local: 'no aparelho', openai: 'da OpenAI', elevenlabs: 'da ElevenLabs', sistema: 'do sistema' };
  const LOCAL_LABEL = (id: string) => `${id.startsWith('F') ? 'Feminina' : 'Masculina'} ${id.slice(1)}`;
  const OPENAI_GROUPS = [
    { label: 'Femininas', ids: FEMALE_OPENAI },
    { label: 'Masculinas', ids: MALE_OPENAI },
    { label: 'Outras', ids: OTHER_OPENAI },
  ];

  /** Sets one field of the voice; an empty one is removed, and an empty voice goes away. */
  function set(field: keyof CharacterVoice, value: string) {
    const next: CharacterVoice = { ...(voice ?? {}) };
    if (value.trim()) next[field] = value;
    else delete next[field];
    if (field === 'elevenlabs') {
      const found = elevenVoices.find((v) => v.voice_id === value);
      if (found) next.elevenlabsName = found.name;
      else delete next.elevenlabsName;
    }
    voice = Object.keys(next).length ? next : undefined;
  }

  // ---- ElevenLabs: the voices of the person's account
  let elevenVoices = $state<ElevenVoice[]>([]);
  let elevenLoading = $state(false);
  let elevenError = $state('');

  async function loadEleven() {
    const key = config.elevenlabs.trim();
    if (!key) return;
    elevenLoading = true;
    elevenError = '';
    try {
      elevenVoices = await elevenVoiceList(key);
    } catch (e) {
      elevenError = `Não deu para ler as vozes da sua conta: ${e instanceof Error ? e.message : e}`;
    } finally {
      elevenLoading = false;
    }
  }

  const describe = (v: ElevenVoice) => {
    const g = v.labels?.gender === 'female' ? 'feminina' : v.labels?.gender === 'male' ? 'masculina' : '';
    const extra = [g, v.labels?.accent, v.labels?.language].filter(Boolean).join(', ');
    return extra ? `${v.name} (${extra})` : v.name;
  };
  const savedElevenMissing = $derived(!!voice?.elevenlabs && !elevenVoices.some((v) => v.voice_id === voice?.elevenlabs));

  // ---- the device's own voices
  let deviceVoices = $state<{ name: string; lang: string }[]>([]);
  function loadDevice() {
    deviceVoices = systemVoices().map((v) => ({ name: v.name, lang: v.lang }));
  }

  onMount(() => {
    if (config.voz === 'elevenlabs') void loadEleven();
    loadDevice();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.addEventListener('voiceschanged', loadDevice);
    return () => {
      stopVoice();
      if (typeof speechSynthesis !== 'undefined') speechSynthesis.removeEventListener('voiceschanged', loadDevice);
    };
  });

  // ---- hearing it
  const SAMPLE_KEY = 'editor-voz';
  // The tags only reach ElevenLabs; the other voices read the line without them.
  // 7.1.0: an action in the middle, so the pause (and, with ElevenLabs, the sound) can be heard too.
  const SAMPLE = '[softly] Oi... você demorou. *puxo a cadeira pra você [sfx: wooden chair sliding on floor]* [laughs] Achei que não vinha mais. Senta aí, vai.';
  const keys = $derived({ openai: config.openai.trim(), elevenlabs: config.elevenlabs.trim() });
  const canHear = $derived(
    config.voz !== 'off' && (config.voz !== 'openai' || !!keys.openai) && (config.voz !== 'elevenlabs' || !!keys.elevenlabs),
  );

  function hear() {
    void speak(SAMPLE_KEY, SAMPLE, { ...character, nome: character.nome || 'Personagem', voice }, config.voz, keys, { soundEffects: config.vozEfeitos });
  }
</script>

<div class="voz-do-personagem">
  <p class="ui-rotulo">Voz</p>
  {#if config.voz === 'off'}
    <p class="ui-ajuda">A voz dos personagens está desligada. Ligue em Configurações, "Voz dos personagens", para escolher a voz deste personagem.</p>
  {:else}
    <p class="ui-ajuda">
      A voz que este personagem usa {ENGINE_NAME[config.voz]} (o motor escolhido nas Configurações). Sem escolher, ela vem do gênero da ficha.
    </p>

    {#if config.voz === 'local'}
      <select class="ui-campo" aria-label="Voz no aparelho" value={voice?.local ?? ''} onchange={(e) => set('local', e.currentTarget.value)}>
        <option value="">Automática (pelo gênero)</option>
        {#each ALL_LOCAL as id (id)}<option value={id}>{LOCAL_LABEL(id)}</option>{/each}
      </select>
    {:else if config.voz === 'openai'}
      <select class="ui-campo" aria-label="Voz da OpenAI" value={voice?.openai ?? ''} onchange={(e) => set('openai', e.currentTarget.value)}>
        <option value="">Automática (pelo gênero)</option>
        {#each OPENAI_GROUPS as g (g.label)}
          <optgroup label={g.label}>
            {#each g.ids as id (id)}<option value={id}>{id[0]!.toUpperCase() + id.slice(1)}</option>{/each}
          </optgroup>
        {/each}
      </select>
      <label class="ui-rotulo" for="voz-jeito">Como a voz soa (opcional)</label>
      <input
        id="voz-jeito"
        class="ui-campo"
        type="text"
        maxlength="200"
        autocomplete="off"
        placeholder="voz rouca e baixa, fala devagar, sotaque carioca"
        value={voice?.style ?? ''}
        onchange={(e) => set('style', e.currentTarget.value)}
      />
      <p class="ui-ajuda">Só a voz da OpenAI segue essa descrição.</p>
    {:else if config.voz === 'elevenlabs'}
      {#if !keys.elevenlabs}
        <p class="ui-ajuda">Falta a chave da ElevenLabs, em Configurações, "Voz dos personagens".</p>
      {:else}
        <div class="linha">
          <select
            class="ui-campo"
            aria-label="Voz da ElevenLabs"
            value={voice?.elevenlabs ?? ''}
            disabled={elevenLoading}
            onchange={(e) => set('elevenlabs', e.currentTarget.value)}
          >
            <option value="">{elevenLoading ? 'Lendo as vozes da sua conta...' : 'Automática (pelo gênero)'}</option>
            {#if savedElevenMissing}<option value={voice?.elevenlabs}>{voice?.elevenlabsName ?? 'Voz escolhida antes'}</option>{/if}
            {#each elevenVoices as v (v.voice_id)}<option value={v.voice_id}>{describe(v)}</option>{/each}
          </select>
          <button class="ui-botao" type="button" onclick={loadEleven} disabled={elevenLoading} aria-label="Ler de novo as vozes da conta"><Icone nome="tentar" tamanho={18} /></button>
        </div>
        <p class="ui-ajuda">As vozes da sua conta. Para ter mais, salve vozes da biblioteca deles em "My Voices" e toque no botão ao lado.</p>
        {#if elevenError}<p class="ui-erro" role="alert">{elevenError}</p>{/if}
      {/if}
    {:else if config.voz === 'sistema'}
      <select class="ui-campo" aria-label="Voz do sistema" value={voice?.sistema ?? ''} onchange={(e) => set('sistema', e.currentTarget.value)}>
        <option value="">Automática (pelo gênero)</option>
        {#each deviceVoices as v (v.name)}<option value={v.name}>{v.name}</option>{/each}
      </select>
      {#if deviceVoices.length === 0}<p class="ui-ajuda">Este aparelho não mostrou nenhuma voz em português.</p>{/if}
    {/if}

    {#if voiceState.speaking === SAMPLE_KEY || voiceState.preparing === SAMPLE_KEY}
      <button class="ui-botao" type="button" onclick={stopVoice}><Icone nome="parar" tamanho={18} />{voiceState.preparing === SAMPLE_KEY ? 'Preparando...' : 'Parar'}</button>
    {:else}
      <button class="ui-botao" type="button" disabled={!canHear} onclick={hear}><Icone nome="falar" tamanho={18} />Ouvir esta voz</button>
    {/if}
    {#if voiceState.error}<p class="ui-erro" role="alert">{voiceState.error}</p>{/if}
  {/if}
</div>

<style>
  .voz-do-personagem {
    display: grid;
    gap: var(--e-2);
    margin: var(--e-4) 0;
  }

  .linha {
    display: flex;
    gap: var(--e-2);
    align-items: center;
  }

  .linha select {
    flex: 1;
    min-width: 0;
  }

  .voz-do-personagem > .ui-botao {
    justify-self: start;
  }
</style>
