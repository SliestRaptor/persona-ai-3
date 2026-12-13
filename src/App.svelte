<script lang="ts">
  import SideNav from './componentes/SideNav.svelte';
  import { rota } from './estado/rota.svelte';
  import { sideNav } from './estado/sideNav.svelte';
  import Chat from './telas/Chat.svelte';
  import Config from './telas/Config.svelte';
  import Tutorial from './telas/Tutorial.svelte';
  import Editor from './telas/Editor.svelte';
  import Lista from './telas/Lista.svelte';
  import Memoria from './telas/Memoria.svelte';
  import Bemvindo from './telas/Bemvindo.svelte';
  import Voce from './telas/Voce.svelte';
  import Loja from './telas/Loja.svelte';
  import Conquistas from './telas/Conquistas.svelte';
  import Legal from './telas/Legal.svelte';
  import GroupChat from './telas/GroupChat.svelte';
  import GroupEditor from './telas/GroupEditor.svelte';
  import Scenes from './telas/Scenes.svelte';
  import SceneView from './telas/SceneView.svelte';
  import SceneEditor from './telas/SceneEditor.svelte';
  import SceneStart from './telas/SceneStart.svelte';
  import NovaConquista from './componentes/NovaConquista.svelte';
  import AgeGate from './componentes/AgeGate.svelte';
  import Tour from './componentes/Tour.svelte';
  import { closeTour, requestTour, tour } from './estado/tour.svelte';
  import { adultConfirmed, confirmAdult } from './estado/idade';
  import { applyLook, wallet } from './economia/wallet.svelte';
  import { adultOn } from './estado/config.svelte';
  import { tema } from './estado/tema.svelte';

  // The look bought in the shop (6.0.0: kept on the device, with the rest of the wallet).
  applyLook(wallet.equipped);

  // 6.1.0: the 18+ confirmation covers the app until it is given (the terms and privacy stay readable).
  let adult = $state(adultConfirmed());
  const gateOpen = $derived(!adult && rota.atual.tela !== 'termos' && rota.atual.tela !== 'privacidade');

  // 9.0.0: the +18 mode has its own palette ("Brasa no vinho", top of app.css). Turning it off removes the
  // attribute and the light or dark theme the person had comes back as it was.
  $effect(() => {
    const on = adultOn();
    const root = document.documentElement;
    if (on) root.dataset.modo = 'adulto';
    else delete root.dataset.modo;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', on ? '#140A0C' : tema.atual === 'escuro' ? '#120D11' : '#FBF4EA');
  });

  // 6.4.0: each screen shows its guided tour the first time it opens (after the 18+ question).
  $effect(() => {
    const screen = rota.atual.tela;
    if (!gateOpen) requestTour(screen);
  });

  // The welcome steps are a full-screen moment of their own: no side navigation there.
  const withNav = $derived(rota.atual.tela !== 'bemvindo');
</script>

<!-- Behind the 18+ question nothing can be reached, not even with the keyboard. -->
<div class="shell" class:com-lado={withNav} class:recolhida={sideNav.collapsed} inert={gateOpen}>
  {#if withNav}
    <div class="lado"><SideNav /></div>
  {/if}

  <div class="palco">
    <!-- 9.0.0: turning the +18 mode on or off rebuilds the screen, so no list keeps what belongs to the other side. -->
    {#key adultOn()}
      <!-- `{#key}` recria a tela ao mudar de personagem, para não herdar o estado do anterior. -->
      {#if rota.atual.tela === 'chat'}
        {#key rota.atual.personagemId}
          <Chat personagemId={rota.atual.personagemId} />
        {/key}
      {:else if rota.atual.tela === 'memoria'}
        {#key rota.atual.personagemId}
          <Memoria personagemId={rota.atual.personagemId} />
        {/key}
      {:else if rota.atual.tela === 'novo'}
        <Editor />
      {:else if rota.atual.tela === 'editar'}
        {#key rota.atual.personagemId}
          <Editor personagemId={rota.atual.personagemId} />
        {/key}
      {:else if rota.atual.tela === 'config'}
        <Config />
      {:else if rota.atual.tela === 'tutorial'}
        <Tutorial />
      {:else if rota.atual.tela === 'voce'}
        <Voce />
      {:else if rota.atual.tela === 'bemvindo'}
        <Bemvindo />
      {:else if rota.atual.tela === 'loja'}
        <Loja />
      {:else if rota.atual.tela === 'conquistas'}
        <Conquistas />
      {:else if rota.atual.tela === 'grupo'}
        {#key rota.atual.groupId}
          <GroupChat groupId={rota.atual.groupId} />
        {/key}
      {:else if rota.atual.tela === 'novogrupo'}
        <GroupEditor />
      {:else if rota.atual.tela === 'editargrupo'}
        {#key rota.atual.groupId}
          <GroupEditor groupId={rota.atual.groupId} />
        {/key}
      {:else if rota.atual.tela === 'cenas'}
        <Scenes />
      {:else if rota.atual.tela === 'cena'}
        {#key rota.atual.sceneId}
          <SceneView sceneId={rota.atual.sceneId} />
        {/key}
      {:else if rota.atual.tela === 'novacena'}
        <SceneEditor />
      {:else if rota.atual.tela === 'editarcena'}
        {#key rota.atual.sceneId}
          <SceneEditor sceneId={rota.atual.sceneId} />
        {/key}
      {:else if rota.atual.tela === 'jogarcena'}
        {#key `${rota.atual.sceneId}-${rota.atual.after}`}
          <SceneStart sceneId={rota.atual.sceneId} after={rota.atual.after} />
        {/key}
      {:else if rota.atual.tela === 'termos' || rota.atual.tela === 'privacidade'}
        {#key rota.atual.tela}
          <Legal pagina={rota.atual.tela} />
        {/key}
      {:else}
        <Lista />
      {/if}
    {/key}
  </div>
</div>

<NovaConquista />

{#if tour.active && !gateOpen}
  {#key tour.active}
    <Tour id={tour.active} onClose={closeTour} />
  {/key}
{/if}

{#if gateOpen}
  <AgeGate
    onConfirm={() => {
      confirmAdult();
      adult = true;
    }}
  />
{/if}

<style>
  .shell {
    height: 100%;
  }

  .palco {
    height: 100%;
    min-width: 0;
    overflow-y: auto;
  }

  .lado {
    display: none;
  }

  /* On a computer the navigation lives in a fixed side column instead of each screen's top bar. */
  @media (min-width: 1024px) {
    .shell.com-lado {
      display: grid;
      grid-template-columns: clamp(260px, 16vw, 340px) minmax(0, 1fr);
      transition: grid-template-columns 280ms var(--curva-movimento);
    }

    .shell.com-lado.recolhida {
      grid-template-columns: 72px minmax(0, 1fr);
    }

    .shell.com-lado .lado {
      display: block;
      height: 100%;
      min-height: 0;
    }
  }
</style>
