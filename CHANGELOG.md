# Changelog

## 9.0.3 (13/12/2026)

### Corrigido
- No modo +18, personagem adulto que estuda ou aparece numa cena de aula (faculdade, academia, curso) era recusado em quase toda resposta com "não quis seguir por esse caminho", porque a checagem de idade contava qualquer escola como menor. Agora só conta criança, adolescente, ensino fundamental e médio ou idade abaixo de 18. Menor continua barrado do mesmo jeito.
- "Tentar de novo" depois de uma recusa na primeira mensagem do modo dava "Algo deu errado ao responder". Agora ele tenta abrir a conversa de novo.

## 9.0.2 (13/12/2026)

### Corrigido
- Personagem com gostos que só passam no modo +18 (sexo oral, anal e afins) sumia da lista normal, e se a trava de idade também o tirasse do modo, ele não aparecia em lugar nenhum. Os gostos só valem no modo, então agora não tiram mais o personagem da lista normal e não travam o salvar fora do modo. Estupro, menor e o resto do que é proibido continuam barrados nos gostos.
- Ninguém some calado da lista em nenhum modo: fora do modo +18, o Início mostra quem só aparece com o modo ligado; dentro dele, quem ficou fora e por quê.

## 9.0.1 (13/12/2026)

### Corrigido
- No modo +18, personagem com 18 anos ou mais era barrado como se tivesse menos por frases comuns na ficha, como "há 5 anos", "1 ano de namoro", "desde criança", "estudou no colégio", "educação infantil" ou "sorriso infantil". Agora só conta idade dita de alguém ("tem 15 anos", "filho de 5 anos") e o que descreve a pessoa como criança hoje.
- A mensagem de quem fica fora do modo dizia "sem idade definida" mesmo com a idade escrita. Agora diz o motivo de verdade: sem idade, idade abaixo de 18 ou o campo e o trecho que a trava leu como menor, para você saber o que mudar. Vale para conversa, grupo e cena.
- Personagem salvo com algo que tira do modo não some mais calado: o editor avisa embaixo dos gostos enquanto você escreve, e ao salvar fica aberto explicando o porquê. No Início, com o modo ligado, aparece a lista de quem ficou de fora, com o motivo e o botão de editar. Nada é apagado.

## 9.0.0 (13/12/2026)

### Novo
- **Modo +18.** Um interruptor em Configurações, desligado de início. Só liga depois da confirmação de 18 anos e com o franco baixado neste aparelho; sem o franco, o app oferece baixar. O modo usa só o franco (o PC ou o celular), nunca a IA da sua chave, nem como reserva. Ligado, o app ganha um tema próprio, vermelho e preto; desligado, tudo do modo some de uma vez, sem apagar nada.
- **Conversa +18** separada para cada personagem adulto, com história, memória e capítulos próprios. A personagem já começa interessada e manda a primeira mensagem.
- **Gostos** na ficha e na aba Você: do que a pessoa gosta e quem conduz (dominante, submisso ou reveza). Só aparecem e só valem no modo, e quando os gostos batem de frente, os seus ganham. "Criar com IA" no modo escreve os gostos também.
- **Não quero:** uma lista nas Configurações do que nunca deve acontecer no modo. Ela ganha de gosto, de cena e da Direção.
- Um clima escondido que sobe e desce com a conversa e, no fim da cena, os botões **Mais uma rodada** e **Encerrar**.
- A conversa +18 lembra do que você gostou e mostra isso na aba "o que ela sabe de você", com apagar.
- **Foto descrita:** a personagem pode mandar uma foto pelo celular, descrita em texto num balão próprio, e você pode pedir.
- **Grupos +18** separados, com cena a vários ao seu redor, cada um com a própria voz, e **jogos** pelo botão de dado: verdade ou desafio, strip e roleta.
- **Cenas +18:** com o modo ligado, a aba Cenas mostra só as cenas do modo, e a cena pode começar devagar, já no clima ou pegando fogo. Vêm 12 cenas prontas, cada uma com capa: Apagão no prédio, Última sessão do dia, Depois do expediente, Uma cama só, A aposta, Ex na porta, Aula de dança, Ensaio que saiu do roteiro, Pacto de uma noite, Casa de praia, Festa à fantasia e Uma barraca só.
- Seção nova no Tutorial.

### Travas
- No modo só entra quem tem idade escrita de 18 anos ou mais, você incluído. Personagem sem idade fica de fora, grupo ou cena com alguém assim some do modo, e personagem que passa a ter menos de 18 sai do modo com a conversa (escondida, não apagada).
- Cada resposta do modo passa pela checagem de idade e da lista "Não quero" antes de aparecer; a que passa do limite é escrita de novo e, insistindo, não aparece.
- Só no modo passam pornografia, sexo explícito, anal e oral na lista de palavras. Estupro, zoofilia, necrofilia, bestialidade, violência, ódio e qualquer coisa com menor continuam barrados em qualquer modo.

### Corrigido
- A checagem de idade não confunde mais "em dez anos" (tempo) nem "jeito infantil" (modo de ser) com idade.

## 8.2.1 (12/12/2026)

### Novo
- **20 cenas prontas na aba Cenas**, cada uma com capa e com personagens do catálogo sugeridos para as vagas: Depois que o café fecha, Elevador parado, O namoro de mentira, A luz do farol, O cofre do baile, Cheguei cedo demais, A carta antiga, Tempestade na estalagem, Duelo ao amanhecer, Primeira noite na república, Baile de máscaras, Naufrágio em Kerys (partes 1 e 2), Prazo às seis da manhã, O presente, Verdade ou desafio, Apagão no calor, Interrogatório, A coisa debaixo da ponte e Véspera da coroação.
- Cena pronta não se edita, mas dá para duplicar e mudar a cópia. Se você apagar uma, ela não volta.

### Corrigido
- Numa cena ou num grupo, sem nome na sua persona, o texto da situação dizia "Você" com letra maiúscula no meio da frase. Agora fica "você".

## 8.2.0 (12/12/2026)

### Mudou
- **Todo chat em grupo caminha para um harém ao seu redor.** Cada personagem se sente atraído por você, do jeito da própria ficha: quem é tímido se entrega aos poucos, quem é orgulhoso provoca e finge que não liga, quem é atirado vai direto. Os outros viram rivais, com ciúme, disputa e alianças, até a disputa virar aceitação de dividir você. Quem escolhe é você, e personagem que é da sua família fica de fora.
- Se alguém do grupo for menor de idade (um personagem ou você), o harém não acontece e a cena continua sem nada sexual ou sensual, para todo mundo.
- As cenas não mudam: elas seguem o próprio roteiro.

## 8.1.0 (12/12/2026)

### Novo
- **Cenas.** Uma aba nova, **Cenas**, com roteiros que você joga com quem quiser: escolha os personagens, a IA conduz o que acontece e cada um continua sendo quem é. No Início, o botão de claquete no topo (no computador, na barra do lado).
- **Criar cena:** título, descrição, o que acontece e até onde vai (livre, romance ou sensual). No texto, {user} é você, {char} são os escolhidos e {char1}, {char2}... são vagas. Qualquer outra palavra entre chaves, como {lugar}, vira um campo para preencher ao começar.
- Vaga sem ninguém vira alguém **inventado pela IA**, com nome e jeito que combinam com a cena, que fala pela voz do narrador.
- Papel de cada vaga, regras da cena, hora, clima e lugar, gêneros e tags.
- **Etapas e fim:** a cena pode andar em etapas, com o progresso discreto no topo. Quando o fim acontece, o narrador fecha com um desfecho e a cena fica concluída.
- **Sequência:** uma cena pode ter continuação, que começa onde a anterior terminou, com o mesmo elenco e o que aconteceu.
- **Capa:** sua ou feita pela IA de imagem. Ela vira o fundo da conversa, borrada e escurecida o bastante para o texto continuar legível.
- **Gerar cena com IA:** escreva a ideia numa linha e a IA preenche tudo para você revisar antes de salvar.
- Busca por texto e tag, favoritas, duplicar, exportar e importar uma ou várias cenas (na versão do GitHub). Cada vez que você joga fica guardada na cena, para continuar depois.
- O que acontece numa cena fica só nela: não vai para as conversas a sós nem para os grupos.
- Conquistas e missões do dia de cena.
- Cenas entram no backup e no "Apagar todos os dados".
- Seção nova no Tutorial.

### Travas
- Cena de romance não se joga com quem tem menos de 14 anos, e cena sensual só entre adultos, você incluído. O app avisa o motivo no cartão de quem não pode entrar. Quem a IA inventa para cena de romance ou sensual é sempre adulto.
- Durante a cena, se alguém for menor de idade, nada sexual ou sensual acontece, para ninguém.

## 8.0.0 (12/12/2026)

