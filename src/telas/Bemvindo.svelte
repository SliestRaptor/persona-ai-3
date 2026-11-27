<script lang="ts">
  // Primeiro uso: três passos curtos (a chave, quem é você, com quem falar). Aparece uma
  // vez, só para quem ainda não colocou nenhuma chave, e dá para pular.
  import { onMount } from 'svelte';
  import { testarChave, type ResultadoDoTeste } from '../ai/teste-de-chave';
  import Avatar from '../componentes/Avatar.svelte';
  import Icone from '../componentes/Icone.svelte';
  import { gravarAjuste, gravarPersona, lerPersona, listarPersonagens } from '../dados/repositorio';
  import { completarPersona, type Persona, type Personagem } from '../dados/tipos';
  import { config, salvarConfig } from '../estado/config.svelte';
  import { ir } from '../estado/rota.svelte';
  import { semearCatalogo } from '../personagens/catalogo';

  let passo = $state(0);
  let persona = $state<Persona>(completarPersona(undefined));
  let personagens = $state<Personagem[]>([]);
  let mostrar = $state(false);
  let testando = $state(false);
  let resultado = $state<ResultadoDoTeste | null>(null);

  onMount(async () => {
    persona = await lerPersona();
    await semearCatalogo();
    personagens = await listarPersonagens();
  });

  async function testar() {
    testando = true;
    resultado = await testarChave('claude', config.anthropic);
    testando = false;
  }

  async function guardarPersona() {
    await gravarPersona({ ...persona, tracos: [...persona.tracos], apelidos: { ...persona.apelidos } });
  }

  async function seguir() {
    if (passo === 1) await guardarPersona();
    passo += 1;
  }

  async function concluir(destino: 'lista' | 'novo' | number) {
    await gravarAjuste('onboarding', true);
    if (destino === 'lista') ir({ tela: 'lista' });
    else if (destino === 'novo') ir({ tela: 'novo' });
    else ir({ tela: 'chat', personagemId: destino });
  }
</script>

