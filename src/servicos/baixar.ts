// Baixar um texto como arquivo (exportar personagem, backup). Só navegador.

export function baixarTexto(nome: string, conteudo: string, tipo = 'application/json'): void {
  const blob = new Blob([conteudo], { type: `${tipo};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Dá tempo do navegador começar o download antes de soltar o endereço.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function lerArquivoLocal(arquivo: File): Promise<Uint8Array> {
  return new Uint8Array(await arquivo.arrayBuffer());
}
