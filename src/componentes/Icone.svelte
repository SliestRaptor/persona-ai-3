<script lang="ts">
  type Nome = 'voltar' | 'ajustes' | 'caderno' | 'enviar' | 'parar' | 'sol' | 'lua' | 'x' | 'mais' | 'olho' | 'olho-fechado' | 'lixeira' | 'tentar' | 'magia' | 'camera' | 'baixar' | 'subir' | 'check' | 'lapis' | 'direita' | 'home' | 'person' | 'restart' | 'dado' | 'lupa' | 'ramo' | 'pontos' | 'diamante' | 'conta' | 'trofeu' | 'coroa' | 'sacola' | 'sair' | 'falar' | 'telefone' | 'desligar' | 'microfone' | 'microfone-mudo' | 'teclado' | 'livro' | 'grupo' | 'assistir' | 'cochicho' | 'cena' | 'estrela' | 'copiar';
  let { nome, tamanho = 20 }: { nome: Nome; tamanho?: number } = $props();
</script>

<svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  {#if nome === 'voltar'}
    <path d="M15 5l-7 7 7 7" />
  {:else if nome === 'lupa'}
    <circle cx="11" cy="11" r="6" />
    <path d="m20 20-4.6-4.6" />
  {:else if nome === 'pontos'}
    <circle cx="5" cy="12" r="1.4" fill="currentColor" />
    <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    <circle cx="19" cy="12" r="1.4" fill="currentColor" />
  {:else if nome === 'ramo'}
    <circle cx="6" cy="5" r="2" />
    <circle cx="6" cy="19" r="2" />
    <circle cx="18" cy="8" r="2" />
    <path d="M6 7v10M18 10c0 4-6 3-11.2 7.4" />
  {:else if nome === 'ajustes'}
    <path d="M4 7h9M19 7h1M4 17h1M11 17h9" />
    <circle cx="16" cy="7" r="2.4" />
    <circle cx="8" cy="17" r="2.4" />
  {:else if nome === 'caderno'}
    <path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z" />
    <path d="M5 17a3 3 0 0 1 3-3h11" />
  {:else if nome === 'enviar'}
    <path d="M12 19V5M5 12l7-7 7 7" />
  {:else if nome === 'parar'}
    <rect x="7" y="7" width="10" height="10" rx="2" />
  {:else if nome === 'telefone'}
    <path d="M6.5 3.5h3l1.5 4-2 1.3a10.5 10.5 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z" />
  {:else if nome === 'desligar'}
    <path d="M3.5 14.5c4.5-4.6 12.5-4.6 17 0l-2.3 2.4-3.2-1.6v-2.4a11 11 0 0 0-6 0v2.4l-3.2 1.6z" />
  {:else if nome === 'microfone'}
    <rect x="9" y="3.5" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  {:else if nome === 'microfone-mudo'}
    <path d="M15 10.5V6.5a3 3 0 0 0-5.8-1.1M9 9v2.5a3 3 0 0 0 4.6 2.5" />
    <path d="M5.5 11a6.5 6.5 0 0 0 10.8 4.9M18.5 11a6.4 6.4 0 0 1-.6 2.7M12 17.5V21M4 4l16 16" />
  {:else if nome === 'teclado'}
    <rect x="3" y="6" width="18" height="12" rx="2" />
    <path d="M7 10h.01M11 10h.01M15 10h.01M17 14H7" />
  {:else if nome === 'livro'}
    <path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z" />
    <path d="M12 6.5v13" />
  {:else if nome === 'falar'}
    <path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z" />
    <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  {:else if nome === 'sol'}
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
  {:else if nome === 'lua'}
    <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
  {:else if nome === 'x'}
    <path d="M6 6l12 12M18 6 6 18" />
  {:else if nome === 'mais'}
    <path d="M12 5v14M5 12h14" />
  {:else if nome === 'grupo'}
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
    <circle cx="17" cy="9" r="2.4" />
    <path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5" />
  {:else if nome === 'cena'}
    <rect x="3" y="9" width="18" height="11" rx="2" />
    <path d="M3 9l1.6-4.6 16 4.6M8.4 5.5 7 9.6M13.6 7 12.2 9" />
  {:else if nome === 'estrela'}
    <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />
  {:else if nome === 'copiar'}
    <rect x="8" y="8" width="12" height="12" rx="2" />
    <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
  {:else if nome === 'assistir'}
    <rect x="3" y="5" width="18" height="13" rx="2.5" />
    <path d="M10.5 9.2v5.6l4.6-2.8z" />
  {:else if nome === 'cochicho'}
    <path d="M5 6h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-6l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" stroke-dasharray="2.4 2.2" />
  {:else if nome === 'olho'}
    <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  {:else if nome === 'olho-fechado'}
    <path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6A16 16 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4-.9" />
  {:else if nome === 'lixeira'}
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  {:else if nome === 'tentar'}
    <path d="M20 12a8 8 0 1 1-2.5-5.8M20 4v5h-5" />
  {:else if nome === 'dado'}
    <rect x="4" y="4" width="16" height="16" rx="3.5" />
    <path d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01" stroke-width="2.8" />
  {:else if nome === 'magia'}
    <path d="M10 4l1.6 4.4L16 10l-4.4 1.6L10 16l-1.6-4.4L4 10l4.4-1.6L10 4z" />
    <path d="M18 14l.8 2.2L21 17l-2.2.8L18 20l-.8-2.2L15 17l2.2-.8L18 14z" />
  {:else if nome === 'camera'}
    <path d="M4 8h3l1.5-2h7L17 8h3v11H4V8z" />
    <circle cx="12" cy="13" r="3.4" />
  {:else if nome === 'baixar'}
    <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
  {:else if nome === 'subir'}
    <path d="M12 16V5M7 9l5-5 5 5M5 20h14" />
  {:else if nome === 'check'}
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  {:else if nome === 'lapis'}
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z M14 7l3 3" />
  {:else if nome === 'direita'}
    <path d="M9 5l7 7-7 7" />
  {:else if nome === 'home'}
    <path d="M4 11l8-7 8 7M6 9.5V20h12V9.5" />
    <path d="M10 20v-5h4v5" />
  {:else if nome === 'person'}
    <circle cx="12" cy="8" r="3.6" />
    <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
  {:else if nome === 'restart'}
    <path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5" />
    <path d="M10 9.5v5l4-2.5-4-2.5z" />
  {:else if nome === 'diamante'}
    <path d="M6.5 4h11l3.5 5-9 11L3 9z" />
    <path d="M3 9h18M9.5 4 8 9l4 11 4-11-1.5-5" />
  {:else if nome === 'conta'}
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="10" r="3" />
    <path d="M6.5 18.2a6.5 6.5 0 0 1 11 0" />
  {:else if nome === 'trofeu'}
    <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
    <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />
  {:else if nome === 'coroa'}
    <path d="M4 8l4 4 4-7 4 7 4-4-2 10H6z" />
    <path d="M6 21h12" />
  {:else if nome === 'sacola'}
    <path d="M5 8h14l-1 12H6z" />
    <path d="M9 10V7a3 3 0 0 1 6 0v3" />
  {:else if nome === 'sair'}
    <path d="M10 5H5v14h5M14 8l4 4-4 4M18 12H9" />
  {/if}
</svg>
