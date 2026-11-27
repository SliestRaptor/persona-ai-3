<script lang="ts">
  // Daily missions and achievements (6.0.0: counted and paid on the device).
  import { ACHIEVEMENTS, DAILY_MISSIONS } from '../economia/catalogo';
  import { achievementsView, dismissReward, missionsView, rewards, wallet } from '../economia/wallet.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';

  // Read again whenever the wallet changes.
  const conquistas = $derived.by(() => {
    void wallet.totalChat;
    void wallet.owned;
    void wallet.achievements;
    return achievementsView();
  });
  const missoes = $derived.by(() => {
    void wallet.today;
    void wallet.missionsPaid;
    return missionsView();
  });
  const estado = (id: string) => conquistas.find((a) => a.id === id);
  const feitas = $derived(conquistas.filter((a) => a.unlockedAt).length);
  const missoesFeitas = $derived(missoes.filter((m) => m.done).length);

  // Opening this screen means the person saw what was new.
  $effect(() => {
    while (rewards.length) dismissReward();
  });
</script>

<main class="tela">
  <Topo comVoltar titulo="Missões e conquistas">
    {#snippet acoes()}
      <a class="saldo" href="#/loja" aria-label={`${wallet.diamonds} diamantes, abrir a loja`}><Icone nome="diamante" tamanho={18} />{wallet.diamonds}</a>
    {/snippet}
  </Topo>

  <div class="conteudo">
    <h2>Missões de hoje</h2>
    <p class="resumo"><strong>{missoesFeitas}</strong> de {DAILY_MISSIONS.length}. Começam de novo amanhã, e cada uma paga uma vez por dia.</p>
    <ul class="grade">
      {#each DAILY_MISSIONS as m (m.id)}
        {@const e = missoes.find((x) => x.id === m.id)}
        {@const pct = e ? Math.round((e.progress / e.goal) * 100) : 0}
        <li class="conquista" class:feita={!!e?.done}>
          <span class="selo" aria-hidden="true"><Icone nome={e?.done ? 'check' : 'diamante'} tamanho={22} /></span>
          <span class="texto">
            <strong>{m.name}</strong>
            <small>{m.description}</small>
            {#if e?.done}
              <small class="pago">+{m.diamonds} diamantes</small>
            {:else}
              <span class="barra" role="progressbar" aria-valuemin={0} aria-valuemax={m.goal} aria-valuenow={e?.progress ?? 0} aria-label={`Progresso de ${m.name}`}>
                <span style:width={`${pct}%`}></span>
              </span>
              <small>{e?.progress ?? 0} de {m.goal} · vale {m.diamonds} diamantes</small>
            {/if}
          </span>
        </li>
      {/each}
    </ul>

    <h2>Conquistas</h2>
    <p class="resumo"><strong>{feitas}</strong> de {ACHIEVEMENTS.length}. Cada conquista paga diamantes na hora, uma vez só.</p>
    <ul class="grade">
      {#each ACHIEVEMENTS as a (a.id)}
        {@const e = estado(a.id)}
        {@const pct = e ? Math.round((e.progress / e.goal) * 100) : 0}
        <li class="conquista" class:feita={!!e?.unlockedAt}>
          <span class="selo" aria-hidden="true"><Icone nome={e?.unlockedAt ? 'trofeu' : 'diamante'} tamanho={22} /></span>
          <span class="texto">
            <strong>{a.name}</strong>
            <small>{a.description}</small>
            {#if e?.unlockedAt}
              <small class="pago">+{a.diamonds} diamantes</small>
            {:else}
              <span class="barra" role="progressbar" aria-valuemin={0} aria-valuemax={a.goal} aria-valuenow={e?.progress ?? 0} aria-label={`Progresso de ${a.name}`}>
                <span style:width={`${pct}%`}></span>
              </span>
              <small>{e?.progress ?? 0} de {a.goal} · vale {a.diamonds} diamantes</small>
            {/if}
          </span>
        </li>
      {/each}
    </ul>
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

  p {
    color: var(--texto-2);
  }

  h2 {
    margin: var(--e-6) 0 var(--e-1);
    color: var(--texto-1);
    font-family: var(--fonte-nome);
    font-size: var(--t-titulo);
    font-weight: 600;
  }

  h2:first-child {
    margin-top: 0;
  }

  .saldo {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    color: var(--texto-1);
    font-weight: 600;
    text-decoration: none;
    font-variant-numeric: tabular-nums;
  }

  .resumo strong {
    color: var(--texto-1);
    font-size: var(--t-titulo);
    font-family: var(--fonte-nome);
  }

  .grade {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
    gap: var(--e-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .conquista {
    display: flex;
    gap: var(--e-3);
    padding: var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .conquista.feita {
    border-color: color-mix(in srgb, var(--acento) 55%, var(--borda));
  }

  .selo {
    display: grid;
    place-items: center;
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--elevado);
    color: var(--texto-3);
  }

  .feita .selo {
    background: var(--acento);
    color: var(--sobre-acento);
  }

  .texto {
    display: grid;
    gap: var(--e-1);
    flex: 1;
    min-width: 0;
  }

  .texto small {
    color: var(--texto-3);
  }

  .texto .pago {
    color: var(--acento);
    font-weight: 600;
  }

  .barra {
    display: block;
    height: 6px;
    margin-top: var(--e-1);
    border-radius: var(--raio-pilula);
    background: var(--elevado);
    overflow: hidden;
  }

  .barra span {
    display: block;
    height: 100%;
    border-radius: inherit;
    background: var(--acento);
  }
</style>
