<script lang="ts">
  // Terms of use and privacy policy. Written plainly, for the person who uses the app.
  // 6.0.0: no account, no server, no payments and no ads: everything stays on the device, and the
  // AI is the person's own key (straight to the provider) or a model running on the device.
  import Topo from '../componentes/Topo.svelte';

  let { pagina }: { pagina: 'termos' | 'privacidade' } = $props();

  const ATUALIZADO = '29 de novembro de 2026';
</script>

<main class="tela">
  <Topo comVoltar titulo={pagina === 'termos' ? 'Termos de uso' : 'Privacidade'} />

  <article class="conteudo">
    <p class="data">Atualizado em {ATUALIZADO}.</p>

    {#if pagina === 'termos'}
      <h2>O que é o P.AI</h2>
      <p>O P.AI é um app de histórias com personagens escritos por inteligência artificial. Tudo o que os personagens dizem é ficção gerada por IA: pode ter erros, não representa pessoas reais e não substitui conselho médico, psicológico, jurídico ou financeiro.</p>
      <p><strong>O P.AI é só para maiores de 18 anos.</strong></p>

      <h2>De graça, sem conta e sem anúncio</h2>
      <p>O app não tem conta, assinatura nem anúncios. Para conversar, você usa a sua própria chave de API (da Anthropic ou da OpenAI), que você paga direto para eles, ou uma IA que roda no seu aparelho, baixada de graça. Os modelos que rodam no aparelho têm a licença de quem os fez, mostrada antes de baixar.</p>

      <h2>O que não pode</h2>
      <ul>
        <li>Com a IA da sua chave (Claude ou GPT), conteúdo sexual explícito: romance e flerte valem, e as cenas de sexo pulam para depois. Com a IA que roda no seu aparelho, a história não tem esse corte entre adultos.</li>
        <li>Qualquer sexualização de menores de idade, inclusive em ficção. Isso nunca é permitido.</li>
        <li>Usar o app para assediar, ameaçar ou enganar pessoas reais, ou para fins ilegais.</li>
      </ul>
      <p>Quem usa a própria chave também segue as regras do provedor dela.</p>

      <h2>Diamantes</h2>
      <p>Diamantes são uma moeda do app, ganha com o bônus do dia, as missões e as conquistas, e usada só para itens de visual. Eles não valem dinheiro, não se compram e ficam neste aparelho.</p>

      <h2>As suas histórias</h2>
      <p>As conversas, os personagens que você cria, a sua memória e os diamantes ficam guardados só no seu aparelho. Você é responsável pelo que escreve e pelos personagens que cria. Faça backup se não quiser perder nada: se você apagar os dados do app ou do navegador, eles somem.</p>

      <h2>Mudanças</h2>
      <p>Estes termos podem mudar junto com o app. Eles seguem a lei brasileira.</p>
    {:else}
      <h2>Tudo fica no seu aparelho</h2>
      <p>O P.AI não tem servidor nem conta. As conversas, os personagens, a memória, a sua persona, os diamantes, os itens e as configurações ficam guardados no navegador deste aparelho. Nada disso é enviado para o P.AI.</p>

      <h2>As suas chaves</h2>
      <p>As chaves de API ficam só neste aparelho e vão direto para o provedor (Anthropic ou OpenAI) em cada pedido. Elas nunca entram em backup nem em arquivo exportado.</p>

      <h2>Para onde vai o texto da conversa</h2>
      <ul>
        <li><strong>Com a sua chave:</strong> para gerar cada resposta, o texto da conversa vai do seu aparelho direto para a Anthropic ou a OpenAI, que tratam o pedido segundo as políticas delas.</li>
        <li><strong>Com a IA do aparelho:</strong> o texto não sai do aparelho. Só o download do modelo usa a internet, a partir do Hugging Face.</li>
        <li><strong>Voz dos personagens:</strong> com a voz do aparelho, nada sai dele. Com a voz da OpenAI ou da ElevenLabs, o texto que vai ser falado segue para elas, com a sua chave.</li>
        <li><strong>Ligações:</strong> com o reconhecimento de voz do aparelho, a sua voz não sai dele. Com o da OpenAI ou da ElevenLabs, o trecho em que você fala vai para elas, com a sua chave. Com o do navegador, o navegador manda para o serviço dele (no Chrome, o Google).</li>
      </ul>

      <h2>Apagar os seus dados</h2>
      <p>Em Configurações, "Apagar todos os dados" tira deste aparelho as conversas, os personagens, a memória, a persona, os diamantes, as chaves e as IAs baixadas. Isso não dá para desfazer.</p>

      <h2>Idade</h2>
      <p>O P.AI é só para maiores de 18 anos.</p>
    {/if}
  </article>
</main>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    width: 100%;
    max-width: 68ch;
    margin: 0 auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  h2 {
    margin: var(--e-8) 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  p,
  li {
    color: var(--texto-2);
  }

  strong {
    color: var(--texto-1);
  }

  li + li {
    margin-top: var(--e-2);
  }

  .data {
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }
</style>