### Novo
- **Chat em grupo.** Junte de 2 a 6 personagens numa cena só: no Início, toque no **+** e em **Criar grupo**. Você escolhe quem entra, escreve a situação (com você e os nomes no texto), e pode dizer onde, quando, o seu papel e como cada par se dá (ou pedir uma sugestão pelas fichas). Eles reagem à sua chegada sozinhos.
- Em cada fala respondem de 1 a 3 personagens, escolhidos pela cena, sem ninguém dominar. Digite **@** para chamar alguém, que responde com certeza.
- **Cochichar:** na lista do @, fale só com uma pessoa. Os outros só percebem que você cochichou.
- **Quem está na cena:** as fotos embaixo do topo mostram quem está ali. Personagens saem e chegam sozinhos, e você pode tirar ou trazer alguém. Quem está fora não fala e não fica sabendo do que foi dito.
- **Narrador** opcional, que descreve a cena sem nunca dizer o que você faz ou sente.
- **Assistir:** eles conversam entre si por algumas falas (5 por padrão, até 20), e você para ou entra quando quiser. Com a sua chave, o app diz antes quanto deve gastar.
- Cada um sente alguma coisa por você, e isso muda com o que acontece: aparece em palavras, nunca em número.
- **Memória do grupo:** cada personagem lembra do que viu naquele grupo, e isso fica só ali. O grupo não mexe na conversa a sós com cada um, e ela não entra no grupo.
- **Ligação em grupo:** um fala por vez, e dizer o nome de alguém chama essa pessoa.
- Conquistas e missões do dia de grupo.
- Grupos entram no backup, no "Apagar todos os dados" e nas conversas recentes, e dá para exportar e importar um grupo com os personagens dele (na versão do GitHub).
- Se alguém da cena for menor de idade (um personagem ou você), a cena inteira fica sem nada sexual ou sensual, para todo mundo.

### Mudou
- O **+** do Início abre um menu com "Criar personagem" e "Criar grupo".
- Apagar um personagem que está num grupo avisa antes; o grupo que ficar com menos de dois vira só para ler.

## 7.9.3 (11/12/2026)

### Mudou
- **O franco PC baixado do GitHub agora é o novo**, o da versão 1.4.0 do franco: treinado para roleplay e ficção adulta, fica no papel sem aviso no meio da cena e recusa no papel qualquer coisa sexual com menor de idade. Quem já tinha o franco PC antigo baixado vê o botão de baixar de novo. O franco celular não mudou.

## 7.9.2 (11/12/2026)

### Novo
- **Usar o franco que já está no PC.** No app de janela, em Configurações, "IA no aparelho", o botão "Escolher a pasta" aponta para a pasta onde você já tem os arquivos do franco (`franco-pc-Q5_K_M.gguf` e `franco-celular-Q5_K_M.gguf`). O app usa os arquivos de lá, sem baixar nem copiar, aceita uma versão mais nova do que a publicada e nunca apaga nada dessa pasta. Na primeira vez falta só o motor (uns 37 MB), num botão no próprio modelo.

## 7.9.1 (10/12/2026)

### Mudou
- **O franco baixa sozinho no app de janela.** Os pesos agora estão publicados no GitHub, e o app de janela baixa de lá sem precisar colar endereço nenhum (o arquivo vem em partes e é juntado e conferido no caminho). O campo "Endereço dos pesos" continua lá para quem quiser outro lugar.
- No navegador e no celular o franco ainda precisa de um endereço próprio: o GitHub não deixa o navegador baixar os pesos de lá.

## 7.9.0 (10/12/2026)

### Novo
- **Foto com IA, no editor:** ao lado de "Escolher foto", um botão abre um balão onde você escreve como é a imagem e escolhe quem desenha:
  - **GPT**, com a sua chave da OpenAI;
  - **Stable Diffusion** com o modelo Animagine, pelo ComfyUI aberto no seu computador (só no app de janela). A IA que escreve (Claude, GPT ou o franco) transforma o seu pedido nas tags que o Animagine entende.
- A foto é sempre comum: pedido com palavra proibida não vai, o prompt do Stable Diffusion perde qualquer tag adulta, e o filtro que o ComfyUI tiver continua valendo. A foto feita assim passa pela mesma checagem das outras; com o franco como IA, que não enxerga imagem, ela entra sem a checagem.

## 7.8.0 (10/12/2026)

### Mudou
- Personagem com menos de 14 anos não tem romance nenhum, nem leve: a história fica de amizade e aventura. No editor, o Romance aparece travado para essa idade e a ficha passa sozinha para Amizade e aventura; personagem antigo dessa idade que estava como romance passa a conversar assim também. De 14 a 17 anos continua como antes: romance leve, sem contato nem nada sensual.

## 7.7.1 (10/12/2026)

### Mudou
- Com o franco, a cena de sexo entre adultos agora sai no jeito de sexting: direta e quente, citando as partes íntimas sem rodeio, falando das reações do corpo, e com o personagem tomando as decisões e fazendo as próprias ações, sem parar para perguntar o que você quer. Com menor de idade na história, nada disso entra.

## 7.7.0 (09/12/2026)

### Novo
- **O franco é a IA do aparelho:** dois tamanhos, o **franco PC** (mais forte, só no app de janela, para computador com placa de vídeo) e o **franco celular** (mais leve, roda também no navegador e no celular). O app marca o recomendado para o seu aparelho. Ele não corta cena entre adultos e escreve rápido: no app de janela, numa placa como a RTX 5070, passa de 100 palavras-pedaço por segundo.
- **"Quem escreve", no topo das Configurações:** um interruptor entre **Sua chave** (Claude ou GPT) e **No aparelho** (o franco). Trocar não mexe em nenhuma conversa: a mesma história continua com a outra IA. No modo Sua chave, o franco continua podendo ser a reserva e a "IA do aparelho na recusa".
- Campo **Endereço dos pesos** no cartão do franco: os pesos ainda não foram publicados, então o download só funciona com um endereço.
- **Apagar os modelos antigos:** quem tinha baixado uma das IAs antigas vê um botão para liberar o espaço.

### Mudou
- Com personagem menor de idade, ou com você menor de idade no seu perfil, quem decide a trava de idade do franco é o próprio app: cada resposta é conferida antes de aparecer, e a que tenta ir para algo sexual é escrita de novo ou vira recusa. Por isso, nessas conversas, a resposta do franco aparece inteira de uma vez.
- Na lista de palavras da ficha, os palavrões de sexo (de órgão e de ato) passam sozinhos. Junto de "novinha" ou de uma idade menor de 18 continuam barrados. O resto (estupro, zoofilia, pornografia, ódio, automutilação e afins) continua igual.
- O tutorial e o cartão da IA explicam o franco, inclusive que ele erra conta e número: serve para ficção, não para dose de remédio nem dinheiro.

### Saiu
- As quatro IAs antigas do aparelho (Llama 3.2 1B e 3B, Gemma 4 E2B e Qwen3 8B).

## 7.6.1 (29/11/2026)

### Mudou
- No começo do editor, os dois blocos grandes viraram um cartão pequeno, "Criar com IA", com dois botões: "Pela descrição" e "Que já existe". Cada um abre o seu formulário só quando você toca nele, e tocar de novo fecha.

## 7.6.0 (29/11/2026)

### Novo
- **Criar pela descrição:** no começo do editor de personagem, conte do seu jeito como o personagem é e toque em "Gerar personagem inteiro". A IA escreve tudo de uma vez: nome, papel, idade, gêneros, descrição, personalidade, aparência, exemplos de fala, primeira mensagem, lore, objetivo e as fases de personalidade. Num romance, se a descrição diz que os dois já namoram, são noivos ou casados, a história já começa assim. Você confere as etapas antes de criar, e o "Desfazer" volta para a ficha vazia. O resumo, os tópicos de lore, os rituais e os passos do objetivo são feitos ao criar, como sempre.
- Personagem menor de idade pela descrição nunca vira adulto, e a história fica de amizade e aventura.

## 7.5.1 (29/11/2026)

### Mudou
- A opção das Configurações agora se chama só "IA do aparelho na recusa", com uma explicação mais curta. Ela funciona do mesmo jeito.

## 7.5.0 (29/11/2026)

### Novo
- **IA do aparelho como reserva:** em Configurações, "Se o modelo falhar", as IAs baixadas no aparelho agora aparecem como opção. Se o Claude ou o GPT cair, demorar demais ou ficar sem crédito, a IA do aparelho escreve aquela resposta. (Como principal ela já podia ser escolhida em "Quem escreve as respostas".)
- **IA do aparelho na recusa e na cena de sexo:** um interruptor novo em Configurações, "Modelo". Ligado, quando o Claude ou o GPT recusa uma parte, ou quando a cena chega ao sexo, a IA do aparelho escreve essa resposta sem corte. Depois a conversa volta para a IA principal, que nunca recebe esse texto: no lugar dele ela vê só um aviso de que a cena aconteceu, e segue a história dali. Com mais de uma IA baixada, dá para escolher qual escreve essas partes.
- Com personagem menor de idade, ou com você menor de idade no seu perfil, essa troca nunca acontece.

## 7.4.0 (29/11/2026)

### Novo
- **Personagem que já começa num relacionamento:** no editor, na etapa "A história", tem agora "Como os dois começam": do zero, já namorando, já noivos ou já casados (só em romance). Um casal não se conhece na história: o personagem já te trata como namorado, noivo ou casado, com a intimidade, as piadas internas e a vida a dois de quem já está junto.
- Os estágios de um casal são os momentos do casal: em crise, distantes, na rotina, apaixonados e inseparáveis. A história começa em "apaixonados" e pode esfriar (uma briga, a rotina) ou ficar ainda mais próxima.
- A primeira mensagem escrita pela IA vira um momento da vida dos dois juntos, nunca o dia em que se conheceram, e o objetivo sugerido vira algo de casal ("Reacender a paixão", "Planejar o casamento").

### Mudou
- Em casal, a opção de rivalidade não aparece (não combina com quem já está junto).

## 7.3.0 (29/11/2026)

