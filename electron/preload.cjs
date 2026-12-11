const { contextBridge, ipcRenderer } = require('electron');

// The smallest bridge between P.AI 3 (renderer) and the desktop app. Nothing else is exposed,
// and the GitHub token never comes back here: the window only knows whether one is saved.
contextBridge.exposeInMainWorld('paiApp', {
  nativo: true,
  atualizacao: {
    estado: () => ipcRenderer.invoke('atualizacao:estado'),
    checar: () => ipcRenderer.invoke('atualizacao:checar'),
    baixar: () => ipcRenderer.invoke('atualizacao:baixar'),
    reabrir: () => ipcRenderer.invoke('atualizacao:reabrir'),
    salvarToken: (token) => ipcRenderer.invoke('atualizacao:salvarToken', token),
    apagarToken: () => ipcRenderer.invoke('atualizacao:apagarToken'),
  },
  // 7.7.0: the franco with llama.cpp (electron/franco.mjs).
  franco: {
    estado: () => ipcRenderer.invoke('franco:estado'),
    baixar: (tier, base) => ipcRenderer.invoke('franco:baixar', tier, base),
    cancelar: () => ipcRenderer.invoke('franco:cancelar'),
    iniciar: (tier) => ipcRenderer.invoke('franco:iniciar', tier),
    apagar: (tier) => ipcRenderer.invoke('franco:apagar', tier),
    apagarTudo: () => ipcRenderer.invoke('franco:apagarTudo'),
    escolherPasta: () => ipcRenderer.invoke('franco:escolherPasta'),
    tirarPasta: () => ipcRenderer.invoke('franco:tirarPasta'),
    aoProgresso: (fn) => {
      const listener = (_e, p) => fn(p);
      ipcRenderer.on('franco:progresso', listener);
      return () => ipcRenderer.removeListener('franco:progresso', listener);
    },
  },
  // 7.9.0: Stable Diffusion through the person's ComfyUI (electron/sd.mjs).
  sd: {
    checar: (base) => ipcRenderer.invoke('sd:checar', base),
    gerar: (pedido) => ipcRenderer.invoke('sd:gerar', pedido),
  },
});
