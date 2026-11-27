<script lang="ts">
  // Pergunta de confirmação (sair sem salvar, apagar). Usa o <dialog> do navegador,
  // que já prende o foco e fecha com Esc.
  let {
    aberto,
    titulo,
    texto,
    confirmar = 'Confirmar',
    cancelar = 'Cancelar',
    perigo = false,
    aoConfirmar,
    aoCancelar,
  }: {
    aberto: boolean;
    titulo: string;
    texto: string;
    confirmar?: string;
    cancelar?: string;
    perigo?: boolean;
    aoConfirmar: () => void;
    aoCancelar: () => void;
  } = $props();

  let el = $state<HTMLDialogElement>();

  $effect(() => {
    if (!el) return;
    if (aberto && !el.open) el.showModal();
    if (!aberto && el.open) el.close();
  });
</script>

<dialog bind:this={el} class="dialogo" oncancel={(e) => { e.preventDefault(); aoCancelar(); }}>
  <h2>{titulo}</h2>
  <p>{texto}</p>
  <div class="botoes">
    <button class="ui-botao" type="button" onclick={aoCancelar}>{cancelar}</button>
    <button class="ui-botao principal" class:perigo type="button" onclick={aoConfirmar}>{confirmar}</button>
  </div>
</dialog>

<style>
  .dialogo {
    width: min(92vw, 420px);
    padding: var(--e-6);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-1);
  }

  .dialogo::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  /* Grows a little from the centre and the backdrop fades in (2.0.0). */
  .dialogo[open] {
    animation: entra-crescendo 220ms var(--curva-saida) backwards;
  }

  .dialogo[open]::backdrop {
    animation: escurece 220ms var(--curva-saida) backwards;
  }

  @keyframes escurece {
    from {
      opacity: 0;
    }
  }

  h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  p {
    margin: 0 0 var(--e-6);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .botoes {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: var(--e-2);
  }

  .ui-botao.principal.perigo {
    background: var(--erro);
    border-color: var(--erro);
    color: var(--sobre-acento);
  }
</style>
