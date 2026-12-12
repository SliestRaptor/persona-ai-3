<script lang="ts">
  // Desktop-only side navigation (hidden below 1024px, where each screen keeps its own top bar).
  // Lists the conversations the person is in, then the characters not talked to yet. The whole
  // bar folds into a strip of icons, and each section folds on its own.
  import { listRecentChats, type RecentChat } from '../dados/recent';
  import { lerPersona, listarPersonagens } from '../dados/repositorio';
  import { listGroups } from '../dados/groups';
  import type { Personagem } from '../dados/tipos';
  import { rota } from '../estado/rota.svelte';
  import { isOpen, sideNav, toggleBar, toggleSection, type NavSection } from '../estado/sideNav.svelte';
  import { wallet } from '../economia/wallet.svelte';
  import { quandoFoi } from '../servicos/tempo';
  import Avatar from './Avatar.svelte';
  import Icone from './Icone.svelte';

  let recent = $state<RecentChat[]>([]);
  let groups = $state<{ id: number; name: string; faces: Personagem[] }[]>([]);
  const currentGroup = $derived('groupId' in rota.atual ? rota.atual.groupId : null);
  let others = $state<Personagem[]>([]);
  let now = $state(Date.now());

  const screen = $derived(rota.atual.tela);
  const currentId = $derived('personagemId' in rota.atual ? rota.atual.personagemId : null);
  const folded = $derived(sideNav.collapsed);

  // 6.0.0: the shop and the missions are on the device, so they are always there.
  const MENU = [
    { href: '#/', tela: 'lista', icon: 'home', label: 'Início' },
    { href: '#/novo', tela: 'novo', icon: 'mais', label: 'Criar personagem' },
    { href: '#/novogrupo', tela: 'novogrupo', icon: 'grupo', label: 'Criar grupo' },
    { href: '#/cenas', tela: 'cenas', icon: 'cena', label: 'Cenas' },
    { href: '#/voce', tela: 'voce', icon: 'person', label: 'Você' },
    { href: '#/loja', tela: 'loja', icon: 'sacola', label: 'Loja' },
    { href: '#/conquistas', tela: 'conquistas', icon: 'trofeu', label: 'Missões' },
    { href: '#/tutorial', tela: 'tutorial', icon: 'livro', label: 'Tutorial' },
    { href: '#/config', tela: 'config', icon: 'ajustes', label: 'Configurações' },
  ] as const;
  const diamantes = $derived(wallet.diamonds);

  async function load() {
    const characters = await listarPersonagens();
    const name = (await lerPersona()).nome.trim();
    recent = await listRecentChats(name, characters);
    const talked = new Set(recent.map((r) => r.personagem.id));
    others = characters.filter((p) => !talked.has(p.id));
    groups = (await listGroups()).map((g) => ({ id: g.id!, name: g.name, faces: g.characterIds.map((id) => characters.find((p) => p.id === id)).filter((p): p is Personagem => !!p) }));
    now = Date.now();
  }

  // Reload on every screen change: a new message or a new character shows up on the next move.
  $effect(() => {
    void rota.atual;
    void load();
  });

  // In the folded strip every section shows, as icons; folding sections is for the full bar.
  const shows = (s: NavSection) => folded || isOpen(s);
</script>

