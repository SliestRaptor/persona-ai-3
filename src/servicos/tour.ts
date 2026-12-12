// The guided tour (6.4.0), like Clave's: the screen dims, one element is highlighted and a balloon
// points at it, with Back, Next and Skip. Each tour runs once (kept on the device) and can be seen
// again from the settings. Targets are CSS selectors; a step whose target is not on screen (the side
// menu on a phone, a warning that is not showing) is skipped without error.

export type TourId = 'inicio' | 'chat' | 'editor';

export interface TourStep {
  /** CSS selector of the element to highlight; none = a balloon in the middle of the screen. */
  target?: string;
  title: string;
  text: string;
}

export const TOURS: Record<TourId, TourStep[]> = {
  inicio: [
    {
      title: 'Boas-vindas ao P.AI 3',
      text: 'Um passeio rápido pelo que tem em cada lugar. Leva um minuto; dá para pular agora e rever depois nas Configurações.',
    },
    {
      target: '[data-tour="aviso-ia"]',
      title: 'Primeiro, escolha a IA',
      text: 'Para conversar, o app precisa de uma IA: cole a sua chave da Anthropic ou baixe uma IA grátis que roda no aparelho. Tudo isso fica nas Configurações.',
    },
    {
      target: '[data-tour="destaque"]',
      title: 'Uma história para começar',
      text: 'Toque num personagem para abrir a conversa. Quem conduz é a IA: você só responde.',
    },
    {
      target: '[data-tour="explorar"]',
      title: 'Explorar por gênero',
      text: 'Romance, fantasia, terror, comédia e mais. Cada gênero muda o clima de toda a história.',
    },
    {
      target: '[data-tour="criar"]',
      title: 'Criar personagem ou grupo',
      text: 'O + cria um personagem ou um grupo. Personagem: do zero, com a IA ajudando em cada campo, inteiro pela IA a partir de uma descrição sua, ou um que já existe, de anime, jogo, livro ou filme.',
    },
    {
      target: '[data-tour="diamantes"]',
      title: 'Diamantes e loja',
      text: 'Você ganha diamantes com missões do dia, conquistas e o bônus diário, e troca por cores e visuais na loja.',
    },
    {
      target: '[data-tour="nav-voce"]',
      title: 'Você',
      text: 'Seu nome, como quer ser tratado e seus perfis. É assim que os personagens conhecem você.',
    },
    {
      target: '[data-tour="config"]',
      title: 'Configurações',
      text: 'A chave de API, a IA no aparelho, o tema, o backup e o botão de apagar tudo. Daqui também dá para rever este guia.',
    },
  ],
  chat: [
    {
      target: '[data-tour="chat-texto"]',
      title: 'Escreva aqui',
      text: 'Sua fala vai sem marca nenhuma. *Entre asteriscos* é o que você faz, (entre parênteses) é o que você pensa e o personagem não escuta, e {entre chaves} é um recado para a IA, fora da história.',
    },
    {
      target: '[data-tour="direcao"]',
      title: 'Direção',
      text: 'Sem saber o que dizer? Escolha um rumo, como uma virada ou um momento mais calmo, e a história anda sem você escrever nada.',
    },
    {
      target: '[data-tour="sugestoes"]',
      title: 'Sugestões',
      text: 'Três ideias do que responder, embaixo de cada fala. Toque numa para usar.',
    },
    {
      target: '[data-tour="mensagem"]',
      title: 'Cada fala tem opções',
      text: 'Toque numa fala para gerar de novo, ver as outras versões, copiar, editar ou voltar a história até ali.',
    },
    {
      target: '[data-tour="ligar"]',
      title: 'Ligar',
      text: 'Liga para o personagem: ele atende e fala em voz alta, e você responde falando ou pelo teclado.',
    },
    {
      target: '[data-tour="buscar"]',
      title: 'Procurar',
      text: 'Acha qualquer coisa que já foi dita nesta conversa. No celular, fica dentro de "Mais opções".',
    },
    {
      target: '[data-tour="mais"]',
      title: 'Mais opções',
      text: 'O que o personagem sabe de você, as linhas da história, editar o personagem e recomeçar do zero.',
    },
  ],
  editor: [
    {
      target: '[data-tour="etapas"]',
      title: 'Etapas',
      text: 'O personagem se cria em seis etapas. Dá para pular entre elas a qualquer hora, e o rascunho fica guardado no aparelho.',
    },
    {
      target: '[data-tour="descricao"]',
      title: 'Criar pela descrição',
      text: 'Toque aqui, conte como o personagem é, do seu jeito, e a IA cria ele inteiro de uma vez. Depois é só conferir as etapas.',
    },
    {
      target: '[data-tour="canon"]',
      title: 'Personagem que já existe',
      text: 'Toque aqui, diga quem é (de anime, jogo, livro ou filme) e a IA monta a ficha inteira de uma vez, respeitando a idade da obra.',
    },
    {
      target: '[data-tour="gerar"]',
      title: 'A IA ajuda em cada campo',
      text: 'Gerar escreve o campo do zero e Aprimorar melhora o que você escreveu. Com texto, aparecem também Acrescentar e Alterar.',
    },
    {
      target: '[data-tour="continuar"]',
      title: 'Seguir em frente',
      text: 'Na última etapa você revisa tudo, e a IA escreve o resumo do personagem e os exemplos de fala antes de criar.',
    },
  ],
};

