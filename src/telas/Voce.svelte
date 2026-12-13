<script lang="ts">
  import { onMount } from 'svelte';
  import Dialogo from '../componentes/Dialogo.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { apagarPerfil, criarPerfil, escolherPerfil, gravarPersona, lerPerfis, lerPersona, renomearPerfil, type ArmazemDePerfis } from '../dados/repositorio';
  import { completarPersona, MAX_TRACOS, TRACOS_SUGERIDOS, type Persona, type GeneroDaPersona } from '../dados/tipos';
  import { adultOn, iaPronta, opcoesDeCriacao } from '../estado/config.svelte';
  import GostosField from '../componentes/GostosField.svelte';
  import { gerarApelidos, MAX_APELIDOS_POR_ESTAGIO } from '../servicos/apelidos';
  import { CONJUNTOS_DE_ESTAGIOS, type IdDoConjunto } from '../servicos/relacionamento';

  let armazem = $state<ArmazemDePerfis | null>(null);
  let persona = $state<Persona>(completarPersona(undefined));
  let rotulo = $state('');
  // type="number" field: the value arrives as a number (or null), not text.
  let idadeTexto = $state<string | number | null>('');
  let novoTraco = $state('');
  let conjunto = $state<IdDoConjunto>('romance');
  let gerando = $state(false);
  let erro = $state('');
  let guardado = $state(false);
  let apagando = $state(false);
  let guardadoTimer: ReturnType<typeof setTimeout> | undefined;

  const ativo = $derived(armazem?.lista.find((p) => p.id === armazem?.ativo) ?? null);
  const estagios = $derived(CONJUNTOS_DE_ESTAGIOS.find((c) => c.id === conjunto)?.estagios ?? []);

  /** What a character learns about you at the start, in one or two lines. */
  const seenAs = $derived.by(() => {
    const name = persona.nome.trim();
    const about = persona.sobre.trim().replace(/\s+/g, ' ');
    if (!name && !about && !persona.tracos.length) return 'Os personagens ainda não sabem nada de você. Comece pelo seu nome: é assim que eles vão te chamar.';
    const parts: string[] = [];
    if (persona.tracos.length) {
      const t = persona.tracos.map((x) => x.toLowerCase());
      parts.push(`${t.length > 1 ? `${t.slice(0, -1).join(', ')} e ${t.at(-1)}` : t[0]}.`.replace(/^./, (c) => c.toUpperCase()));
    }
    if (about) parts.push(about.length > 180 ? `${about.slice(0, 177)}...` : about);
    if (!name) parts.push('Sem nome, os personagens te chamam de "você".');
    return parts.join(' ');
  });

  async function carregar() {
    armazem = await lerPerfis();
    persona = await lerPersona();
    idadeTexto = persona.idade == null ? '' : String(persona.idade);
    rotulo = armazem.lista.find((p) => p.id === armazem?.ativo)?.rotulo ?? '';
  }

  onMount(carregar);

  const GENEROS: { id: GeneroDaPersona; nome: string }[] = [
    { id: 'masculino', nome: 'Masculino' },
    { id: 'feminino', nome: 'Feminino' },
    { id: 'neutro', nome: 'Neutro' },
    { id: '', nome: 'Não dizer' },
  ];

  function escolherGenero(g: GeneroDaPersona) {
    persona = { ...persona, genero: g };
    void guardar();
  }

  async function guardar() {
    // 4.7.1: it called idadeTexto.trim(), which breaks on a number, so the age was never saved.
    const t = idadeTexto == null ? '' : String(idadeTexto).trim();
    const n = t === '' ? null : Number(t);
    persona = { ...persona, idade: n !== null && Number.isFinite(n) && n > 0 && n < 120 ? Math.round(n) : null };
    idadeTexto = persona.idade == null ? '' : String(persona.idade);
    await gravarPersona({ ...persona, tracos: [...persona.tracos], apelidos: { ...persona.apelidos } });
    guardado = true;
    clearTimeout(guardadoTimer);
    guardadoTimer = setTimeout(() => (guardado = false), 1600);
  }

  async function trocar(id: string) {
    if (id === armazem?.ativo) return;
    await guardar();
    await escolherPerfil(id);
    await carregar();
  }

  async function novo() {
    await guardar();
    await criarPerfil('Novo perfil');
    await carregar();
  }

  async function duplicar() {
    if (!ativo) return;
    await guardar();
    await criarPerfil(`${ativo.rotulo} (cópia)`, persona);
    await carregar();
  }

  async function renomear() {
    if (!armazem) return;
    await renomearPerfil(armazem.ativo, rotulo);
    await carregar();
  }

  async function confirmarApagar() {
    apagando = false;
    if (!armazem) return;
    await apagarPerfil(armazem.ativo);
    await carregar();
  }

  // ---------- traços ----------

  function alternarTraco(t: string) {
    const i = persona.tracos.findIndex((x) => x.toLowerCase() === t.toLowerCase());
    if (i >= 0) persona.tracos = persona.tracos.filter((_, j) => j !== i);
    else if (persona.tracos.length < MAX_TRACOS) persona.tracos = [...persona.tracos, t];
    void guardar();
  }

  function acrescentarTraco() {
    const t = novoTraco.trim().slice(0, 20);
    novoTraco = '';
    if (!t || persona.tracos.length >= MAX_TRACOS || persona.tracos.some((x) => x.toLowerCase() === t.toLowerCase())) return;
    persona.tracos = [...persona.tracos, t];
    void guardar();
  }

  // ---------- apelidos ----------

  const apelidosDe = (estagio: string) => (persona.apelidos[estagio] ?? []).join(', ');

  function mudouApelido(estagio: string, valor: string) {
    const lista = valor
      .split(',')
      .map((a) => a.trim())
      .filter(Boolean)
      .slice(0, MAX_APELIDOS_POR_ESTAGIO);
    const proximo = { ...persona.apelidos };
    if (lista.length) proximo[estagio] = lista;
    else delete proximo[estagio];
    persona.apelidos = proximo;
    void guardar();
  }

  async function sugerirApelidos() {
    gerando = true;
    erro = '';
    try {
      const r = await gerarApelidos(persona, estagios.map((e) => e.nome), opcoesDeCriacao());
      persona.apelidos = { ...persona.apelidos, ...r };
      await guardar();
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Não consegui sugerir apelidos agora.';
    } finally {
      gerando = false;
    }
  }
