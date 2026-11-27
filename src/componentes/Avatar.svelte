<script lang="ts">
  let { nome, tamanho = 44, online = false, imagem = null }: { nome: string; tamanho?: number; online?: boolean; imagem?: string | null } = $props();
</script>

<div class="avatar" style="--t: {tamanho}px" aria-hidden="true">
  {#if imagem}
    <img src={imagem} alt="" />
  {:else}
    <span>{nome.trim().charAt(0).toUpperCase()}</span>
  {/if}
  {#if online}<i class="status"></i>{/if}
</div>

<style>
  .avatar {
    position: relative;
    flex: none;
    width: var(--t);
    height: var(--t);
    border-radius: 50%;
    /* The ring comes from app.css, where the ring bought in the shop changes it. */
    border: var(--anel-largura) var(--anel-estilo) var(--anel-cor);
    box-shadow: var(--anel-sombra);
    animation: var(--anel-animacao);
    background: var(--elevado);
    display: grid;
    place-items: center;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: calc(var(--t) * 0.5);
  }

  img {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }

  .status {
    position: absolute;
    right: -2px;
    bottom: -2px;
    width: calc(var(--t) * 0.27);
    height: calc(var(--t) * 0.27);
    border-radius: 50%;
    background: var(--sucesso);
    border: 2px solid var(--fundo);
  }
</style>
