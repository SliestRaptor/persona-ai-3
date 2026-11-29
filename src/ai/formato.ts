// Como o texto de uma fala é desenhado: *ação* em itálico, (pensamento) apagado,
// {fora da história} num estilo à parte.

export type Segmento = { tipo: 'fala' | 'acao' | 'pensamento' | 'fora'; texto: string };

/**
 * 7.0.0: the ElevenLabs audio tags the AI writes inside the speech ([whispers], [laughs],
 * [clears throat]): short, lowercase, in English, one to three words. Never the app's own markers,
 * which are in capitals ([CELULAR], [ESTADO]).
 */
export const AUDIO_TAG = /\[[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2}\]/g;

/** The text without the audio tags, for the screen (and for the voices that would read them as words). */
export function stripAudioTags(texto: string): string {
  return texto
    // 7.1.0: the sound marks inside actions ([sfx: backpack zipper opening]).
    .replace(/\s*\[sfx:[^\]\n]{0,80}\]\s*(?=\*)/gi, '')
    .replace(/ ?\[sfx:[^\]\n]{0,80}\] ?/gi, ' ')
    .replace(/ ?\[[a-z][a-z'-]*(?: [a-z][a-z'-]*){0,2}\] ?/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,!?…])/g, '$1')
    .replace(/(^|\n) +/g, '$1')
    .replace(/ +(\n|$)/g, '$1');
}

const PADRAO = /(\*[^*\n]+\*|\([^()\n]+\)|\{[^{}\n]+\})/g;

export function segmentos(texto: string): Segmento[] {
  const saida: Segmento[] = [];
  for (const parte of texto.split(PADRAO)) {
    if (!parte) continue;
    if (parte.length > 2 && parte.startsWith('*') && parte.endsWith('*')) saida.push({ tipo: 'acao', texto: parte.slice(1, -1) });
    else if (parte.length > 2 && parte.startsWith('(') && parte.endsWith(')')) saida.push({ tipo: 'pensamento', texto: parte });
    else if (parte.length > 2 && parte.startsWith('{') && parte.endsWith('}')) saida.push({ tipo: 'fora', texto: parte });
    else saida.push({ tipo: 'fala', texto: parte });
  }
  return saida;
}

/**
 * 7.5.0: what the key's AI (Claude, GPT) reads in place of a line written by the AI on the device, so it
 * never gets that text (a sex scene, or what it refused) and still knows something happened there.
 */
export const LOCAL_PLACEHOLDER: Record<'recusa' | 'intimo', string> = {
  intimo: '*(aqui os dois tiveram um momento íntimo, que já aconteceu; siga a história a partir do que veio depois, sem descrever nada dele)*',
  recusa: '*(aqui a cena seguiu por um caminho escrito fora desta conversa; siga a história a partir do que veio depois)*',
};

export function textForKeyModel(m: { texto: string; viaLocal?: 'recusa' | 'intimo' }): string {
  return m.viaLocal ? LOCAL_PLACEHOLDER[m.viaLocal] : m.texto;
}