</script>

<main class="tela">
  <Topo comVoltar titulo="Você" />

  <div class="conteudo">
    <!-- Who the characters will meet: a live summary of the active profile. -->
    <section class="identidade" aria-label="Como os personagens te veem">
      <span class="inicial" aria-hidden="true">{(persona.nome.trim() || '?').charAt(0).toUpperCase()}</span>
      <div class="identidade-texto">
        <p class="identidade-perfil">Perfil ativo: {ativo?.rotulo ?? 'Meu perfil'}</p>
        <h2 class="identidade-nome">{persona.nome.trim() || 'Sem nome ainda'}{persona.idade != null ? `, ${persona.idade}` : ''}</h2>
        {#if persona.tracos.length}
          <div class="identidade-tracos">{#each persona.tracos as t (t)}<span>{t}</span>{/each}</div>
        {/if}
        <p class="identidade-resumo">{seenAs}</p>
      </div>
    </section>

    <div class="colunas">
      <div class="coluna">
        <section class="bloco">
          <h2>Quem você é</h2>
          <label class="ui-rotulo" for="v-nome">Seu nome</label>
          <input id="v-nome" class="ui-campo" type="text" bind:value={persona.nome} onchange={guardar} maxlength="40" autocomplete="off" placeholder="Como os personagens vão te chamar" />
          <label class="ui-rotulo" for="v-sobre">Sobre você</label>
          <textarea id="v-sobre" class="ui-campo" rows="4" bind:value={persona.sobre} onchange={guardar} maxlength="600" placeholder="O que você quer que eles saibam: o que faz, o que gosta..."></textarea>
          <label class="ui-rotulo" for="v-idade">Idade (opcional)</label>
          <input id="v-idade" class="ui-campo curto" type="number" inputmode="numeric" min="1" max="119" bind:value={idadeTexto} onchange={guardar} />
          {#if persona.idade != null && persona.idade < 18}
            <p class="ui-ajuda">Com menos de 18 anos, os personagens não entram em cenas românticas com contato nem sensuais.</p>
          {/if}
          <p class="ui-rotulo" id="v-genero">Como te tratar</p>
          <div class="generos-pessoa" role="radiogroup" aria-labelledby="v-genero">
            {#each GENEROS as g (g.id)}
              <button class="pilula-genero" class:ativa={persona.genero === g.id} type="button" role="radio" aria-checked={persona.genero === g.id} onclick={() => escolherGenero(g.id)}>{g.nome}</button>
            {/each}
          </div>
          <p class="ui-ajuda">É o que os personagens usam para falar com você ("cansado" ou "cansada"). Sem escolher, eles evitam palavras com gênero.</p>
          {#if adultOn()}
            {#if persona.idade == null || persona.idade < 18}<p class="ui-ajuda">No modo +18 o seu perfil precisa ter idade escrita, de 18 anos ou mais.</p>{/if}
            <GostosField idPrefix="v" whose="voce" bind:value={persona.gostos} onchange={guardar} />
          {/if}
          {#if guardado}<p class="ui-ok">Guardado.</p>{/if}
        </section>

        <section class="bloco">
          <h2>Perfis</h2>
          <p class="ui-ajuda">Cada perfil é um jeito de você se apresentar ("eu de verdade", "eu nessa história"). O ativo é o que os personagens conhecem.</p>
          <div class="perfis" role="radiogroup" aria-label="Perfil ativo">
            {#each armazem?.lista ?? [] as p (p.id)}
              <button class="perfil" class:ativo={p.id === armazem?.ativo} type="button" role="radio" aria-checked={p.id === armazem?.ativo} onclick={() => trocar(p.id)}>
                <span class="perfil-inicial" aria-hidden="true">{(p.nome.trim() || p.rotulo).charAt(0).toUpperCase()}</span>
                <span class="perfil-texto">
                  <strong>{p.rotulo}</strong>
                  <small>{p.nome.trim() || 'sem nome'}{p.tracos.length ? ` · ${p.tracos.length} ${p.tracos.length === 1 ? 'traço' : 'traços'}` : ''}</small>
                </span>
                {#if p.id === armazem?.ativo}<span class="perfil-check"><Icone nome="check" tamanho={16} /></span>{/if}
              </button>
            {/each}
            <button class="perfil novo" type="button" onclick={novo}><Icone nome="mais" tamanho={18} /> Novo perfil</button>
          </div>

          <label class="ui-rotulo" for="v-rotulo">Nome deste perfil na lista</label>
          <input id="v-rotulo" class="ui-campo" type="text" bind:value={rotulo} onchange={renomear} maxlength="30" autocomplete="off" />
          <div class="linha">
            <button class="ui-botao" type="button" onclick={duplicar}>Duplicar</button>
            <button class="ui-botao perigo" type="button" onclick={() => (apagando = true)} disabled={(armazem?.lista.length ?? 0) <= 1}>Apagar este perfil</button>
          </div>
        </section>
      </div>

      <div class="coluna">
        <section class="bloco">
          <h2>Seus traços</h2>
          <p class="ui-ajuda">Eles mudam o que a personagem nota em você e como ela reage. {persona.tracos.length} de {MAX_TRACOS} escolhidos.</p>
          <div class="tracos">
            {#each TRACOS_SUGERIDOS as t}
              {@const marcado = persona.tracos.some((x) => x.toLowerCase() === t.toLowerCase())}
              <button class="traco" class:marcado type="button" aria-pressed={marcado} onclick={() => alternarTraco(t)} disabled={!marcado && persona.tracos.length >= MAX_TRACOS}>{#if marcado}<Icone nome="check" tamanho={14} />{/if}{t}</button>
            {/each}
            {#each persona.tracos.filter((t) => !TRACOS_SUGERIDOS.some((s) => s.toLowerCase() === t.toLowerCase())) as t}
              <button class="traco marcado" type="button" aria-pressed="true" onclick={() => alternarTraco(t)}><Icone nome="check" tamanho={14} />{t}</button>
            {/each}
          </div>
          <form class="linha" onsubmit={(e) => { e.preventDefault(); acrescentarTraco(); }}>
            <input class="ui-campo" type="text" bind:value={novoTraco} placeholder="Outro traço seu" maxlength="20" aria-label="Outro traço" disabled={persona.tracos.length >= MAX_TRACOS} />
            <button class="ui-botao" type="submit" disabled={!novoTraco.trim() || persona.tracos.length >= MAX_TRACOS}>Adicionar</button>
          </form>
        </section>

        <section class="bloco">
          <h2>Como ela te chama</h2>
          <p class="ui-ajuda">Um apelido por estágio da relação (até {MAX_APELIDOS_POR_ESTAGIO}, separados por vírgula). Estágio sem apelido usa só o seu nome.</p>
          <div class="opcoes" role="radiogroup" aria-label="Tipo de relação">
            {#each CONJUNTOS_DE_ESTAGIOS as c (c.id)}
              <button class="opcao" class:ativa={conjunto === c.id} type="button" role="radio" aria-checked={conjunto === c.id} onclick={() => (conjunto = c.id)}>{c.nome}</button>
            {/each}
          </div>
          <ol class="estagios">
            {#each estagios as e, i (e.nome)}
              <li>
                <label class="estagio-nome" for={`ap-${conjunto}-${e.nome}`}><span class="estagio-num">{i + 1}</span>{e.nome}</label>
                <input id={`ap-${conjunto}-${e.nome}`} class="ui-campo" type="text" value={apelidosDe(e.nome)} onchange={(ev) => mudouApelido(e.nome, ev.currentTarget.value)} maxlength="80" autocomplete="off" placeholder="só o seu nome" />
              </li>
            {/each}
          </ol>
          <div class="linha">
            <button class="ui-botao" type="button" onclick={sugerirApelidos} disabled={gerando || !iaPronta()}><Icone nome="magia" tamanho={16} /> {gerando ? 'Pensando...' : 'Sugerir com IA'}</button>
          </div>
          {#if !iaPronta()}<p class="ui-ajuda">Para pedir sugestões, coloque a sua chave ou baixe uma IA grátis nas configurações.</p>{/if}
          {#if erro}<p class="ui-erro">{erro}</p>{/if}
        </section>
      </div>
    </div>
  </div>
</main>

<Dialogo
  aberto={apagando}
  titulo="Apagar este perfil?"
  texto="O perfil some da lista. As conversas e as memórias dos personagens continuam, só passam a usar o perfil que ficar ativo."
  confirmar="Apagar"
  perigo
  aoConfirmar={confirmarApagar}
  aoCancelar={() => (apagando = false)}
/>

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
    max-width: 760px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  /* ---------- identity card ---------- */
  .identidade {
    position: relative;
    display: flex;
    align-items: center;
    gap: var(--e-6);
    margin-bottom: var(--e-8);
    padding: var(--e-6);
    border: 1px solid var(--borda);
    border-radius: calc(var(--raio-card) + 6px);
    overflow: hidden;
    background:
      radial-gradient(ellipse 70% 120% at 0% 0%, color-mix(in srgb, var(--acento) 22%, transparent), transparent 70%),
      var(--superficie);
  }

  .inicial {
    flex: none;
    width: 96px;
    height: 96px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: linear-gradient(145deg, var(--acento), color-mix(in srgb, var(--acento) 45%, var(--elevado)));
    color: var(--sobre-acento);
    font-family: var(--fonte-nome);
    font-weight: 700;
    font-size: 2.6rem;
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--acento) 25%, transparent);
  }

  .identidade-texto {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  .identidade-perfil {
    margin: 0;
    font-size: var(--t-pequeno);
    color: var(--texto-3);
  }

  .identidade-nome {
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 700;
    font-size: clamp(1.8rem, 1.3rem + 1.6vw, 2.8rem);
    line-height: 1.05;
    letter-spacing: -0.02em;
    overflow-wrap: anywhere;
  }

  .identidade-tracos {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-1);
  }

  .identidade-tracos span {
    padding: 2px var(--e-3);
    border-radius: var(--raio-pilula);
    background: color-mix(in srgb, var(--acento) 16%, var(--elevado));
    color: var(--texto-1);
    font-size: var(--t-mini);
    font-weight: 600;
  }

  .identidade-resumo {
    margin: 0;
    max-width: 70ch;
    font-size: var(--t-pequeno);
    line-height: 1.55;
    color: var(--texto-2);
  }

  /* ---------- sections ---------- */
  .bloco {
    margin-bottom: var(--e-8);
  }

  h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .linha {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-top: var(--e-3);
  }

  .linha .ui-campo {
    flex: 1 1 160px;
  }

  .ui-campo.curto {
    width: 120px;
  }

  .ui-ok {
    margin: var(--e-2) 0 0;
    font-size: var(--t-pequeno);
    color: var(--sucesso);
  }

  .perfis {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 200px), 1fr));
    gap: var(--e-2);
  }

  .perfil {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    min-height: 60px;
    padding: var(--e-2) var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    text-align: left;
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .perfil:hover {
    border-color: var(--texto-3);
  }

  .perfil.ativo {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 10%, var(--superficie));
  }

  .perfil-inicial {
    flex: none;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--elevado);
    color: var(--texto-1);
    font-family: var(--fonte-nome);
    font-weight: 600;
  }

  .perfil.ativo .perfil-inicial {
    background: var(--acento);
    color: var(--sobre-acento);
  }

  .perfil-texto {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .perfil-texto strong {
    font-size: var(--t-pequeno);
    font-weight: 600;
    color: var(--texto-1);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .perfil-texto small {
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .perfil-check {
    color: var(--acento);
    display: grid;
  }

  .perfil.novo {
    justify-content: center;
    border-style: dashed;
    background: transparent;
    font-size: var(--t-pequeno);
  }

  .tracos {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
  }

  .traco,
  .opcao {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    transition:
      border-color var(--mov-rapido) var(--curva),
      background var(--mov-rapido) var(--curva);
  }

  .traco:hover:not(:disabled),
  .opcao:hover {
    border-color: var(--texto-3);
  }

  .traco.marcado,
  .opcao.ativa {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 14%, var(--superficie));
    color: var(--texto-1);
  }

  .traco:disabled {
    opacity: 0.4;
  }

  .opcoes {
    display: flex;
    gap: var(--e-2);
    flex-wrap: wrap;
    margin-bottom: var(--e-3);
  }

  .estagios {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
  }

  .estagios li {
    display: grid;
    grid-template-columns: minmax(120px, 34%) 1fr;
    align-items: center;
    gap: var(--e-3);
  }

  .estagio-nome {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .estagio-num {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 1px solid var(--borda);
    display: grid;
    place-items: center;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  @media (max-width: 520px) {
    .identidade {
      flex-direction: column;
      align-items: flex-start;
      gap: var(--e-4);
    }

    .estagios li {
      grid-template-columns: 1fr;
      gap: var(--e-1);
    }
  }

  /* ---------- computer: identity across the top, then two columns of cards ---------- */
  @media (min-width: 1024px) {
    .tela {
      max-width: none;
      margin: 0;
    }

    .tela :global(.topo) {
      padding-inline: max(var(--e-8), calc((100% - 1640px) / 2));
    }

    .conteudo {
      padding: var(--e-8) max(var(--e-8), calc((100% - 1640px) / 2));
    }

    .identidade {
      padding: var(--e-8);
      margin-bottom: var(--e-6);
    }

    .inicial {
      width: 120px;
      height: 120px;
      font-size: 3.2rem;
    }

    .colunas {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: var(--e-6);
      align-items: start;
    }

    .bloco {
      margin: 0 0 var(--e-6);
      padding: var(--e-6);
      border: 1px solid var(--borda);
      border-radius: var(--raio-card);
      background: var(--superficie);
    }
  }
</style>
