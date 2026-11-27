// Tema claro/escuro. O atributo `data-tema` já é posto pelo script do index.html
// antes de pintar; aqui só o estado reativo e a troca.

export type Tema = 'claro' | 'escuro';

export const tema: { atual: Tema } = $state({
  atual: typeof document !== 'undefined' && document.documentElement.getAttribute('data-tema') === 'claro' ? 'claro' : 'escuro',
});

export function alternarTema(): void {
  tema.atual = tema.atual === 'escuro' ? 'claro' : 'escuro';
  document.documentElement.setAttribute('data-tema', tema.atual);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema.atual === 'escuro' ? '#120D11' : '#FBF4EA');
  try {
    localStorage.setItem('pai3_tema', tema.atual);
  } catch {
    // Armazenamento bloqueado: o tema só não fica salvo.
  }
}
