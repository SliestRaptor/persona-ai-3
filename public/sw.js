// Service worker do P.AI 3: guarda o app (HTML, JS, CSS, fontes e ícones) para abrir
// rápido e sem internet. Nunca toca em pedido para outro endereço: a conversa com a
// IA (api.anthropic.com, api.openai.com) passa direto, sem cache, e o download dos
// modelos da IA do aparelho (Hugging Face) também.
//
// Estratégia: devolve o que está guardado na hora e atualiza em segundo plano. A
// versão nova aparece na abertura seguinte. Mudou algo aqui? Suba VERSAO.

const VERSAO = 'pai3-v3';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      // Only the app's own old copies: the local AI keeps its models in caches of its own
      // ("webllm/..."), gigabytes the person downloaded, and an update must never erase them.
      await Promise.all(nomes.filter((n) => n.startsWith('pai3-') && n !== VERSAO).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET') return;
  const endereco = new URL(pedido.url);
  if (endereco.origin !== self.location.origin) return;

  evento.respondWith(
    (async () => {
      const cache = await caches.open(VERSAO);
      const guardado = await cache.match(pedido);
      const rede = fetch(pedido)
        .then((resposta) => {
          if (resposta.ok) cache.put(pedido, resposta.clone());
          return resposta;
        })
        .catch(() => null);

      if (guardado) {
        evento.waitUntil(rede);
        return guardado;
      }
      const resposta = await rede;
      if (resposta) return resposta;
      // Sem internet e sem nada guardado para este endereço: abrir o app pela raiz.
      if (pedido.mode === 'navigate') {
        const raiz = await cache.match('./');
        if (raiz) return raiz;
      }
      return Response.error();
    })(),
  );
});
