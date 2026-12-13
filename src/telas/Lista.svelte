<script lang="ts">
  import { onMount } from 'svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { countUserLines, listRecentChats } from '../dados/recent';
  import { recentGroups } from '../dados/groups';
  import { GROUP_FORMAT, importGroup, isGroupFile, readGroupFile } from '../servicos/groupFile';
  import { lerObjetoJson } from '../ai/json';
  import { gravarAjuste, lerAjuste, lerPersona, listarPersonagens } from '../dados/repositorio';
  import type { Personagem } from '../dados/tipos';
  import { ehRomance } from '../servicos/relacionamento';
  import { adultOn, iaPronta } from '../estado/config.svelte';
  import { characterOutReason } from '../adult/eligibility';
  import { wallet } from '../economia/wallet.svelte';
  import { guardarImportado } from '../estado/importado';
  import { SO_GITHUB } from '../estado/loja';
  import { ir } from '../estado/rota.svelte';
  import { descreverAchado } from '../moderacao/palavras';
  import { semearCatalogo } from '../personagens/catalogo';
  import { GENRES, genreById, type GenreId } from '../servicos/genres';
  import { semearPersonagemDeTeste } from '../personagens/teste';
  import { ErroDeArquivo, importarArquivo } from '../servicos/arquivo';
  import { lerArquivoLocal } from '../servicos/baixar';
  import { apagarRascunhosVencidos } from '../servicos/rascunho';
  import { quandoFoi, saudacao } from '../servicos/tempo';

  interface Recente {
    personagem: Personagem;
    ultima: string;
    quando: number;
  }

  /** 8.0.0: a group among the recent chats, with the portraits stacked. */
  interface RecentGroupCard {
    id: number;
    name: string;
    faces: Personagem[];
    last: string;
    when: number;
  }

  let personagens = $state<Personagem[]>([]);
  let foraDoModo = $state<{ p: Personagem; why: string }[]>([]);
  let recentes = $state<Recente[]>([]);
  let grupos = $state<RecentGroupCard[]>([]);
  /** Characters and groups together, newest first. */
  const recentAll = $derived(
    [...recentes.map((r) => ({ kind: 'chat' as const, when: r.quando, r })), ...grupos.map((g) => ({ kind: 'group' as const, when: g.when, g }))].sort((a, b) => b.when - a.when),
  );
  let nome = $state('');
  let carregou = $state(false);
  let aviso = $state('');
  let entrada = $state<HTMLInputElement>();
  /** 8.0.0: the + opens a small menu (a character or a group), so the top bar keeps room for the greeting. */
  let createOpen = $state(false);
  let createBox = $state<HTMLElement>();
  let avisoIos = $state(false);
  let lines = $state<Map<number, number>>(new Map());

  // No iPhone/iPad o sistema pode apagar os dados de um site que fica uma semana sem abrir,
  // exceto quando ele está na tela inicial. Um lembrete, uma vez só.
  function precisaDoAvisoDoIos(): boolean {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const instalado = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return ios && !instalado;
  }

  async function dispensarAvisoIos() {
    avisoIos = false;
    await gravarAjuste('aviso-ios', true);
  }

  async function importar(e: Event) {
    const campo = e.currentTarget as HTMLInputElement;
    const arquivo = campo.files?.[0];
    campo.value = '';
    if (!arquivo) return;
    aviso = '';
    try {
      const bytes = await lerArquivoLocal(arquivo);
      // 8.0.0: a group file brings the group and its characters.
      const head = new TextDecoder('utf-8').decode(bytes.slice(0, 4096));
      if (head.includes(GROUP_FORMAT)) {
        const data = lerObjetoJson(new TextDecoder('utf-8').decode(bytes));
        if (data && isGroupFile(data)) {
          const read = readGroupFile(data);
          if (read.blocked.length) {
            aviso = `Não deu para importar: ${read.blocked.map(descreverAchado).join(' ')}`;
            return;
          }
          ir({ tela: 'grupo', groupId: await importGroup(read) });
          return;
        }
      }
      const r = importarArquivo(arquivo.name, bytes);
      if (r.bloqueios.length) {
        aviso = `Não deu para importar: ${r.bloqueios.map(descreverAchado).join(' ')}`;
        return;
      }
      guardarImportado(r);
      ir({ tela: 'novo' });
    } catch (err) {
      aviso = err instanceof ErroDeArquivo ? err.message : 'Não consegui abrir esse arquivo.';
    }
  }

  onMount(async () => {
    // O catálogo nasce uma vez só (apagou, não volta); o personagem de teste só existe em desenvolvimento.
    await semearCatalogo();
    if (import.meta.env.DEV) await semearPersonagemDeTeste();
    // Quem ainda não tem IA nenhuma (chave ou modelo no aparelho) e nunca passou pelo começo vê as boas-vindas uma vez.
    if (!iaPronta() && !(await lerAjuste<boolean>('onboarding', false))) {
      ir({ tela: 'bemvindo' });
      return;
    }
    void apagarRascunhosVencidos();
    avisoIos = precisaDoAvisoDoIos() && !(await lerAjuste<boolean>('aviso-ios', false));
    nome =(await lerPersona()).nome.trim();
    personagens = await listarPersonagens();
    // 9.0.1/9.0.2: nobody hidden from the list vanishes in silence, in either mode: in the +18 mode the ones left
    // out come with the reason, outside it the ones that only live in the mode come with how to see them.
    {
      const shown = new Set(personagens.map((p) => p.id));
      const hidden = (await listarPersonagens(true)).filter((p) => !shown.has(p.id));
      foraDoModo = adultOn()
        ? hidden.map((p) => ({ p, why: characterOutReason(p) ?? 'a ficha não passa na trava do modo.' }))
        : hidden.map((p) => ({ p, why: 'a ficha tem palavras que só passam no modo +18, então ele só aparece com o modo ligado (Configurações, Modo +18).' }));
    }

    recentes = (await listRecentChats(nome, personagens)).map((r) => ({ personagem: r.personagem, ultima: r.preview, quando: r.when }));
    grupos = (await recentGroups()).map(({ group, last, when }) => {
      const faces = group.characterIds.map((id) => personagens.find((p) => p.id === id)).filter((p): p is Personagem => !!p);
      const who = last?.speakerId != null ? faces.find((p) => p.id === last.speakerId)?.nome.split(/\s+/)[0] : last?.papel === 'usuario' ? 'Você' : null;
      const text = (last?.texto ?? group.situation).replace(/\{user\}/gi, nome || 'você').replace(/\[COCHICHO\]\s*/, '').replace(/\s+/g, ' ').trim();
      return { id: group.id!, name: group.name.trim() || faces.map((p) => p.nome.split(/\s+/)[0]).join(', '), faces, last: last?.whisperTo != null ? `${who ?? ''} cochichou` : who ? `${who}: ${text}` : text, when };
    });
    lines = await countUserLines(personagens);
    carregou = true;
  });

  const agora = Date.now();

  /** The story's hook: the first sentence or two of the description, with the names filled in. */
  function hookOf(p: Personagem): string {
    const text = p.descricao.replace(/\{char\}/gi, p.nome).replace(/\{user\}/gi, nome || 'você').replace(/\s+/g, ' ').trim();
    const sentences = text.match(/[^.!?]+[.!?]+/g) ?? [text];
    let out = '';
    for (const s of sentences) {
      if ((out + s).length > 230 && out) break;
      out += s;
    }
    return out.trim();
  }

  const genreNames = (p: Personagem) => (p.genres ?? []).map((g) => genreById(g)?.name).filter((n): n is string => !!n);

  // The hero: the story you were in last, or one character a day for someone who has not started any.
  const featured = $derived.by(() => {
    if (recentes[0]) return { p: recentes[0].personagem, continuing: true };
    const withPhoto = personagens.filter((x) => x.avatar);
    const pool = withPhoto.length ? withPhoto : personagens;
    if (!pool.length) return null;
    const day = Math.floor(Date.now() / 86_400_000);
    return { p: pool[day % pool.length]!, continuing: false };
  });

  interface Row {
    kind: 'row';
    id: string;
    title: string;
    note: string;
    items: Personagem[];
  }
  interface Top10 {
    kind: 'top10';
    id: string;
    title: string;
    note: string;
    items: Personagem[];
  }
  interface Spotlight {
    kind: 'spotlight';
    id: string;
    p: Personagem;
  }
  interface Explore {
    kind: 'explore';
    id: string;
    genres: { id: GenreId; name: string; count: number }[];
  }
  type Block = Row | Top10 | Spotlight | Explore;

  const DAY = 86_400_000;
  const hour = new Date().getHours();
  const partOfDay = hour >= 5 && hour < 12 ? 'manha' : hour >= 12 && hour < 18 ? 'tarde' : 'noite';
  /** What suits the hour: mornings are light, afternoons move, nights are for romance and fear. */
  const MOOD_OF_THE_HOUR: Record<typeof partOfDay, { title: string; note: string; genres: GenreId[]; romance: boolean }> = {
    manha: { title: 'Para começar o dia', note: 'Histórias leves, sem peso', genres: ['slice', 'comedy', 'academy', 'sports', 'workplace'], romance: false },
    tarde: { title: 'Para esta tarde', note: 'Aventura e mundos diferentes', genres: ['action', 'fantasy', 'scifi', 'mystery', 'isekai', 'pirates', 'western', 'steampunk'], romance: false },
    noite: { title: 'Para esta noite', note: 'Romance, mistério e um pouco de medo', genres: ['horror', 'supernatural', 'mystery', 'crime', 'cyberpunk', 'royalty', 'mythology'], romance: true },
  };

  // The home page as a sequence of blocks, Netflix style: shelves of characters with a few special
  // blocks between them (explore by genre, the Top 10, the pick of the week). Empty shelves and
  // shelves repeating one above them never show.
  const blocks = $derived.by(() => {
    const out: Block[] = [];
    const seen = new Set<string>();
    const real = personagens.filter((p) => p.origem !== 'teste');
    const add = (id: string, title: string, note: string, items: Personagem[], min = 1) => {
      // A shelf with exactly the same characters as one above it adds nothing (e.g. nobody started yet).
      const key = items.map((p) => p.id).sort().join(',');
      if (items.length < min || seen.has(key)) return;
      seen.add(key);
      out.push({ kind: 'row', id, title, note, items });
    };
    const talked = new Set(recentes.map((r) => r.personagem.id));
    const byGenre = GENRES.map((g) => ({ g, items: personagens.filter((p) => (p.genres ?? []).includes(g.id)) })).sort((a, b) => b.items.length - a.items.length);

    // Explore: one chip per genre that has a shelf, and the "surprise me" button.
    const explorable = byGenre.filter((x) => x.items.length >= 2).map((x) => ({ id: x.g.id, name: x.g.name, count: x.items.length }));
    if (explorable.length) out.push({ kind: 'explore', id: 'explorar', genres: explorable });

    add('nao-comecadas', 'Histórias para começar', 'Quem você ainda não conheceu', real.filter((p) => !talked.has(p.id)), 2);

    // Top 10: who you talk to the most, then the house picks in catalog order. Honest about it in the note.
    const ranked = [...real].sort((a, b) => (lines.get(b.id!) ?? 0) - (lines.get(a.id!) ?? 0)).slice(0, 10);
    if (ranked.length >= 3) {
      const anyTalk = ranked.some((p) => lines.get(p.id!));
      out.push({ kind: 'top10', id: 'top10', title: 'Top 10 no seu P.AI', note: anyTalk ? 'Os que você mais conversa, e depois os favoritos da casa' : 'Os favoritos da casa, até você ter os seus', items: ranked });
    }

    add('romance', 'Romance', 'Para se apaixonar devagar', personagens.filter((p) => ehRomance(p)));

    // The pick of the week: someone other than the hero, a new one every week.
    const pool = real.filter((p) => p.avatar && p.id !== featured?.p.id);
    if (pool.length) out.push({ kind: 'spotlight', id: 'semana', p: pool[Math.floor(Date.now() / (7 * DAY)) % pool.length]! });

    // Because you talked to X: others that share a genre or the kind of relationship.
    const last = recentes[0]?.personagem;
    if (last) {
      const related = real.filter((p) => p.id !== last.id && ((p.genres ?? []).some((g) => (last.genres ?? []).includes(g)) || p.tipoDeHistoria === last.tipoDeHistoria));
      add('porque', `Porque você conversou com ${last.nome}`, 'Histórias parecidas', related, 2);
    }

    add('aventura', 'Amizade e aventura', 'De estranhos a inseparáveis', personagens.filter((p) => p.tipoDeHistoria === 'ficcao'));

    const mood = MOOD_OF_THE_HOUR[partOfDay];
    add('agora', mood.title, mood.note, real.filter((p) => (p.genres ?? []).some((g) => mood.genres.includes(g)) || (mood.romance && ehRomance(p))), 2);

    add('catalogo', 'Do P.AI', 'Os personagens que vêm com o app', personagens.filter((p) => p.origem === 'catalogo'));
    add('seus', 'Criados por você', 'Os seus personagens', personagens.filter((p) => p.origem === 'usuario'));
    for (const { g, items } of byGenre) add(`g-${g.id}`, g.name, g.note, items, 2);
    add('sem-relacao', 'Sem relação que muda', 'Histórias em que a relação fica como está', personagens.filter((p) => p.tipoDeHistoria === 'outro'));
    add('recentes-criados', 'Adicionados recentemente', 'Os últimos que chegaram', [...personagens].sort((a, b) => b.criadoEm - a.criadoEm).slice(0, 8), 2);
    return out;
  });

  function surprise() {
    const pool = personagens.filter((p) => p.origem !== 'teste');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    if (pick?.id != null) ir({ tela: 'chat', personagemId: pick.id });
  }

  function jumpTo(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function slide(e: MouseEvent, direction: -1 | 1) {
    const shelf = (e.currentTarget as HTMLElement).closest('section')?.querySelector<HTMLElement>('.fileira');
    shelf?.scrollBy({ left: direction * shelf.clientWidth * 0.85, behavior: 'smooth' });
  }
</script>

{#snippet poster(p: Personagem)}
  <a class="poster" href={`#/chat/${p.id}`}>
    <span class="poster-foto">
      {#if p.avatar}<img src={p.avatar} alt="" loading="lazy" />{:else}<span class="inicial">{p.nome.charAt(0).toUpperCase()}</span>{/if}
      <span class="poster-nome">{p.nome}</span>
    </span>
    <span class="poster-info">
      {#if p.papel}<span class="papel">{p.papel}</span>{/if}
      {#if genreNames(p).length}
        <span class="etiquetas">{#each genreNames(p) as g (g)}<span class="etiqueta">{g}</span>{/each}</span>
      {/if}
    </span>
  </a>
{/snippet}

<svelte:window
  onpointerdown={(e) => {
    if (createOpen && !createBox?.contains(e.target as Node)) createOpen = false;
  }}
  onkeydown={(e) => {
    if (e.key === 'Escape') createOpen = false;
  }}
/>

<main class="tela">
  <Topo>
    {#snippet esquerda()}
      <h1 class="saudacao">{saudacao(new Date())}{nome ? `, ${nome}` : ''}</h1>
    {/snippet}
    {#snippet acoes()}
      <a class="pilula-diamantes" data-tour="diamantes" href="#/loja" aria-label={`${wallet.diamonds} diamantes, abrir a loja`}><Icone nome="diamante" tamanho={16} />{wallet.diamonds}</a>
      <span class="criar" bind:this={createBox}>
        <button class="botao-icone" data-tour="criar" type="button" aria-label="Criar personagem ou grupo" aria-haspopup="menu" aria-expanded={createOpen} onclick={() => (createOpen = !createOpen)}><Icone nome="mais" /></button>
        {#if createOpen}
          <span class="menu-criar" role="menu">
            <a class="menu-item" role="menuitem" href="#/novo" onclick={() => (createOpen = false)}><Icone nome="mais" tamanho={18} /> Criar personagem</a>
            <a class="menu-item" role="menuitem" href="#/novogrupo" onclick={() => (createOpen = false)}><Icone nome="grupo" tamanho={18} /> Criar grupo</a>
            <a class="menu-item" role="menuitem" href="#/novacena" onclick={() => (createOpen = false)}><Icone nome="cena" tamanho={18} /> Criar cena</a>
          </span>
        {/if}
      </span>
      {#if SO_GITHUB}
        <button class="botao-icone" type="button" aria-label="Importar personagem de um arquivo" onclick={() => entrada?.click()}><Icone nome="subir" /></button>
      {/if}
      <a class="botao-icone" data-tour="cenas" href="#/cenas" aria-label="Cenas"><Icone nome="cena" /></a>
      <a class="botao-icone" href="#/tutorial" aria-label="Tutorial"><Icone nome="livro" /></a>
      <a class="botao-icone" data-tour="config" href="#/config" aria-label="Configurações"><Icone nome="ajustes" /></a>
    {/snippet}
  </Topo>

  <section class="conteudo">
    {#if !iaPronta()}
      <a class="aviso" data-tour="aviso-ia" href="#/config">
        <strong>Falta escolher a IA</strong>
        <span>Para conversar, cole a sua chave da Anthropic ou baixe uma IA grátis que roda no aparelho, nas configurações.</span>
      </a>
    {/if}

    {#if avisoIos}
      <div class="aviso aviso-ios" role="note">
        <strong>No iPhone, instale na tela inicial</strong>
        <span>Toque em Compartilhar e depois em "Adicionar à Tela de Início". Fora dela, o iPhone pode apagar os seus dados se você ficar uma semana sem abrir o app.</span>
        <button class="ui-botao" type="button" onclick={dispensarAvisoIos}>Entendi</button>
      </div>
    {/if}

    {#if aviso}<p class="ui-erro" role="alert">{aviso}</p>{/if}
    <input bind:this={entrada} type="file" accept=".json,.md,.markdown,.png,.pai3" hidden onchange={importar} />

    {#if carregou && personagens.length === 0}
      <div class="vazio">
        <p>Ainda não tem ninguém por aqui.</p>
        <a class="ui-botao principal" href="#/novo">Criar um personagem</a>
        {#if SO_GITHUB}<button class="ui-botao" type="button" onclick={() => entrada?.click()}>Importar de um arquivo</button>{/if}
      </div>
    {/if}

    {#if featured}
      {@const f = featured.p}
      <a class="destaque" data-tour="destaque" href={`#/chat/${f.id}`}>
        {#if f.avatar}
          <img class="destaque-fundo" src={f.avatar} alt="" aria-hidden="true" />
          <img class="destaque-retrato" src={f.avatar} alt={`Retrato de ${f.nome}`} />
        {/if}
        <span class="destaque-texto">
          <span class="destaque-chamada">{featured.continuing ? 'Sua história de agora' : 'Uma história para começar'}</span>
          <span class="destaque-nome">{f.nome}</span>
          {#if f.papel}<span class="destaque-papel">{f.papel}</span>{/if}
          {#if hookOf(f)}<span class="destaque-gancho">{hookOf(f)}</span>{/if}
          {#if genreNames(f).length}
            <span class="etiquetas">{#each genreNames(f) as g (g)}<span class="etiqueta">{g}</span>{/each}</span>
          {/if}
          <span class="ui-botao principal destaque-botao">{featured.continuing ? 'Continuar a história' : 'Começar a história'}<Icone nome="direita" tamanho={18} /></span>
        </span>
      </a>
    {/if}

    {#if recentAll.length > 0}
      <h2 class="secao">Continuar conversando</h2>
      <ul class="lista">
        {#each recentAll as item (item.kind === 'chat' ? `c${item.r.personagem.id}` : `g${item.g.id}`)}
          {#if item.kind === 'group'}
            {@const g = item.g}
            <li>
              <a class="cartao" href={`#/grupo/${g.id}`}>
                <span class="cartao-foto pilha-grupo" aria-hidden="true">
                  {#each g.faces.slice(0, 3) as p, k (p.id)}
                    <span class="rosto" style:--k={k}>{#if p.avatar}<img src={p.avatar} alt="" />{:else}{p.nome.charAt(0).toUpperCase()}{/if}</span>
                  {/each}
                </span>
                <span class="texto">
                  <span class="linha-nome">
                    <span class="nome">{g.name}</span>
                    <span class="quando">{quandoFoi(g.when, agora)}</span>
                  </span>
                  <span class="previa">{g.last}</span>
                </span>
              </a>
            </li>
          {:else}
          {@const r = item.r}
          <li>
            <a class="cartao" href={`#/chat/${r.personagem.id}`}>
              <span class="cartao-foto">
                {#if r.personagem.avatar}<img src={r.personagem.avatar} alt="" />{:else}<span>{r.personagem.nome.charAt(0).toUpperCase()}</span>{/if}
              </span>
              <span class="texto">
                <span class="linha-nome">
                  <span class="nome">{r.personagem.nome}</span>
                  <span class="quando">{quandoFoi(r.quando, agora)}</span>
                </span>
                <span class="previa">{r.ultima}</span>
              </span>
            </a>
          </li>
          {/if}
        {/each}
      </ul>
    {/if}

    {#each blocks as b (b.id)}
      {#if b.kind === 'explore'}
        <nav class="explorar" data-tour="explorar" aria-label="Explorar por gênero">
          <button class="chip-explorar surpresa" type="button" onclick={surprise}><Icone nome="magia" tamanho={16} /> Surpreenda-me</button>
          {#each b.genres as g (g.id)}
            <button class="chip-explorar" type="button" onclick={() => jumpTo(`g-${g.id}`)}>{g.name}<small>{g.count}</small></button>
          {/each}
        </nav>
      {:else if b.kind === 'spotlight'}
        {@const p = b.p}
        {@const started = recentes.some((r) => r.personagem.id === p.id)}
        <!-- Same card as the hero, mirrored: portrait on the left, text on the right. -->
        <a class="destaque espelho" href={`#/chat/${p.id}`}>
          {#if p.avatar}
            <img class="destaque-fundo" src={p.avatar} alt="" aria-hidden="true" loading="lazy" />
            <img class="destaque-retrato" src={p.avatar} alt={`Retrato de ${p.nome}`} loading="lazy" />
          {/if}
          <span class="destaque-texto">
            <span class="destaque-chamada">Destaque da semana</span>
            <span class="destaque-nome">{p.nome}</span>
            {#if p.papel}<span class="destaque-papel">{p.papel}</span>{/if}
            {#if hookOf(p)}<span class="destaque-gancho">{hookOf(p)}</span>{/if}
            {#if genreNames(p).length}
              <span class="etiquetas">{#each genreNames(p) as g (g)}<span class="etiqueta">{g}</span>{/each}</span>
            {/if}
            <span class="ui-botao principal destaque-botao">{started ? 'Continuar a história' : 'Começar a história'}<Icone nome="direita" tamanho={18} /></span>
          </span>
        </a>
      {:else}
        <section class="prateleira" class:top10={b.kind === 'top10'} id={b.id} aria-label={b.title}>
          <div class="prateleira-cabeca">
            <div>
              <h2 class="secao">{b.title}</h2>
              {#if b.note}<p class="prateleira-nota">{b.note}</p>{/if}
            </div>
            <div class="setas">
              <button class="seta" type="button" aria-label={`Voltar em ${b.title}`} onclick={(e) => slide(e, -1)}><Icone nome="voltar" tamanho={18} /></button>
              <button class="seta" type="button" aria-label={`Avançar em ${b.title}`} onclick={(e) => slide(e, 1)}><Icone nome="direita" tamanho={18} /></button>
            </div>
          </div>
          <ul class="fileira">
            {#each b.items as p, i (p.id)}
              <li>
                {#if b.kind === 'top10'}
                  <span class="posicao" aria-label={`${i + 1}º lugar`}>{i + 1}</span>
                {/if}
                {@render poster(p)}
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {/each}

    {#if personagens.length > 0}
      <h2 class="secao">Todos os personagens</h2>
      <ul class="grade">
        {#each personagens as p (p.id)}
          <li>{@render poster(p)}</li>
        {/each}
        <li>
          <a class="poster criar" href="#/novo">
            <Icone nome="mais" tamanho={28} />
            <span>Criar personagem</span>
          </a>
        </li>
      </ul>
    {/if}

    {#if foraDoModo.length > 0}
      <details class="fora-do-modo">
        <summary>{foraDoModo.length === 1 ? '1 personagem seu' : `${foraDoModo.length} personagens seus`} {adultOn() ? (foraDoModo.length === 1 ? 'está fora do modo +18' : 'estão fora do modo +18') : (foraDoModo.length === 1 ? 'só aparece no modo +18' : 'só aparecem no modo +18')}</summary>
        <ul>
          {#each foraDoModo as f (f.p.id)}
            <li>
              {#if adultOn()}<a class="ui-botao" href={`#/editar/${f.p.id}`}>Editar {f.p.nome}</a>{:else}<strong>{f.p.nome}</strong>{/if}
              <span>{f.why.charAt(0).toUpperCase() + f.why.slice(1)}</span>
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  </section>
</main>

<style>
  .fora-do-modo {
    margin: var(--e-6) 0 0;
    padding: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .fora-do-modo summary {
    min-height: 44px;
    display: flex;
    align-items: center;
    cursor: pointer;
    color: var(--texto-1);
  }

  .fora-do-modo ul {
    list-style: none;
    margin: var(--e-3) 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--e-4);
  }

  .fora-do-modo li {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--e-2);
  }

  .pilula-diamantes {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    border-radius: var(--raio-pilula);
    color: var(--texto-1);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-decoration: none;
  }

  .pilula-diamantes :global(svg) {
    color: var(--acento);
  }

  .pilula-diamantes:hover {
    background: var(--elevado);
  }

  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--fundo);
  }

  .saudacao {
    flex: 1;
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
    line-height: 1.1;
    min-width: 0;
    /* A long name gets "..." instead of breaking a word in half (the bar is full on a phone). */
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  @media (max-width: 520px) {
    .saudacao {
      font-size: var(--t-titulo);
    }
  }

  .conteudo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  .aviso {
    display: flex;
    flex-direction: column;
    gap: var(--e-1);
    padding: var(--e-4);
    margin-bottom: var(--e-4);
    border: 1px solid var(--acento);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    text-decoration: none;
    font-size: var(--t-pequeno);
  }

  .aviso-ios {
    align-items: flex-start;
    gap: var(--e-2);
  }

  .aviso strong {
    color: var(--texto-1);
    font-size: var(--t-corpo);
    font-weight: 600;
  }

  .vazio {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--e-3);
    color: var(--texto-3);
    text-align: center;
    margin-top: var(--e-12);
  }

  .vazio p {
    margin: 0;
  }

  .secao {
    margin: var(--e-8) 0 var(--e-3);
    font-family: var(--fonte-nome);
    font-size: var(--t-titulo);
    font-weight: 600;
    line-height: 1.2;
    color: var(--texto-1);
  }

  .secao:first-child {
    margin-top: 0;
  }

  /* ---------- hero: the story to go back to (or one to start) ---------- */
  .destaque {
    position: relative;
    isolation: isolate;
    display: flex;
    min-height: clamp(300px, 42vh, 460px);
    margin-bottom: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: calc(var(--raio-card) + 6px);
    overflow: hidden;
    background: var(--superficie);
    color: inherit;
    text-decoration: none;
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .destaque:hover {
    border-color: var(--texto-3);
  }

  .destaque-fundo {
    position: absolute;
    inset: -20%;
    z-index: -2;
    width: 140%;
    height: 140%;
    object-fit: cover;
    filter: blur(60px) saturate(1.3);
    opacity: 0.55;
  }

  :global([data-tema='claro']) .destaque-fundo {
    opacity: 0.22;
  }

  .destaque-retrato {
    position: absolute;
    right: 0;
    top: 0;
    z-index: -1;
    height: 100%;
    width: auto;
    max-width: 60%;
    aspect-ratio: 1;
    object-fit: cover;
    object-position: center 25%;
    /* The portrait melts into the card instead of ending in a hard edge. */
    mask-image: linear-gradient(to left, #000 55%, transparent);
    transition: transform 600ms var(--curva);
  }

  .destaque:hover .destaque-retrato {
    transform: scale(1.03);
  }

  .destaque-texto {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: flex-start;
    gap: var(--e-2);
    width: min(100%, 640px);
    padding: var(--e-8) var(--e-6);
    background: linear-gradient(to right, color-mix(in srgb, var(--superficie) 88%, transparent) 55%, transparent);
  }

  .destaque-chamada {
    font-size: var(--t-pequeno);
    color: var(--acento);
    font-weight: 600;
  }

  .destaque-nome {
    font-family: var(--fonte-nome);
    font-weight: 700;
    font-size: clamp(2rem, 1.4rem + 2vw, 3.4rem);
    line-height: 1;
    letter-spacing: -0.02em;
    text-wrap: balance;
  }

  .destaque-papel {
    font-size: var(--t-corpo);
    color: var(--texto-2);
  }

  .destaque-gancho {
    max-width: 52ch;
    font-size: var(--t-corpo);
    line-height: 1.55;
    color: var(--texto-1);
    text-wrap: pretty;
  }

  .destaque-botao {
    margin-top: var(--e-2);
  }

  /* ---------- tags ---------- */
  .etiquetas {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-1);
  }

  .etiqueta {
    padding: 2px var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: color-mix(in srgb, var(--elevado) 70%, transparent);
    font-size: var(--t-mini);
    color: var(--texto-2);
  }

  /* ---------- continue ---------- */
  .lista {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr));
    gap: var(--e-3);
  }

  .cartao {
    display: flex;
    align-items: stretch;
    gap: var(--e-4);
    height: 100%;
    padding: var(--e-2);
    padding-right: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: inherit;
    text-decoration: none;
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .cartao-foto {
    flex: none;
    width: 76px;
    aspect-ratio: 1;
    border-radius: calc(var(--raio-card) - 4px);
    overflow: hidden;
    background: var(--elevado);
    display: grid;
    place-items: center;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: 1.8rem;
    color: var(--texto-3);
  }

  /* 8.0.0: a group's card shows up to three portraits overlapping. */
  .pilha-grupo {
    position: relative;
    background: none;
    overflow: visible;
  }

  .rosto {
    --k: 0;
    position: absolute;
    top: calc(var(--k) * 14px);
    left: calc(var(--k) * 16px);
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 2px solid var(--superficie);
    overflow: hidden;
    background: var(--elevado);
    display: grid;
    place-items: center;
    font-size: 1.1rem;
  }

  .rosto img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .cartao-foto img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .cartao:hover,
  .poster:hover {
    border-color: var(--texto-3);
  }

  .texto {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-width: 0;
    flex: 1;
  }

  .linha-nome {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--e-2);
  }

  .nome {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
    line-height: 1.15;
  }

  .quando {
    flex: none;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }

  .previa {
    margin-top: var(--e-1);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  /* ---------- shelves: one row per kind of story, scrolled sideways ---------- */
  .prateleira {
    margin-top: var(--e-8);
  }

  .prateleira-cabeca {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--e-4);
    margin-bottom: var(--e-3);
  }

  .prateleira-cabeca .secao {
    margin: 0;
  }

  .prateleira-nota {
    margin: var(--e-1) 0 0;
    font-size: var(--t-pequeno);
    color: var(--texto-3);
  }

  .setas {
    display: none;
    gap: var(--e-2);
  }

  .seta {
    width: 40px;
    height: 40px;
    border: 1px solid var(--borda);
    border-radius: 50%;
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
    transition:
      color var(--mov-rapido) var(--curva),
      border-color var(--mov-rapido) var(--curva);
  }

  .seta:hover {
    color: var(--texto-1);
    border-color: var(--texto-3);
  }

  .fileira {
    list-style: none;
    margin: 0 calc(var(--e-4) * -1);
    padding: 0 var(--e-4) var(--e-2);
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 44vw;
    gap: var(--e-3);
    overflow-x: auto;
    scroll-snap-type: x mandatory;
    scroll-padding-inline: var(--e-4);
    scrollbar-width: none;
    /* Room on top so a poster lifting on hover is not cut by the row's scroll box. */
    padding-top: var(--e-2);
    margin-top: calc(var(--e-2) * -1);
  }

  .fileira li {
    scroll-snap-align: start;
  }

  /* ---------- explore by genre ---------- */
  .explorar {
    display: flex;
    gap: var(--e-2);
    margin: var(--e-6) calc(var(--e-4) * -1) 0;
    padding: 0 var(--e-4) var(--e-1);
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chip-explorar {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: var(--superficie);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .chip-explorar small {
    min-width: 20px;
    padding: 0 6px;
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    color: var(--texto-3);
    font-size: var(--t-mini);
    text-align: center;
  }

  .chip-explorar:hover {
    border-color: var(--texto-3);
  }

  .chip-explorar.surpresa {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 14%, var(--superficie));
  }

  /* ---------- Top 10: the big outlined number behind each poster ---------- */
  .top10 .fileira {
    grid-auto-columns: 64vw;
  }

  .top10 .fileira li {
    display: grid;
    grid-template-columns: 36% 1fr;
    align-items: end;
  }

  .posicao {
    font-family: var(--fonte-nome);
    font-weight: 800;
    font-size: clamp(5rem, 3rem + 7vw, 11rem);
    line-height: 0.78;
    letter-spacing: -0.06em;
    text-align: right;
    color: var(--fundo);
    -webkit-text-stroke: 3px var(--texto-3);
    paint-order: stroke fill;
    margin-right: -0.12em;
    user-select: none;
  }

  .top10 .fileira li:first-child .posicao {
    -webkit-text-stroke-color: var(--acento);
  }

  /* ---------- pick of the week: the hero card, mirrored ---------- */
  .destaque.espelho {
    justify-content: flex-end;
    margin-top: var(--e-8);
    margin-bottom: 0;
  }

  .espelho .destaque-retrato {
    right: auto;
    left: 0;
    mask-image: linear-gradient(to right, #000 55%, transparent);
  }

  .espelho .destaque-texto {
    background: linear-gradient(to left, color-mix(in srgb, var(--superficie) 88%, transparent) 55%, transparent);
  }

  /* ---------- characters: posters ---------- */
  .grade {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    /* Wider screens get bigger posters instead of a strip of tiny ones. */
    grid-template-columns: repeat(auto-fill, minmax(min(100%, clamp(150px, 12vw, 260px)), 1fr));
    gap: var(--e-4);
  }

  .poster {
    display: flex;
    flex-direction: column;
    height: 100%;
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    overflow: hidden;
    background: var(--superficie);
    color: inherit;
    text-decoration: none;
    transition: border-color var(--mov-rapido) var(--curva);
  }

  .poster-foto {
    position: relative;
    display: grid;
    place-items: center;
    aspect-ratio: 4 / 5;
    overflow: hidden;
    background: linear-gradient(160deg, var(--elevado), var(--superficie));
  }

  .poster-foto img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 22%;
    transition: transform 500ms var(--curva);
  }

  .poster:hover .poster-foto img {
    transform: scale(1.05);
  }

  .inicial {
    font-family: var(--fonte-nome);
    font-weight: 700;
    font-size: 4rem;
    color: var(--texto-3);
  }

  /* The name sits on the portrait, over a dark fade so it reads on any picture. */
  .poster-nome {
    position: absolute;
    inset: auto 0 0 0;
    padding: var(--e-8) var(--e-3) var(--e-3);
    background: linear-gradient(to top, rgb(12 8 11 / 0.92), rgb(12 8 11 / 0.55) 55%, transparent);
    color: #f6ebdd;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
    line-height: 1.1;
    text-wrap: balance;
  }

  .poster-info {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    padding: var(--e-3);
  }

  .papel {
    font-size: var(--t-pequeno);
    line-height: 1.35;
    color: var(--texto-2);
  }

  .poster.criar {
    align-items: center;
    justify-content: center;
    gap: var(--e-2);
    min-height: 220px;
    border-style: dashed;
    background: transparent;
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .poster.criar:hover {
    color: var(--texto-1);
  }

  /* On a phone the portrait is a band on top and the text sits below it, never over the face. */
  @media (max-width: 640px) {
    .destaque {
      flex-direction: column;
      min-height: 0;
    }

    .destaque-retrato {
      position: relative;
      z-index: 0;
      width: 100%;
      max-width: none;
      height: 220px;
      aspect-ratio: auto;
      object-position: center 22%;
      mask-image: linear-gradient(to bottom, #000 55%, transparent);
    }

    .destaque-texto {
      position: relative;
      margin-top: calc(var(--e-12) * -1);
      padding: 0 var(--e-4) var(--e-6);
      background: none;
    }

    .espelho .destaque-retrato {
      mask-image: linear-gradient(to bottom, #000 55%, transparent);
    }

    .espelho .destaque-texto {
      background: none;
    }

    .destaque-gancho {
      overflow: hidden;
      display: -webkit-box;
      -webkit-line-clamp: 4;
      line-clamp: 4;
      -webkit-box-orient: vertical;
    }

    .poster-nome {
      font-size: var(--t-corpo);
    }
  }

  /* On a computer the home breathes a little more, and the shelves get arrows. */
  @media (min-width: 1024px) {
    .conteudo {
      padding: var(--e-8) var(--e-8) var(--e-12);
    }

    .setas {
      display: flex;
    }

    .explorar {
      flex-wrap: wrap;
      overflow: visible;
      margin-inline: 0;
      padding-inline: 0;
    }

    .top10 .fileira {
      grid-auto-columns: clamp(260px, 17vw, 380px);
    }

    .fileira {
      margin-inline: 0;
      padding-inline: 0;
      scroll-padding-inline: 0;
      grid-auto-columns: clamp(170px, 11vw, 240px);
      gap: var(--e-4);
      scrollbar-width: thin;
    }
  }

  /* ---------- motion (2.0.0) ----------
     The one crafted moment: when the home opens, the hero portrait settles into place
     and its text comes in line by line. Everything else is small hover feedback. */
  .destaque:not(.espelho) .destaque-retrato {
    animation: retrato-assenta 1100ms var(--curva-saida) backwards;
  }

  .destaque:not(.espelho) .destaque-fundo {
    animation: fundo-acende 1400ms var(--curva-saida) backwards;
  }

  .destaque:not(.espelho) .destaque-texto > * {
    animation: entra-subindo 520ms var(--curva-saida) backwards;
  }

  .destaque:not(.espelho) .destaque-texto > :nth-child(1) { animation-delay: 160ms; }
  .destaque:not(.espelho) .destaque-texto > :nth-child(2) { animation-delay: 220ms; }
  .destaque:not(.espelho) .destaque-texto > :nth-child(3) { animation-delay: 280ms; }
  .destaque:not(.espelho) .destaque-texto > :nth-child(4) { animation-delay: 340ms; }
  .destaque:not(.espelho) .destaque-texto > :nth-child(5) { animation-delay: 400ms; }
  .destaque:not(.espelho) .destaque-texto > :nth-child(n + 6) { animation-delay: 460ms; }

  @keyframes retrato-assenta {
    from {
      opacity: 0;
      transform: translateX(calc(28px * var(--desloc))) scale(calc(1 + 0.06 * var(--desloc)));
    }
  }

  @keyframes fundo-acende {
    from {
      opacity: 0;
    }
  }

  /* The button's arrow nudges forward on hover, on both featured cards. */
  .destaque-botao :global(svg) {
    transition: transform 220ms var(--curva-saida);
  }

  @media (hover: hover) and (pointer: fine) {
    .destaque:hover .destaque-botao :global(svg) {
      transform: translateX(calc(4px * var(--desloc)));
    }

    /* Posters lift a little under the mouse. */
    .poster {
      transition:
        border-color var(--mov-rapido) var(--curva),
        transform 240ms var(--curva-saida),
        box-shadow 240ms var(--curva-saida);
    }

    .poster:hover {
      transform: translateY(calc(-4px * var(--desloc)));
      box-shadow: 0 10px 24px -14px rgb(0 0 0 / 0.6);
    }

    /* Top 10: the big number lights up and steps toward its poster. */
    .posicao {
      transition:
        -webkit-text-stroke-color 220ms var(--curva),
        transform 320ms var(--curva-saida);
    }

    .top10 .fileira li:hover .posicao {
      -webkit-text-stroke-color: var(--acento);
      transform: translateX(calc(6px * var(--desloc)));
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .poster:hover .poster-foto img,
    .destaque:hover .destaque-retrato {
      transform: none;
    }
  }

  .criar {
    position: relative;
    display: inline-flex;
  }

  .menu-criar {
    position: absolute;
    top: calc(100% + var(--e-2));
    right: 0;
    z-index: 30;
    display: grid;
    min-width: 200px;
    padding: var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.35);
  }

  .menu-criar .menu-item {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 44px;
    padding: 0 var(--e-3);
    border-radius: var(--raio-card);
    color: var(--texto-1);
    font-size: var(--t-pequeno);
    text-decoration: none;
    white-space: nowrap;
  }

  .menu-criar .menu-item:hover,
  .menu-criar .menu-item:focus-visible {
    background: var(--elevado);
  }
</style>
