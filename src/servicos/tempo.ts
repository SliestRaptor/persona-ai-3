// Textos de tempo para a tela ("Boa noite", "há 3 h").

export function saudacao(agora: Date): string {
  const h = agora.getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias" e, depois de uma semana, a data. */
export function quandoFoi(ms: number, agora: number): string {
  const d = agora - ms;
  if (d < MIN) return 'agora';
  if (d < HORA) return `há ${Math.floor(d / MIN)} min`;
  if (d < DIA) return `há ${Math.floor(d / HORA)} h`;
  if (d < 2 * DIA) return 'ontem';
  if (d < 7 * DIA) return `há ${Math.floor(d / DIA)} dias`;
  return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
