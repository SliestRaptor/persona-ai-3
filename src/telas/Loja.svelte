<script lang="ts">
  // The shop: the daily bonus and the look of the app (colour, bubbles, ring), paid with diamonds.
  // 6.0.0: everything on the device; diamonds only come from achievements, daily missions and the
  // daily bonus (the paid packs and the extra messages went away with the account).
  import { SHOP_ITEMS, SLOT_NAMES, type ShopItem, type Slot } from '../economia/catalogo';
  import { bonusToday, buyItem, claimBonus, equipItem, liveStreak, owns, wallet } from '../economia/wallet.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { playSound } from '../servicos/sounds';

  let erro = $state('');
  let nota = $state('');

  const slots = Object.keys(SLOT_NAMES) as Slot[];
  // Read again whenever the wallet changes (a claimed bonus disappears at once).
  const bonus = $derived.by(() => {
    void wallet.bonusDay;
    return bonusToday();
  });
  const streak = $derived.by(() => {
    void wallet.lastActiveDay;
    return liveStreak();
  });

  // Little previews: the accent of each colour (dark mode), drawn as a swatch.
  const AMOSTRA: Record<string, string> = {
    'tema-coral': '#ff8a5b',
    'tema-ameixa': '#c99bf5',
    'tema-jade': '#5fd0a2',
    'tema-ambar': '#f2b34a',
    'tema-aurora': '#93a6ff',
    'tema-rubi': '#ff7591',
  };

  function fazer(acao: () => void, sucesso = '', som = true) {
    erro = '';
    try {
      acao();
      if (som) playSound('coin');
      nota = sucesso;
    } catch (e) {
      erro = e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';
      playSound('error');
    }
  }

  const pegarBonus = () =>
    fazer(() => {
      const n = claimBonus();
      nota = `+${n} diamantes. Volte amanhã: o bônus cresce com a sequência.`;
    });

  const comprarItem = (item: ShopItem) =>
    fazer(() => {
      buyItem(item.id);
      equipItem(item.slot, item.id);
    });

  const usar = (item: ShopItem) => fazer(() => equipItem(item.slot, item.id), '', false);

  const emUso = (item: ShopItem) => wallet.equipped[item.slot] === item.id;
</script>

