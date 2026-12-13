<script lang="ts">
  // 9.0.0: the likes of the +18 mode, on the character sheet and on the persona. Shown only with the mode
  // on; it goes only into the franco's prompt in the mode and never leaves the device in a shared file.
  import { completeGostos, LEADS, type Gostos, type Lead } from '../dados/tipos';

  let {
    value = $bindable(),
    idPrefix,
    whose,
    onchange,
  }: {
    value: Gostos | undefined;
    idPrefix: string;
    /** "dela" on the sheet, "seus" on the persona: only the help text changes. */
    whose: 'personagem' | 'voce';
    onchange?: () => void;
  } = $props();

  const LEAD_NAMES: Record<Lead, string> = { '': 'Tanto faz', dominante: 'Dominante', submisso: 'Submisso', reveza: 'Reveza' };
  const g = $derived(completeGostos(value));

  function setText(text: string) {
    value = { ...g, text: text.slice(0, 800) };
    onchange?.();
  }
  function setLead(lead: Lead) {
    value = { ...g, lead };
    onchange?.();
  }
</script>

<div class="gostos">
  <label class="ui-rotulo" for={`${idPrefix}-gostos`}>Gostos (modo +18)</label>
  <textarea
    id={`${idPrefix}-gostos`}
    class="ui-campo"
    rows="3"
    maxlength="800"
    value={g.text}
    oninput={(e) => (value = { ...g, text: e.currentTarget.value.slice(0, 800) })}
    onchange={(e) => setText(e.currentTarget.value)}
    placeholder={whose === 'voce' ? 'Do que você gosta e o que te atrai, separado por vírgula' : 'Do que este personagem gosta e o que atrai ele, separado por vírgula'}
  ></textarea>
  <p class="ui-rotulo" id={`${idPrefix}-lead`}>Quem conduz</p>
  <div class="leads" role="radiogroup" aria-labelledby={`${idPrefix}-lead`}>
    {#each LEADS as l (l)}
      <button class="lead" class:ativa={g.lead === l} type="button" role="radio" aria-checked={g.lead === l} onclick={() => setLead(l)}>{LEAD_NAMES[l]}</button>
    {/each}
  </div>
  <p class="ui-ajuda">
    {#if whose === 'voce'}
      Só vale no modo +18 e só o franco recebe. Quando os seus gostos e os do personagem não batem, os seus ganham, e ele se adapta sem deixar de ser quem é.
    {:else}
      Só vale no modo +18 e só o franco recebe. Ele usa sem perguntar; se o seu perfil for dominante, quem cede é o personagem.
    {/if}
  </p>
</div>

<style>
  .leads {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--e-2);
  }

  .lead {
    min-height: 44px;
    padding: 0 var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .lead.ativa {
    border-color: var(--acento);
    color: var(--texto-1);
  }

  @media (max-width: 420px) {
    .leads {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