### Novo
- **Ligações com o personagem:** o botão de telefone no topo da conversa liga para ele. Ele atende do jeito dele e fala em voz alta, e você responde falando ou pelo teclado da ligação. Tem "Interromper" para cortar a fala dele, microfone para silenciar e "Desligar". Tudo o que vocês falam entra na conversa com a etiqueta "Na ligação".
- **Quem ouve você nas ligações**, em Configurações, "Voz dos personagens": no aparelho (grátis, baixa uns 565 MB uma vez e roda na placa de vídeo), ElevenLabs ou OpenAI (com a sua chave) e, no celular, o do navegador. O automático usa a chave que você já tem.
- **Aba Tutorial**, como a do P.AI 1: tudo o que o app faz, explicado sem enrolação, com um índice no topo. Fica no menu lateral, num ícone de livro no topo do Início e em Configurações, "Guia do app".
- **IA no aparelho sem corte entre adultos:** com a IA que roda no aparelho, a história não pula mais as cenas de sexo entre personagens adultos. Com personagem menor de idade nada muda.
- O guia da primeira vez ganhou um passo sobre o botão de ligar.

### Mudou
- No celular, a lupa de procurar na conversa foi para dentro de "Mais opções", para o telefone caber no topo.
- Os Termos e a Privacidade dizem o que a voz e as ligações mandam para fora (com a voz e o reconhecimento do aparelho, nada sai dele).

## 7.2.1 (29/11/2026)

### Mudou
- Os sons gravados agora são sons de app (bipes, sininhos e cliques digitais suaves), e não gravações de coisas reais. Trocar de versão da resposta, por exemplo, faz um clique curto em vez de uma página virando. Ficaram mais curtos (de 0,2 a 1 segundo). O trovão da tempestade continua realista, porque ele faz parte da história.

## 7.2.0 (29/11/2026)

### Novo
- **Sons gravados:** os 13 sons do app (enviar, resposta, celular, conquista, diamantes, erro, quando o personagem puxa assunto, mais perto, mais longe, apagar, trocar de versão, personagem criado e trovão) agora são sons de verdade, feitos com a ElevenLabs, no lugar dos bipes sintetizados. Juntos têm uns 230 KB e vêm com o app, sem precisar de internet nem de chave.
- Interruptor "Sons gravados" nas Configurações, embaixo de "Sons": desligado, voltam os sons sintetizados de antes. Se algum arquivo não carregar, aquele som toca no jeito antigo.

## 7.1.0 (29/11/2026)

### Novo
- **Pausa entre as falas:** quando tem uma *ação* ou um (pensamento) entre duas falas, a voz faz uma pausa ali, do tamanho do gesto (um sorriso é rápido, levantar e ir até a janela demora um pouco mais). Vale para todas as vozes.
- **Efeitos sonoros nas ações, com a ElevenLabs:** quando o personagem faz algo com som (abrir uma mochila, fechar uma porta, arrastar uma cadeira), a IA marca o som e a ElevenLabs toca o efeito no meio da fala, na hora da ação. Na tela a marcação não aparece. No máximo um som por resposta.
- Interruptor "Efeitos sonoros nas ações" em Configurações, "Voz dos personagens" (ligado por padrão). Cada som novo gasta créditos da ElevenLabs; um som que já tocou fica guardado no aparelho e não gasta de novo.
- As amostras de voz (nas Configurações e no editor) agora têm uma ação no meio, para ouvir a pausa e o efeito.

### Corrigido
- Os interruptores da "Voz dos personagens" estavam encolhidos e, ligados, a bolinha passava por cima do texto. Agora são iguais aos do resto do app.

## 7.0.0 (28/11/2026)

A versão pula para 7.0.0 só pela regra de numeração (depois do 6.9 vem o 7.0); é uma atualização mediana.

### Novo
- **Voz de cada personagem:** no editor, em "Opções", tem agora o campo "Voz". Você escolhe a voz que aquele personagem usa no motor de voz ligado nas Configurações: uma das dez do aparelho, uma das vozes da OpenAI, uma voz da sua conta da ElevenLabs ou uma voz do sistema. Sem escolher, continua automática pelo gênero da ficha. O botão "Ouvir esta voz" deixa ouvir antes de salvar.
- **Como a voz soa (OpenAI):** um campo opcional para descrever a voz do personagem ("voz rouca e baixa, fala devagar"), que a voz da OpenAI segue.
- **Marcações de voz com a ElevenLabs:** com a voz da ElevenLabs ligada, a IA da conversa escreve dentro da fala marcações como [whispers], [laughs] e [sighs], e a voz sussurra, ri e suspira nesses pontos. Na tela as marcações não aparecem; as outras vozes leem a fala sem elas.

### Corrigido
- Voz da ElevenLabs que sumiu da conta agora dá um aviso claro, pedindo para escolher outra no editor.

## 6.9.0 (28/11/2026)

### Novo
- **Voz da ElevenLabs:** em Configurações, "Voz dos personagens", tem agora a opção ElevenLabs, com o modelo Eleven v4 (o mais novo deles, que fala português). Você cola a sua chave da ElevenLabs ali mesmo; ela fica só neste aparelho e só vai para a ElevenLabs, e a fala gasta os créditos do seu plano de lá.
- Cada personagem ganha uma voz da sua conta da ElevenLabs conforme o gênero da ficha, sempre a mesma. Se você salvou vozes em português na sua conta, elas vêm primeiro.
- Os erros mais comuns aparecem explicados: chave recusada, sem créditos no mês, chave sem permissão de voz e o bloqueio de "atividade incomum" do plano grátis.

## 6.8.1 (28/11/2026)

### Corrigido
- Personagem que começa frio com você e só depois passa a te tratar bem já estava te tratando bem na segunda mensagem. A ficha e o resumo contam o caminho inteiro da relação, e a IA pulava direto para o fim. Agora ela recebe onde a história está: no começo, o personagem fica do jeito que a ficha diz para o começo, e o tratamento só muda devagar, ao longo de muitas mensagens, pelo que acontece entre vocês.
- A relação não sobe mais de estágio logo nas primeiras respostas nem duas vezes seguidas: cada estágio dura pelo menos 6 respostas antes de poder subir. Descer continua podendo a qualquer hora.
- Os exemplos de fala (que mostram o personagem com carinho, ciúme, flerte) deixaram de puxar o carinho para antes da hora.

### Mudou
- O resumo de personagens novos separa como ele trata você no começo do que só acontece mais tarde. Os resumos que já existem ficam como estão (a correção acima vale para eles também).

## 6.8.0 (28/11/2026)

### Novo
- **Mais efeitos sonoros**, todos curtos, baixos e desligáveis no mesmo interruptor de sons das Configurações:
  - quando a personagem escreve sozinha (puxando assunto ou quando você volta), duas batidinhas e um toque, no lugar do som normal de resposta;
  - quando vocês ficam mais próximos, um acorde quente subindo; quando a relação esfria, notas caindo;
  - quando a cena vira tempestade, um trovão ao longe (segue a história, mesmo com os efeitos de tela desligados);
  - um "swish" ao apagar a última mensagem;
  - um estalo de papel ao trocar de versão de uma resposta ou voltar à original;
  - um brilho quando um personagem novo é criado.

## 6.7.1 (28/11/2026)

### Corrigido
- Quando a personagem puxava assunto sozinha (depois de você ficar um tempo sem responder) e você apagava essa mensagem, ela escrevia de novo poucos segundos depois, sem parar. Agora apagar conta como "agora não": ela fica quieta até a conversa andar, ou seja, até você mandar uma fala nova e ela responder. Vale também para a mensagem de quando você volta depois de umas horas.

## 6.7.0 (28/11/2026)

### Novo
- **Fala automática na conversa:** um botão de alto-falante no topo da conversa liga e desliga a leitura das respostas em voz alta, sem precisar ir às Configurações. Aceso, cada resposta nova já sai falada.
- **Regerar com opções:** o botão "Regerar" da última resposta agora pergunta como você quer a nova versão: outra versão, mais curta, mais longa, com mais emoção, ou do seu jeito (você escreve o que quer, como "mais ciumenta" ou "termina com uma pergunta").
- **Voltar à original:** depois de regerar, um botão leva direto de volta à primeira versão da resposta. As setas ‹ › continuam passando por todas as versões.

### Mudou
- Se a voz não conseguir falar (por exemplo, sem a voz baixada), o aviso agora aparece na própria conversa, com um atalho para as Configurações.

## 6.6.0 (28/11/2026)

### Novo
- **Voz dos personagens:** os personagens leem em voz alta o que falam. Toque numa fala e escolha "Ouvir", ou ligue "Ler as respostas sozinho" para cada resposta nova já sair falada. Só a fala é lida: *ações*, (pensamentos), {recados} e mensagens de celular ficam de fora.
- **Três jeitos de falar,** em Configurações, "Voz dos personagens":
  - **No aparelho (o padrão):** grátis e sem chave. Baixa uns 400 MB uma vez e depois funciona sem internet, na placa de vídeo quando dá. São 5 vozes femininas e 5 masculinas.
  - **OpenAI:** a mais expressiva, que fala com o jeito de cada personagem. Usa a sua chave da OpenAI e custa uns 2 centavos de dólar por minuto de fala (estimativa).
  - **Do sistema:** sem baixar nada. No computador sai robótica; no celular costuma ser boa.
