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
});