<nav class="lado" class:recolhida={folded} aria-label="Navegação">
  <div class="cabeca">
    {#if !folded}<a class="marca" href="#/">P.AI</a>{/if}
    <button class="dobrar" type="button" onclick={toggleBar} aria-expanded={!folded} aria-label={folded ? 'Abrir o menu' : 'Recolher o menu'} title={folded ? 'Abrir o menu' : 'Recolher o menu'}>
      <Icone nome={folded ? 'direita' : 'voltar'} />
    </button>
  </div>

  {#snippet header(section: NavSection, title: string)}
    {#if !folded}
      <button class="titulo" type="button" onclick={() => toggleSection(section)} aria-expanded={isOpen(section)}>
        {title}<span class="seta" class:fechada={!isOpen(section)}><Icone nome="direita" tamanho={14} /></span>
      </button>
    {/if}
  {/snippet}

  <div class="listas">
    {@render header('menu', 'Menu')}
    {#if shows('menu')}
      <ul class="menu">
        {#each MENU as item (item.href)}
          <li>
            <a href={item.href} data-tour={item.tela === 'voce' ? 'nav-voce' : undefined} class:ativo={screen === item.tela || (item.tela === 'cenas' && ['cena', 'editarcena', 'jogarcena'].includes(screen))} title={folded ? item.label : undefined} aria-label={folded ? item.label : undefined}>
              <Icone nome={item.icon} />{#if !folded}<span>{item.label}</span>{#if item.tela === 'loja' && diamantes !== null}<span class="contador">{diamantes}</span>{/if}{/if}
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    {#if recent.length}
      {@render header('conversas', 'Conversas')}
      {#if shows('conversas')}
        <ul class="pessoas">
          {#each recent as r (r.personagem.id)}
            <li>
              <a href={`#/chat/${r.personagem.id}`} class:ativo={currentId === r.personagem.id && screen === 'chat'} title={folded ? r.personagem.nome : undefined} aria-label={folded ? r.personagem.nome : undefined}>
                <Avatar nome={r.personagem.nome} tamanho={40} imagem={r.personagem.avatar} />
                {#if !folded}
                  <span class="texto">
                    <span class="linha"><strong>{r.personagem.nome}</strong><small>{quandoFoi(r.when, now)}</small></span>
                    <span class="previa">{r.preview}</span>
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}

    {#if groups.length}
      {@render header('grupos', 'Grupos')}
      {#if shows('grupos')}
        <ul class="pessoas">
          {#each groups as g (g.id)}
            <li>
              <a href={`#/grupo/${g.id}`} class:ativo={currentGroup === g.id && screen === 'grupo'} title={folded ? g.name : undefined} aria-label={folded ? g.name : undefined}>
                <Avatar nome={g.faces[0]?.nome ?? g.name} tamanho={40} imagem={g.faces[0]?.avatar ?? null} />
                {#if !folded}
                  <span class="texto">
                    <strong>{g.name.trim() || g.faces.map((p) => p.nome.split(/\s+/)[0]).join(', ')}</strong>
                    <span class="previa">{g.faces.map((p) => p.nome.split(/\s+/)[0]).join(', ')}</span>
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}

    {#if others.length}
      {@render header('personagens', recent.length ? 'Outros personagens' : 'Personagens')}
      {#if shows('personagens')}
        <ul class="pessoas">
          {#each others as p (p.id)}
            <li>
              <a href={`#/chat/${p.id}`} class:ativo={currentId === p.id && screen === 'chat'} title={folded ? p.nome : undefined} aria-label={folded ? p.nome : undefined}>
                <Avatar nome={p.nome} tamanho={40} imagem={p.avatar} />
                {#if !folded}
                  <span class="texto">
                    <strong>{p.nome}</strong>
                    <span class="previa">{p.papel}</span>
                  </span>
                {/if}
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </div>
</nav>

<style>
  .lado {
    display: flex;
    flex-direction: column;
    gap: var(--e-3);
    height: 100%;
    min-height: 0;
    padding: var(--e-4) var(--e-3) 0;
    border-right: 1px solid var(--borda);
    background: var(--superficie);
  }

  .cabeca {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--e-2);
  }

  .recolhida .cabeca {
    justify-content: center;
  }

  .marca {
    padding: var(--e-1) var(--e-3);
    font-family: var(--fonte-nome);
    font-weight: 700;
    font-size: var(--t-titulo);
    color: var(--texto-1);
    text-decoration: none;
    letter-spacing: -0.01em;
  }

  .dobrar {
    flex: none;
    width: 44px;
    height: 44px;
    border: 1px solid var(--borda);
    border-radius: 50%;
    background: transparent;
    color: var(--texto-2);
    display: grid;
    place-items: center;
    transition:
      color var(--mov-rapido) var(--curva),
      border-color var(--mov-rapido) var(--curva);
  }

  .dobrar:hover {
    color: var(--texto-1);
    border-color: var(--texto-3);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .menu,
  .pessoas {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .menu a,
  .pessoas a {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    min-height: 44px;
    padding: var(--e-2) var(--e-3);
    border-radius: var(--raio-card);
    color: var(--texto-2);
    text-decoration: none;
    transition:
      background var(--mov-rapido) var(--curva),
      color var(--mov-rapido) var(--curva);
  }

  .recolhida .menu a,
  .recolhida .pessoas a {
    justify-content: center;
    padding-inline: 0;
  }

  .menu a {
    font-size: var(--t-pequeno);
  }

  .contador {
    margin-left: auto;
    color: var(--texto-3);
    font-variant-numeric: tabular-nums;
  }

  .menu a:hover,
  .pessoas a:hover {
    background: var(--elevado);
    color: var(--texto-1);
  }

  .menu a.ativo,
  .pessoas a.ativo {
    background: var(--elevado);
    color: var(--texto-1);
    box-shadow: inset 3px 0 0 var(--acento);
  }

  .listas {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0 calc(var(--e-3) * -1);
    padding: 0 var(--e-3) var(--e-4);
    scrollbar-width: thin;
  }

  .recolhida .listas {
    display: flex;
    flex-direction: column;
    gap: var(--e-3);
  }

  /* In the folded strip the sections are told apart by a thin line instead of a title. */
  .recolhida .pessoas {
    padding-top: var(--e-3);
    border-top: 1px solid var(--borda);
  }

  .titulo {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 36px;
    margin: var(--e-3) 0 var(--e-1);
    padding: 0 var(--e-3);
    border: 0;
    border-radius: var(--raio-card);
    background: transparent;
    font-size: var(--t-pequeno);
    font-weight: 600;
    color: var(--texto-3);
    text-align: left;
  }

  .titulo:first-child {
    margin-top: 0;
  }

  .titulo:hover {
    color: var(--texto-1);
    background: var(--elevado);
  }

  .seta {
    display: grid;
    transform: rotate(90deg);
    transition: transform var(--mov-rapido) var(--curva);
  }

  .seta.fechada {
    transform: rotate(0deg);
  }

  .texto {
    display: flex;
    flex-direction: column;
    min-width: 0;
    flex: 1;
  }

  .linha {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--e-2);
  }

  strong {
    font-weight: 600;
    font-size: var(--t-pequeno);
    color: var(--texto-1);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  small {
    flex: none;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .previa {
    font-size: var(--t-mini);
    color: var(--texto-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* ---------- motion (2.0.0): an opened section settles in instead of popping ---------- */
  .listas > ul {
    animation: entra-subindo 240ms var(--curva-saida) backwards;
  }

</style>