- Cada personagem tem sempre a mesma voz, escolhida pelo gênero da ficha.
- Botões para ouvir uma voz feminina e uma masculina antes de usar, e para apagar a voz baixada.

## 6.5.0 (28/11/2026)

### Novo
- **Corretor automático:** enquanto você digita no chat e no editor de personagem, o app corrige na hora, como o teclado do celular: "vc" vira "você", "nao" vira "não", "hj" vira "hoje", o acento que faltou aparece, a primeira letra da frase vira maiúscula e o espaço antes da vírgula ou da interrogação some. Roda no aparelho, sem IA e sem gastar nada.
- Só troca o que não tem como estar certo: "esta" e "está", "e" e "é" ou "pq" ficam como você escreveu. Nome de personagem, o campo "Quem é" do personagem que já existe, {user}, links e números nunca são mexidos, e o "Papel" é corrigido sem ganhar maiúscula. *Ações* e (pensamentos) continuam começando em minúscula, do jeito do roleplay.
- Apagar logo depois de uma troca desfaz e deixa aquela palavra em paz dali em diante, naquele campo. A última palavra também é corrigida ao enviar ou ao sair do campo.
- Dá para desligar em Configurações, "Corretor automático".

## 6.4.0 (28/11/2026)

### Novo
- **Guia do app:** na primeira vez, um passeio pelas telas com a tela escurecida, um destaque no que importa e um balão explicando, com Voltar, Próximo e Pular. São três partes, cada uma aparece uma vez só: o início (escolher a IA, as histórias, criar personagem, diamantes, Você e Configurações), a primeira conversa (como escrever, Direção, sugestões, as opções de cada fala, procurar e mais opções) e a primeira criação de personagem (as etapas, personagem que já existe, os botões da IA e a revisão).
- **Ver o guia de novo:** nas Configurações, o botão mostra o guia outra vez, a partir do início. "Apagar todos os dados" também faz o guia voltar.

### Corrigido
- Três avisos ainda falavam em "entrar na sua conta", que não existe desde a 6.0.0. Agora dizem para colocar a chave ou baixar uma IA grátis nas configurações.

## 6.3.1 (27/11/2026)

### Novo
- **Primeira mensagem extra longa:** o seletor de tamanho ganhou "Extra longa", com até 1000 palavras. O campo da primeira mensagem passou a aceitar até 7000 letras para caber, e importar um personagem também aceita aberturas desse tamanho.

## 6.3.0 (27/11/2026)

### Novo
- **Tamanho da primeira mensagem:** no editor, logo acima do campo da primeira mensagem, dá para escolher Curta (60 a 110 palavras), Média (120 a 220, o tamanho de antes) ou Longa (250 a 400) antes de a IA escrever.
- **Ideia para a cena:** uma caixa opcional para contar a ideia da abertura (onde se passa, o que acontece, o tom). A IA usa a ideia sem sair do começo da história; em branco, ela inventa a cena a partir da ficha como antes.
- O tamanho e a ideia valem quando a IA escreve ou aprimora a primeira mensagem. Acrescentar e Alterar continuam com a caixa deles.

## 6.2.3 (27/11/2026)

### Mudou
- **Atualização do app sem token:** o botão "Procurar atualização" agora busca as versões no repositório público do P.AI 3, então não pede mais token do GitHub. As versões novas saem sempre lá.

## 6.2.2 (27/11/2026)

### Corrigido
- **Primeira mensagem do começo da história:** gerar a abertura com a IA não adianta mais o que só deveria acontecer depois. Um personagem que no começo não sente nada por você abre a história assim, sem corar nem dar sinal de interesse. A IA agora recebe como o personagem está na primeira fase de personalidade e o aviso de que as fases seguintes, a paixão e os segredos revelados depois ficam para depois. Vale para gerar, aprimorar, acrescentar e alterar a abertura, e também para a ficha de personagem que já existe.

## 6.2.1 (27/11/2026)

### Corrigido
- **Atualização do app sem token quando não precisa:** o botão "Procurar atualização" agora aparece sempre e procura direto. O campo do token do GitHub só aparece quando o GitHub esconde as versões (repositório privado) ou recusa o token guardado. Na versão pública, que não precisa de token, o botão não pede nada.

## 6.2.0 (27/11/2026)

### Novo
- **App de janela para o PC:** o P.AI 3 agora também abre como programa próprio, pelo atalho "P.AI 3" do menu Iniciar, sem navegador. Tudo continua no aparelho, inclusive a IA baixada, que roda na placa de vídeo do mesmo jeito. O app de janela começa vazio: as conversas do navegador passam para ele pelo backup (baixar no navegador, restaurar no app).
- **Atualização dentro do app:** nas Configurações do app de janela, "Procurar atualização" mostra o que mudou na versão nova, baixa, confere o pacote e reabre já atualizado. Se a versão nova não abrir, a anterior volta sozinha. Como o repositório é privado, o botão pede uma vez um token de leitura do GitHub.

## 6.1.0 (27/11/2026)

### Novo
- **Confirmação de 18 anos:** na primeira abertura, uma tela pergunta se você tem 18 anos ou mais, com os termos de uso e a privacidade a um toque. Sem confirmar, o app não abre. A resposta fica neste aparelho; "Apagar todos os dados" apaga junto, e a pergunta volta.

## 6.0.0 (27/11/2026)

Mudança grande no jeito de usar: o P.AI 3 virou um app todo grátis, sem conta, sem servidor e sem anúncio. A versão com conta, Premium, compra de diamantes e anúncios não foi jogada fora: está guardada no git (ramo `com-servidor`).

### Novo
- **IA grátis no aparelho:** em Configurações, "IA grátis no aparelho" baixa um modelo que roda no próprio aparelho, pela placa de vídeo, sem chave e sem internet depois de baixado. São quatro tamanhos, de 0,7 GB a 4,6 GB (Llama 3.2 1B, Llama 3.2 3B, Gemma 4 E2B e Qwen3 8B), e o app mostra qual é o recomendado para o seu aparelho (com placa de vídeo dedicada, o Qwen3 8B aparece como "Se a placa tiver 8 GB ou mais"), avisa o que pode não caber e trava o que não cabe no espaço do navegador. Com uma chave de reserva, a checagem de foto vai para ela, já que a IA do aparelho não enxerga imagens. Dá para usar, trocar e apagar cada um. É bem mais fraca que o Claude, e a tela diz isso.
- **Missões do dia:** quatro missões que começam de novo todo dia e pagam diamantes (conversar 10 mensagens, conversar 40, falar com dois personagens, criar ou editar um personagem). Ficam na tela "Missões e conquistas".
- **Apagar todos os dados:** em Configurações, apaga deste aparelho as conversas, os personagens, a memória, o perfil, os diamantes, as configurações, as chaves e as IAs baixadas, com confirmação antes.

### Mudou
- Para conversar, agora é a sua chave de API ou a IA do aparelho. Não existe mais "IA do P.AI", conta, plano grátis com limite nem Premium.
- Diamantes só vêm do bônus do dia, das missões e das conquistas, e ficam no aparelho. Ficou bem mais fácil juntar: o bônus do dia começa em 20 e sobe até 60 com a sequência (antes, de 5 a 15), e as conquistas pagam umas três vezes mais.
- A loja ficou só com os itens de visual, comprados com diamantes.
- Os termos de uso e a privacidade foram reescritos para um app sem conta e sem servidor.
- Com a IA do aparelho, a personagem recebe instruções mais curtas, que modelo pequeno consegue seguir.

### Saiu
- Conta (login), plano grátis com limite, Premium, compra de diamantes, mensagens extras e anúncios.

## 5.1.0 (27/11/2026)

### Novo
- **"Acrescentar" e "Alterar" no resumo e nos exemplos de fala:** no fim da criação, os dois campos ganharam os mesmos botões dos outros campos da ficha. "Acrescentar" encaixa um detalhe (ou uma fala nova) sem mexer no resto; "Alterar" muda o que você pedir e ajusta o texto todo para continuar fazendo sentido. "Desfazer" volta ao texto de antes da última mudança da IA. O campo opcional de exemplos de fala, na revisão, também ganhou os dois botões.

## 5.0.0 (27/11/2026)

A versão pulou de 4.9 para 5.0 pela regra de versão (o número do meio não passa de 9), não por ser uma mudança enorme.

### Novo
- **Exemplos de fala feitos pela IA:** agora funcionam como o resumo. Na revisão tem a caixa "Criar os exemplos de fala com a IA" (ou "Refazer", se já existem): marcada, a IA escreve uns 10 exemplos bem diferentes entre si (alegre, com ciúme, com vergonha, provocando, cansada...), a partir do resumo, logo depois de escrevê-lo. Desmarcada, aparece o campo "Exemplos de fala (opcional)" para você escrever os seus.
- Os exemplos aparecem no fim da criação, junto do resumo, para ler e editar antes de seguir.

### Mudou
- O campo "Exemplos de fala" saiu da etapa "Quem é" e foi para a revisão.
- Os exemplos de fala continuam indo para a IA em todas as mensagens, num bloco próprio, mesmo quando existe resumo.
- O resumo não conta mais os exemplos de fala para decidir o tamanho, já que eles vão inteiros para a IA.

## 4.9.0 (27/11/2026)

### Novo
- **O resumo aparece no fim da criação:** quando a IA termina, a tela mostra o resumo inteiro, com o número de palavras, para ler e editar ali mesmo. "Salvar o resumo e seguir" guarda o que você mudou, "Voltar ao texto da IA" desfaz as suas mudanças, e sem mexer o botão é só "Ir conversar" (ou "Concluir", na edição). Vale também para o "Gerar o que falta".

