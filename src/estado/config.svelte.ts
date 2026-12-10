// Configurações do aparelho, guardadas no localStorage.
// As CHAVES DE API ficam aqui e só aqui: nunca no IndexedDB, nunca em backup,
// nunca em log. Quem lê pelo app usa `opcoesDeIA()`.

import { MODELO_PADRAO } from '../ai/modelos';
import { findLocalModel, isLocalModel, localIdOf, setWeightsBase, type LocalTier } from '../ai/local/models';
import { preloadSounds, setRecordedSwitch, setSoundSwitch } from '../servicos/sounds';
import type { OpcoesDeCriacao } from '../servicos/campos';
import type { OpcoesDoChat } from '../servicos/conversa';
import type { Tamanho } from '../ai/prompt';

const ARMAZEM = 'pai3_config';

export interface Config {
  anthropic: string;
  openai: string;
  /** 6.9.0: the person's own ElevenLabs key, only for the characters' voice. */
  elevenlabs: string;
  modelo: string;
  /** '' = automática (o par de outro lado), 'nenhuma' = desligada, ou o id de um modelo. */
  reserva: string;
  tamanho: Tamanho;
  sugestoes: boolean;
  /** Modo dev: escondido nas Configurações, liga as ferramentas de teste. */
  dev: boolean;
  /** Só com o modo dev: a resposta vem de um texto de teste, sem rede e sem gastar nada. */
  simularIA: boolean;
  /** Behind the chat (1.6.0): colours that follow the scene, the blurred portrait, or nothing. */
  background: 'dynamic' | 'portrait' | 'plain';
  /** Weather and ambience effects on the dynamic background (rain, snow...). Off by default. */
  effects: boolean;
  /** Sound effects (4.4.0): send, reply, phone message, achievement, diamonds, error. On by default. */
  sons: boolean;
  /** 7.2.0: the recorded sounds (made with ElevenLabs) instead of the synthesized ones. On by default. */
  sonsGravados: boolean;
  /** 7.7.0: the franco tiers downloaded on this device (checked again on the settings screen). */
  localBaixados: LocalTier[];
  /** 7.7.0: who answers. 'api' = the person's own key (Claude or GPT, `modelo`); 'local' = the franco (`localTier`). */
  iaModo: 'api' | 'local';
  /** 7.7.0: which franco answers in local mode, and the one that takes over in API mode. */
  localTier: LocalTier | '';
  /** 7.7.0: where the franco's weights are downloaded from; empty = the address the app was built with. */
  francoUrl: string;
  /** 6.5.0: fix common slips while typing, in the chat and the editor. On by default. */
  autocorrect: boolean;
  /** 6.6.0: who reads the characters' lines out loud (servicos in ai/voice). Local by default. */
  voz: 'off' | 'local' | 'openai' | 'elevenlabs' | 'sistema';
  /** 6.6.0: read every new reply on its own. Off by default. */
  vozAuto: boolean;
  /** 7.1.0: with the ElevenLabs voice, sounds for some actions (zipper, door). On by default; costs credits. */
  vozEfeitos: boolean;
  /** 7.3.0: how calls hear the person (ai/voice/listen). Automatic picks the best one they have. */
  ouvir: 'auto' | 'local' | 'elevenlabs' | 'openai' | 'navegador';
  /** 7.5.0: when the key's AI refuses or the scene reaches sex, the AI on the device writes it. Off by default. */
  localTroca: boolean;
  /** 7.5.0: which downloaded franco does that (its tier); empty = the one in `localTier`, or the first downloaded. */
  localModeloTroca: string;
  /** 7.9.0: who draws the character's picture in the editor: the GPT image model or Stable Diffusion. */
  imagemMotor: 'gpt' | 'sd';
  /** 7.9.0: the ComfyUI address for Stable Diffusion; empty = http://127.0.0.1:8188. */
  sdUrl: string;
}

const PADRAO: Config = { anthropic: '', openai: '', elevenlabs: '', modelo: MODELO_PADRAO, reserva: '', tamanho: 'normal', sugestoes: true, dev: false, simularIA: false, background: 'dynamic', effects: false, sons: true, sonsGravados: true, localBaixados: [], autocorrect: true, voz: 'local', vozAuto: false, vozEfeitos: true, ouvir: 'auto', localTroca: false, localModeloTroca: '', iaModo: 'api', localTier: '', francoUrl: '', imagemMotor: 'sd', sdUrl: '' };

const isTier = (x: unknown): x is LocalTier => x === 'pc' || x === 'celular';

/**
 * 7.7.0: the four stock models left for the franco. A device model chosen before becomes "local mode"
 * (with no franco picked yet), and the ids of the old models are dropped everywhere.
 */
