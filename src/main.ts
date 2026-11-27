import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { desktopApp } from './servicos/desktop';

const alvo = document.getElementById('app');
if (!alvo) throw new Error('Elemento #app não encontrado no index.html');

mount(App, { target: alvo });

// Service worker só na versão publicada (em desenvolvimento ele guardaria arquivos velhos).
// Exige https (ou localhost); se não houver, o app simplesmente roda sem ele.
// Never in the desktop app (6.2.0): its files come from its own folder, and a cached copy would
// hide a freshly installed version.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !desktopApp()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('[sw] não registrou:', e));
  });
}
