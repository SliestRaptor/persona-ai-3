<script lang="ts">
  // Criar e editar personagem, em 6 etapas. O que a pessoa digita vira rascunho
  // sozinho (volta se ela sair e reabrir). A IA ajuda campo a campo e, ao criar,
  // monta o resumo do personagem; se ela falhar, o personagem salva do mesmo jeito.
  import { onDestroy, onMount, untrack } from 'svelte';
  import { ErroIA } from '../ai/tipos';
  import Avatar from '../componentes/Avatar.svelte';
  import CampoComIA from '../componentes/CampoComIA.svelte';
  import ChangeEverything from '../componentes/ChangeEverything.svelte';
  import { recordSheetSaved } from '../economia/wallet.svelte';
  import { alterAll, AlterAllError } from '../servicos/alterAll';
  import Dialogo from '../componentes/Dialogo.svelte';
  import Icone from '../componentes/Icone.svelte';
  import Topo from '../componentes/Topo.svelte';
  import { segmentos } from '../ai/formato';
  import { GENRES, MAX_GENRES, genreById, phoneAllowed, type GenreId } from '../servicos/genres';
  import { NAME_STYLES, genderOf, randomName, styleForGenres, type NameStyle } from '../servicos/names';
  import { resolverNomes } from '../ai/prompt';
  import { apagarPersonagem, obterPersonagem, salvarPersonagem } from '../dados/repositorio';
  import { groupsWith } from '../dados/groups';
  import { completarPersona, type Fase, type Personagem, type TipoDeHistoria, type TopicoDeLore } from '../dados/tipos';
  import { adultOn, config, iaPronta, opcoesDeCriacao } from '../estado/config.svelte';
  import { autocorrect } from '../servicos/autocorrectDom';
  import { pegarImportado } from '../estado/importado';
  import { SO_GITHUB } from '../estado/loja';
  import { ir, voltar } from '../estado/rota.svelte';
  import { checarFoto, reduzirImagem } from '../moderacao/foto';
  import { descreverAchado, moderarCampos, type Achado } from '../moderacao/palavras';
  import { exportarPersonagem, nomeDoArquivoExportado } from '../servicos/arquivo';
  import { baixarTexto } from '../servicos/baixar';
  import { gerarCampo, gerarFases, GUIA_DE_CAMPO, LIMITE_DE_CAMPO, MAX_OPENING_IDEA, OPENING_SIZES, type CampoGeravel, type ModoDeCampo, type OpeningSize } from '../servicos/campos';
  import { cartaoDesatualizado, gerarPacote, MAX_TOPICOS_DE_LORE, summaryWords, type PackageProgress } from '../servicos/criacao';
  import CreatingScreen from '../componentes/CreatingScreen.svelte';
  import { withoutDashes } from '../ai/dashes';
  import { applyCanon, CanonError, createFromCanon, MAX_TWIST, MAX_WHO } from '../servicos/canon';
  import { applyDescription, createFromDescription, DescriptionError, MAX_DESCRIPTION, MIN_DESCRIPTION } from '../servicos/fromDescription';
  import { fichaDoPersonagem, fichaVazia, limparFicha, moderarFicha, pendenciasDaFicha, type Ficha } from '../servicos/ficha';
  import { apagarRascunho, gravarRascunho, lerRascunho, type Rascunho } from '../servicos/rascunho';
  import { FichaRecusada, gerarOQueFalta, salvarFicha, type SavePhase } from '../servicos/salvar';
  import { playSound } from '../servicos/sounds';
  import { ehCasal, NO_ROMANCE_UNDER, tooYoungForRomance } from '../servicos/relacionamento';
  import type { ComecoDoRelacionamento } from '../dados/tipos';
  import CharacterVoicePicker from '../componentes/CharacterVoicePicker.svelte';
  import { createCharacterImage, MAX_IMAGE_REQUEST, SD_DEFAULT_BASE, type ImageEngine } from '../ai/image/characterImage';
  import { isLocalModel } from '../ai/local/models';
  import { desktopApp } from '../servicos/desktop';
  import GostosField from '../componentes/GostosField.svelte';
  import { characterOutReason } from '../adult/eligibility';

  let { personagemId = null }: { personagemId?: number | null } = $props();

  const ETAPAS = ['Básico', 'Quem é', 'História', 'Lore', 'Opções', 'Revisar'] as const;

  // 7.4.0: how the two start the story (romance only).
  const COMECOS: { id: ComecoDoRelacionamento; nome: string; nota: string }[] = [
    { id: 'zero', nome: 'Do zero', nota: 'Se conhecem na história.' },
    { id: 'namorando', nome: 'Já namorando', nota: 'Namorados desde antes.' },
    { id: 'noivos', nome: 'Já noivos', nota: 'Casamento à vista.' },
    { id: 'casados', nome: 'Já casados', nota: 'Uma vida a dois.' },
  ];

  function escolherComeco(id: ComecoDoRelacionamento) {
    ficha.relacionamento.comeco = id === 'zero' ? undefined : id;
    // A couple has its own stages; rivalry does not fit it.
    if (id !== 'zero') ficha.relacionamento.rivalidade = false;
  }

  /** The opening as the chat will show it: the character's name, and "você" for the person. */
  const previewNames = (t: string) => resolverNomes(t, { nome: ficha.nome.trim() || 'o personagem' } as Personagem, completarPersona(undefined));
  const ULTIMA = ETAPAS.length - 1;

  // ---------- estado ----------
  // A tela é recriada a cada personagem (App.svelte usa {#key}), então o valor inicial basta.
  let idAtual = $state<number | null>(untrack(() => personagemId));
  let ficha = $state<Ficha>(fichaVazia());
  let original = $state<Ficha | null>(null);
  let baseline = $state(JSON.stringify(fichaVazia()));
  let etapa = $state(0);
  let carregou = $state(false);
  let naoAchou = $state(false);
  let rascunho = $state<Rascunho | null>(null);
  let avisosDeImportacao = $state<string[]>([]);
  let achados = $state<Achado[]>([]);
  // The age field is type="number": Svelte hands its value over as a number (or null), not text.
  let idadeTexto = $state<string | number | null>('');
  let salvoEm = $state(0);

  let gerandoCampo = $state<string | null>(null);
  let erros = $state<Record<string, string>>({});
  let anteriores = $state<Record<string, string>>({});
  let gerandoParte = $state<string | null>(null);

  type EstadoFoto = 'nenhuma' | 'verificando' | 'ok' | 'barrada' | 'nao-verificada';
  let foto = $state<{ estado: EstadoFoto; previa: string | null; pendente: string | null }>({ estado: 'nenhuma', previa: null, pendente: null });
  let erroDeFoto = $state('');
  let fotoVerificada: string | null = null;

  let salvando = $state(false);
  /** What the save is doing now (4.7.1): the person sees when the AI is writing the summary. */
  let savePhase = $state<{ phase: SavePhase; items: string[] } | null>(null);
  /** 4.8.0: how far the AI is, for the progress screen. */
  let createProgress = $state<PackageProgress | null>(null);
  /**
   * 4.8.0, the only thing about the summary on the review step: make it or not. Until the person
   * touches the box it follows the sheet (new character, no summary yet, or an outdated one: on).
   */
  let summaryChoice = $state<boolean | null>(null);
  /**
   * 4.9.0: the summary the AI just wrote, shown at the end of the creating screen to read and edit.
   * `next` is what the save would have done right away (open the chat, go back, or show what failed).
   */
  let review = $state<{ text: string; ai: string; speech: string; aiSpeech: string; error: string; saving: boolean; fresh: boolean; next: () => void } | null>(null);
  const summaryAuto = $derived(!idAtual || !ficha.cartao.trim() || (original != null && cartaoDesatualizado(original, ficha)));
  const makeSummary = $derived(summaryChoice ?? summaryAuto);
  /**
   * 5.0.0, the speech examples work like the summary: one box on the review step. On by itself when
   * the sheet has none; off, the person writes their own (optional) right below it.
   */
  let speechChoice = $state<boolean | null>(null);
  const speechAuto = $derived(!ficha.exemplosDeFala.trim());
  const makeSpeech = $derived(speechChoice ?? speechAuto);
  let erroAoSalvar = $state('');
  let recusa = $state<FichaRecusada | null>(null);
  let aposSalvar = $state<{ faltou: string[]; erro: string | null; nomeAjustado: boolean; foraDoModo?: string | null } | null>(null);
  let gerandoOQueFalta = $state(false);

  let confirmarSair = $state(false);
  let confirmarApagar = $state(false);
  /** 8.0.0: the groups this character is in, named in the delete warning. */
  let inGroups = $state<string[]>([]);

  async function askDelete() {
    inGroups = idAtual == null ? [] : (await groupsWith(idAtual)).map((g) => g.name);
    confirmarApagar = true;
  }

  const sujo = $derived(JSON.stringify(ficha) !== baseline);
  const editando = $derived(idAtual != null);
  const temChave = $derived(iaPronta());
  const pendencias = $derived(pendenciasDaFicha(ficha));
  // ---------- character that already exists (4.2.0) ----------
  let canonWho = $state('');
  let canonTwist = $state('');
  let canonRelationship = $state<TipoDeHistoria>('romance');
  let canonBusy = $state(false);
  let canonError = $state('');
  /** What the AI made, shown above the steps until the person saves or undoes. */
  let canonDone = $state<{ name: string; work: string; setting: string; notice: string; minor: boolean; age: number | null } | null>(null);
  let beforeCanon: Ficha | null = null;
  // ---------- character from a description (7.6.0) ----------
  let ideaText = $state('');
  let ideaRelationship = $state<TipoDeHistoria>('romance');
  let ideaBusy = $state(false);
  let ideaError = $state('');
  /** What the AI made, shown above the steps until the person saves or undoes. */
  let ideaDone = $state<{ name: string; notice: string; minor: boolean; age: number | null; start: string | null } | null>(null);
  let beforeIdea: Ficha | null = null;
  /** 7.6.1: which way of creating with the AI is open (only one at a time, none at first). */
  let aiPanel = $state<'descricao' | 'canon' | null>(null);
  function toggleAiPanel(p: 'descricao' | 'canon') {
    aiPanel = aiPanel === p ? null : p;
  }
  // ---------- change the whole character (4.7.0) ----------
  let alterBusy = $state(false);
  let alterError = $state('');
  /** What the last "Alterar o personagem todo" changed, shown until the person saves or undoes. */
  let alterDone = $state<{ changed: string[]; summary: string; notice: string } | null>(null);
  let beforeAlter: Ficha | null = null;
  const hasContent = $derived(!!(ficha.descricao.trim() || ficha.personalidade.trim()));

  // 7.9.0: the picture made by AI is on its way.
  let imgBusy = $state(false);
  const ocupado = $derived(gerandoCampo !== null || gerandoParte !== null || gerandoOQueFalta || canonBusy || alterBusy || ideaBusy || imgBusy);
  const menor = $derived(ficha.idade != null && ficha.idade < 18);
  // 9.0.1: with the +18 mode on, say right away (and after saving) why this sheet stays out of it, instead of
  // the character just vanishing from the list. Shown once there is a name, so a blank sheet is not scolded.
  const foraDoModo = $derived(adultOn() && ficha.nome.trim() ? characterOutReason(ficha as Personagem) : null);
  // 7.8.0: under 14 there is no romance at all; a sheet set to romance turns into friendship and adventure.
  const crianca = $derived(tooYoungForRomance(ficha));
  $effect(() => {
    if (crianca && ficha.tipoDeHistoria === 'romance') {
      ficha.tipoDeHistoria = 'ficcao';
      ficha.relacionamento.comeco = undefined;
    }
  });

  let controle: AbortController | null = null;

  // ---------- abrir ----------
  onMount(async () => {
    if (personagemId != null) {
      const p = await obterPersonagem(personagemId);
      if (!p) {
        naoAchou = true;
        carregou = true;
        return;
      }
      original = fichaDoPersonagem(p);
      ficha = fichaDoPersonagem(p);
      baseline = JSON.stringify(original);
      iniciarFoto(p.avatar);
    } else {
      const importado = pegarImportado();
      if (importado) {
        ficha = importado.ficha;
        avisosDeImportacao = importado.avisos;
        const imagem = ficha.avatar;
        ficha.avatar = null;
        if (imagem) void verificarFoto(imagem);
        carregou = true;
        idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
        conferir();
        return;
      }
    }
    idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
    const r = await lerRascunho(personagemId);
    if (r && JSON.stringify(r.ficha) !== baseline) rascunho = r;
    carregou = true;
  });

  function iniciarFoto(avatar: string | null) {
    fotoVerificada = avatar;
    foto = avatar ? { estado: 'ok', previa: avatar, pendente: null } : { estado: 'nenhuma', previa: null, pendente: null };
  }

  function usarRascunho() {
    if (!rascunho) return;
    ficha = { ...fichaVazia(), ...rascunho.ficha };
    etapa = Math.min(Math.max(rascunho.etapa, 0), ULTIMA);
    idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
    iniciarFoto(ficha.avatar);
    rascunho = null;
    conferir();
  }

  async function descartarRascunho() {
    rascunho = null;
    await apagarRascunho(idAtual);
  }

  // ---------- rascunho automático ----------
  let relogio: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (!carregou || rascunho) return;
    const instantaneo = JSON.stringify(ficha);
    const e = etapa;
    clearTimeout(relogio);
    if (instantaneo === baseline) return;
    relogio = setTimeout(() => {
      void gravarRascunho(idAtual, JSON.parse(instantaneo) as Ficha, e).then(() => (salvoEm = Date.now()));
      conferir();
    }, 1200);
    return () => clearTimeout(relogio);
  });

  async function guardarAgora() {
    clearTimeout(relogio);
    if (carregou && !rascunho && sujo) await gravarRascunho(idAtual, $state.snapshot(ficha) as Ficha, etapa);
  }

  onDestroy(() => {
    controle?.abort();
    clearTimeout(relogio);
    // Saiu por um caminho que não passou pelo botão (voltar do navegador): guarda o que ficou.
    if (carregou && !rascunho && sujo) void gravarRascunho(idAtual, $state.snapshot(ficha) as Ficha, etapa);
  });

  function aoFechar(e: BeforeUnloadEvent) {
    if (sujo) e.preventDefault();
  }

  // ---------- moderação ----------
  function conferir() {
    achados = moderarFicha(limparFicha($state.snapshot(ficha) as Ficha));
  }

  // ---------- idade ----------
  /** 4.7.1: it read idadeTexto.trim(), which breaks on a number, so the age never reached the sheet and "Criar personagem" stopped right there. */
  function mudouIdade(raw: unknown = idadeTexto) {
    const t = raw == null ? '' : String(raw).trim();
    const n = t === '' ? null : Number(t);
    ficha.idade = n !== null && Number.isFinite(n) && n >= 1 && n <= 999 ? Math.round(n) : null;
  }

  // ---------- foto ----------
  async function escolherFoto(ev: Event) {
    const entrada = ev.currentTarget as HTMLInputElement;
    const arquivo = entrada.files?.[0];
    entrada.value = '';
    if (!arquivo) return;
    erroDeFoto = '';
    if (!arquivo.type.startsWith('image/')) {
      erroDeFoto = 'Esse arquivo não é uma imagem.';
      return;
    }
    try {
      await verificarFoto(await reduzirImagem(arquivo));
    } catch {
      erroDeFoto = 'Não consegui abrir essa imagem. Tente outra.';
    }
  }

  async function verificarFoto(url: string, generated = false) {
    ficha.avatar = null;
    foto = { estado: 'verificando', previa: url, pendente: url };
    // 7.9.0: the franco cannot see images. A picture the app just drew (GPT's moderation, or SD with the
    // safe prompt and whatever filter the ComfyUI has) goes in without the check when the text AI is the franco.
    const o = opcoesDeCriacao();
    const r = generated && isLocalModel(o.modelo) ? ({ ok: true } as const) : await checarFoto(url, { nome: ficha.nome, papel: ficha.papel }, o);
    if (foto.pendente !== url) return; // a pessoa trocou de foto no meio
    if (r.ok) {
      ficha.avatar = url;
      fotoVerificada = url;
      foto = { estado: 'ok', previa: url, pendente: null };
    } else {
      foto = { estado: r.motivo === 'adulto' ? 'barrada' : 'nao-verificada', previa: null, pendente: r.motivo === 'adulto' ? null : url };
    }
  }

  function ficarSemFoto() {
    ficha.avatar = null;
    fotoVerificada = null;
    foto = { estado: 'nenhuma', previa: null, pendente: null };
    erroDeFoto = '';
  }

  // ---------- foto feita pela IA (7.9.0) ----------
  let imgOpen = $state(false);
  let imgPedido = $state('');
  let imgStage = $state<'prompt' | 'desenho' | null>(null);
  let imgErro = $state('');
  let imgCtrl: AbortController | null = null;
  const sdBridge = desktopApp()?.sd ?? null;
  // 9.0.0: in the +18 mode nothing goes to the key's AI, the picture included (only the local SD).
  const gptOk = $derived(!adultOn() && !!config.openai.trim());
  const sdOk = $derived(!!sdBridge && temChave);
  const motor = $derived<ImageEngine | null>(
    config.imagemMotor === 'sd' && sdOk ? 'sd' : config.imagemMotor === 'gpt' && gptOk ? 'gpt' : sdOk ? 'sd' : gptOk ? 'gpt' : null,
  );

  async function criarImagem() {
    if (imgBusy || !motor) return;
    const pedido = imgPedido.trim();
    imgErro = '';
    if (!pedido) {
      imgErro = 'Escreva como é a imagem que você quer.';
      return;
    }
    if (moderarCampos([{ campo: 'Pedido da imagem', texto: pedido }]).length) {
      imgErro = 'Esse pedido tem palavras que o app não aceita. Escreva de outro jeito.';
      return;
    }
    imgBusy = true;
    imgCtrl = new AbortController();
    try {
      const r = await createCharacterImage(
        motor,
        pedido,
        { nome: ficha.nome, papel: ficha.papel, idade: ficha.idade, genero: ficha.genero, aparencia: ficha.aparencia },
        { ...opcoesDeCriacao(), signal: imgCtrl.signal, sd: sdBridge, sdBase: config.sdUrl, onStage: (s) => (imgStage = s) },
      );
      if (imgCtrl.signal.aborted) return;
      const url = await reduzirImagem(r.imagem);
      imgOpen = false;
      erroDeFoto = '';
      await verificarFoto(url, true);
    } catch (e) {
      if (!imgCtrl?.signal.aborted) imgErro = mensagemDe(e);
    } finally {
      imgBusy = false;
      imgStage = null;
      imgCtrl = null;
    }
  }

  function cancelarImagem() {
    imgCtrl?.abort();
  }

  // ---------- IA: campo a campo ----------
  function opcoes() {
    return opcoesDeCriacao();
  }

  function mensagemDe(e: unknown): string {
    return e instanceof ErroIA || e instanceof Error ? e.message : 'Algo deu errado. Tente de novo.';
  }

  // 6.3.0: the size and the optional idea for the opening, chosen before asking the AI (not saved with the character).
  let openingSize = $state<OpeningSize>('media');
  let openingIdea = $state('');

  async function gerarDoCampo(campo: CampoGeravel, modo: ModoDeCampo, pedido = '') {
    if (ocupado) return;
    gerandoCampo = campo;
    erros[campo] = '';
    controle = new AbortController();
    try {
      const opening = campo === 'primeiraMensagem' ? { size: openingSize, idea: openingIdea } : undefined;
      const t = await gerarCampo(campo, $state.snapshot(ficha) as Ficha, modo, opcoes(), { signal: controle.signal, pedido, opening });
      if (!t) throw new Error('A IA não devolveu nada. Tente de novo.');
      if (moderarCampos([{ campo: GUIA_DE_CAMPO[campo].rotulo, texto: t }]).length) {
        erros[campo] = 'A IA escreveu algo que o app não aceita. Tente de novo.';
        return;
      }
      anteriores[campo] = ficha[campo];
      ficha[campo] = t;
      conferir();
    } catch (e) {
      erros[campo] = mensagemDe(e);
    } finally {
      gerandoCampo = null;
    }
  }

  async function createCanon() {
    if (ocupado || !canonWho.trim()) return;
    canonBusy = true;
    canonError = '';
    controle = new AbortController();
    try {
      const sheet = await createFromCanon({ who: canonWho, twist: canonTwist, relationship: canonRelationship }, opcoes(), { signal: controle.signal });
      const before = $state.snapshot(ficha) as Ficha;
      const next = applyCanon(before, sheet);
      if (moderarFicha(next).length) {
        canonError = 'A IA escreveu algo que o app não aceita. Tente de novo ou mude o pedido.';
        return;
      }
      beforeCanon = before;
      ficha = next;
      idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
      canonDone = { name: sheet.fields.nome, work: sheet.work, setting: sheet.setting, notice: sheet.notice, minor: sheet.minor, age: sheet.fields.idade };
      conferir();
      irParaEtapa(ULTIMA);
    } catch (e) {
      canonError = e instanceof CanonError ? e.message : mensagemDe(e);
    } finally {
      canonBusy = false;
    }
  }

  async function createIdea() {
    if (ocupado || ideaText.trim().length < MIN_DESCRIPTION) return;
    ideaBusy = true;
    ideaError = '';
    controle = new AbortController();
    try {
      const sheet = await createFromDescription({ description: ideaText, relationship: ideaRelationship, adult: adultOn() }, opcoes(), { signal: controle.signal });
      const before = $state.snapshot(ficha) as Ficha;
      const next = applyDescription(before, sheet);
      if (moderarFicha(next).length) {
        ideaError = 'A IA escreveu algo que o app não aceita. Tente de novo ou mude a descrição.';
        return;
      }
      beforeIdea = before;
      ficha = next;
      idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
      const startName = sheet.start ? COMECOS.find((c) => c.id === sheet.start)?.nome.toLowerCase() ?? null : null;
      ideaDone = { name: sheet.fields.nome, notice: sheet.notice, minor: sheet.minor, age: sheet.fields.idade, start: startName };
      conferir();
      irParaEtapa(ULTIMA);
    } catch (e) {
      ideaError = e instanceof DescriptionError ? e.message : mensagemDe(e);
    } finally {
      ideaBusy = false;
    }
  }

  function undoIdea() {
    if (beforeIdea) ficha = beforeIdea;
    idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
    beforeIdea = null;
    ideaDone = null;
    conferir();
    irParaEtapa(0);
  }

  async function runAlterAll(request: string) {
    if (ocupado) return;
    alterBusy = true;
    alterError = '';
    controle = new AbortController();
    try {
      mudouIdade();
      const before = $state.snapshot(ficha) as Ficha;
      const r = await alterAll(before, request, opcoes(), { signal: controle.signal });
      // A second change keeps the first "before", so one undo goes back to where the person started.
      beforeAlter = beforeAlter ?? before;
      ficha = r.ficha;
      idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
      alterDone = { changed: r.changed, summary: r.summary, notice: r.notice };
      conferir();
    } catch (e) {
      alterError = e instanceof AlterAllError ? e.message : mensagemDe(e);
    } finally {
      alterBusy = false;
    }
  }

  function undoAlter() {
    if (beforeAlter) ficha = beforeAlter;
    idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
    beforeAlter = null;
    alterDone = null;
    conferir();
  }

  function undoCanon() {
    if (beforeCanon) ficha = beforeCanon;
    idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
    beforeCanon = null;
    canonDone = null;
    conferir();
    irParaEtapa(0);
  }

  function desfazer(campo: CampoGeravel) {
    ficha[campo] = anteriores[campo] ?? '';
    delete anteriores[campo];
  }

  // ---------- IA: partes (tópicos, rituais, arco, cartão, fases) ----------
  type Parte = 'topicos' | 'rituais' | 'arco' | 'cartao' | 'fases';

  async function gerarParte(parte: Parte) {
    if (ocupado) return;
    gerandoParte = parte;
    erros[parte] = '';
    controle = new AbortController();
    try {
      const f = $state.snapshot(ficha) as Ficha;
      if (parte === 'fases') {
        const fases = await gerarFases(f, opcoes(), { signal: controle.signal });
        if (fases.length === 0) throw new Error('A IA não devolveu as fases. Tente de novo.');
        if (moderarFicha({ ...f, fases }).length) throw new Error('A IA escreveu algo que o app não aceita. Tente de novo.');
        ficha.fases = fases;
      } else {
        const pedidos = { cartao: parte === 'cartao', lore: parte === 'topicos', rituais: parte === 'rituais', arco: parte === 'arco' };
        const r = await gerarPacote(f, pedidos, opcoes(), { signal: controle.signal });
        if (r.erro) throw new Error(r.erro);
        const depois: Ficha = { ...f, cartao: r.cartao || f.cartao, topicosDeLore: r.topicos.length ? r.topicos : f.topicosDeLore, rituais: r.rituais.length ? r.rituais : f.rituais, arco: r.arco.length ? r.arco : f.arco };
        if (r.faltou.length) throw new Error('A IA não devolveu isso desta vez. Tente de novo.');
        if (moderarFicha(depois).length) throw new Error('A IA escreveu algo que o app não aceita. Tente de novo.');
        ficha.cartao = depois.cartao;
        ficha.topicosDeLore = depois.topicosDeLore;
        ficha.rituais = depois.rituais;
        ficha.arco = depois.arco;
      }
      conferir();
    } catch (e) {
      erros[parte] = mensagemDe(e);
    } finally {
      gerandoParte = null;
    }
  }

  // ---------- listas editáveis ----------
  const linhasDe = (v: string[]) => v.join('\n');
  const listaDeLinhas = (t: string, max: number) =>
    t
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, max);

  function novoTopico() {
    if (ficha.topicosDeLore.length >= MAX_TOPICOS_DE_LORE) return;
    ficha.topicosDeLore.push({ titulo: '', gatilhos: [], texto: '' } satisfies TopicoDeLore);
  }

  function gatilhosDe(texto: string): string[] {
    return texto
      .split(',')
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 8);
  }

  function novaFase() {
    if (ficha.fases.length >= 5) return;
    ficha.fases.push({ nome: '', texto: '', expressao: '', exemplos: '', gatilho: '' } satisfies Fase);
  }

  // ---------- navegação ----------
  function irParaEtapa(n: number) {
    etapa = Math.min(Math.max(n, 0), ULTIMA);
    conferir();
    document.querySelector('.corpo')?.scrollTo({ top: 0 });
  }

  async function sair() {
    confirmarSair = false;
    await guardarAgora();
    voltar();
  }

  function pedirSaida() {
    if (sujo && !aposSalvar) confirmarSair = true;
    else voltar();
  }

  // ---------- salvar ----------
  async function salvar() {
    if (salvando) return;
    erroAoSalvar = '';
    recusa = null;
    aposSalvar = null;
    mudouIdade();
    conferir();
    if (foto.estado === 'verificando') {
      erroAoSalvar = 'Espere a checagem da foto terminar.';
      return;
    }
    if (ficha.avatar && ficha.avatar !== fotoVerificada) {
      erroAoSalvar = 'A foto ainda não foi checada. Escolha de novo ou fique sem foto.';
      return;
    }
    salvando = true;
    savePhase = { phase: 'saving', items: [] };
    createProgress = null;
    controle = new AbortController();
    const summaryBefore = ficha.cartao.trim();
    const speechBefore = ficha.exemplosDeFala.trim();
    try {
      const r = await salvarFicha({
        ficha: $state.snapshot(ficha) as Ficha,
        id: idAtual,
        original: original ? ($state.snapshot(original) as Ficha) : null,
        ia: temChave ? opcoes() : null,
        signal: controle.signal,
        onPhase: (phase, items) => (savePhase = { phase, items }),
        onProgress: (p) => (createProgress = p),
        resumo: temChave ? makeSummary : undefined,
        falas: temChave ? makeSpeech : undefined,
      });
      summaryChoice = null;
      speechChoice = null;
      recordSheetSaved();
      const ehNovo = idAtual == null;
      // 6.8.0: a sparkle when a new character comes to life (not on every later edit).
      if (ehNovo) playSound('created');
      await apagarRascunho(idAtual);
      rascunho = null;
      clearTimeout(relogio);
      idAtual = r.personagem.id ?? null;
      original = fichaDoPersonagem(r.personagem);
      ficha = fichaDoPersonagem(r.personagem);
      baseline = JSON.stringify(ficha);
      idadeTexto = ficha.idade == null ? '' : String(ficha.idade);
      canonDone = null;
      beforeCanon = null;
      ideaDone = null;
      beforeIdea = null;
      alterDone = null;
      beforeAlter = null;
      const incompleto = r.faltou.length > 0 || r.erroDoPacote !== null;
      const out = adultOn() ? characterOutReason(r.personagem) : null;
      const next = () => {
        if (!incompleto && !r.nomeAjustado && !out) {
          if (ehNovo && idAtual != null) ir({ tela: 'chat', personagemId: idAtual });
          else voltar();
          return;
        }
        aposSalvar = { faltou: r.faltou, erro: r.erroDoPacote, nomeAjustado: r.nomeAjustado, foraDoModo: out };
        if (!out) etapa = ULTIMA;
      };
      const summary = r.personagem.cartao.trim();
      const speech = r.personagem.exemplosDeFala.trim();
      const newSummary = summary && summary !== summaryBefore ? r.personagem.cartao : '';
      const newSpeech = speech && speech !== speechBefore ? r.personagem.exemplosDeFala : '';
      // What the AI wrote in this save (summary, speech examples) is shown to read and edit before going on.
      if (newSummary || newSpeech) {
        review = { text: newSummary, ai: newSummary, speech: newSpeech, aiSpeech: newSpeech, error: '', saving: false, fresh: ehNovo, next };
        return;
      }
      next();
    } catch (e) {
      if (e instanceof FichaRecusada) recusa = e;
      else erroAoSalvar = mensagemDe(e);
    } finally {
      salvando = false;
      savePhase = null;
      createProgress = null;
    }
  }

  // ---------- "Acrescentar" and "Alterar" on the final screen (5.1.0) ----------
  let reviewWorking = $state<'cartao' | 'exemplosDeFala' | null>(null);
  /** The text before the last AI change of each field, for its "Desfazer". */
  let reviewBefore = $state<{ cartao?: string; exemplosDeFala?: string }>({});

  async function reviewAi(field: 'cartao' | 'exemplosDeFala', mode: 'acrescentar' | 'alterar', request: string) {
    if (!review || reviewWorking || review.saving) return;
    reviewWorking = field;
    review.error = '';
    controle = new AbortController();
    try {
      const current = field === 'cartao' ? review.text : review.speech;
      const sheet = { ...($state.snapshot(ficha) as Ficha), cartao: review.text, exemplosDeFala: review.speech };
      const t = await gerarCampo(field, sheet, mode, opcoes(), { signal: controle.signal, pedido: request });
      if (!t) throw new Error('A IA não devolveu nada. Tente de novo.');
      if (moderarCampos([{ campo: GUIA_DE_CAMPO[field].rotulo, texto: t }]).length) throw new Error('A IA escreveu algo que o app não aceita. Tente de novo.');
      if (!review) return;
      reviewBefore = { ...reviewBefore, [field]: current };
      if (field === 'cartao') review.text = t;
      else review.speech = t;
    } catch (e) {
      if (review) review.error = mensagemDe(e);
    } finally {
      reviewWorking = null;
    }
  }

  function reviewUndo(field: 'cartao' | 'exemplosDeFala') {
    const before = reviewBefore[field];
    if (!review || before === undefined) return;
    if (field === 'cartao') review.text = before;
    else review.speech = before;
    const { [field]: _gone, ...rest } = reviewBefore;
    reviewBefore = rest;
  }

  async function finishReview() {
    if (!review || review.saving) return;
    const text = review.text.trim();
    const speech = withoutDashes(review.speech.trim());
    const summaryChanged = !!review.ai && text !== review.ai.trim();
    const speechChanged = !!review.aiSpeech && speech !== review.aiSpeech.trim();
    if (summaryChanged || speechChanged) {
      if (summaryChanged && !text) {
        review.error = 'O resumo não pode ficar vazio. Escreva um ou volte ao texto da IA.';
        return;
      }
      const check = [summaryChanged && { campo: 'Resumo do personagem', texto: text }, speechChanged && { campo: 'Exemplos de fala', texto: speech }].filter((x) => !!x);
      if (moderarCampos(check).length) {
        review.error = 'O app não aceita esse texto. Tire o trecho ou volte ao texto da IA.';
        return;
      }
      review.saving = true;
      review.error = '';
      try {
        const changes = { ...(summaryChanged ? { cartao: text } : {}), ...(speechChanged ? { exemplosDeFala: speech } : {}) };
        const p = idAtual != null ? await obterPersonagem(idAtual) : null;
        if (p) await salvarPersonagem({ ...p, ...changes });
        Object.assign(ficha, changes);
        if (original) original = { ...original, ...changes };
        baseline = JSON.stringify(ficha);
      } catch (e) {
        review.saving = false;
        review.error = mensagemDe(e);
        return;
      }
    }
    const next = review.next;
    review = null;
    reviewBefore = {};
    next();
  }

  async function completar() {
    if (idAtual == null || ocupado) return;
    gerandoOQueFalta = true;
    erroAoSalvar = '';
    savePhase = { phase: 'ai', items: [] };
    createProgress = null;
    controle = new AbortController();
    try {
      const p = await obterPersonagem(idAtual);
      if (!p) return;
      const summaryBefore = p.cartao.trim();
      const r = await gerarOQueFalta(p, opcoes(), { signal: controle.signal, onProgress: (x) => (createProgress = x) });
      original = fichaDoPersonagem(r.personagem);
      ficha = fichaDoPersonagem(r.personagem);
      baseline = JSON.stringify(ficha);
      const after = r.descartado
        ? { faltou: [], erro: 'A IA escreveu algo que o app não aceita, então descartei. Tente de novo.', nomeAjustado: false }
        : { faltou: r.pacote.faltou, erro: r.pacote.erro, nomeAjustado: false };
      const summary = r.personagem.cartao.trim();
      if (!r.descartado && summary && summary !== summaryBefore) {
        review = { text: r.personagem.cartao, ai: r.personagem.cartao, speech: '', aiSpeech: '', error: '', saving: false, fresh: false, next: () => (aposSalvar = after) };
      } else {
        aposSalvar = after;
      }
    } catch (e) {
      erroAoSalvar = mensagemDe(e);
    } finally {
      gerandoOQueFalta = false;
      savePhase = null;
      createProgress = null;
    }
  }

  async function apagar() {
    confirmarApagar = false;
    if (idAtual == null) return;
    await apagarPersonagem(idAtual);
    await apagarRascunho(idAtual);
    baseline = JSON.stringify(ficha);
    ir({ tela: 'lista' });
  }

  async function exportar() {
    if (idAtual == null) return;
    const p = await obterPersonagem(idAtual);
    if (p) baixarTexto(nomeDoArquivoExportado(p.nome), exportarPersonagem(p), 'application/json');
  }

  const tipos: { id: TipoDeHistoria; nome: string; nota: string }[] = [
    { id: 'romance', nome: 'Romance', nota: 'A relação evolui: de desconhecidos até algo mais.' },
    { id: 'ficcao', nome: 'Amizade e aventura', nota: 'De estranhos a aliados e inseparáveis.' },
    { id: 'outro', nome: 'Sem relação', nota: 'A relação não muda ao longo da história.' },
  ];

  // Random name: the style follows the genres until the person picks one.
  let nameStyle = $state<NameStyle | 'auto'>('auto');
  const autoStyle = $derived(styleForGenres(ficha.genres ?? []));
  let rolls = $state(0);
  function rollName() {
    ficha.nome = randomName(nameStyle === 'auto' ? autoStyle : nameStyle, genderOf(ficha.genero), ficha.nome);
    rolls += 1;
  }

  function toggleGenre(id: GenreId) {
    const now = ficha.genres ?? [];
    if (now.includes(id)) ficha.genres = now.filter((g) => g !== id);
    else if (now.length < MAX_GENRES) ficha.genres = [...now, id];
  }

  function quando(t: number): string {
    const min = Math.round((Date.now() - t) / 60000);
    if (min < 1) return 'agora há pouco';
    if (min < 60) return `há ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `há ${h} h`;
    const d = Math.round(h / 24);
    return d === 1 ? 'ontem' : `há ${d} dias`;
  }
</script>

<svelte:window onbeforeunload={aoFechar} />

<main class="tela" use:autocorrect={() => config.autocorrect}>
  <Topo comVoltar={false} titulo={editando ? 'Editar personagem' : 'Novo personagem'}>
    {#snippet esquerda()}
      <button class="voltar" type="button" onclick={pedirSaida} aria-label="Voltar"><Icone nome="voltar" /></button>
      <h1 class="titulo-topo">{editando ? 'Editar personagem' : 'Novo personagem'}</h1>
    {/snippet}
  </Topo>

  {#if !carregou}
    <div class="corpo"></div>
  {:else if naoAchou}
    <div class="corpo">
      <p class="vazio">Não encontrei esse personagem. Ele pode ter sido apagado.</p>
      <a class="ui-botao" href="#/">Voltar para a lista</a>
    </div>
  {:else}
    <div class="area">
    <nav class="passos" data-tour="etapas" aria-label="Etapas">
      <p class="passo-atual">Etapa {etapa + 1} de {ETAPAS.length}: <strong>{ETAPAS[etapa]}</strong></p>
      <div class="barra">
        {#each ETAPAS as nome, i (nome)}
          <button type="button" class="segmento" class:feito={i < etapa} class:atual={i === etapa} onclick={() => irParaEtapa(i)} aria-label={`Ir para ${nome}`} aria-current={i === etapa ? 'step' : undefined}></button>
        {/each}
      </div>
      <!-- On a computer the steps are a list on the side, with their names. -->
      <ol class="lista-passos">
        {#each ETAPAS as nome, i (nome)}
          <li>
            <button type="button" class:feito={i < etapa} class:atual={i === etapa} onclick={() => irParaEtapa(i)} aria-current={i === etapa ? 'step' : undefined}>
              <span class="numero">{i + 1}</span>{nome}
            </button>
          </li>
        {/each}
      </ol>
    </nav>

    <div class="miolo">
    <div class="corpo">
      {#if rascunho}
        <div class="cartao-aviso">
          <strong>Você deixou um rascunho{rascunho.ficha.nome ? ` de ${rascunho.ficha.nome}` : ''}</strong>
          <span>Guardado {quando(rascunho.salvoEm)}. Quer continuar de onde parou?</span>
          <div class="botoes">
            <button class="ui-botao principal" type="button" onclick={usarRascunho}>Continuar o rascunho</button>
            <button class="ui-botao" type="button" onclick={descartarRascunho}>{editando ? 'Descartar alterações' : 'Começar do zero'}</button>
          </div>
        </div>
      {/if}

      {#if avisosDeImportacao.length}
        <div class="cartao-aviso">
          <strong>Importado de um arquivo</strong>
          {#each avisosDeImportacao as a (a)}<span>{a}</span>{/each}
          <span>Confira tudo antes de criar.</span>
        </div>
      {/if}

      {#if achados.length}
        <div class="cartao-aviso ruim" role="alert">
          <strong>O app não aceita este texto</strong>
          {#each achados as a (a.campo + a.categoria)}<span>{descreverAchado(a)}</span>{/each}
          <span>Tire ou troque o trecho para poder criar.</span>
        </div>
      {/if}

      {#if foraDoModo && !aposSalvar?.foraDoModo}
        <div class="cartao-aviso ruim" role="status">
          <strong>Fora do modo +18</strong>
          <span>Assim, {ficha.nome.trim()} não entra no modo +18 porque {foraDoModo}</span>
        </div>
      {/if}

      {#if aposSalvar}
        <div class="cartao-aviso" class:ruim={!!aposSalvar.erro || !!aposSalvar.foraDoModo}>
          <strong>Personagem salvo</strong>
          {#if aposSalvar.foraDoModo}<span>Mas {ficha.nome.trim()} ficou fora do modo +18 e não aparece nas listas enquanto o modo estiver ligado, porque {aposSalvar.foraDoModo} Nada foi apagado: corrija aqui e salve de novo.</span>{/if}
          {#if aposSalvar.nomeAjustado}<span>Já havia alguém com esse nome, então ele ficou como "{ficha.nome}".</span>{/if}
          {#if aposSalvar.erro}<span>{aposSalvar.erro}</span>{/if}
          {#if aposSalvar.faltou.length}
            <span>Não consegui gerar: {aposSalvar.faltou.join(', ')}. O personagem funciona assim mesmo; você pode gerar isso depois.</span>
          {/if}
          <div class="botoes">
            {#if aposSalvar.faltou.length && temChave}
              <button class="ui-botao principal" type="button" onclick={completar} disabled={ocupado}>{gerandoOQueFalta ? 'Gerando...' : 'Gerar o que falta'}</button>
            {/if}
            {#if idAtual != null && !aposSalvar.foraDoModo}<a class="ui-botao" href={`#/chat/${idAtual}`}>Ir conversar</a>{/if}
          </div>
        </div>
      {/if}

      {#if canonDone}
        <div class="canon-feito" role="status">
          <strong>Ficha de {canonDone.name}{canonDone.work ? `, de ${canonDone.work}` : ''}, feita pela IA</strong>
          {#if canonDone.setting}<span><strong>Cenário:</strong> {canonDone.setting}</span>{/if}
          <span>Ela usou o que sabe da obra e pode errar detalhes. Confira cada etapa antes de criar.</span>
          {#if canonDone.minor}
            <span>Na obra, {canonDone.name} tem {canonDone.age} anos: a história ficou como amizade e aventura, sem romance.</span>
          {:else if canonDone.notice}
            <span>{canonDone.notice}</span>
          {/if}
          <button class="ui-botao" type="button" onclick={undoCanon}>Desfazer</button>
        </div>
      {/if}

      {#if ideaDone}
        <div class="canon-feito" role="status">
          <strong>{ideaDone.name}, criado pela IA a partir da sua descrição</strong>
          {#if ideaDone.start}<span>Na história, os dois começam {ideaDone.start}.</span>{/if}
          {#if ideaDone.minor}
            <span>Pela descrição, {ideaDone.name} tem {ideaDone.age} anos: a história ficou como amizade e aventura, sem romance.</span>
          {:else if ideaDone.notice}
            <span>{ideaDone.notice}</span>
          {/if}
          <span>Confira as etapas antes de criar. O resumo, os tópicos de lore, os rituais e os passos do objetivo são feitos ao criar.</span>
          <button class="ui-botao" type="button" onclick={undoIdea}>Desfazer</button>
        </div>
      {/if}

      {#if alterDone}
        <div class="canon-feito" role="status">
          <strong>Personagem alterado pela IA</strong>
          {#if alterDone.summary}<span>{alterDone.summary}</span>{/if}
          <span><strong>Mudou:</strong> {alterDone.changed.join(', ')}.</span>
          {#if alterDone.notice}<span>{alterDone.notice}</span>{/if}
          <span>Confira as etapas antes de salvar. O resumo do personagem é refeito ao salvar.</span>
          <button class="ui-botao" type="button" onclick={undoAlter}>Desfazer</button>
        </div>
      {/if}

      {#if hasContent}
        <ChangeEverything canUse={temChave} busy={ocupado && !alterBusy} working={alterBusy} error={alterError} onAlter={runAlterAll} />
      {/if}

      <!-- ===== 1. Básico ===== -->
      {#if etapa === 0}
        {#if !editando}
          <!-- 7.6.1: one small card; each way of creating with the AI opens only when chosen. -->
          <section class="canon ia-criar">
            <h2>Criar com IA</h2>
            <div class="ia-escolhas">
              <button class="ia-escolha" class:ativa={aiPanel === 'descricao'} type="button" aria-expanded={aiPanel === 'descricao'} aria-controls="e-ia-descricao" data-tour="descricao" onclick={() => toggleAiPanel('descricao')}>
                <Icone nome="magia" tamanho={20} />
                <span><strong>Pela descrição</strong><small>Do seu jeito</small></span>
              </button>
              <button class="ia-escolha" class:ativa={aiPanel === 'canon'} type="button" aria-expanded={aiPanel === 'canon'} aria-controls="e-ia-canon" data-tour="canon" onclick={() => toggleAiPanel('canon')}>
                <Icone nome="livro" tamanho={20} />
                <span><strong>Que já existe</strong><small>De uma obra</small></span>
              </button>
            </div>

            {#if aiPanel === 'descricao'}
              <div class="ia-painel" id="e-ia-descricao">
                <p class="ui-ajuda">Conte como é o personagem, do seu jeito. A IA cria ele inteiro de uma vez: nome, ficha, falas, primeira mensagem, lore e fases. Você confere antes de criar.</p>
                <label class="ui-rotulo" for="e-ideia">Como ele é</label>
                <textarea id="e-ideia" class="ui-campo" rows="4" bind:value={ideaText} maxlength={MAX_DESCRIPTION} placeholder="uma bruxa ranzinza que mora em cima de uma livraria velha, odeia visitas e finge não gostar de mim..." disabled={ideaBusy}></textarea>
                {#if ideaText.length > MAX_DESCRIPTION - 300}<p class="ui-ajuda">{ideaText.length} de {MAX_DESCRIPTION} caracteres</p>{/if}
                <div class="canon-relacao" role="radiogroup" aria-label="Relação na história">
                  {#each tipos as tp (tp.id)}
                    <button class="pilula" class:ativa={ideaRelationship === tp.id} type="button" role="radio" aria-checked={ideaRelationship === tp.id} onclick={() => (ideaRelationship = tp.id)} disabled={ideaBusy}>{tp.nome}</button>
                  {/each}
                </div>
                <button class="ui-botao principal" type="button" onclick={createIdea} disabled={!temChave || ideaText.trim().length < MIN_DESCRIPTION || ocupado}>
                  <Icone nome="magia" tamanho={18} />{ideaBusy ? 'Criando o personagem...' : 'Gerar personagem inteiro'}
                </button>
                {#if ideaError}<p class="ui-erro" role="alert">{ideaError}</p>{/if}
              </div>
            {:else if aiPanel === 'canon'}
              <div class="ia-painel" id="e-ia-canon">
                <p class="ui-ajuda">De um anime, jogo, livro, filme ou série. A IA monta a ficha inteira com o que sabe da obra, e você confere antes de criar.</p>
                <label class="ui-rotulo" for="e-canon-quem">Quem é</label>
                <input id="e-canon-quem" data-sem-corretor class="ui-campo" type="text" bind:value={canonWho} maxlength={MAX_WHO} placeholder="Makima, de Chainsaw Man" autocomplete="off" disabled={canonBusy} />
                <label class="ui-rotulo" for="e-canon-jeito">Do seu jeito (opcional)</label>
                <textarea id="e-canon-jeito" class="ui-campo" rows="3" bind:value={canonTwist} maxlength={MAX_TWIST} placeholder="como colega de faculdade, depois do fim da história..." disabled={canonBusy}></textarea>
                {#if canonTwist.length > MAX_TWIST - 200}<p class="ui-ajuda">{canonTwist.length} de {MAX_TWIST} caracteres</p>{/if}
                <div class="canon-relacao" role="radiogroup" aria-label="Relação na história">
                  {#each tipos as tp (tp.id)}
                    <button class="pilula" class:ativa={canonRelationship === tp.id} type="button" role="radio" aria-checked={canonRelationship === tp.id} onclick={() => (canonRelationship = tp.id)} disabled={canonBusy}>{tp.nome}</button>
                  {/each}
                </div>
                <button class="ui-botao principal" type="button" onclick={createCanon} disabled={!temChave || !canonWho.trim() || ocupado}>
                  <Icone nome="magia" tamanho={18} />{canonBusy ? 'Montando a ficha...' : 'Criar com IA'}
                </button>
                {#if canonError}<p class="ui-erro" role="alert">{canonError}</p>{/if}
              </div>
            {/if}
            {#if !temChave}<p class="ui-ajuda">Para usar a IA, coloque a sua chave ou baixe uma IA grátis nas configurações.</p>{/if}
          </section>
          <p class="ou">ou crie do zero</p>
        {/if}
        <section>
          <h2>Quem vai aparecer na conversa</h2>

          <div class="foto-area">
            <Avatar nome={ficha.nome || '?'} tamanho={88} imagem={foto.previa} />
            <div class="foto-botoes">
              <label class="ui-botao" class:desligado={foto.estado === 'verificando'}>
                <Icone nome="camera" tamanho={18} />
                {foto.estado === 'ok' || foto.estado === 'verificando' ? 'Trocar foto' : 'Escolher foto'}
                <input class="escondido" type="file" accept="image/*" onchange={escolherFoto} disabled={foto.estado === 'verificando'} />
              </label>
              <button class="ui-botao" type="button" aria-expanded={imgOpen} aria-controls="img-ia" onclick={() => (imgOpen = !imgOpen)} disabled={foto.estado === 'verificando'}>
                <Icone nome="magia" tamanho={18} />Foto com IA
              </button>
              {#if foto.estado === 'ok'}
                <button class="ui-botao" type="button" onclick={ficarSemFoto}>Tirar foto</button>
              {/if}
            </div>
          </div>

          {#if imgOpen}
            <div class="img-ia" id="img-ia" role="group" aria-labelledby="img-ia-titulo">
              <strong id="img-ia-titulo">Criar a foto com IA</strong>
              <label class="ui-rotulo" for="img-pedido">Como é a imagem</label>
              <textarea id="img-pedido" class="ui-campo" rows="3" maxlength={MAX_IMAGE_REQUEST} bind:value={imgPedido} disabled={imgBusy} placeholder="Ex.: garota de cabelo prateado curto e olhos verdes, casaco de couro, sorriso de canto, de noite na cidade"></textarea>
              <p class="ui-rotulo" id="img-motor">Quem desenha</p>
              <div class="tipos curtos motores" role="radiogroup" aria-labelledby="img-motor">
                <button class="tipo" class:ativa={motor === 'sd'} type="button" role="radio" aria-checked={motor === 'sd'} disabled={!sdOk || imgBusy} onclick={() => (config.imagemMotor = 'sd')}>
                  <strong>Stable Diffusion</strong>
                  <span>{sdBridge ? 'Animagine, no seu PC, pelo ComfyUI.' : 'Só no app de janela, no computador.'}</span>
                </button>
                <button class="tipo" class:ativa={motor === 'gpt'} type="button" role="radio" aria-checked={motor === 'gpt'} disabled={!gptOk || imgBusy} onclick={() => (config.imagemMotor = 'gpt')}>
                  <strong>GPT</strong>
                  <span>{gptOk ? 'Com a sua chave da OpenAI.' : 'Precisa da chave da OpenAI.'}</span>
                </button>
              </div>
              {#if motor === 'sd'}
                <p class="ui-ajuda">A IA que escreve transforma o seu pedido nas tags que o Animagine entende. Precisa do ComfyUI aberto, com o modelo animagine-xl-4.0.</p>
                <details class="img-endereco">
                  <summary>Endereço do ComfyUI</summary>
                  <input class="ui-campo" type="url" bind:value={config.sdUrl} placeholder={SD_DEFAULT_BASE} autocomplete="off" disabled={imgBusy} />
                </details>
              {:else if !motor}
                <p class="ui-ajuda">Para criar a foto, coloque a sua chave da OpenAI nas configurações{sdBridge ? ', ou uma IA para escrever o prompt do Stable Diffusion' : ''}.</p>
              {/if}
              {#if imgBusy}
                <p class="ui-ajuda" role="status">{imgStage === 'prompt' ? 'Escrevendo o prompt...' : 'Desenhando...'}</p>
              {/if}
              {#if imgErro}<p class="ui-erro" role="alert">{imgErro}</p>{/if}
              <div class="botoes">
                {#if imgBusy}
                  <button class="ui-botao" type="button" onclick={cancelarImagem}>Cancelar</button>
                {:else}
                  <button class="ui-botao principal" type="button" onclick={criarImagem} disabled={!motor || !imgPedido.trim()}><Icone nome="magia" tamanho={18} />Criar imagem</button>
                  <button class="ui-botao" type="button" onclick={() => (imgOpen = false)}>Fechar</button>
                {/if}
              </div>
            </div>
          {/if}

          {#if foto.estado === 'verificando'}
            <p class="ui-ajuda" role="status">Checando a foto...</p>
          {:else if foto.estado === 'barrada'}
            <div class="balao" role="alert">
              <strong>Essa foto não passou na checagem</strong>
              <span>A checagem é automática e pode errar. Escolha outra foto ou continue sem foto.</span>
              <div class="botoes">
                <label class="ui-botao"><Icone nome="camera" tamanho={18} />Escolher outra<input class="escondido" type="file" accept="image/*" onchange={escolherFoto} /></label>
                <button class="ui-botao" type="button" onclick={ficarSemFoto}>Ficar sem foto</button>
              </div>
            </div>
          {:else if foto.estado === 'nao-verificada'}
            <div class="balao" role="alert">
              <strong>Não consegui checar essa foto agora</strong>
              <span>Falta a chave de API, a internet falhou ou a imagem não abriu. A foto só entra depois de checada.</span>
              <div class="botoes">
                {#if foto.pendente}<button class="ui-botao" type="button" onclick={() => foto.pendente && verificarFoto(foto.pendente)}>Tentar de novo</button>{/if}
                <button class="ui-botao" type="button" onclick={ficarSemFoto}>Ficar sem foto</button>
              </div>
            </div>
          {:else}
            <p class="ui-ajuda">A foto fica só neste aparelho. Uma checagem automática olha a imagem antes de aceitar, e pode errar.</p>
          {/if}
          {#if erroDeFoto}<p class="ui-erro" role="alert">{erroDeFoto}</p>{/if}

          <label class="ui-rotulo" for="e-nome">Nome</label>
          <div class="nome-linha">
            {#key rolls}<input id="e-nome" data-sem-corretor class="ui-campo" class:sorteado={rolls > 0} type="text" bind:value={ficha.nome} maxlength="40" autocomplete="off" />{/key}
            <button class="ui-botao sortear" type="button" onclick={rollName} title="Sortear um nome">{#key rolls}<span class="dado" class:rolou={rolls > 0}><Icone nome="dado" tamanho={18} /></span>{/key}Sortear</button>
          </div>
          <div class="nome-estilo">
            <label class="ui-ajuda" for="e-nome-estilo">Estilo do nome sorteado</label>
            <select id="e-nome-estilo" class="ui-campo" bind:value={nameStyle}>
              <option value="auto">Combina com o gênero ({NAME_STYLES.find((s) => s.id === autoStyle)?.name})</option>
              {#each NAME_STYLES as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
            </select>
          </div>

          <CampoComIA id="e-papel" semMaiuscula rotulo="Papel (uma linha embaixo do nome)" curto bind:valor={ficha.papel} maxlength={80} placeholder="estudante de arquitetura" podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'papel'} erro={erros.papel} aoGerar={(m) => gerarDoCampo('papel', m)} aoDesfazer={anteriores.papel !== undefined ? () => desfazer('papel') : undefined} />

          <div class="duas">
            <div>
              <label class="ui-rotulo" for="e-idade">Idade</label>
              <input id="e-idade" class="ui-campo" type="number" inputmode="numeric" min="1" max="999" bind:value={idadeTexto} oninput={(e) => mudouIdade(e.currentTarget.value)} />
            </div>
            <div>
              <label class="ui-rotulo" for="e-genero">Gênero</label>
              <input id="e-genero" class="ui-campo" type="text" bind:value={ficha.genero} maxlength="40" autocomplete="off" />
            </div>
          </div>
          {#if crianca}
            <p class="ui-ajuda">Com menos de {NO_ROMANCE_UNDER} anos, a história não tem romance nenhum: fica de amizade e aventura.</p>
          {:else if menor}
            <p class="ui-ajuda">Com menos de 18 anos, o app nunca faz cena romântica com contato nem sensual com este personagem.</p>
          {/if}
        </section>

        <!-- ===== 2. Quem é ===== -->
      {:else if etapa === 1}
        <section>
          <h2>Quem é essa pessoa</h2>
          <p class="ui-ajuda">Use {'{char}'} no lugar do nome do personagem e {'{user}'} no lugar do nome de quem conversa. Preencha o que quiser e peça à IA o resto.</p>
          <CampoComIA id="e-desc" rotulo="Descrição" linhas={5} bind:valor={ficha.descricao} maxlength={3000} ajuda={'Quem é, de onde conhece {user}, o que existe entre os dois agora.'} podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'descricao'} erro={erros.descricao} aoGerar={(m) => gerarDoCampo('descricao', m)} aoAcrescentar={(p) => gerarDoCampo('descricao', 'acrescentar', p)} aoAlterar={(p) => gerarDoCampo('descricao', 'alterar', p)} aoDesfazer={anteriores.descricao !== undefined ? () => desfazer('descricao') : undefined} />
          <CampoComIA id="e-pers" rotulo="Personalidade" linhas={5} bind:valor={ficha.personalidade} maxlength={3000} ajuda="Jeito de falar, contradições, o que esconde, uma mania." podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'personalidade'} erro={erros.personalidade} aoGerar={(m) => gerarDoCampo('personalidade', m)} aoAcrescentar={(p) => gerarDoCampo('personalidade', 'acrescentar', p)} aoAlterar={(p) => gerarDoCampo('personalidade', 'alterar', p)} aoDesfazer={anteriores.personalidade !== undefined ? () => desfazer('personalidade') : undefined} />
          <CampoComIA id="e-apar" rotulo="Aparência" linhas={3} bind:valor={ficha.aparencia} maxlength={1500} podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'aparencia'} erro={erros.aparencia} aoGerar={(m) => gerarDoCampo('aparencia', m)} aoAcrescentar={(p) => gerarDoCampo('aparencia', 'acrescentar', p)} aoAlterar={(p) => gerarDoCampo('aparencia', 'alterar', p)} aoDesfazer={anteriores.aparencia !== undefined ? () => desfazer('aparencia') : undefined} />
          {#if adultOn()}
            <GostosField idPrefix="e" whose="personagem" bind:value={ficha.gostos} />
            {#if foraDoModo}<p class="ui-erro" role="status">Assim, fica fora do modo +18: {foraDoModo}</p>{/if}
          {/if}
        </section>

        <!-- ===== 3. História ===== -->
      {:else if etapa === 2}
        <section>
          <h2>A história</h2>
          <p class="ui-rotulo">Relação</p>
          <div class="tipos" role="radiogroup" aria-label="Relação na história">
            {#each tipos as t (t.id)}
              <button class="tipo" class:ativa={ficha.tipoDeHistoria === t.id} type="button" role="radio" aria-checked={ficha.tipoDeHistoria === t.id} disabled={crianca && t.id === 'romance'} onclick={() => (ficha.tipoDeHistoria = t.id)}>
                <strong>{t.nome}</strong>
                <span>{t.nota}</span>
              </button>
            {/each}
          </div>

          {#if ficha.tipoDeHistoria === 'romance'}
            <!-- 7.4.0: a couple from before the story -->
            <p class="ui-rotulo" id="e-comeco">Como os dois começam</p>
            <div class="tipos curtos" role="radiogroup" aria-labelledby="e-comeco">
              {#each COMECOS as c (c.id)}
                <button class="tipo" class:ativa={(ficha.relacionamento.comeco ?? 'zero') === c.id} type="button" role="radio" aria-checked={(ficha.relacionamento.comeco ?? 'zero') === c.id} onclick={() => escolherComeco(c.id)}>
                  <strong>{c.nome}</strong>
                  <span>{c.nota}</span>
                </button>
              {/each}
            </div>
          {/if}

          <p class="ui-rotulo">Gênero (até {MAX_GENRES})</p>
          <p class="ui-ajuda">O gênero manda no clima de toda resposta: comédia é sempre engraçada, terror é sempre sério e assustador. Pode misturar.</p>
          <div class="generos" role="group" aria-label="Gêneros da história">
            {#each GENRES as g (g.id)}
              {@const on = (ficha.genres ?? []).includes(g.id)}
              <button class="genero" class:ativa={on} type="button" aria-pressed={on} disabled={!on && (ficha.genres ?? []).length >= MAX_GENRES} onclick={() => toggleGenre(g.id)} title={g.note}>
                <strong>{g.name}</strong>
                <span>{g.note}</span>
              </button>
            {/each}
          </div>

          <div class="abertura-ia">
            <p class="ui-rotulo" id="e-abertura-tamanho">Tamanho da primeira mensagem</p>
            <div class="tipos curtos" role="radiogroup" aria-labelledby="e-abertura-tamanho">
              {#each Object.entries(OPENING_SIZES) as [id, s] (id)}
                <button class="tipo" class:ativa={openingSize === id} type="button" role="radio" aria-checked={openingSize === id} onclick={() => (openingSize = id as OpeningSize)}>
                  <strong>{s.label}</strong>
                  <span>{s.note}</span>
                </button>
              {/each}
            </div>
            <label class="ui-rotulo" for="e-abertura-ideia">Ideia para a cena (opcional)</label>
            <textarea id="e-abertura-ideia" class="ui-campo" rows="3" maxlength={MAX_OPENING_IDEA} bind:value={openingIdea} placeholder="os dois ficam presos no elevador do prédio; ela acha que {'{user}'} é o vizinho barulhento"></textarea>
            <p class="ui-ajuda">O tamanho e a ideia valem quando a IA escreve ou aprimora a primeira mensagem. Sem ideia, ela inventa a cena a partir da ficha.</p>
          </div>

          <CampoComIA id="e-primeira" rotulo="Primeira mensagem" linhas={8} bind:valor={ficha.primeiraMensagem} maxlength={LIMITE_DE_CAMPO.primeiraMensagem} ajuda={'A cena que abre a história: o mundo, quem {user} é ali, como os dois se conhecem e como o personagem está com {user} no começo (o que ele passa a sentir depois fica para depois). Nunca escreva falas de {user}.'} podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'primeiraMensagem'} erro={erros.primeiraMensagem} aoGerar={(m) => gerarDoCampo('primeiraMensagem', m)} aoAcrescentar={(p) => gerarDoCampo('primeiraMensagem', 'acrescentar', p)} aoAlterar={(p) => gerarDoCampo('primeiraMensagem', 'alterar', p)} aoDesfazer={anteriores.primeiraMensagem !== undefined ? () => desfazer('primeiraMensagem') : undefined} />

          <CampoComIA id="e-obj" rotulo="Objetivo (opcional)" curto bind:valor={ficha.objetivo} maxlength={200} ajuda={'O que quem conversa quer alcançar nesta história, como "Conquistar o coração de {char}".'} podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'objetivo'} erro={erros.objetivo} aoGerar={(m) => gerarDoCampo('objetivo', m)} aoDesfazer={anteriores.objetivo !== undefined ? () => desfazer('objetivo') : undefined} />

          {#if ficha.objetivo.trim()}
            <div class="cabeca-lista">
              <label class="ui-rotulo" for="e-arco">Passos do objetivo (um por linha)</label>
              <button class="gerar" type="button" disabled={!temChave || ocupado} onclick={() => gerarParte('arco')}><Icone nome="magia" tamanho={16} />{gerandoParte === 'arco' ? 'Escrevendo...' : ficha.arco.length ? 'Refazer' : 'Gerar'}</button>
            </div>
            <textarea id="e-arco" class="ui-campo" rows="5" value={linhasDe(ficha.arco)} onchange={(e) => (ficha.arco = listaDeLinhas(e.currentTarget.value, 6))} placeholder="Se ficar vazio, a IA monta os passos ao criar."></textarea>
            {#if erros.arco}<p class="ui-erro" role="alert">{erros.arco}</p>{/if}
          {/if}

          {#if ficha.tipoDeHistoria === 'romance'}
            <div class="cabeca-lista">
              <label class="ui-rotulo" for="e-rituais">Rituais do casal (um por linha)</label>
              <button class="gerar" type="button" disabled={!temChave || ocupado} onclick={() => gerarParte('rituais')}><Icone nome="magia" tamanho={16} />{gerandoParte === 'rituais' ? 'Escrevendo...' : ficha.rituais.length ? 'Refazer' : 'Gerar'}</button>
            </div>
            <textarea id="e-rituais" class="ui-campo" rows="4" value={linhasDe(ficha.rituais)} onchange={(e) => (ficha.rituais = listaDeLinhas(e.currentTarget.value, 4))} placeholder="Hábitos pequenos dos dois. Se ficar vazio, a IA sugere ao criar."></textarea>
            {#if erros.rituais}<p class="ui-erro" role="alert">{erros.rituais}</p>{/if}
          {/if}
        </section>

        <!-- ===== 4. Lore ===== -->
      {:else if etapa === 3}
        <section>
          <h2>Lore</h2>
          <CampoComIA id="e-lore" rotulo="O mundo e a história por trás" linhas={8} bind:valor={ficha.lore} maxlength={12000} ajuda="Lugares, pessoas, fatos do passado, regras do mundo. Opcional." podeGerar={temChave} {ocupado} gerando={gerandoCampo === 'lore'} erro={erros.lore} aoGerar={(m) => gerarDoCampo('lore', m)} aoAcrescentar={(p) => gerarDoCampo('lore', 'acrescentar', p)} aoAlterar={(p) => gerarDoCampo('lore', 'alterar', p)} aoDesfazer={anteriores.lore !== undefined ? () => desfazer('lore') : undefined} />

          <div class="cabeca-lista">
            <p class="ui-rotulo">Tópicos de lore ({ficha.topicosDeLore.length} de {MAX_TOPICOS_DE_LORE})</p>
            <button class="gerar" type="button" disabled={!temChave || ocupado || !ficha.lore.trim()} onclick={() => gerarParte('topicos')}><Icone nome="magia" tamanho={16} />{gerandoParte === 'topicos' ? 'Dividindo...' : 'Dividir a lore em tópicos'}</button>
          </div>
          <p class="ui-ajuda">Cada tópico só entra na conversa quando uma das palavras-gatilho aparece nas últimas falas. Assim a lore grande não pesa em toda resposta.</p>
          {#if erros.topicos}<p class="ui-erro" role="alert">{erros.topicos}</p>{/if}

          {#each ficha.topicosDeLore as t, i (i)}
            <div class="item">
              <label class="ui-rotulo" for={`t-tit-${i}`}>Título</label>
              <input id={`t-tit-${i}`} class="ui-campo" type="text" bind:value={t.titulo} maxlength="60" autocomplete="off" />
              <label class="ui-rotulo" for={`t-gat-${i}`}>Palavras-gatilho (separadas por vírgula)</label>
              <input id={`t-gat-${i}`} class="ui-campo" type="text" value={t.gatilhos.join(', ')} onchange={(e) => (t.gatilhos = gatilhosDe(e.currentTarget.value))} autocomplete="off" />
              <label class="ui-rotulo" for={`t-txt-${i}`}>Texto</label>
              <textarea id={`t-txt-${i}`} class="ui-campo" rows="3" bind:value={t.texto} maxlength="600"></textarea>
              <button class="ui-botao" type="button" onclick={() => ficha.topicosDeLore.splice(i, 1)}><Icone nome="lixeira" tamanho={18} />Remover tópico</button>
            </div>
          {/each}
          {#if ficha.topicosDeLore.length < MAX_TOPICOS_DE_LORE}
            <button class="ui-botao" type="button" onclick={novoTopico}><Icone nome="mais" tamanho={18} />Adicionar tópico</button>
          {/if}
        </section>

        <!-- ===== 5. Opções ===== -->
      {:else if etapa === 4}
        <section>
          <h2>Opções</h2>

          <label class="interruptor">
            <input type="checkbox" bind:checked={ficha.relacionamento.ativo} />
            <span><strong>A relação evolui</strong><small>O estágio entre os dois muda conforme a conversa (quem decide é a IA, um passo de cada vez).</small></span>
          </label>
          {#if ficha.relacionamento.ativo}
            <label class="interruptor">
              <input type="checkbox" bind:checked={ficha.relacionamento.visivel} />
              <span><strong>Mostrar o estágio no chat</strong><small>Uma faixa discreta no topo da conversa. Desligado, a relação muda sem avisar.</small></span>
            </label>
            {#if !ehCasal(ficha)}
              <label class="interruptor">
                <input type="checkbox" bind:checked={ficha.relacionamento.rivalidade} />
                <span><strong>Rivalidade</strong><small>Os estágios começam em inimigos e rivais, e só depois chegam a uma trégua ou algo mais.</small></span>
              </label>
            {:else}
              <p class="ui-ajuda">Como vocês já são um casal, os estágios são os momentos do casal: em crise, distantes, na rotina, apaixonados e inseparáveis. A história começa em "apaixonados".</p>
            {/if}
          {/if}
          <label class="interruptor">
            <input type="checkbox" bind:checked={ficha.tempoNarrativo} />
            <span><strong>Tempo da história</strong><small>A IA mantém a hora e o dia da cena, em vez de usar o relógio do seu aparelho.</small></span>
          </label>
          <label class="interruptor">
            <input type="checkbox" checked={phoneAllowed(ficha)} onchange={(e) => (ficha.phoneMessages = e.currentTarget.checked)} />
            <span><strong>Mensagens de celular</strong><small>Quando os dois estão longe, o personagem pode mandar mensagem pelo celular. Desligue em mundo sem celular, como um medieval. Sem mexer aqui, fantasia, histórico e pós-apocalipse começam desligados.</small></span>
          </label>

          <!-- 7.0.0: the voice of this character -->
          <CharacterVoicePicker bind:voice={ficha.voice} character={{ id: idAtual ?? undefined, nome: ficha.nome, genero: ficha.genero, papel: ficha.papel, personalidade: ficha.personalidade }} />

          <div class="cabeca-lista">
            <p class="ui-rotulo">Fases de personalidade ({ficha.fases.length} de 5)</p>
            <button class="gerar" type="button" disabled={!temChave || ocupado} onclick={() => gerarParte('fases')}><Icone nome="magia" tamanho={16} />{gerandoParte === 'fases' ? 'Escrevendo...' : 'Gerar fases'}</button>
          </div>
          <p class="ui-ajuda">O personagem muda de jeito conforme a relação avança (por exemplo: distante, curioso, aberto). Só a fase atual vai para a conversa. Opcional.</p>
          {#if erros.fases}<p class="ui-erro" role="alert">{erros.fases}</p>{/if}
          {#each ficha.fases as f, i (i)}
            <div class="item">
              <label class="ui-rotulo" for={`f-nome-${i}`}>Fase {i + 1}: nome</label>
              <input id={`f-nome-${i}`} class="ui-campo" type="text" bind:value={f.nome} maxlength="40" autocomplete="off" />
              <label class="ui-rotulo" for={`f-txt-${i}`}>Como o personagem é nesta fase</label>
              <textarea id={`f-txt-${i}`} class="ui-campo" rows="3" bind:value={f.texto} maxlength="400"></textarea>
              <label class="ui-rotulo" for={`f-exp-${i}`}>Como se expressa</label>
              <input id={`f-exp-${i}`} class="ui-campo" type="text" bind:value={f.expressao} maxlength="300" autocomplete="off" />
              <label class="ui-rotulo" for={`f-ex-${i}`}>Exemplos de fala</label>
              <textarea id={`f-ex-${i}`} class="ui-campo" rows="3" bind:value={f.exemplos} maxlength="500"></textarea>
              {#if i < ficha.fases.length - 1}
                <label class="ui-rotulo" for={`f-gat-${i}`}>O que faz o personagem passar para a próxima fase (opcional)</label>
                <input id={`f-gat-${i}`} class="ui-campo" type="text" bind:value={f.gatilho} maxlength="200" autocomplete="off" placeholder="Ex.: {'{user}'} a defende diante da turma" />
              {/if}
              <button class="ui-botao" type="button" onclick={() => ficha.fases.splice(i, 1)}><Icone nome="lixeira" tamanho={18} />Remover fase</button>
            </div>
          {/each}
          {#if ficha.fases.length < 5}
            <button class="ui-botao" type="button" onclick={novaFase}><Icone nome="mais" tamanho={18} />Adicionar fase</button>
          {/if}
        </section>

        <!-- ===== 6. Revisar ===== -->
      {:else}
        <section>
          <h2>Revisar</h2>

          <div class="resumo">
            <Avatar nome={ficha.nome || '?'} tamanho={64} imagem={foto.previa} />
            <div>
              <p class="resumo-nome">{ficha.nome.trim() || 'Sem nome'}</p>
              <p class="resumo-papel">{ficha.papel || 'sem papel'}{ficha.idade != null ? ` · ${ficha.idade} anos` : ''}</p>
              <p class="resumo-papel">{ficha.tipoDeHistoria === 'romance' ? 'Romance' : ficha.tipoDeHistoria === 'ficcao' ? 'Amizade e aventura' : 'Sem relação'}{(ficha.genres ?? []).length ? ` · ${(ficha.genres ?? []).map((g) => genreById(g)?.name).join(', ')}` : ''}</p>
            </div>
          </div>

          {#if pendencias.length}
            <div class="cartao-aviso ruim">
              <strong>Falta pouco</strong>
              {#each pendencias as p (p)}<span>{p}</span>{/each}
              <div class="botoes"><button class="ui-botao" type="button" onclick={() => irParaEtapa(0)}>Ir para o básico</button></div>
            </div>
          {/if}

          <label class="opcao-resumo" class:desligada={!temChave}>
            <input type="checkbox" checked={temChave && makeSummary} disabled={!temChave || salvando} onchange={(e) => (summaryChoice = e.currentTarget.checked)} />
            <span>
              <strong>{idAtual && ficha.cartao.trim() ? 'Refazer o resumo do personagem' : 'Criar o resumo do personagem'}</strong>
              <small>
                {#if !temChave}
                  Sem IA, o personagem usa os campos da ficha direto. Dá para criar o resumo depois, quando entrar na conta ou colocar a sua chave.
                {:else if makeSummary}
                  A IA junta a ficha num resumo de uns {summaryWords(ficha)} palavras (o tamanho acompanha a ficha), e é ele que ela lê nas conversas.
                {:else if idAtual && ficha.cartao.trim() && !summaryAuto}
                  Fica o resumo que já existe.
                {:else}
                  Sem resumo, a IA lê os campos da ficha direto nas conversas.
                {/if}
              </small>
            </span>
          </label>

          <label class="opcao-resumo" class:desligada={!temChave}>
            <input type="checkbox" checked={temChave && makeSpeech} disabled={!temChave || salvando} onchange={(e) => (speechChoice = e.currentTarget.checked)} />
            <span>
              <strong>{ficha.exemplosDeFala.trim() ? 'Refazer os exemplos de fala com a IA' : 'Criar os exemplos de fala com a IA'}</strong>
              <small>
                {#if !temChave}
                  Sem IA, escreva os exemplos aqui embaixo, se quiser.
                {:else if makeSpeech}
                  A IA escreve uns 10 jeitos bem diferentes de {ficha.nome.trim() || 'o personagem'} falar, a partir do resumo{ficha.exemplosDeFala.trim() ? ', no lugar dos que estão aqui' : ''}. Eles vão junto em todas as mensagens, para a voz não mudar.
                {:else}
                  Os exemplos de fala vão junto em todas as mensagens, para a voz não mudar.
                {/if}
              </small>
            </span>
          </label>
          {#if !temChave || !makeSpeech}
            <div class="falas-opcionais">
              <CampoComIA
                id="e-falas"
                rotulo="Exemplos de fala (opcional)"
                linhas={7}
                bind:valor={ficha.exemplosDeFala}
                maxlength={4000}
                ajuda={'Algumas falas que mostram a voz de {char}, uma por parágrafo (separe com uma linha em branco). Ações entre *asteriscos* e pensamentos entre (parênteses).'}
                placeholder={'*cruzo os braços* Você de novo? (ainda bem)'}
                podeGerar={temChave}
                {ocupado}
                gerando={gerandoCampo === 'exemplosDeFala'}
                erro={erros.exemplosDeFala}
                aoAcrescentar={(p) => gerarDoCampo('exemplosDeFala', 'acrescentar', p)}
                aoAlterar={(p) => gerarDoCampo('exemplosDeFala', 'alterar', p)}
                aoDesfazer={anteriores.exemplosDeFala !== undefined ? () => desfazer('exemplosDeFala') : undefined}
              />
            </div>
          {/if}

          {#if recusa}
            <div class="cartao-aviso ruim" role="alert">
              <strong>Ainda não dá para salvar</strong>
              {#each recusa.pendencias as p (p)}<span>{p}</span>{/each}
              {#each recusa.achados as a (a.campo + a.categoria)}<span>{descreverAchado(a)}</span>{/each}
            </div>
          {/if}
          {#if erroAoSalvar}<p class="ui-erro" role="alert">{erroAoSalvar}</p>{/if}

          <div class="acoes-finais">
            <button class="ui-botao principal grande" type="button" onclick={salvar} disabled={salvando || ocupado || achados.length > 0 || foto.estado === 'verificando'}>
              {#if salvando}
                {savePhase?.phase === 'ai' ? 'A IA está escrevendo...' : 'Salvando...'}
              {:else}
                <Icone nome="check" tamanho={18} />{editando ? 'Salvar alterações' : 'Criar personagem'}
              {/if}
            </button>

            {#if editando}
              {#if temChave && !salvando}
                <button class="ui-botao" type="button" onclick={completar} disabled={ocupado}>{gerandoOQueFalta ? 'Gerando...' : 'Gerar o que falta (resumo, tópicos, rituais, passos)'}</button>
              {/if}
              {#if SO_GITHUB}
                <button class="ui-botao" type="button" onclick={exportar}><Icone nome="baixar" tamanho={18} />Exportar este personagem</button>
              {/if}
              <button class="ui-botao perigo" type="button" onclick={askDelete}><Icone nome="lixeira" tamanho={18} />Apagar personagem</button>
            {/if}
          </div>
        </section>
      {/if}

      {#if salvoEm && sujo}<p class="rodape-rascunho" aria-live="polite">Rascunho guardado neste aparelho.</p>{/if}
    </div>

    <div class="rodape">
      <button class="ui-botao" type="button" onclick={() => irParaEtapa(etapa - 1)} disabled={etapa === 0}>Voltar</button>
      {#if etapa < ULTIMA}
        <button class="ui-botao principal" data-tour="continuar" type="button" onclick={() => irParaEtapa(etapa + 1)}>Continuar<Icone nome="direita" tamanho={18} /></button>
      {/if}
    </div>
    </div>

    <!-- Wide screen only: how the character shows up, updated as you type. -->
    <aside class="previa" aria-label="Prévia do personagem">
      <h2 class="previa-titulo">Prévia</h2>
      <div class="previa-cartao">
        <Avatar nome={ficha.nome || '?'} tamanho={72} imagem={ficha.avatar} />
        <div>
          <p class="previa-nome">{ficha.nome.trim() || 'Sem nome ainda'}</p>
          {#if ficha.papel.trim()}<p class="previa-papel">{ficha.papel}</p>{/if}
        </div>
      </div>
      <h3 class="previa-sub">Como a história abre</h3>
      {#if ficha.primeiraMensagem.trim()}
        <div class="previa-balao">
          {#each segmentos(withoutDashes(previewNames(ficha.primeiraMensagem))) as s}
            {#if s.tipo === 'acao'}<em>{s.texto}</em>{:else}{s.texto}{/if}
          {/each}
        </div>
      {:else}
        <p class="previa-vazia">A primeira mensagem aparece aqui quando você escrever ou gerar ela, na etapa "História".</p>
      {/if}
    </aside>
    </div>
  {/if}
</main>

{#if savePhase || review}
  <CreatingScreen
    name={ficha.nome.trim() || 'o personagem'}
    photo={foto.previa ?? ficha.avatar}
    phase={review ? 'done' : (savePhase?.phase ?? 'saving')}
    progress={createProgress}
    editing={review ? !review.fresh : editando}
    summary={review?.text ?? ''}
    aiSummary={review?.ai ?? ''}
    speech={review?.speech ?? ''}
    aiSpeech={review?.aiSpeech ?? ''}
    summaryError={review?.error ?? ''}
    summarySaving={review?.saving ?? false}
    onSummaryInput={(text) => {
      if (review) {
        review.text = text;
        review.error = '';
      }
    }}
    onSpeechInput={(text) => {
      if (review) {
        review.speech = text;
        review.error = '';
      }
    }}
    onDone={finishReview}
    aiReady={temChave}
    aiWorking={reviewWorking}
    onAi={reviewAi}
    onUndo={reviewUndo}
    undoable={{ cartao: reviewBefore.cartao !== undefined, exemplosDeFala: reviewBefore.exemplosDeFala !== undefined }}
    showNames={(x) => previewNames(x).replace(/\{user\}/gi, 'você')}
  />
{/if}

<Dialogo
  aberto={confirmarSair}
  titulo="Sair do editor?"
  texto="O que você escreveu fica guardado como rascunho neste aparelho por 40 dias. Quando voltar, você continua de onde parou."
  confirmar="Sair"
  cancelar="Continuar editando"
  aoConfirmar={sair}
  aoCancelar={() => (confirmarSair = false)}
/>

<Dialogo
  aberto={confirmarApagar}
  titulo="Apagar este personagem?"
  texto={`A conversa, as mensagens e a memória dele também somem. Isso não dá para desfazer. Se quiser guardar uma cópia, exporte antes.${inGroups.length ? ` Ele também sai ${inGroups.length === 1 ? 'do grupo' : 'dos grupos'} ${inGroups.map((n) => `"${n}"`).join(', ')}; grupo que ficar com menos de dois personagens fica só para ler.` : ''}`}
  confirmar="Apagar"
  perigo
  aoConfirmar={apagar}
  aoCancelar={() => (confirmarApagar = false)}
/>

<style>
  .tela {
    display: flex;
    flex-direction: column;
    height: 100%;
    max-width: 760px;
    margin: 0 auto;
    background: var(--fundo);
  }

  .voltar {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    border: 1px solid var(--borda);
    background: var(--superficie);
    color: var(--texto-2);
    display: grid;
    place-items: center;
  }

  .titulo-topo {
    flex: 1;
    margin: 0;
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-grande);
    line-height: 1.1;
  }

  .passos {
    padding: var(--e-3) var(--e-4) var(--e-2);
    border-bottom: 1px solid var(--borda);
  }

  .passo-atual {
    margin: 0 0 var(--e-2);
    font-size: var(--t-pequeno);
    color: var(--texto-2);
  }

  .passo-atual strong {
    color: var(--texto-1);
    font-weight: 600;
  }

  .barra {
    display: flex;
    gap: var(--e-1);
  }

  .segmento {
    flex: 1;
    height: 44px;
    padding: 0;
    border: none;
    background: none;
    position: relative;
  }

  .segmento::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 50%;
    height: 4px;
    margin-top: -2px;
    border-radius: 2px;
    background: var(--borda);
  }

  .segmento.feito::after {
    background: var(--texto-3);
  }

  .segmento.atual::after {
    background: var(--acento);
  }

  .corpo {
    flex: 1;
    overflow-y: auto;
    padding: var(--e-4);
    padding-bottom: var(--e-8);
  }

  section h2 {
    margin: 0 0 var(--e-2);
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
  }

  .rodape {
    display: flex;
    justify-content: space-between;
    gap: var(--e-3);
    padding: var(--e-3) var(--e-4);
    padding-bottom: calc(var(--e-3) + var(--seguro-base));
    border-top: 1px solid var(--borda);
    background: var(--fundo);
  }

  .vazio {
    color: var(--texto-3);
    text-align: center;
    margin: var(--e-12) 0 var(--e-4);
  }

  .cartao-aviso,
  .balao {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    padding: var(--e-4);
    margin: 0 0 var(--e-4);
    border: 1px solid var(--acento);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .cartao-aviso.ruim,
  .balao {
    border-color: var(--erro);
  }

  .cartao-aviso strong,
  .balao strong {
    color: var(--texto-1);
    font-size: var(--t-corpo);
    font-weight: 600;
  }

  .balao {
    margin-top: var(--e-3);
  }

  .botoes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-top: var(--e-1);
  }

  .foto-area {
    display: flex;
    align-items: center;
    gap: var(--e-4);
    margin: var(--e-3) 0;
  }

  /* 7.9.0: the picture made by AI. */
  .img-ia {
    display: flex;
    flex-direction: column;
    gap: var(--e-2);
    padding: var(--e-4);
    margin: 0 0 var(--e-4);
    border: 1px solid var(--acento);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .img-ia strong {
    color: var(--texto-1);
    font-size: var(--t-corpo);
    font-weight: 600;
  }

  .img-ia .tipos.motores {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .img-endereco summary {
    cursor: pointer;
    color: var(--texto-2);
    min-height: 44px;
    display: flex;
    align-items: center;
  }

  .foto-botoes {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--e-2);
  }

  .escondido {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }

  label.ui-botao {
    position: relative;
    cursor: pointer;
  }

  label.ui-botao:focus-within {
    outline: 2px solid var(--acento);
    outline-offset: 2px;
  }

  .desligado {
    opacity: 0.5;
  }

  .duas {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--e-3);
  }

  .tipos {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--e-2);
    margin-bottom: var(--e-2);
  }

  .tipo {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 88px;
    padding: var(--e-3) var(--e-2);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-2);
    font-size: var(--t-mini);
    text-align: left;
  }

  .tipo strong {
    font-size: var(--t-corpo);
    font-weight: 600;
    color: var(--texto-1);
  }

  .tipo.ativa {
    border-color: var(--acento);
  }

  /* 7.8.0: romance locked for a character under 14. */
  .tipo:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  /* 6.3.0: the opening's size choice is a lighter version of the same buttons (two by two on a phone, 6.3.1). */
  .tipos.curtos {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .tipos.curtos .tipo {
    min-height: 64px;
  }

  @media (min-width: 720px) {
    .tipos.curtos {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .abertura-ia {
    margin-top: var(--e-4);
  }

  .abertura-ia textarea {
    resize: vertical;
  }

  .nome-linha {
    display: flex;
    gap: var(--e-2);
    align-items: stretch;
  }

  .nome-linha .ui-campo {
    flex: 1;
    min-width: 0;
  }

  .canon {
    display: grid;
    gap: var(--e-2);
    padding: var(--e-4);
    border: 1px solid color-mix(in srgb, var(--acento) 40%, var(--borda));
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .canon h2 {
    margin-top: 0;
  }

  .ia-escolhas {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--e-2);
  }

  .ia-escolha {
    display: flex;
    align-items: center;
    gap: var(--e-2);
    min-height: 56px;
    padding: var(--e-2) var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: transparent;
    color: var(--texto-1);
    text-align: left;
    transition: border-color 160ms ease-out, background-color 160ms ease-out;
  }

  .ia-escolha:hover {
    border-color: color-mix(in srgb, var(--acento) 60%, var(--borda));
  }

  .ia-escolha.ativa {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 14%, transparent);
  }

  .ia-escolha :global(svg) {
    flex: none;
    color: var(--acento);
  }

  .ia-escolha span {
    display: grid;
    min-width: 0;
  }

  .ia-escolha strong {
    font-size: var(--t-pequeno);
  }

  .ia-escolha small {
    color: var(--texto-3);
    font-size: var(--t-pequeno);
  }

  .ia-painel {
    display: grid;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .ia-painel > .ui-botao {
    justify-self: start;
    margin-top: var(--e-2);
  }

  .canon-relacao {
    display: flex;
    flex-wrap: wrap;
    gap: var(--e-2);
    margin-top: var(--e-2);
  }

  .pilula {
    min-height: 44px;
    padding: 0 var(--e-4);
    border: 1px solid var(--borda);
    border-radius: var(--raio-pilula);
    background: transparent;
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .pilula.ativa {
    border-color: var(--acento);
    color: var(--texto-1);
    background: color-mix(in srgb, var(--acento) 14%, transparent);
  }

  .ou {
    margin: var(--e-6) 0 var(--e-2);
    color: var(--texto-3);
    font-size: var(--t-pequeno);
    text-align: center;
  }

  .canon-feito {
    display: grid;
    gap: var(--e-1);
    margin-bottom: var(--e-4);
    padding: var(--e-3) var(--e-4);
    border-radius: var(--raio-card);
    background: var(--elevado);
  }

  .canon-feito span {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .canon-feito .ui-botao {
    justify-self: start;
    margin-top: var(--e-2);
  }

  .sortear {
    flex: none;
    gap: var(--e-1);
  }

  .nome-estilo {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--e-1) var(--e-2);
    margin-top: var(--e-2);
  }

  .nome-estilo .ui-campo {
    width: auto;
    min-width: 0;
    flex: 1 1 200px;
    max-width: 340px;
    padding-block: var(--e-1);
  }

  .generos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 150px), 1fr));
    gap: var(--e-2);
    margin-bottom: var(--e-2);
  }

  .genero {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-height: 64px;
    padding: var(--e-2) var(--e-3);
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
    color: var(--texto-3);
    font-size: var(--t-mini);
    text-align: left;
    transition:
      border-color var(--mov-rapido) var(--curva),
      background var(--mov-rapido) var(--curva);
  }

  .genero strong {
    font-size: var(--t-pequeno);
    font-weight: 600;
    color: var(--texto-1);
  }

  .genero:hover:not(:disabled) {
    border-color: var(--texto-3);
  }

  .genero.ativa {
    border-color: var(--acento);
    background: color-mix(in srgb, var(--acento) 12%, var(--superficie));
    color: var(--texto-2);
  }

  .genero:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .cabeca-lista {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--e-2);
    flex-wrap: wrap;
  }

  .cabeca-lista :global(.ui-rotulo) {
    margin-bottom: var(--e-2);
  }

  .gerar {
    display: inline-flex;
    align-items: center;
    gap: var(--e-1);
    min-height: 44px;
    padding: 0 var(--e-3);
    border: none;
    background: none;
    color: var(--acento);
    font-size: var(--t-pequeno);
  }

  .gerar:disabled {
    color: var(--texto-3);
    cursor: default;
  }

  .item {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
    padding: var(--e-2) var(--e-4) var(--e-4);
    margin: var(--e-3) 0;
    border: 1px solid var(--borda);
    border-radius: var(--raio-card);
    background: var(--superficie);
  }

  .item :global(.ui-campo) {
    background: var(--elevado);
  }

  .item .ui-botao {
    margin-top: var(--e-3);
  }

  .interruptor {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: var(--e-3) 0;
  }

  .interruptor span {
    display: flex;
    flex-direction: column;
  }

  .interruptor small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .resumo {
    display: flex;
    align-items: center;
    gap: var(--e-4);
    margin: var(--e-3) 0 var(--e-4);
  }

  .resumo p {
    margin: 0;
  }

  .resumo-nome {
    font-family: var(--fonte-nome);
    font-weight: 600;
    font-size: var(--t-titulo);
    line-height: 1.15;
  }

  .resumo-papel {
    font-size: var(--t-mini);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--texto-3);
  }

  .acoes-finais {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: var(--e-3);
    margin-top: var(--e-6);
  }

  .acoes-finais :global(.ui-ajuda) {
    margin: 0;
  }

  .grande {
    min-height: 52px;
    font-size: var(--t-corpo);
  }

  .rodape-rascunho {
    margin: var(--e-6) 0 0;
    text-align: center;
    font-size: var(--t-mini);
    color: var(--texto-3);
  }
  .area,
  .miolo {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }

  .lista-passos,
  .previa {
    display: none;
  }

  /* ---------- computer: steps on the side, the form at reading width ---------- */
  @media (min-width: 1024px) {
    .tela {
      max-width: none;
      margin: 0;
    }

    .area {
      display: grid;
      grid-template-columns: clamp(220px, 13vw, 280px) minmax(0, 1fr);
    }

    .passos {
      padding: var(--e-6) var(--e-4);
      border-bottom: 0;
      border-right: 1px solid var(--borda);
      overflow-y: auto;
    }

    .passo-atual,
    .barra {
      display: none;
    }

    .lista-passos {
      display: flex;
      flex-direction: column;
      gap: 2px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .lista-passos button {
      display: flex;
      align-items: center;
      gap: var(--e-3);
      width: 100%;
      min-height: 44px;
      padding: var(--e-2) var(--e-3);
      border: 0;
      border-radius: var(--raio-card);
      background: transparent;
      color: var(--texto-2);
      font-size: var(--t-pequeno);
      text-align: left;
    }

    .lista-passos button:hover {
      background: var(--elevado);
      color: var(--texto-1);
    }

    .lista-passos button.atual {
      background: var(--elevado);
      color: var(--texto-1);
      font-weight: 600;
      box-shadow: inset 3px 0 0 var(--acento);
    }

    .numero {
      flex: none;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 1px solid var(--borda);
      display: grid;
      place-items: center;
      font-size: var(--t-mini);
      font-weight: 600;
    }

    .lista-passos button.feito .numero {
      border-color: var(--texto-3);
      color: var(--texto-1);
    }

    .lista-passos button.atual .numero {
      border-color: var(--acento);
      background: var(--acento);
      color: var(--sobre-acento);
    }

    .corpo,
    .rodape {
      padding-inline: max(var(--e-8), calc((100% - 820px) / 2));
    }

    .corpo {
      padding-top: var(--e-8);
    }
  }

  /* ---------- wide screen: a live preview of the character beside the form ---------- */
  @media (min-width: 1440px) {
    .area {
      grid-template-columns: clamp(220px, 13vw, 280px) minmax(0, 1fr) clamp(360px, 24vw, 560px);
    }

    .previa {
      display: flex;
      flex-direction: column;
      gap: var(--e-4);
      min-height: 0;
      overflow-y: auto;
      padding: var(--e-8) var(--e-6);
      border-left: 1px solid var(--borda);
      background: var(--superficie);
    }

    .previa-titulo {
      margin: 0;
      font-family: var(--fonte-nome);
      font-weight: 600;
      font-size: var(--t-titulo);
    }

    .previa-cartao {
      display: flex;
      align-items: center;
      gap: var(--e-4);
    }

    .previa-nome {
      margin: 0;
      font-family: var(--fonte-nome);
      font-weight: 600;
      font-size: var(--t-titulo);
      line-height: 1.15;
    }

    .previa-papel {
      margin: var(--e-1) 0 0;
      font-size: var(--t-pequeno);
      color: var(--texto-2);
    }

    .previa-sub {
      margin: var(--e-4) 0 0;
      font-size: var(--t-pequeno);
      font-weight: 600;
      color: var(--texto-3);
    }

    .previa-balao {
      padding: var(--e-4);
      border: 1px solid var(--borda);
      border-radius: var(--raio-balao);
      border-bottom-left-radius: var(--raio-ponta);
      background: var(--elevado);
      font-size: var(--t-pequeno);
      line-height: 1.55;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
    }

    .previa-balao em {
      color: var(--texto-2);
    }

    .previa-vazia {
      margin: 0;
      font-size: var(--t-pequeno);
      color: var(--texto-3);
    }
  }

  /* ---------- motion (2.0.0) ---------- */
  /* The current step's bar fills from the left every time you move to it. */
  .segmento.atual::after {
    transform-origin: left center;
    animation: enche 420ms var(--curva-saida) backwards;
  }

  .segmento::after {
    transition: background 240ms var(--curva);
  }

  .opcao-resumo {
    display: flex;
    align-items: flex-start;
    gap: var(--e-3);
    padding: var(--e-3) var(--e-4);
    margin-bottom: var(--e-4);
    border-radius: var(--raio-card);
    background: var(--elevado);
    cursor: pointer;
  }

  .opcao-resumo input {
    flex: none;
    width: 22px;
    height: 22px;
    margin: 2px 0 0;
    accent-color: var(--acento);
  }

  .opcao-resumo span {
    display: grid;
    gap: var(--e-1);
  }

  .opcao-resumo strong {
    color: var(--texto-1);
    font-weight: 600;
  }

  .opcao-resumo small {
    color: var(--texto-2);
    font-size: var(--t-pequeno);
  }

  .opcao-resumo.desligada {
    cursor: default;
  }

  .falas-opcionais {
    margin-bottom: var(--e-4);
  }



  @keyframes enche {
    from {
      transform: scaleX(0);
    }
  }

  /* Each step's content comes in with a short rise. */
  .area section {
    animation: entra-subindo 280ms var(--curva-saida) backwards;
  }

  /* A genre that lights up gives a little hop. */
  .genero.ativa {
    animation: pulinho 320ms var(--curva-saida);
  }

  @keyframes pulinho {
    40% {
      transform: scale(calc(1 + 0.04 * var(--desloc)));
    }
  }

  /* The dice rolls and the new name fades in. */
  .dado {
    display: inline-flex;
  }

  .dado.rolou {
    animation: rola 520ms var(--curva-saida);
  }

  @keyframes rola {
    from {
      transform: rotate(calc(-360deg * var(--desloc))) scale(calc(1 - 0.2 * var(--desloc)));
    }
  }

  .ui-campo.sorteado {
    animation: nome-novo 420ms var(--curva-saida);
  }

  @keyframes nome-novo {
    from {
      color: transparent;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--acento) 45%, transparent);
    }
  }
</style>
