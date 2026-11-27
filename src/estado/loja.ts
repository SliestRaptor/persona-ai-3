// Duas versões saem do mesmo código:
// - a do GitHub (padrão): tem importar, exportar e backup;
// - a das lojas de aplicativo: sem esses recursos (a decisão de conteúdo é da loja).
//
// Para gerar a das lojas: `VITE_LOJA=1 npm run build`.

export const SO_GITHUB: boolean = import.meta.env.VITE_LOJA !== '1';
