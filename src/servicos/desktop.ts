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
};

export function desktopApp(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { paiApp?: DesktopBridge }).paiApp;
  return bridge?.nativo ? bridge : null;
}