### Mudou
- **Tela de criação mais bonita:** uma luz quente respira atrás do círculo, faíscas saem dele e somem, o arco brilha e tem um ponto de luz na ponta que anda junto com o progresso. No monitor grande o círculo, a foto e os textos ficam maiores. Com "reduzir movimento" ligado no sistema, as faíscas e a luz ficam paradas.

## 4.8.0 (27/11/2026)

### Novo
- **Tela de criação:** ao criar ou salvar um personagem, abre uma tela com um círculo que vai enchendo enquanto a IA escreve o resumo, com a porcentagem, a parte em que ela está (resumo, tópicos da lore, rituais, passos) e as últimas palavras que ela acabou de escrever. "Gerar o que falta" usa a mesma tela.

### Mudou
- **Resumo do personagem maior e do tamanho da ficha:** é o resumo que a IA lê nas conversas no lugar da ficha, então ele cresceu para não perder detalhes. Tem cerca de 3/4 de tudo o que está escrito na ficha, entre 150 e 1100 palavras: um personagem do tamanho dos do catálogo ganha uns 500 (antes eram até 220). No teste, o resumo da Nerys foi de 178 para 526 palavras, em uns 12 segundos.
- **Na revisão, o resumo virou só uma caixa de marcar:** "Criar o resumo do personagem" (ou "Refazer", na edição). Desmarcada, a IA lê os campos da ficha direto. Na edição ela já vem marcada quando você mudou algo que o resumo conta.
- **Sem travessão nas falas dos personagens:** pausa e hesitação agora vêm com reticências ("Eu... eu não sei"), e a fala não começa mais com travessão. Vale para a conversa, a primeira mensagem e os exemplos de fala; o que vier com travessão é limpo sozinho, inclusive nas mensagens antigas.

## 4.7.1 (27/11/2026)

### Corrigido
- Mudar a idade no editor não chegava na ficha: a revisão continuava mostrando a idade antiga, e a idade nova não era salva. Pior: depois de mexer na idade, "Criar personagem" (e "Salvar alterações") não fazia nada, por isso o resumo nunca era gerado. Agora a idade muda na hora e o botão funciona.
- A idade em "Você" também não era guardada pelo mesmo motivo. Agora fica salva.

### Mudou
- Ao criar ou salvar um personagem, aparece o que está acontecendo: primeiro "Salvando o personagem...", depois "Personagem salvo. Agora a IA está escrevendo o resumo do personagem..." (com o que ela está escrevendo e quanto tempo leva, uns 10 a 20 segundos), com um indicador girando.

## 4.7.0 (27/11/2026)

### Novo
- **Alterar o personagem todo:** no topo do editor, em qualquer etapa. Você diz o que quer mudar ("ela é ruiva", "ele mora em Lisboa", "ela é uma sereia do lago") e a IA muda isso em todos os campos onde aparece: descrição, personalidade, aparência, falas, abertura, lore, objetivo, fases, rituais e passos. O resto fica como estava. Aparece o que mudou, com um botão para desfazer, e o resumo do personagem é refeito ao salvar. A idade não cruza os 18 anos por aqui, nem para cima nem para baixo: isso continua sendo à mão, no Básico.

### Mudou
- As fichas feitas pela IA ficaram mais firmes em não dar gênero a quem conversa ("{user} foi colocado", "você tá cansado", "um aluno novo"). A regra ficou mais clara para a IA e, se mesmo assim escapar uma frase assim, o app reescreve só essa frase sozinho, sem custo quando não acontece. Vale para gerar campo, aprimorar, acrescentar, alterar, a criação completa e o personagem que já existe.
- "Alterar" (de um campo e do personagem todo) não compara mais com a versão antiga ("ela não nasceu de um rio"): a versão nova é escrita como a única que existiu.

## 4.6.0 (27/11/2026)

### Novo
- **Alterar:** ao lado de "Acrescentar", nos campos grandes do editor. Ele pergunta o que você quer alterar ("ela é ruiva em vez de loira", "é tímida em vez de debochada") e a IA reescreve o campo com a mudança, ajustando o resto do texto para continuar fazendo sentido, sem sobrar nada da versão antiga. O que não tem a ver com a mudança fica igual. "Desfazer" volta ao texto de antes.

### Mudou
- No celular, os botões da IA de cada campo descem juntos para a linha de baixo quando não cabem ao lado do nome do campo, em vez de sobrar um sozinho.

## 4.5.0 (27/11/2026)

### Novo
- **Acrescentar:** nos campos grandes do editor (descrição, personalidade, aparência, exemplos de fala, primeira mensagem e história por trás), ao lado de "Aprimorar", o botão "Acrescentar" abre uma caixinha perguntando o que você quer acrescentar. A IA mantém o texto que já estava e encaixa o detalhe novo, deixando o campo maior. Deixando a caixinha em branco, a IA inventa um detalhe que combine com o personagem. "Desfazer" volta ao texto de antes.

### Corrigido
- No "Personagem que já existe" fora do universo da obra, a ficha não escreve mais "fora do universo de..." ou "universo alternativo" no meio dos textos: o cenário novo é tratado como o único mundo da história. Só o aviso depois de criar diz de onde a história saiu.

## 4.4.1 (27/11/2026)

### Corrigido
- No "Personagem que já existe", o campo "Do seu jeito" cortava o texto em 300 caracteres. Agora cabem 2000, numa caixa de várias linhas, e um contador aparece quando estiver perto do fim. O texto inteiro chega na IA.

## 4.4.0 (27/11/2026)

### Novo
- **Efeitos sonoros:** um som baixinho ao enviar, quando chega a resposta, uma vibração quando a mensagem é de celular, um arpejo nas conquistas, moedinha na loja e um som de erro quando algo falha. Dá para desligar em Configurações, no interruptor "Sons". Com o app em segundo plano, nada toca.

### Mudou
- Os personagens escrevem como alguém conversando: palavras simples, frases curtas, "tá", "pra", "né". Saiu a escrita poética (luz dourada banhando o rosto, silêncio que pesa, tempo que para). Se escapar uma frase assim, a resposta seguinte recebe um lembrete para voltar ao jeito simples.
- A IA que cria personagens (os campos do editor, a criação completa e o "Personagem que já existe") também escreve simples: descrição, história e abertura como alguém contando para um amigo, sem floreio.

## 4.3.0 (24/11/2026)

### Novo
- **Como te tratar:** em "Você" (e nas boas-vindas) dá para escolher masculino, feminino, neutro ou não dizer. Os personagens passam a falar com você do jeito escolhido ("cansada", "a atrasada"); sem escolha, evitam palavras com gênero em vez de presumir o masculino.

### Mudou
- O "Personagem que já existe" agora usa o Claude Sonnet, que conhece as obras muito melhor (personalidade, aparência e idade certas com mais frequência). Demora uns 20 segundos e custa por volta de US$ 0,03 por personagem; as conversas continuam no Haiku.
- As ações do personagem ficam sempre em primeira pessoa ("pego", "cruzo os braços"), sem misturar com terceira pessoa.
- As fichas criadas pela IA não marcam mais o gênero de quem conversa ("você chegou há pouco", e não "você é um funcionário novo").
- Personagem adulto na obra é descrito como adulto, sem palavras de aparência infantil.

## 4.2.3 (24/11/2026)

### Corrigido
- No "Personagem que já existe", pedir algo que as regras não deixam (como versão adulta de um personagem que é menor na obra) não termina mais em "a IA não conhece esse personagem": a ficha sai com a idade da obra, como amizade e aventura, e o aviso explica o que não foi seguido.
- A versão adulta de personagem menor de idade agora é barrada pelo próprio app, e não só pela instrução à IA: se a ficha vier mais velha que a idade da obra, ela não é aplicada e a tela explica por quê.

## 4.2.2 (23/11/2026)

### Corrigido
- No "Personagem que já existe", pedir a história fora do universo da obra (por exemplo, "romance na faculdade, fora do universo dela, mas com os poderes") agora funciona: a ficha inteira acontece no cenário que você pediu e do mundo original só vem o que você mandou manter. Antes a IA voltava para o mundo da obra.
- O aviso depois de criar mostra o cenário que a IA escolheu, para conferir de cara.
- Personagem que é adulto na obra mas parece jovem ou é baixinho continua adulto. A IA ainda pode lembrar errado a idade de algum personagem; se acontecer, dá para corrigir a idade no editor.

## 4.2.1 (23/11/2026)

### Novo
- Os seis personagens que chegaram na 3.0.0 ganharam retrato: Caspian Rook, Vesna Korhal, Ansel Thorne, Ilse Varga, Lucan Ferrow e Ondine Halloway. A foto aparece sozinha na próxima vez que o app abrir (quem já tinha trocado ou tirado a foto de um deles fica como está).

## 4.2.0 (23/11/2026)

### Novo
- **Personagem que já existe:** no começo de "Novo personagem", digite quem é (por exemplo "Makima, de Chainsaw Man"), diga se quer romance, amizade ou nenhuma relação e, se quiser, como imagina a história. A IA monta a ficha inteira com o que sabe da obra (nome, idade, aparência, personalidade, jeito de falar, mundo, gêneros e a cena de abertura) e leva você direto para revisar. Dá para desfazer com um toque.
- Personagem que é menor de idade na obra continua com a idade da obra, e a história vira amizade e aventura, sem romance, com um aviso explicando. Pessoa real não vira personagem.

