// Ponte entre a Lista (que lê o arquivo) e o Editor (que mostra o personagem
// importado para a pessoa revisar antes de criar). Fica na memória: não vai
// para o banco e some quando o Editor pega.

import type { Importado } from '../servicos/arquivo';

let pendente: Importado | null = null;

export function guardarImportado(i: Importado): void {
  pendente = i;
}

export function pegarImportado(): Importado | null {
  const i = pendente;
  pendente = null;
  return i;
}