<main class="tela">
  <Topo comVoltar titulo="Loja">
    {#snippet acoes()}
      <span class="saldo" aria-label={`${wallet.diamonds} diamantes`}><Icone nome="diamante" tamanho={18} />{wallet.diamonds}</span>
      <a class="botao-icone" href="#/conquistas" aria-label="Missões e conquistas"><Icone nome="trofeu" /></a>
    {/snippet}
  </Topo>

  <div class="conteudo">
    {#if nota}<p class="nota" role="status">{nota}</p>{/if}
    {#if erro}<p class="ui-erro" role="alert">{erro}</p>{/if}

    {#if bonus !== null}
      <section class="cartao bonus">
        <div>
          <h2>Bônus do dia</h2>
          <p>{streak > 1 ? `${streak} dias seguidos. ` : ''}Volte todo dia: o bônus cresce com a sequência.</p>
        </div>
        <button class="ui-botao principal" type="button" onclick={pegarBonus}>
          <Icone nome="diamante" tamanho={16} /> Pegar {bonus}
        </button>
      </section>
    {/if}

    <section class="bloco">
      <h2>Como ganhar diamantes</h2>
      <p class="ui-ajuda">O bônus do dia, as <a href="#/conquistas">missões de hoje</a> e as conquistas. Tudo fica guardado neste aparelho.</p>
    </section>

    {#each slots as slot (slot)}
      <section class="bloco">
        <h2>{SLOT_NAMES[slot]}</h2>
        <ul class="grade itens">
          {#each SHOP_ITEMS.filter((i) => i.slot === slot) as item (item.id)}
            <li class="item" class:usando={emUso(item)}>
              <span class="amostra {slot}" data-item={item.id} style:--cor={AMOSTRA[item.id] ?? null} aria-hidden="true"></span>
              <span class="texto">
                <strong>{item.name}</strong>
                <small>{item.description}</small>
              </span>
              {#if emUso(item)}
                <span class="em-uso"><Icone nome="check" tamanho={16} /> Em uso</span>
              {:else if owns(item.id)}
                <button class="ui-botao" type="button" onclick={() => usar(item)}>Usar</button>
              {:else}
                <button class="ui-botao" type="button" disabled={wallet.diamonds < item.diamonds} onclick={() => comprarItem(item)}>
                  <Icone nome="diamante" tamanho={16} />{item.diamonds}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    {#if wallet.ledger.length}
      <section class="bloco">
        <h2>Histórico</h2>
        <ul class="historico">
          {#each wallet.ledger as l, i (i)}
            <li>
              <span>{l.reason}</span>
              <span class="delta" class:positivo={l.delta > 0}>{l.delta > 0 ? '+' : ''}{l.delta}</span>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  </div>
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
    max-width: 2400px;
    margin: 0 auto;
    padding: var(--e-4);
    padding-bottom: calc(var(--e-8) + var(--seguro-base));
  }

  h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  p {
    margin: 0 0 var(--e-3);
    color: var(--texto-2);
  }

  .saldo {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .botao-icone {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    color: var(--texto-2);
  }

  .botao-icone:hover {
    background: var(--elevado);
    color: var(--texto-1);
  }

  .saldo :global(svg) {
    color: var(--acento);
  }

  .nota {
    padding: var(--e-3) var(--e-4);
    border-radius: var(--raio-card);
    background: var(--elevado);
    color: var(--texto-1);
  }

  .cartao {
    display: grid;
    gap: var(--e-2);
    padding: var(--e-6) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    margin-bottom: var(--e-8);
  }

  .cartao > :global(.ui-botao) {
    justify-self: start;
  }

  .bonus {
    grid-template-columns: 1fr auto;
    align-items: center;
    border-color: color-mix(in srgb, var(--acento) 45%, var(--borda));
  }

  .bonus p {
    margin: 0;
  }

  .bloco {
    margin-bottom: var(--e-8);
  }

  .grade {
    display: grid;
    gap: var(--e-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .itens {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
  }

  .item {
    display: flex;
    align-items: center;
    gap: var(--e-3);
    padding: var(--e-3) var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .item.usando {
    border-color: var(--acento);
  }

  .texto {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .texto small {
    color: var(--texto-3);
  }

  .em-uso {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    color: var(--acento);
    font-size: var(--t-pequeno);
    font-weight: 600;
  }

  /* Swatches: a dot of colour, a bubble shape, a ring. */
  .amostra {
    flex: none;
    width: 40px;
    height: 40px;
  }

  .amostra.tema {
    border-radius: 50%;
    background: var(--cor);
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--texto-1) 15%, transparent);
  }

  .amostra.balao {
    height: 28px;
    border-radius: 14px 14px 4px 14px;
    background: var(--acento);
  }

  .amostra.balao[data-item='balao-nuvem'] {
    border-radius: 14px;
  }

  .amostra.balao[data-item='balao-carta'] {
    border-radius: 4px;
  }

  .amostra.balao[data-item='balao-contorno'] {
    background: transparent;
    border: 1.5px solid var(--acento);
  }

  .amostra.moldura {
    border-radius: 50%;
    border: 2px solid var(--acento);
    background: var(--elevado);
  }

  .amostra.moldura[data-item='moldura-dupla'] {
    border: 4px double var(--acento);
  }

  .amostra.moldura[data-item='moldura-dourada'] {
    border: 3px solid #c9a24a;
    box-shadow: 0 0 0 1px #6e5418;
  }

  .amostra.moldura[data-item='moldura-brilho'] {
    box-shadow: 0 0 10px 1px color-mix(in srgb, var(--acento) 70%, transparent);
  }

  .historico {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .historico li {
    display: flex;
    justify-content: space-between;
    gap: var(--e-3);
    padding: var(--e-2) 0;
    border-bottom: 1px solid var(--borda);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .delta {
    font-variant-numeric: tabular-nums;
    color: var(--texto-1);
  }

  .delta.positivo {
    color: var(--sucesso);
  }

  @media (max-width: 480px) {
    .bonus {
      grid-template-columns: 1fr;
    }
  }
</style>