/** The tour each screen starts the first time it opens. The start tour always comes first. */
export const TOUR_OF_SCREEN: Partial<Record<string, TourId>> = { lista: 'inicio', chat: 'chat', novo: 'editor' };

const KEY = 'pai3_tours_vistos';

export function toursSeen(): TourId[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is TourId => typeof x === 'string' && x in TOURS) : [];
  } catch {
    return [];
  }
}

export function markTourSeen(id: TourId): void {
  const seen = new Set(toursSeen());
  seen.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen]));
  } catch {
    // Not kept: the tour shows again next time, nothing worse.
  }
}

export function resetTours(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing to reset
  }
}

/** The tour to start on this screen now, or null (already seen, or the start tour not seen yet). */
export function tourFor(screen: string, seen: TourId[] = toursSeen()): TourId | null {
  const id = TOUR_OF_SCREEN[screen];
  if (!id || seen.includes(id)) return null;
  if (id !== 'inicio' && !seen.includes('inicio')) return null;
  return id;
}

/** Where the balloon goes: to the right of the target; without room, below; without room, above. */
export function placeBalloon(
  r: { left: number; top: number; right: number; bottom: number; width: number; height: number },
  balloon: { width: number; height: number },
  view: { width: number; height: number },
): { side: 'direita' | 'baixo' | 'cima'; x: number; y: number; arrow: number } {
  const gap = 18;
  const edge = 12;
  let side: 'direita' | 'baixo' | 'cima';
  let x: number;
  let y: number;
  if (r.right + gap + balloon.width <= view.width - edge) {
    side = 'direita';
    x = r.right + gap;
    y = r.top + r.height / 2 - balloon.height / 2;
  } else if (r.bottom + gap + balloon.height <= view.height - edge) {
    side = 'baixo';
    x = r.left + r.width / 2 - balloon.width / 2;
    y = r.bottom + gap;
  } else {
    side = 'cima';
    x = r.left + r.width / 2 - balloon.width / 2;
    y = r.top - gap - balloon.height;
  }
  x = Math.min(Math.max(edge, x), view.width - balloon.width - edge);
  y = Math.min(Math.max(edge, y), view.height - balloon.height - edge);
  // the arrow points at the middle of the target, kept inside the balloon
  const arrow =
    side === 'direita'
      ? Math.min(balloon.height - 22, Math.max(10, r.top + r.height / 2 - y - 8))
      : Math.min(balloon.width - 22, Math.max(10, r.left + r.width / 2 - x - 8));
  return { side, x, y, arrow };
}
