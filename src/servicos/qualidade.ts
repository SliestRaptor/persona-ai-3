// Leitor de defeito na resposta pronta. Não regera, não reescreve e não mostra nada
// ao usuário: só nomeia o defeito para o app lembrar a IA, no turno seguinte, do que
// evitar. Custo zero (é código).
//
// Os padrões vêm do que o modelo REALMENTE escreveu no P.AI 1 (tom de coach, emoção
// rotulada, fecho de novela, voz de assistente). Padrão novo entra com caso de teste
// bom e ruim: marcar resposta boa como defeituosa custa mais que deixar passar uma
// duvidosa.

import { semAcento } from './texto';

export type CategoriaDeDefeito = 'abstrato' | 'coach' | 'usuario' | 'assistente' | 'fecho' | 'repeticao' | 'poetico';

const DICA: Record<CategoriaDeDefeito, string> = {
  abstrato: 'emoção explicada em vez de mostrada (troque por gesto, respiração, olhar ou fala imperfeita)',
  coach: 'tom de terapeuta ou coach (reaja ao fato concreto, sem consolar nem dar lição)',
  usuario: 'sentimento ou decisão inventados para o usuário (descreva só o que se vê)',
  assistente: 'cordialidade de chatbot (responda como a pessoa que você é)',
  fecho: 'fecho de novela (termine no presente: uma ação, uma pergunta concreta ou um silêncio)',
  repeticao: 'abertura ou gesto repetidos (abra de outro jeito)',
  poetico: 'frase poética ou descrição bonita de cenário (diga do jeito simples, como alguém conversando)',
};

const PADROES: { id: string; categoria: CategoriaDeDefeito; re: RegExp }[] = [
  { id: 'misto_emocoes', categoria: 'abstrato', re: /\b(?:um |uma )?(?:misto|mistura|turbilhao|redemoinho) de (?:emocoes|sentimentos|pensamentos|sensacoes)\b/ },
  { id: 'onda_de', categoria: 'abstrato', re: /\b(?:uma )?(?:onda|explosao|enxurrada|torrente) de (?:emocao|emocoes|sentimentos|alivio|tristeza|calor|panico|culpa|saudade)\b/ },
  { id: 'nao_ditos', categoria: 'abstrato', re: /\b(?:sentimentos|palavras|coisas|verdades) (?:nao |jamais )?dit[oa]s?\b|\bo que ficou por dizer\b/ },
  { id: 'tensao_palpavel', categoria: 'abstrato', re: /\btensao (?:palpavel|no ar|se instala)\b|\bo (?:ar|silencio) (?:fica|ficou|estava) (?:pesado|denso|carregado)\b/ },
  { id: 'peso_de', categoria: 'abstrato', re: /\bo peso (?:da ausencia|das palavras|do momento|do silencio|de tudo(?: isso)?)\b/ },
  { id: 'faisca', categoria: 'abstrato', re: /\b(?:uma )?(?:faisca|centelha|lampejo|vislumbre) de (?:esperanca|duvida|reconhecimento|algo)\b/ },
  { id: 'pairando', categoria: 'abstrato', re: /\b(?:respostas?|perguntas?|palavras?) pairando? no ar\b|\bpaira(?:ndo)? (?:no ar|entre nos)\b/ },
  { id: 'experimenta', categoria: 'abstrato', re: /\bexperimenta(?:ndo)? (?:uma|a) (?:sensacao|emocao) de\b/ },
  { id: 'nao_merecia', categoria: 'coach', re: /\bvoce nao merecia (?:isso|passar por isso)\b|\bninguem (?:merece|deveria) (?:passar por )?isso\b|\bvoce merece ser feliz\b/ },
  { id: 'nao_sozinho', categoria: 'coach', re: /\bvoce nao (?:precisa|tem que) (?:enfrentar|passar por) isso sozinh[oa]\b|\bvoce nao esta sozinh[oa](?: nisso)?\b/ },
  { id: 'estou_aqui', categoria: 'coach', re: /\bestou aqui (?:para|pra) (?:voce|te ouvir|o que precisar)\b|\bpode contar comigo\b/ },
  { id: 'como_se_sente', categoria: 'coach', re: /\bcomo voce (?:esta )?se sent(?:e|indo)(?: sobre|com|em relacao a)? ?(?:isso|tudo isso)?\?/ },
  { id: 'licao', categoria: 'coach', re: /\bisso (?:te fez|te tornou|te deixou) mais fort[e]\b|\bvoce e mais fort[e] do que (?:pensa|imagina|acredita)\b/ },
  { id: 'para_ambos', categoria: 'usuario', re: /\b(?:expectativa|duvida|ansiedade|tensao|alivio) para ambos\b|\bambos (?:sentimos|sabiamos|queriamos)\b/ },
  { id: 'mesma_emocao', categoria: 'usuario', re: /\bcompartilha(?:mos|ndo) a mesma (?:duvida|ansiedade|expectativa|dor|sensacao)\b/ },
  { id: 'fico_feliz', categoria: 'assistente', re: /\bfico (?:feliz|contente) (?:em|que|por)\b|\be um prazer\b|\bfico lisonjead[oa]\b/ },
  { id: 'ajuda_chatbot', categoria: 'assistente', re: /\bespero ter ajudado\b|\bse precisar de (?:mais )?(?:alguma coisa|algo mais)\b|\bposso ajudar(?: em mais alguma coisa)?\?/ },
  { id: 'ao_seu_lado', categoria: 'fecho', re: /\bquero estar (?:ao seu lado|com voce)\b|\bnao vou (?:a lugar nenhum|te deixar|sair daqui)\b|\bvamos (?:enfrentar|superar|atravessar) isso juntos\b/ },
  { id: 'reconstruir', categoria: 'fecho', re: /\bvamos reconstruir\b|\bum passo de cada vez\b|\bum dia de cada vez\b/ },
  // 4.4.0: the "poetic" voice he asked to cut (pictures of light, wind and silence, time stopping).
  { id: 'tempo_para', categoria: 'poetico', re: /\bo (?:tempo|mundo) (?:parece |parecia )?(?:parar|para|parou|congela|congelou|desaparec\w*|sumir|some|sumiu)\b/ },
  { id: 'luz_viva', categoria: 'poetico', re: /\b(?:a luz|o sol|o luar|a lua) (?:dourad[ao] |suave |palida |prateada )?(?:banha|beija|acaricia|danca|abraca|envolve|derrama)\b/ },
  { id: 'vento_vivo', categoria: 'poetico', re: /\bo vento (?:sussurra|canta|acaricia|danca|traz consigo|carrega consigo)\b/ },
  { id: 'silencio_vivo', categoria: 'poetico', re: /\b(?:o )?silencio (?:pesa|grita|fala|abraca|envolve|se estende|se instala|se arrasta)\b/ },
  { id: 'sombras', categoria: 'poetico', re: /\b(?:as )?sombras (?:dancam|danca|se alongam|brincam)\b/ },
  { id: 'olhos_mar', categoria: 'poetico', re: /\bolhos (?:como|feito|que pareciam?) (?:o mar|oceano|duas? \w+ de|estrelas|o ceu)\b/ },
  { id: 'coracao_metafora', categoria: 'poetico', re: /\b(?:meu |seu |o )?coracao (?:danca|canta|floresce|se derrete|transborda)\b/ },
];