<main class="tela">
  <div class="topo">
    <span class="marca">P.AI 3</span>
    <button class="pular" type="button" onclick={() => concluir('lista')}>Pular</button>
  </div>

  <div class="conteudo">
    <div class="pontos" aria-label={`Passo ${passo + 1} de 3`}>
      {#each [0, 1, 2] as i}<i class:aceso={i <= passo}></i>{/each}
    </div>

    {#if passo === 0}
      <h1>Primeiro, a sua chave</h1>
      <p class="ui-ajuda">
        O P.AI 3 conversa pela sua própria chave de API da Anthropic. Ela fica só neste aparelho e nunca vai para nenhum servidor nosso.
        <a href="https://platform.claude.com/settings/keys" target="_blank" rel="noopener noreferrer">Criar uma chave</a>.
      </p>
      <label class="ui-rotulo" for="b-chave">Chave da Anthropic</label>
      <div class="linha">
        <input id="b-chave" class="ui-campo" type={mostrar ? 'text' : 'password'} placeholder="sk-ant-..." autocomplete="off" spellcheck="false" bind:value={config.anthropic} oninput={salvarConfig} />
        <button class="icone" type="button" onclick={() => (mostrar = !mostrar)} aria-label={mostrar ? 'Esconder a chave' : 'Mostrar a chave'}><Icone nome={mostrar ? 'olho-fechado' : 'olho'} /></button>
      </div>
      <div class="linha">
        <button class="ui-botao" type="button" onclick={testar} disabled={testando || !config.anthropic.trim()}>{testando ? 'Testando...' : 'Testar a chave'}</button>
      </div>
      {#if resultado}<p class={resultado.ok ? 'ui-ok' : 'ui-erro'}>{resultado.mensagem}</p>{/if}
      <p class="ui-ajuda">Sem chave? Dá para baixar uma IA grátis que roda no próprio aparelho, nas <a href="#/config">configurações</a>, depois deste começo.</p>
      <div class="rodape">
        <button class="ui-botao principal" type="button" onclick={seguir}>{config.anthropic.trim() ? 'Continuar' : 'Colocar depois'}</button>
      </div>
    {:else if passo === 1}
      <h1>Quem é você?</h1>
      <p class="ui-ajuda">É assim que os personagens vão conhecer você. Dá para mudar tudo depois, em Configurações.</p>
      <label class="ui-rotulo" for="b-nome">Seu nome</label>
      <input id="b-nome" class="ui-campo" type="text" bind:value={persona.nome} maxlength="40" autocomplete="off" />
      <p class="ui-rotulo" id="b-genero">Como te tratar</p>
      <div class="generos-pessoa" role="radiogroup" aria-labelledby="b-genero">
        {#each [{ id: 'masculino', nome: 'Masculino' }, { id: 'feminino', nome: 'Feminino' }, { id: 'neutro', nome: 'Neutro' }, { id: '', nome: 'Não dizer' }] as g (g.id)}
          <button class="pilula-genero" class:ativa={persona.genero === g.id} type="button" role="radio" aria-checked={persona.genero === g.id} onclick={() => (persona.genero = g.id as typeof persona.genero)}>{g.nome}</button>
        {/each}
      </div>
      <label class="ui-rotulo" for="b-sobre">Sobre você (opcional)</label>
      <textarea id="b-sobre" class="ui-campo" rows="3" bind:value={persona.sobre} maxlength="600" placeholder="O que você faz, o que gosta..."></textarea>
      <div class="rodape">
        <button class="ui-botao principal" type="button" onclick={seguir}>Continuar</button>
      </div>
    {:else}
      <h1>Com quem quer falar?</h1>
      <p class="ui-ajuda">
        Uma dica antes de começar: o que você escrever <strong>entre (parênteses)</strong> é só o que você pensa. A personagem não ouve, mas percebe pelos sinais da cena.
      </p>
      {#if personagens.length > 0}
        <ul class="lista">
          {#each personagens as p (p.id)}
            <li>
              <button class="cartao" type="button" onclick={() => concluir(p.id!)}>
                <Avatar nome={p.nome} tamanho={44} imagem={p.avatar} />
                <span class="texto"><span class="nome">{p.nome}</span><span class="papel">{p.papel}</span></span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="rodape">
        <button class="ui-botao principal" type="button" onclick={() => concluir('novo')}>Criar o meu personagem</button>
        <button class="ui-botao" type="button" onclick={() => concluir('lista')}>Ver a lista</button>
      </div>
    {/if}
  </div>
</main>

<style>
  .generos-pessoa {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
  }

  .pilula-genero {
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .pilula-genero.ativa {
    border-color: var(--acento);
    color: var(--texto-1);
    background: color-mix(in srgb, var(--acento) 14%, transparent);
  }

  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 560px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .topo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(var(--e-3) + var(--seguro-topo)) var(--e-4) var(--e-3);
  }

  .marca {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .pular {
    min-height: 44px;
    padding: 0 var(--e-3);
    border: 0;
    background: transparent;
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  .pontos {
    display: flex;
    gap: 6px;
    margin-bottom: var(--e-6);
  }

  .pontos i {
    width: 28px;
    height: 4px;
    border-radius: 2px;
    background: var(--borda);
  }

  .pontos i.aceso {
    background: var(--acento);
  }

  h1 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
    line-height: 1.1;
  }

  .ui-ajuda a {
    color: var(--acento);
  }

  .ui-ok {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
    color: var(--sucesso);
  }

  .linha {
    display: flex;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .icone {
    flex: none;
    width: 48px;
    height: 48px;
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
  }

  .rodape {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    margin-top: var(--e-8);
  }

  .lista {
    list-style: none;
    margin: var(--e-4) 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  .cartao {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    width: 100%;
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: inherit;
    text-align: left;
  }

  .texto {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .nome {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
    line-height: 1.15;
  }

  .papel {
    font-size: var(--t-mini);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--texto-3);
  }
</style>
