// The 18+ confirmation (6.1.0). It lived in the account until 6.0.0; with no account, the device
// keeps the answer. "Apagar todos os dados" removes it (the key starts with pai3_), so the
// question comes back on a clean start.

const KEY = 'pai3_maior_de_idade';

export function adultConfirmed(): boolean {
  try {
    return localStorage.getItem(KEY) === 'sim';
  } catch {
    // Blocked storage: ask every time, never assume.
    return false;
  }
}

export function confirmAdult(): void {
  try {
    localStorage.setItem(KEY, 'sim');
  } catch {
    // Not kept: the question shows again next time, nothing worse.
  }
}