## 4.1.0 (07/11/2026)

### Mudou
- O plano grátis passou de 30 para **100 mensagens por dia**.
- O Premium agora tem limite à vista: **500 mensagens por dia** (antes era "sem limite"), sem anúncios como antes. A tela da conta mostra quanto você já usou nos dois planos.
- Mensagens extras da loja também valem no Premium, para os dias em que as 500 não bastarem.

### Corrigido
- Rodando no computador, a conta, a loja e as conquistas não apareciam: o servidor do P.AI precisava ser ligado à parte. Agora `npm run dev` sobe o app e o servidor juntos, e o Início avisa se o servidor estiver desligado.
- Entrar pelo endereço `localhost` perdia o login na volta (o app voltava para `127.0.0.1`). Agora volta para o mesmo endereço, inclusive pelo celular na rede de casa.
- Depois de confirmar a idade, o app termina as boas-vindas em vez de ficar parado na conta.

## 4.0.0 (07/11/2026)

### Novo
- **Conta do P.AI e a IA do P.AI.** Agora dá para conversar sem chave de API nenhuma: você entra com e-mail ou Google, confirma que tem 18 anos e aceita os termos, e a IA vem do servidor do P.AI. As conversas continuam só no seu aparelho; o servidor guarda só a conta, o plano e quanto você usou no dia.
- **Plano grátis:** 30 mensagens por dia, que voltam à meia-noite, com um anúncio no fim do Início (nunca dentro da conversa).
- **Premium (R$ 49,90 por mês):** sem limite do dia e sem anúncios. Assina e cancela na tela da conta, sem falar com ninguém; depois de cancelar, ele vale até o fim do mês pago.
- **Diamantes:** a moeda do app. Ganha com o bônus do dia (que cresce com a sequência de dias) e com as conquistas, ou compra em pacotes de R$ 4,90 a R$ 39,90 com Pix ou cartão.
- **Loja:** troque a cor do app (Coral, Ameixa, Jade, Âmbar, Aurora e Rubi), o jeito dos balões da conversa e o anel em volta do personagem. Vale em qualquer aparelho em que você entrar. No plano grátis, dá para comprar mensagens extras com diamantes quando as do dia acabam.
- **Conquistas:** doze, da primeira mensagem às 10.000, de três dias seguidos a um mês, de cinco personagens a quinze. Cada uma paga diamantes na hora, e um aviso aparece quando sai uma.
- **Termos de uso e política de privacidade**, e o botão de apagar a conta.
- No começo de cada conversa aparece "Você está conversando com uma IA. Tudo aqui é ficção."

### Mudou
- Nas configurações, você escolhe de onde vem a IA: a do P.AI (com a conta) ou a sua própria chave, como antes. Quem já usava chave continua usando a chave até trocar.
- As boas-vindas começam pela conta em vez da chave.
- No menu do computador entraram Conta, Loja (com o saldo de diamantes) e Conquistas.

## 3.0.0 (07/11/2026)

### Novo
- **Memória longa para conversas de milhares de mensagens.** A cada 40 mensagens a personagem escreve um capítulo do que aconteceu (com os fatos que valem lembrar e as viradas que a história nunca pode contradizer); a cada 8 capítulos, uma parte; e um resumo da história inteira vai sempre junto. Assim ela lembra do primeiro beijo, da briga e da promessa mesmo depois de 10.000 mensagens.
- **Lembrança por assunto:** quando você fala de algo antigo ("lembra do Pipoca?"), o app acha o capítulo e o trecho exato da conversa em que isso apareceu e manda para a personagem.
- **Busca na conversa:** uma lupa no topo do chat acha qualquer mensagem, sem ligar para acento, e leva até ela.
- **Linhas da história:** "Tentar diferente daqui" em qualquer mensagem abre um caminho novo a partir dali, e o antigo continua salvo. Dá para trocar de linha, renomear e apagar.
- **Capítulos na aba "O que ela sabe":** a história até aqui e cada capítulo aparecem lá, e dá para corrigir.
- **Seis personagens novos no catálogo:** Caspian Rook (piratas), Vesna Korhal (cyberpunk), Ansel Thorne (realeza), Ilse Varga (esgrima), Lucan Ferrow (escritório) e Ondine Halloway (mitologia). Os retratos chegam numa próxima versão; até lá aparece a inicial.

### Mudou
- **Respostas mais baratas e mais rápidas de começar:** o pedido para a IA foi reorganizado para usar o cache da Anthropic, que cobra um décimo pelo que se repete de uma mensagem para a outra.
- O que ela sabe de você vai até 150 notas, e quando passa disso as repetidas são juntadas em vez de as mais antigas sumirem. As notas que têm a ver com a cena entram mesmo quando são antigas.
- O chat desenha só as últimas mensagens e carrega as anteriores quando você sobe, então conversa enorme abre na hora.
- No celular, o topo do chat ficou com a lupa e um botão "mais" (Editar, O que ela sabe, Linhas e Recomeçar), para o nome caber.
- O backup leva os capítulos. Backup antigo continua entrando, e os capítulos se refazem sozinhos.

## 2.0.0 (07/11/2026)

### Novo
- **Animações no app inteiro**, curtas e leves:
  - trocar de tela agora tem uma passagem suave, com o menu do lado parado;
  - no Início, o retrato do destaque assenta e o texto entra linha a linha quando a página abre; os pôsteres levantam quando o mouse passa e o número do Top 10 acende;
  - no chat, as sugestões de fala entram uma depois da outra, a mensagem de celular nova vibra, e a faixa do estágio brilha quando a relação sobe;
  - no editor, a barra da etapa enche, o gênero escolhido dá um pulinho e o dado gira quando você sorteia um nome;
  - o menu lateral e o painel do chat abrem e fecham deslizando, e as janelas de confirmação aparecem com suavidade.

### Mudou
- As opções de ligar e desligar (no editor e nas Configurações) viraram interruptores que deslizam.
- Com "reduzir animações" ligado no sistema, o app não para tudo: tira o que se mexe e deixa só os fades.

## 1.9.0 (07/11/2026)

### Novo
- **Sortear nome**: no editor, o botão ao lado do nome tira um nome aleatório na hora, sem precisar de chave. Dá para escolher o estilo (moderno, fantasia, futurista, de época ou japonês); sem escolher, ele combina com os gêneros da história. Se o campo Gênero diz feminino ou masculino, o nome acompanha.
- **Dez gêneros novos**: Cyberpunk, Steampunk, Isekai, Máfia e crime, Realeza e intriga, Piratas e mar, Faroeste, Esporte, Trabalho e Mitologia. Cada um muda o clima de toda resposta, como os outros, e aparece nas fileiras do Início. Os de mundo sem celular (steampunk, isekai, realeza, piratas, faroeste e mitologia) já começam sem mensagens de celular.

## 1.8.1 (07/11/2026)

### Mudou
- **Romance mais safado.** A malícia agora aparece no corpo e não só na conversa, e começa mais cedo: no começo, duplo sentido, falar baixinho no ouvido, encostar de propósito; no meio da relação, encurralar contra a parede, o quase beijo, a mão que demora na cintura; mais para o fim, beijar sem pedir licença e puxar para o quarto. A cena de sexo continua pulando para depois do ato, e se você recua ou diz não, o personagem para na hora.

## 1.8.0 (07/11/2026)

### Novo
- **Mensagens de celular agora têm interruptor** (no editor, em Opções). Numa história medieval ela não manda mais mensagem pelo celular: fantasia, histórico e pós-apocalipse já começam desligados, e você pode ligar ou desligar em qualquer personagem.
- **Pensamentos do personagem**: ela passa a mostrar o que pensa entre (parênteses), como (será que ele sabe do meu segredo?), quase toda resposta. Aparece no balão, mais claro, e na história você não "ouve" o pensamento dela.
- **Conversa fora da história com {chaves}**: escreva algo como {fala em inglês} e ela responde entre chaves e segue o pedido. Ela nunca usa chaves se você não usar antes.

### Mudou
- As ações dela entre *asteriscos* agora vêm em primeira pessoa (*pego o copo e bebo*).
- O **Destaque da semana** no Início virou o mesmo cartão grande do topo, espelhado: o retrato à esquerda e o texto à direita.
- A dica embaixo do campo de escrever explica também as {chaves}.

## 1.7.0 (07/11/2026)

### Novo
- Início no estilo Netflix, com blocos diferentes entre as fileiras:
  - **Explorar**: um botão por gênero que leva direto à fileira dele, e o "Surpreenda-me", que abre um personagem sorteado.
  - **Top 10 no seu P.AI**: com o número grande atrás de cada pôster. Primeiro vêm os que você mais conversa; enquanto você não conversou com ninguém, valem os favoritos da casa (e a fileira diz isso).
  - **Destaque da semana**: um cartão largo com outro personagem, que muda toda semana.
  - **Porque você conversou com...**: histórias parecidas com a última que você abriu.
  - **Para esta noite / esta tarde / começar o dia**: muda com a hora (de noite, romance, mistério e medo; de manhã, histórias leves).
  - **Adicionados recentemente**, quando houver personagens novos.

## 1.6.2 (07/11/2026)