/** Só a prosa: gesto entre asteriscos e fala entre aspas podem ter as mesmas palavras sem ser o defeito. */
function semGestoENotas(texto: string): string {
  return texto.replace(/\*[^*\n]*\*/g, ' ').replace(/\[\/?CELULAR\]/gi, ' ');
}

/** As categorias de defeito achadas num texto (sem repetir categoria). */
export function detectarDefeitos(resposta: string): CategoriaDeDefeito[] {
  const t = semAcento(semGestoENotas(resposta));
  const achadas = new Set<CategoriaDeDefeito>();
  for (const p of PADROES) if (p.re.test(t)) achadas.add(p.categoria);
  return [...achadas];
}

/** As primeiras palavras de uma resposta (o gesto do começo, se houver), para comparar aberturas. */
function abertura(texto: string): string {
  const gesto = /^\s*\*([^*\n]+)\*/.exec(texto);
  const base = gesto ? gesto[1]! : texto;
  return semAcento(base)
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .join(' ');
}

/** A resposta abre igual a uma das últimas? */
export function repeteAbertura(atual: string, anteriores: string[]): boolean {
  const a = abertura(atual);
  if (a.split(' ').length < 3) return false;
  return anteriores.slice(-3).some((x) => abertura(x) === a);
}

/** O lembrete para o turno seguinte, ou vazio se a resposta saiu limpa. */
export function lembreteDeEstilo(resposta: string, anteriores: string[]): string {
  const cats = detectarDefeitos(resposta);
  if (repeteAbertura(resposta, anteriores) && !cats.includes('repeticao')) cats.push('repeticao');
  if (!cats.length) return '';
  return `Na última resposta houve: ${cats.map((c) => DICA[c]).join('; ')}. Evite isso agora.`;
}
