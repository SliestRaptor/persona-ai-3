// The bridge to the desktop app (Electron, 6.2.0). In the browser it does not exist and
// `desktopApp()` returns null; in the app's window the preload (`electron/preload.cjs`) puts it on
// `window.paiApp`. The GitHub token never crosses it: the window only learns whether one is saved.

export type UpdateState = {
  versao: string;
  /** True for the installed copy (the shortcut's), false when running from the project folder. */
  instalado: boolean;
  repositorio: string;
  temToken: boolean;
  /** A new version that did not open and was rolled back, in the last 10 minutes. */
  revertida: { de: string; motivo: string; em: number } | null;
  /** The version the app just updated to, on the first start after the swap. */
  acabouDeAtualizar: string | null;
};

export type CheckResult =
  | { ok: true; atual: string; ultima: string; nova: boolean; notas: string; publicadaEm: string; temPacote: boolean }
  | { ok: false; erro: string; precisaToken?: boolean };

/** 7.7.0: the franco with llama.cpp (electron/franco.mjs). Every answer carries ok: false and the reason on a failure. */
export type FrancoState = {
  llama: boolean;
  /** Ready to run: downloaded, or in the PC folder. */
  baixados: ('pc' | 'celular')[];
  /** 7.9.2: the ones that come from the PC folder (`pasta`, '' when none was picked). */
  locais: ('pc' | 'celular')[];
  pasta: string;
  baixando: 'pc' | 'celular' | null;
  rodando: 'pc' | 'celular' | null;
  memoriaGb: number;
};
type Fail = { ok: false; erro: string };
export type FrancoBridge = {
  estado(): Promise<({ ok: true } & FrancoState) | Fail>;
  baixar(tier: 'pc' | 'celular', base: string): Promise<({ ok: true } & FrancoState) | Fail>;
  cancelar(): Promise<{ ok: true } | Fail>;
  iniciar(tier: 'pc' | 'celular'): Promise<{ ok: true; porta: number; chave: string } | Fail>;
  apagar(tier: 'pc' | 'celular'): Promise<({ ok: true } & FrancoState) | Fail>;
  apagarTudo(): Promise<{ ok: true } | Fail>;
  escolherPasta(): Promise<({ ok: true } & FrancoState) | Fail>;
  tirarPasta(): Promise<({ ok: true } & FrancoState) | Fail>;
  aoProgresso(fn: (p: { etapa: 'llama' | 'modelo'; feito: number; total: number }) => void): () => void;
};

/** 7.9.0: Stable Diffusion through the person's ComfyUI (electron/sd.mjs). */
export type SdFail = { ok: false; erro: string; tipo: 'offline' | 'recusado' | 'sem-modelo' | 'tempo' | 'ocupado' | 'endereco' | 'vazio' | 'comfyui' | 'erro' };
export type SdBridge = {
  checar(base: string): Promise<{ ok: true; base: string; temModelo: boolean } | SdFail>;
  gerar(pedido: { base: string; positivo: string; negativo: string }): Promise<{ ok: true; imagem: string; semente: number } | SdFail>;
};

export type DesktopBridge = {
  nativo: true;
  atualizacao: {
    estado(): Promise<UpdateState | null>;
    checar(): Promise<CheckResult>;
    baixar(): Promise<{ ok: true; versao: string } | { ok: false; erro: string; precisaToken?: boolean }>;
    reabrir(): Promise<void>;
    salvarToken(token: string): Promise<{ ok: true } | { ok: false; erro: string }>;
    apagarToken(): Promise<{ ok: boolean }>;
  };
  /** Missing in an app window from before 7.7.0. */
  franco?: FrancoBridge;
  /** Missing in an app window from before 7.9.0. */
  sd?: SdBridge;
};

export function desktopApp(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { paiApp?: DesktopBridge }).paiApp;
  return bridge?.nativo ? bridge : null;
}