### Mudou
- O Início ganhou fileiras por assunto, que rolam para o lado: Histórias para começar, Do P.AI, Criados por você, Romance, Amizade e aventura e uma fileira para cada gênero com pelo menos dois personagens (Fantasia, Ação, Sobrenatural...). No computador, cada fileira tem setas. Fileira vazia ou igual a uma de cima não aparece.
- A grade com todo mundo continua no fim, como "Todos os personagens".

## 1.6.1 (06/11/2026)

### Mudou
- O fundo da cena deixou de ser só um degradê: agora tem manchas de cor espalhadas pela tela, com duas cores de cada lugar (na taverna, âmbar e vinho; na cidade, roxo e ciano; na neve, azul-gelo e lilás), que se mexem bem devagar. Cena romântica puxa as manchas para o vinho. Com "reduzir animações", elas ficam paradas.
- A escuridão da noite não cobre mais os efeitos (a chuva continua visível à noite).

## 1.6.0 (06/11/2026)

### Novo
- Gêneros da história: Comédia, Terror, Mistério, Fantasia, Ficção científica, Sobrenatural, Ação, Drama, Dia a dia, Histórico, Faculdade e Pós-apocalipse, até 3 por personagem. O gênero manda no clima de toda resposta, seja qual for o resto da ficha: em comédia o personagem faz piada e inventa situações absurdas e nada fica triste ou medonho; em terror o clima é sério e tenso, sem piada, e tenta dar medo em você. Dá para misturar.
- Fundo da cena: o fundo do chat muda conforme a história. Taverna fica marrom e âmbar, a noite escurece, cena romântica puxa para o bordô, cena de medo escurece e avermelha, neve fica azul-clara, e a troca é suave. Vale no celular e no PC, nos dois temas.
- Efeitos no fundo (opcional, desligado de início): chuva, tempestade com relâmpago, neve, neblina, vaga-lumes, brasas, pétalas, poeira e estrelas, conforme o que acontece na cena. Somem se o sistema estiver com "reduzir animações".
- Nas Configurações, em Aparência: escolha do fundo (Da cena, Retrato ou Simples) e o interruptor dos efeitos.
- Os 8 personagens do catálogo ganharam os gêneros deles (quem já tinha recebe ao abrir o app).

### Mudou
- No editor, "Tipo de história" virou "Relação" (Romance, Amizade e aventura, Sem relação) e ganhou a escolha de Gênero logo embaixo.
- Início redesenhado: um destaque grande no topo com a história que você está seguindo (ou uma para começar), cartões maiores em "Continuar conversando" e a grade de personagens em pôsteres com o retrato, o nome por cima e os gêneros.
- Aba Você redesenhada: um cartão no topo mostra como os personagens te veem (nome, idade, traços e o que você contou), os perfis viram cartões e, no PC, as seções ficam em duas colunas.

## 1.5.4 (06/11/2026)

### Corrigido
- Os personagens ficaram misteriosos demais depois da 1.5.3. Agora só o segredo da ficha fica guardado; no resto eles conversam, contam do dia, opinam e perguntam como qualquer pessoa, sem frase enigmática.
- Quando o personagem pergunta sobre algo do mundo dele que você não teria como saber (de onde você veio, para onde vai), ele mesmo dá os nomes ou as opções na pergunta. E o que você inventar sobre o mundo ou sobre a sua vida vira verdade na história.
- Se você foge de uma pergunta que importa para o personagem, ele não aceita de cara: estranha, insiste uma ou duas vezes ou desconfia antes de deixar para lá.
- O personagem puxava assunto sozinho depois de 2 minutos sem resposta, sempre, e com assunto solto. Agora ele espera 10 minutos, não faz isso quando acabou de te perguntar algo (está esperando a resposta), faz no máximo uma vez a cada meia hora e continua o assunto de agora.

## 1.5.3 (06/11/2026)

### Corrigido
- A IA escrevia como um livro, narrando a cena. A narração da abertura agora vai para ela como contexto do que já aconteceu, e não como exemplo de como ela escreve; só a ação e a fala do personagem contam como a primeira mensagem dele. A regra de conversa também ficou clara: nada de descrever o cenário em parágrafo, ação curta e fala do jeito que uma pessoa daquele mundo falaria.
- Os personagens contavam os segredos para quem tinham acabado de conhecer. Agora, se perguntarem, eles hesitam, desconversam ou mentem, e só contam quando a história tiver construído confiança.
- A Tamsin não deixa mais escapar as quatrocentas voltas na abertura: ela leva um susto, disfarça e segue como se nada fosse. A ficha dela agora diz que ela nunca conta do ciclo a um estranho.

Conversa que já começou com a abertura antiga da Tamsin continua como está; para ver a nova, use "Recomeçar a história".

## 1.5.2 (06/11/2026)

### Mudou
- O painel de detalhes do personagem, à direita do chat, também recolhe: a seta no topo dele deixa só uma faixa com o retrato e os atalhos (o que ela sabe de você, editar e recomeçar). Clicar no retrato ou na seta abre de novo.
- O app lembra se o painel ficou recolhido, para todos os personagens.

## 1.5.1 (06/11/2026)

### Mudou
- A barra lateral do computador recolhe: o botão de seta no topo deixa só uma faixa estreita com os ícones e os retratos (o nome aparece ao parar o mouse em cima), e outro clique abre de novo.
- Cada parte da barra (Menu, Conversas e Personagens) abre e fecha sozinha, clicando no título.
- O app lembra o que ficou recolhido neste navegador.

## 1.5.0 (06/11/2026)

### Novo
- No computador, o app usa a tela inteira: uma barra à esquerda com Início, Criar, Você, Configurações e a lista de conversas e personagens, sempre à mão.
- No chat, num monitor largo, um painel à direita mostra o retrato grande, a história do personagem, o seu objetivo, onde vocês estão e os atalhos. A conversa fica no meio, com o retrato do personagem como luz de fundo.
- No editor, num monitor largo, as etapas viram uma lista com nome do lado e aparece uma prévia ao vivo de como o personagem e a abertura vão ficar.
- Configurações e Você viram cartões em colunas no computador.
- Botão "Recomeçar a história": apaga a conversa e o que o personagem sabe de você e abre a história de novo do começo. A ficha continua igual. No celular ele fica no começo da conversa; no computador, no painel e no topo.

### Mudou
- As aberturas dos 8 personagens do catálogo viraram cenas de verdade: onde e quando a história se passa, o que existe naquele mundo, quem você é ali, a fama do personagem, os dois se conhecendo (ou como se conheceram) e um sinal do que o personagem sente por você.
- A ficha de cada um passou a dizer quem você é na história, para a IA não esquecer depois que a abertura sai das últimas mensagens.
- Quem já tinha os personagens recebe as aberturas novas ao abrir o app. O que você editou não muda, e conversa em que você já escreveu fica como está.
- Nos romances, o sentimento do personagem começa pequeno (uma queda escondida, um olhar que demora) e cresce com a relação, e a malícia cresce junto: olhar e provocação no começo, duplo sentido e iniciativa depois.
- Malícia e flerte valem em qualquer tipo de história quando a ficha pede: um personagem safado não precisa ser de romance.
- Cena de sexo pula para depois do ato em vez de ser desviada. Nada é descrito. Com alguém menor de 18 anos, nada disso vale, como sempre.
- O "Gerar" da primeira mensagem e da descrição no editor segue a mesma receita das aberturas novas, e a primeira mensagem aceita até 3000 caracteres.
- Sem nome no seu perfil, o texto troca o seu nome por "Você" com letra maiúscula no começo da frase.

## 1.4.0 (06/11/2026)

### Mudou
- Os nomes dos personagens e os títulos trocaram a letra serifada itálica por uma sem serifa, mais firme (Bricolage Grotesque).
- Os títulos de seção da tela inicial ("Continuar conversando", "Personagens") deixaram de ser letrinhas em caixa alta e viraram títulos de verdade.
- Num monitor largo, a tela inicial ocupa a largura toda, com cartões maiores, em vez de ficar numa coluna estreita no meio.
- Os nomes nos cartões ficam centralizados quando quebram em duas linhas.
- A seleção de texto, o cursor de digitação e a barra de rolagem usam as cores do app.
- Botões afundam um pouco ao serem tocados.

## 1.3.0 (28/10/2026)

### Novo
- Os 8 personagens do catálogo ganharam retrato (desenhado no Stable Diffusion, em estilo de ilustração). Ele aparece no círculo da lista, da conversa e das boas-vindas.
- O retrato é posto uma vez só: se você trocar ou tirar a foto de um personagem do catálogo, o app não mexe mais nela. Quem já tinha o catálogo da versão anterior ganha os retratos ao abrir o app.

## 1.2.1 (28/10/2026)

### Mudou
- No editor, os rótulos das fases agora dizem "o personagem" em vez de "ele" ("Como o personagem é nesta fase"), para valer também para as personagens femininas.

## 1.2.0 (28/10/2026)

### Novo
- Catálogo inicial com 8 personagens prontos, todos adultos (18 a 25 anos) e sem nada explícito: Nerys Vael (espírito de um rio enterrado), Elowen Marsh (rival numa academia de magia), Tamsin Corvelle (princesa presa num dia que se repete), Soren Hallvard (cavaleiro proibido de se aproximar), Sorcha Reeve (caçadora de monstros de promessas quebradas), Kes Oduya (contrabandista de memórias apagadas), Marit Lindqvist (colega de república que toca violoncelo) e Emrys Calloway (dono de um café que fecha tarde).
- Cada um vem com lore, fases de personalidade, arco, hábitos do casal (nos romances) e primeira cena. Seis são romances e dois são ficção; Elowen e Kes usam o conjunto de rivalidade, e Tamsin e Sorcha usam o tempo da história.
- Os personagens aparecem na primeira abertura do app e na escolha das boas-vindas. Se você apagar um, ele não volta.