function migrate(c: Config): Config {
  if (isLocalModel(c.modelo)) {
    if (!findLocalModel(c.modelo)) c.iaModo = 'local';
    else {
      c.iaModo = 'local';
      c.localTier = c.modelo.slice(6) as LocalTier;
    }
    c.modelo = MODELO_PADRAO;
  }
  if (isLocalModel(c.reserva) && !findLocalModel(c.reserva)) c.reserva = '';
  c.localBaixados = (c.localBaixados as unknown[]).filter(isTier);
  if (!isTier(c.localTier)) c.localTier = '';
  if (c.localModeloTroca && !isTier(c.localModeloTroca)) c.localModeloTroca = '';
  return c;
}

function carregar(): Config {
  try {
    const bruto = localStorage.getItem(ARMAZEM);
    if (bruto) {
      // 6.0.0: "fonteIA" (the P.AI server or one's own key) is gone; an old value is just ignored.
      const { fonteIA: _old, ...salvo } = JSON.parse(bruto) as Partial<Config> & { fonteIA?: unknown };
      return migrate({ ...PADRAO, ...salvo });
    }
  } catch {
    // Armazenamento bloqueado ou corrompido: volta ao padrão.
  }
  return { ...PADRAO };
}

export const config: Config = $state(carregar());

/** 7.7.0: the address the app was built with (VITE_FRANCO_URL), used when the person set none. */
export const FRANCO_URL_PADRAO: string = (import.meta.env.VITE_FRANCO_URL as string | undefined) ?? '';
setWeightsBase(() => config.francoUrl.trim() || FRANCO_URL_PADRAO);

setSoundSwitch(() => config.sons);
setRecordedSwitch(() => config.sonsGravados);
// 7.2.0: the recorded sounds load in the background a moment after opening, so the first one is ready.
if (typeof window !== 'undefined' && config.sons && config.sonsGravados) setTimeout(() => void preloadSounds(), 1500);

export function salvarConfig(): void {
  try {
    localStorage.setItem(ARMAZEM, JSON.stringify({ ...config }));
  } catch {
    console.warn('[config] não foi possível guardar as configurações neste navegador.');
  }
}

export function temAlgumaChave(): boolean {
  return !!(config.anthropic.trim() || config.openai.trim());
}

/** Local mode, with the chosen franco on this device. */
export function localPronto(): boolean {
  return config.iaModo === 'local' && !!config.localTier && config.localBaixados.includes(config.localTier);
}

/** There is an AI that can answer now, in the mode the person picked (7.7.0). */
export function iaPronta(): boolean {
  return config.iaModo === 'local' ? localPronto() : temAlgumaChave();
}

/** The model that answers now: the franco in local mode, the key's model in API mode. */
export function modeloEmUso(): string {
  return config.iaModo === 'local' && config.localTier ? localIdOf(config.localTier) : config.modelo;
}

/** O que a criação (editor, foto, pacote) precisa: modelo, reserva e chaves. */
export function opcoesDeCriacao(): OpcoesDeCriacao {
  const o = opcoesDeIA();
  return { modelo: o.modelo, reserva: o.reserva, chaves: o.chaves };
}

/** O que o serviço de conversa precisa, sem entregar o objeto reativo inteiro. */
/** 7.5.0: the device model that takes over (full id), or null when there is none downloaded. */
export function localTrocaModelo(): string | null {
  const has = (t: string) => isTier(t) && config.localBaixados.includes(t);
  const chosen = has(config.localModeloTroca) ? config.localModeloTroca : has(config.localTier) ? config.localTier : config.localBaixados[0];
  return chosen && isTier(chosen) ? localIdOf(chosen) : null;
}

export function opcoesDeIA(): OpcoesDoChat {
  return {
    modelo: modeloEmUso(),
    reserva: config.reserva === 'nenhuma' ? null : config.reserva,
    chaves: { anthropic: config.anthropic.trim(), openai: config.openai.trim() },
    tamanho: config.tamanho,
    sugestoes: config.sugestoes,
    simular: config.dev && config.simularIA,
    // 7.0.0: with the ElevenLabs voice on, the AI writes audio tags in the speech (hidden on screen).
    audioTags: config.voz === 'elevenlabs',
    // 7.1.0: and marks the sound of some actions ([sfx: ...]) for the ElevenLabs sound effects.
    soundEffects: config.voz === 'elevenlabs' && config.vozEfeitos && !!config.elevenlabs.trim(),
    // 7.5.0: refusals and sex scenes go to the AI on the device (the conversation keeps the age lock).
    localTroca: config.localTroca ? localTrocaModelo() : null,
  };
}