## 1.1.0 (28/10/2026)

A história ganha corpo: o mundo do personagem, fases de personalidade, um arco para seguir e um botão para você empurrar a cena. Nada disso aparece como menu ou painel; a personagem só passa a agir assim.

### Novo
- Botão "Direção", do lado esquerdo do campo de texto: abre uma folha com seis opções (mudar de cena, lembrar do passado, aumentar a tensão, um momento mais íntimo, passar o tempo, dar uma pausa). Vale só para a próxima resposta, aparece como etiqueta na sua fala e dá para mandar sem escrever nada. Se você ou o personagem são menores de 18 anos, a opção "mais íntimo" some.
- A lore do personagem passa a entrar na conversa: só os tópicos cujas palavras aparecem nas últimas falas, e dentro de um limite de tamanho, para a resposta não ficar pesada.
- O app percebe o tipo de cena (romântica, flerte, tensão, conflito, consolo, humor, mistério, dia a dia, saudade, íntima) e ajusta o que a personagem enfatiza, quanta lore e quantas memórias entram.
- Fases de personalidade: o personagem muda de jeito ao longo da história. Cada fase pode ter um acontecimento que faz passar para a próxima, e a mudança só acontece depois de algumas respostas na fase. A IA nunca vê as fases futuras.
- Arco da história: o objetivo vira uma sequência de passos. O app controla o ritmo (respirar no começo, seguir, retomar se a trama parou) e a IA diz quando um passo foi cumprido.
- Pessoas ao redor: ao abrir uma conversa nova, a IA inventa de 2 a 4 pessoas da vida do personagem (amiga, vizinho, chefe) com um segredo cada. Elas podem aparecer na história.
- Rivalidade, hábitos do casal (rituais) e tempo da história (hora e dia que só andam quando a cena anda) agora são usados na conversa.
- Atrito da cena: chuva na rua, lugar fechando à noite, silêncio longo e outras situações do mundo que aparecem de vez em quando, sem se repetirem seguidas.
- Continuidade: a cada 3 respostas a IA confere em segundo plano se algo se perdeu (lugar, clima, o que foi dito) e deixa um lembrete curto para as próximas.
- Aviso de estilo: o app percebe respostas com tom de terapeuta, de assistente, de fecho de novela ou com abertura repetida, e pede à resposta seguinte que evite isso. Não custa nada e nunca refaz a resposta sozinho.
- No editor, cada fase tem o campo opcional "o que faz passar para a próxima", e "Gerar fases" já preenche isso.

### Mudou
- O pedido enviado à IA ficou mais completo, mas continua com cada regra em um lugar só.
- O arquivo exportado e a moderação de texto passam a incluir o novo campo das fases.

## 1.0.0 (28/10/2026)

Fecha a v1: tudo o que o app precisa para ser usado de ponta a ponta. Só falta o catálogo de personagens, que depende da sua aprovação.

### Novo
- Vários perfis seus (por exemplo "eu de verdade" e "eu nessa história"), um ativo por vez. Dá para criar, duplicar, renomear e apagar (o último não sai). Tela nova "Você", em Configurações.
- Seus traços (até 5, de uma lista ou escritos por você): a personagem passa a notar e reagir a eles.
- Apelidos por estágio da relação (romance, ficção e rivalidade): você escreve ou pede sugestões à IA, e ela te chama pelo apelido do estágio em que vocês estão.
- A home virou um feed: saudação com o seu nome, "Continuar conversando" com a última mensagem e há quanto tempo, e a grade de personagens.
- Boas-vindas em três passos (chave, quem é você, com quem falar), uma vez só e só para quem ainda não colocou chave. Dá para pular. Explica que o que fica entre (parênteses) é só pensamento seu.
- App instalável (PWA): ícone próprio (o anel de status com o ponto verde), abre em tela cheia e funciona sem internet depois da primeira visita. A conversa com a IA nunca fica guardada em cache.
- No iPhone, um aviso único explica como instalar na tela inicial, porque o sistema pode apagar os dados de um site que fica uma semana sem abrir.

### Mudou
- O perfil que você já tinha vira o primeiro da lista, sem perder nada. O backup passa a levar todos os perfis.
- Os endereços do app ficaram relativos, então ele funciona na raiz de um domínio ou numa subpasta.

### Corrigido
- Gravar o perfil com apelidos falhava no navegador ("could not be cloned"): o objeto da tela agora é copiado antes de ir para o banco, e há teste para isso.

## 0.4.0 (28/10/2026)

### Novo
- A relação com a personagem muda sozinha ao longo da conversa: a IA decide quando ela esquenta ou esfria, e o app anda no máximo um estágio por vez. Quem cria o personagem escolhe se o estágio aparece numa faixa embaixo do nome ou fica escondido.
- A personagem lembra do lugar e do clima da cena, e muda o clima por conta própria quando a cena pede.
- A personagem fala primeiro: ao abrir uma conversa parada há mais de 3 horas ela escreve sentindo o tempo que passou, e com a conversa aberta ela puxa assunto uma vez se você ficar 2 minutos sem escrever.
- Regerar a última resposta guardando as versões (dá para voltar a qualquer uma), editar uma fala sua, copiar uma mensagem e voltar uma mensagem. Regerar, editar e voltar desfazem o que a resposta tinha mudado na relação, então nada fica torto.
- Modo desenvolvedor (cinco toques na versão, nas configurações): mostra o estado escondido, o gasto estimado da conversa, o pedido exato que iria para a IA (nunca com chave) e deixa simular a IA sem rede e sem gastar nada.

### Mudou
- O Vite não avisa mais sobre a leitura da versão do `package.json` na configuração.

## 0.3.0 (22/10/2026)

### Novo
- Criar personagem em 6 etapas (Básico, Quem é, História, Lore, Opções, Revisar), com foto opcional. Cada campo tem o botão "Gerar" ou "Aprimorar", que usa a IA, e dá para desfazer.
- Editar e apagar personagem pelo lápis no topo da conversa. O que você digita vira rascunho automático (dura 40 dias), e o app avisa antes de você sair sem salvar.
- Lore em tópicos, fases de personalidade, rituais e passos de arco, tudo editável. O app já guarda isso; o uso na conversa vem nas próximas versões.
- Filtro de texto: o app não aceita ficha com conteúdo proibido (menor de idade em contexto sexual, violência sexual e afins). Ele mostra o campo e o motivo. Vale também para o que a IA escreve, para o que você importa e para o backup.
- Checagem automática da foto antes de aceitar. Ela pode errar.
- Personagem salvo primeiro e só depois a IA monta o resumo: se a IA falhar, nada se perde, e o botão "Gerar o que falta" completa depois.
- Só na versão do GitHub: importar personagem (arquivo do P.AI 3, Markdown ou cartão do SillyTavern, JSON ou PNG), exportar personagem, baixar backup e restaurar backup. O backup leva personagens, conversas, memórias e o seu perfil, nunca as chaves de API. Antes de restaurar, o app baixa um backup do que existe agora.

### Mudou
- A lista de personagens ganhou os botões de criar e importar, e uma tela vazia que explica o que fazer.
- Quando o personagem tem resumo, é ele que a IA lê na conversa, em vez da ficha inteira.
- O banco de dados do aparelho passou para a versão 2. Quem já tinha dados mantém tudo.

### Corrigido
- Texto digitado com marcações de lista ou asteriscos perdia caracteres ao limpar o campo.
## 0.2.0 (22/10/2026)

### Novo
- Conversa de verdade com a IA, com a sua própria chave: tela de configurações com teste da chave da Anthropic e da OpenAI.
- Claude Haiku 5.5 como padrão, respondendo aos poucos enquanto escreve. O GPT-6 luna assume só quando o Claude cai, demora demais ou fica sem crédito (e só se você tiver a chave da OpenAI). Recusa de conteúdo nunca troca de modelo: a personagem desvia a cena dentro da história.
- Sugestões de resposta: três botões embaixo de cada fala, com o que você poderia dizer. Dá para desligar nas configurações.
- Mensagem de celular: quando a personagem manda mensagem de longe, ela aparece num balão de contorno pontilhado.
- O que fica entre (parênteses) é pensamento seu: a personagem não ouve, mas reage a sinais da cena.
- Memória: a cada 8 falas suas, a IA anota o que a personagem passou a saber sobre você. A aba "O que ela sabe de você" deixa apagar ou acrescentar.
- Sua persona (nome, sobre você, idade) e o tamanho das respostas (curta, normal, longa).
- Lista de personagens e botão de tentar de novo quando a resposta falha. Parar a resposta no meio também funciona.
- Trava de idade: personagem ou persona menor de 18 anos nunca entra em cena romântica com contato nem sensual.

### Mudou
- A tela de exemplo virou o chat de verdade. A lista de personagens traz só uma personagem de teste, que existe apenas em `npm run dev`.

## 0.1.0 (22/10/2026)

### Novo
- Esqueleto do projeto: tela de conversa de exemplo, só para validar o visual.
- Paleta "Noite quente" com tema escuro e tema claro, que lembra a escolha.
- Mensagem de celular em balão de contorno pontilhado.
