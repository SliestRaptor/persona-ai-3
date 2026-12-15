# Como uma mensagem vira resposta

O que o app faz entre você apertar enviar e a resposta aparecer. Vale para a
versão 3.0.0.

## 1. O que vai para a IA

Toda resposta é um pedido novo, montado do zero com cinco coisas (a seção 11
conta o que a 1.1.0 acrescentou a elas):

1. **A ficha da personagem** (quem ela é, jeito de falar) e **quem é você**
   (nome e "sobre você" da persona). Onde a ficha diz `{char}` e `{user}`, entram
   os nomes. Sem nome na persona, a personagem chama você de "você".
2. **O que ela sabe sobre você**: as notas da memória, se houver.
3. **As regras de conversa**, num lugar só: falar como pessoa e não como
   assistente, nunca falar por você, puxar assunto quando a conversa esfria,
   malícia e flerte na medida da ficha, cena de sexo pulando para depois do ato
   (seção 12), clima mudando por conta própria quando a cena pede,
   algo estranho em público podendo virar fofoca.
4. **As últimas 20 a 60 mensagens** da conversa, palavra por palavra. O que ficou
   para trás vem resumido em capítulos (seção 16, desde a 3.0.0).
5. **Um lembrete curto** colado na sua última fala (tamanho, "não fale por
   você", formato). É onde a IA olha com mais atenção; o resto fica distante.

A IA também recebe a **hora do dia** (manhã, tarde, noite, madrugada) e o dia da
semana, tirados do relógio do aparelho. Desde a 3.0.0, isso e tudo o que muda a
cada turno (lugar, clima, tipo de cena, lore do momento, lembranças) vai junto do
lembrete, no bloco "O MOMENTO", para não quebrar o cache (seção 16).

## 2. O que a IA devolve

A fala com três marcas, e nada mais (desde a 1.8.0):

- `*ação*` em primeira pessoa (*pego o copo e bebo*), desenhada em itálico;
- `(pensamento)` da personagem: aparece para quem lê, mais claro e com os
  parênteses, e a personagem do outro lado da história não ouve. O lembrete de
  cada turno pede um na maioria das respostas. O pensamento do usuário entre
  parênteses continua sendo marcado como silencioso antes de ir para a IA;
- `{fora da história}`: conversa entre o usuário e a IA, desenhada como uma
  etiqueta. A IA só usa chaves depois que o usuário usou, e o pedido feito ali
  ("fala em inglês") vale dali em diante.

E os blocos opcionais que o app lê e esconde:

- `[CELULAR]...[/CELULAR]`: vira o balão de contorno pontilhado. Só vale quando a
  ficha deixa (interruptor "Mensagens de celular" nas Opções; sem mexer nele,
  fantasia, histórico e pós-apocalipse começam desligados, ver `phoneAllowed` em
  `servicos/genres.ts`). Desligado, o prompt diz que não existe celular naquele mundo.
- `[SUGESTOES] 1) 2) 3) [/SUGESTOES]`: viram os três botões embaixo. Se a IA
  esquecer o bloco, os botões só não aparecem naquela vez; o app não repete a
  chamada.

## 3. O que acontece quando algo falha

| O que houve | O que o app faz |
|---|---|
| Servidor da Anthropic fora do ar, lento, limite por minuto, sem crédito, sem internet, resposta vazia | Troca para o GPT-6 luna, se você tiver a chave da OpenAI, e avisa embaixo da resposta. Por 2 minutos o Claude fica de molho |
| Chave recusada | Mostra o erro e o atalho para as configurações. Não troca de modelo |
| A IA recusa escrever a cena | Tenta uma vez de novo, pedindo para desviar a cena dentro da história. Se recusar de novo, avisa que a personagem não quis seguir por esse caminho. Nunca troca de modelo |
| O pedido tem um parâmetro opcional que a API não aceitou | Repete uma vez só com o essencial |
| Qualquer erro | A sua fala continua guardada e aparece "Tentar de novo" |

## 4. Memória

A cada 8 falas suas, uma chamada separada relê as últimas 16 mensagens e anota
fatos novos sobre você, em frases curtas. Desde a 3.0.0 o total vai até 150 notas;
passando disso, a IA junta as repetidas e as desatualizadas (o que você escreveu
fica intacto), e só se a junção falhar somem as mais antigas acima de 200. No
pedido vão sempre as notas que você escreveu e as 20 mais recentes; das outras,
só as que têm a ver com o que acabou de ser dito. Se a atualização falhar, a
conversa nem percebe, e a próxima rodada cobre. O que aconteceu na história (e não
só o que ela sabe de você) mora nos capítulos da seção 16.

## 5. O estado escondido

No fim de cada resposta a IA também escreve um bloco `[ESTADO]{...}[/ESTADO]`
que o app lê e esconde. Dele saem:

- **local e clima** da cena (a IA muda o clima sozinha quando a cena pede) e,
  se o personagem usa tempo da história, **hora e dia**;
- **o relacionamento**: a IA só diz se a relação `subiu`, `desceu` ou ficou
  `igual`, nunca um número. O app anda **no máximo um estágio por vez**, e desde
  a 6.8.1 só sobe depois de pelo menos 6 respostas no estágio (descer, a qualquer hora). Os
  estágios de romance são Desconhecidos, Conhecidos, Amigos, Próximos,
  Apaixonados e Juntos; os de ficção, Estranhos, Conhecidos, Aliados, Amigos e
  Inseparáveis; com rivalidade, Inimigos, Rivais, Trégua, Atraídos e Juntos. O
  estágio entra no prompt como tom ("vocês estão como Conhecidos: ainda há certa
  cerimônia"). Só aparece na tela (uma faixa embaixo do nome, com os pontinhos)
  se quem criou o personagem escolheu mostrar.

Se a IA esquecer o bloco, ou escrever algo ilegível, o estado só não muda
naquela vez: o app nunca repete a chamada por isso.

## 6. Quando a personagem fala primeiro

Sem notificação (o app instalável não recebe push sem servidor), só com o app aberto:

- **Volta:** ao abrir uma conversa parada há mais de 3 horas, a personagem
  escreve primeiro, sentindo quanto tempo passou. No máximo uma vez a cada 6
  horas, e nunca em cima de uma fala sua que ainda não foi respondida.
- **Cutucada:** com a conversa aberta, se ela respondeu e você ficou 10 minutos
  sem escrever nada, ela puxa assunto uma vez só, continuando o assunto de agora.
  Se a última fala dela foi uma pergunta, ela espera a resposta e não cutuca. No
  máximo uma cutucada a cada meia hora. Se você estiver digitando, ou a aba
  estiver escondida, ela espera.
- **Apagou, ela não insiste (6.7.1):** se você apaga uma dessas mensagens com
  "Voltar uma mensagem", o estado volta como em qualquer outra, mas o relógio da
  iniciativa (`iniciativaEm`) fica, e o estado guarda a mensagem depois da qual
  ela foi apagada (`declinedAfterId`). Enquanto essa continuar sendo a última fala
  da conversa, nem a volta nem a cutucada acontecem. Antes disso, apagar a
  cutucada deixava como última fala uma resposta antiga, com mais de 10 minutos,
  e ela cutucava de novo no próximo tique do relógio (10 segundos). Teste:
  `src/servicos/initiative-declined.test.ts`.

Se a iniciativa falhar, a conversa segue como estava e nada aparece na tela.

## 7. Regerar, editar, copiar e voltar

Tocar numa mensagem abre as opções dela. Na última resposta da personagem o botão
**Regerar** fica sempre à vista.

- **Regerar** escreve outra versão da última resposta. As anteriores ficam
  guardadas (‹ 2/3 ›) e dá para voltar a qualquer uma. O estado volta ao de
  antes daquela resposta e a nova versão aplica o dela, então regerar não faz a
  relação subir duas vezes.
- **Editar** uma fala sua apaga o que veio depois (o app pergunta antes) e a
  personagem responde de novo. O estado volta ao que era antes do que foi apagado.
- **Voltar uma mensagem** apaga a última e desfaz o que ela mudou. A primeira
  fala da conversa nunca é apagada.
- **Copiar** leva o texto sem as marcações de celular.

## 8. Modo desenvolvedor

Cinco toques seguidos na versão, no fim das configurações, ligam um botão "dev"
no topo de cada conversa. Ele mostra o estado escondido, o gasto estimado da
conversa, o pedido exato que iria para a IA (nunca com chave) e o interruptor
**Simular a IA**, que responde com texto de teste sem rede e sem gastar nada.

## 9. Seu perfil, seus traços e os apelidos

Em Configurações, "Você" abre a tela dos perfis. Cada perfil tem nome, "sobre
você", idade e traços; o ativo é o que todos os personagens conhecem.

- **Traços** (até 5): entram no prompt como "Caio é: tímido, brincalhão", com a
  ordem de deixar isso aparecer na reação da personagem sem nunca listar.
- **Apelidos por estágio:** o prompt só leva os do estágio em que a conversa
  está ("neste estágio Mei chama Caio de Cai ou Caiozinho, de vez em quando").
  "Sugerir com IA" gera dois por estágio a partir do seu nome, do "sobre você" e
  dos traços.
- A idade menor de 18 anos continua travando cena romântica com contato e
  sensual.

## 10. Instalar no celular

O app é um PWA: abre em tela cheia pelo ícone da tela inicial e, depois da
primeira visita, abre sem internet (a conversa com a IA, claro, precisa dela).
O service worker guarda só os arquivos do próprio app; nunca a API.

- **Android:** menu do navegador, "Instalar app".
- **iPhone:** Compartilhar, "Adicionar à Tela de Início". Fora da tela inicial, o
  iPhone pode apagar os dados de um site que fica uma semana sem ser aberto;
  por isso existe o backup (só na versão do GitHub) e o aviso único da home.

## 11. O mundo da história (1.1.0)

Tudo isto é decidido pelo código, sem custo, antes de cada resposta. Nada
aparece como menu: a personagem só passa a agir assim.

- **Foco da cena** (`src/servicos/foco.ts`): lê as últimas falas por palavras e
  escolhe um de dez tipos (romântico, flerte, tensão, conflito, consolo, humor,
  mistério, dia a dia, saudade, íntimo). Cada um muda a ênfase de uma linha no
  prompt, quanta lore entra e o máximo de memórias. Sem sinal nenhum, é dia a dia.
- **Lore** (`lore.ts`): o texto grande do personagem vira tópicos com palavras
  de ativação. Só entram os que aparecem nas últimas falas (palavra inteira, sem
  acento e sem caixa), com no máximo 6 tópicos e cerca de 2400 caracteres.
- **Fases** (`fases.ts`): só a fase atual vai ao prompt; das passadas, só o
  nome; das futuras, nada. Passar de fase exige pelo menos 6 respostas nela e a
  IA marcar `fase_evento` quando o gatilho da fase aconteceu (a oferta só vai no
  pedido quando já pode mudar). Fase sem gatilho acompanha o estágio da relação.
- **Arco** (`arco.ts`): o ritmo vem de quantas respostas passaram desde o
  último passo: respirar (começo da conversa e logo depois de um passo), normal
  e retomar (a trama parou). O prompt oferece só o próximo passo e a IA marca
  `arco_beat: "feito"`.
- **Atrito da cena** (`consequencias.ts`): dez regras que cruzam clima, lugar e
  hora (chuva na rua, café fechando à noite, silêncio longo). Uma por vez, com 8
  respostas de silêncio entre elas, e a mesma regra não repete seguida.
- **Pessoas ao redor** (`secundarios.ts`): uma chamada ao abrir a conversa
  nova, guardada nela. Falha de rede não marca nada (tenta de novo na próxima
  abertura).
- **Continuidade** (`continuidade.ts`): a cada 3 respostas, uma chamada em
  segundo plano compara a conversa com o estado e a memória e guarda um lembrete
  curto, que vai colado na fala seguinte. Falhar não derruba a conversa.
- **Aviso de estilo** (`qualidade.ts`): padrões de português que denunciam tom
  de terapeuta, de assistente, de novela, emoção explicada e abertura repetida.
  O achado vira um aviso na resposta seguinte; a resposta atual nunca é refeita.
- **Direção** (`direcao.ts`): o botão ao lado do campo de texto. A escolha vai
  guardada na sua fala e vira uma instrução só para aquela resposta. Se você ou
  o personagem têm menos de 18 anos, a opção sensual não existe nem chega à IA.

Regerar, editar e voltar desfazem também fase, arco e atrito, porque cada
resposta guarda o estado de antes dela.

## 12. Romance, malícia e o pulo do ato (1.5.0)

- **Em qualquer tipo de história**, malícia e flerte são permitidos na medida da
  ficha: se ela faz o personagem safado, ele é, mesmo fora de romance.
- **Nos romances**, o sentimento começa do tamanho que a ficha diz e cresce com a
  relação. A malícia também cresce com o estágio, e desde a 1.8.1 aparece no
  corpo, em ação concreta, e não só em palavra: no primeiro terço, duplo sentido,
  falar baixinho no ouvido, encostar de propósito; no meio, encurralar contra a
  parede, o quase beijo, a mão que demora na cintura; no fim, iniciativa sem pedir
  licença (beijar contra a parede, puxar para o quarto). Sem o relacionamento
  ligado, cresce com a conversa. O lembrete de cada turno pede um gesto desses
  quando a cena deixa, e se o usuário recua ou diz não, o personagem para na hora.
  Fora de romance não há esse padrão: a ficha decide.
- **Cena de sexo** corta para depois do ato (*mais tarde...*, a manhã seguinte) e
  a história continua dali. Nada é descrito, e a IA não recusa nem fala em regras.
- **Com alguém menor de 18 anos** (personagem ou perfil), nada disso entra: só a
  trava de idade.

O código fica em `intimacyRule` e `romanceHeat`, em `src/ai/prompt.ts`.

## 13. A abertura e o recomeço (1.5.0)

A primeira mensagem é uma cena: narração entre asteriscos com o mundo, quem você
é ali e a fama do personagem, depois ele agindo e falando, com um sinal do que
sente. Desde a 1.5.3, enquanto a abertura está entre as últimas 30 mensagens, os
parágrafos de narração vão para a IA num bloco à parte ("Como a história começou")
e só a cena conta como a fala dela, para ela não aprender a escrever como narrador
(`splitOpening` em `src/ai/prompt.ts`). O "Gerar" do editor pede isso. Quem você é na história também mora na
descrição e no cartão, porque a abertura sai das últimas 30 mensagens.

Os personagens do catálogo criados antes da 1.5.0 recebem os textos novos uma vez
(`catalogo-textos-1.5` em `ajustes`): só o campo que ainda está igual ao da
versão antiga muda, e só a conversa que ainda tem apenas a abertura antiga ganha a
nova.

"Recomeçar a história" apaga as conversas e a memória daquele personagem e abre
uma conversa nova com a abertura. As pessoas ao redor são inventadas de novo.

## 14. Gêneros e o fundo da cena (1.6.0)

**Gênero.** Cada personagem pode ter até 3 gêneros (`src/servicos/genres.ts`). Cada
um tem uma regra forte que vai para a IA num bloco próprio ("O gênero da história",
que manda acima da ficha e do tipo de cena) e uma frase curta no lembrete colado na
sua última fala, onde a IA presta mais atenção. Comédia nunca fica triste nem
medonha; terror nunca faz piada. Com mais de um gênero, a IA mistura. Desde a
1.9.0 são 22: os 12 primeiros e mais cyberpunk, steampunk, isekai, máfia e crime,
realeza e intriga, piratas e mar, faroeste, esporte, trabalho e mitologia. Os de
mundo sem celular (`NO_PHONE_GENRES`) começam com as mensagens de celular desligadas.

**Sortear nome.** O botão "Sortear" ao lado do nome, no editor, tira um nome e um
sobrenome de listas locais (`src/servicos/names.ts`): sem chave, sem gasto, na hora.
O estilo (moderno, fantasia, futurista, de época, japonês) segue os gêneros da ficha
até a pessoa escolher outro, e o campo Gênero (feminino, masculino, ela, ele...)
escolhe a lista; sem gênero reconhecido, sai de qualquer uma.

**Fundo da cena.** No bloco escondido, a IA marca também `ambiente` (quente, frio,
natureza, água, neve, cidade, deserto, tecnologia, mágico), `luz` (dia,
entardecer, noite), `tom` (calmo, romântico, íntimo, alegre, tenso, medo, triste,
mistério) e `efeito` (nenhum, chuva, tempestade, neve, neblina, vaga-lumes, brasas,
pétalas, poeira, estrelas). Palavra fora da lista é ignorada e a anterior continua,
para o fundo não piscar. `src/servicos/backdrop.ts` traduz isso em cores (duas por lugar, espalhadas em
manchas que derivam devagar desde a 1.6.1); sem tom marcado, vale o do gênero
(terror = medo). Os efeitos são um canvas atrás das falas
(`SceneEffects.svelte`), param com a aba escondida e não existem com "reduzir
animações". Medido a 125 fps (o teto do painel) com o canvas em 2928 × 1440, nos 9
efeitos.

## 15. Animações (2.0.0)

Só CSS e a troca de tela do próprio navegador (View Transitions), sem biblioteca.
As curvas e o multiplicador `--desloc` ficam no topo do `src/app.css`: todo
deslocamento e zoom é multiplicado por ele, que vale 0 com "reduzir animações" do
sistema, então só os fades ficam. As entradas usam `backwards`, para nunca segurar
o valor final por cima do hover.

- **Troca de tela** (`src/estado/rota.svelte.ts`): a tela antiga some em 120 ms e a
  nova entra subindo; o menu do lado não se mexe. O navegador só roda a troca no
  quadro seguinte, então, se nenhum quadro vier (janela que não está desenhando),
  a tela troca sozinha depois de 400 ms. A troca sempre lê o endereço na hora, para
  um clique atrasado nunca trazer de volta uma tela antiga.
- **Início:** o retrato do topo assenta e o texto entra linha a linha (o momento
  caprichado); pôsteres levantam no mouse e o número do Top 10 acende.
- **Chat:** sugestões em cascata, a mensagem de celular mais nova vibra uma vez, a
  faixa do estágio brilha quando a relação sobe, o painel abre e fecha deslizando.
- **Editor e Configurações:** a barra da etapa enche, o gênero escolhido dá um
  pulinho, o dado gira no Sortear, e as opções liga/desliga são interruptores
  deslizantes (estilo global em `.interruptor input[type='checkbox']`).
- **Menu lateral e janelas:** o menu dobra deslizando e as janelas de confirmação
  crescem um pouco do centro.

Medido a 250 fps de mediana (o teto) em 3440 × 1440, com GPU, abrindo o Início,
trocando de tela, mandando mensagem, dobrando os painéis e sorteando nome.

## 16. Memória longa, cache, busca e linhas da história (3.0.0)

Feito para conversas de 100 a 10.000 mensagens. Código em `src/servicos/chapters.ts`
(capítulos), `src/servicos/recall.ts` (lembrança por assunto), `src/servicos/search.ts`
(busca) e `src/dados/repositorio.ts` (linhas). Conferido com uma conversa falsa de
10.000 mensagens: o chat abre em cerca de 0,3 s desenhando só as 80 últimas, a
resposta simulada sai em 0,1 a 0,6 s, e os 249 capítulos, 31 partes e o resumo se
montaram sozinhos.

**As camadas da memória**, do mais detalhado ao mais resumido:

- **A janela:** as últimas 20 a 60 mensagens vão palavra por palavra. Ela anda em
  degraus de 40, nunca uma mensagem por vez, para o começo do pedido ficar igual
  entre um degrau e outro (é isso que deixa o cache funcionar).
- **Capítulos:** quando a janela passa de 60, as 40 mais antigas viram um capítulo:
  a IA escreve título, resumo de 80 a 140 palavras, até 8 fatos que valem lembrar e
  até 2 marcos (o que a história nunca pode contradizer, como o primeiro beijo).
  Cena íntima entra só como "aconteceu", sem detalhe. Nos resumos os dois são
  `{char}` e `{user}`, então trocar o nome da persona não estraga nada.
- **Partes:** cada 8 capítulos (umas 320 mensagens) viram uma parte, resumida de novo.
- **A história até aqui:** um texto de 250 a 450 palavras escrito a partir de todas
  as partes, refeito quando fecha uma parte. Vai sempre no pedido.
- **No pedido**, além da janela: a história até aqui, as 2 partes mais recentes, os
  capítulos que ainda não viraram parte, os marcos (até 40) e os fatos sobre você.
- **Lembrança por assunto:** a cada resposta, o app procura nos capítulos (título,
  resumo, fatos e todas as mensagens que cada um guarda) o que tem a ver com a sua
  fala e com a última dela, e manda até 3, com o trecho exato que bateu. A busca é
  por palavras, no próprio aparelho, sem chamar IA: sem acento, sem maiúscula, e
  "beijou", "beijo" e "beijos" se encontram.

**Organização em segundo plano:** depois de cada resposta, e ao abrir o chat, o app
escreve o que estiver atrasado, uma chamada por vez, do mais antigo para o mais novo.
Conversa antiga ou importada vai sendo organizada assim. Falha para e espera 5
minutos, sem repetir a cada mensagem; enquanto isso a janela sozinha segura a
conversa. Custo estimado: cerca de US$ 0,0005 por capítulo no Haiku 5.5.

**Editar o passado:** editar uma fala, voltar ou apagar mensagens apaga os capítulos
que cobriam aquele trecho (e a parte e a história até aqui que dependem deles), e o
organizador escreve de novo. Na aba "O que ela sabe", dá para ler e corrigir a
história até aqui e cada capítulo; a correção da história é mantida quando ela for
reescrita.

**Cache do prompt** (só no Claude): o pedido vai em três partes, cada uma com um
ponto de cache. 1) a parte fixa (ficha, voz, regras, formato), que só muda quando o
estágio ou a fase mudam; 2) a memória longa, que muda quando fecha um capítulo ou
entra um fato novo; 3) a conversa até a última fala dela. O que muda a cada turno vai
no bloco "O MOMENTO", colado na sua última fala, depois do último ponto de cache.
Leitura do cache custa um décimo do preço normal; o modo desenvolvedor mostra no
console quantos tokens vieram do cache, e o medidor de gasto já desconta. O GPT
reserva também aproveita, porque a OpenAI faz cache sozinha de começo de pedido que
não muda. **Ainda não conferido com chave de verdade.**

**Chat leve:** a tela desenha só as últimas 80 mensagens e carrega mais 60 quando
você chega no topo, sem pular a posição. O Início lê só a última mensagem e conta as
suas falas pelo índice do banco, sem ler a conversa inteira.

**Busca:** a lupa no topo do chat procura na linha da história em uso. Todas as
palavras precisam estar na mensagem, sem ligar para acento. Mostra as 60 mais
recentes; tocar numa leva até ela, com as vizinhas em volta e um contorno aceso, e
"Ir para as mais recentes" volta.

**Linhas da história:** "Tentar diferente daqui" em qualquer mensagem (menos a
última) abre uma linha nova que divide tudo até ali com a antiga, inclusive os
capítulos e o estado escondido daquele ponto. Feito numa fala sua, a linha começa
logo antes dela e o seu texto volta para o campo para ser reescrito. A antiga fica
salva; o seletor de linhas (no "mais" do celular e no painel do computador) troca,
renomeia e apaga. O que ela sabe de você é do personagem e vale em todas as linhas.
"Recomeçar a história" continua apagando tudo, todas as linhas juntas.

**Celular:** o topo do chat ficou com o nome, a lupa e o botão "mais" (⋯), que abre
O que ela sabe, Editar, Linhas e Recomeçar. No computador o painel do lado já tem
tudo isso.

## 17. Tudo no aparelho: carteira, missões e IA local (6.0.0)

Decisão dele em 27/11/2026: configurar conta, assinatura, pagamento e anúncio dava trabalho demais e
tinha custo. Desde a 6.0.0 o app é grátis, sem conta, sem servidor e sem anúncio. A versão com tudo
isso (4.0.0 a 5.1.0, com a seção 17 antiga e o guia de publicação, monetizacao.md) está no ramo `com-servidor` e
na tag `v5.1.0-com-servidor`.

**A IA.** Ou a chave própria (Anthropic ou OpenAI, direto do aparelho, como antes da 4.0.0), ou uma
IA que roda no aparelho. **Desde a 7.7.0 a IA do aparelho é o franco, em dois tamanhos, e o que está abaixo
sobre as quatro faixas é história: ver a seção 37.** A segunda é a "casa" `local` (`src/ai/local/`): o WebLLM 0.2.89 roda o
modelo num Web Worker, pela placa de vídeo (WebGPU), e o modelo fica no cache do navegador depois de
baixado. São quatro faixas, de 0,7 GB a 4,6 GB:

| Faixa | Modelo | Para quê |
|---|---|---|
| Leve | Llama 3.2 1B | celular e placa fraca |
| Pequena | Llama 3.2 3B | celular bom, computador sem placa dedicada |
| Média | Gemma 4 E2B | placa de entrada, Mac |
| Grande | Qwen3 8B (sem raciocínio) | placa dedicada de 8 GB ou mais |

`recommendTier` escolhe a faixa pelo que o navegador conta da placa (fabricante, recurso
`shader-f16`, tamanho de buffer, se é celular, memória). Nenhum navegador informa a memória de
vídeo, então placa dedicada (NVIDIA, AMD, Intel Arc) recebe a Média como recomendada, e a Grande
aparece com "Se a placa tiver 8 GB ou mais"; as outras maiores que a recomendada aparecem com "Pode
não caber", e o que não cabe no espaço do navegador fica travado. Sem `shader-f16`, vai a versão
f32. O contexto é de 8192 tokens; a resposta usa no máximo um quarto dele, as falas mais antigas
saem quando não cabe, e o que ainda sobra é cortado pelo meio (`squeeze`), guardando o começo e o
fim, onde estão as regras de segurança e as instruções de JSON. Carregar, gerar e apagar passam por
uma fila só: o "Parar" do WebLLM vale para o motor inteiro, então só para o pedido que está rodando.
Com chave de reserva, o pedido com imagem (a checagem de foto) vai direto para ela, porque o modelo
do aparelho não vê imagem.

O modelo do aparelho recebe o **prompt enxuto** (`montarSistemaCompacto`): ficha ou resumo, exemplos
de fala, quem é a pessoa, o que a IA sabe dela, a cena de abertura e umas poucas regras, inclusive
as de segurança (sem cena explícita, trava de idade), sem os blocos escondidos de estado e de
sugestões. No primeiro teste, com o prompt completo (uns 3.700 tokens), o Llama 1B recusou e se
repetiu; com o enxuto, ficou no personagem. Com o modelo carregado numa placa de vídeo dedicada, a resposta do 1B saiu
em 1,5 segundo. A checagem de foto precisa de chave (o modelo local não vê imagem).

**O service worker** apaga só os caches que começam com `pai3-`: os modelos ficam em caches do
WebLLM (`webllm/...`), e apagar todos a cada atualização jogaria fora gigabytes que a pessoa baixou.

**A carteira** (`src/economia/wallet.svelte.ts`, chave `pai3_carteira`): diamantes, itens, conquistas,
missões do dia, bônus do dia, sequência e histórico, tudo no aparelho, contado quando uma resposta
chega (`recordReply`) ou quando um personagem é salvo (`recordSheetSaved`). O dia é o do calendário do
aparelho. Diamante só vem de conquista (paga uma vez), missão do dia (uma vez por dia cada) e bônus do
dia (20, mais 5 por dia seguido, até 60); os prêmios das conquistas subiram umas três vezes. As
missões: conversar 10 mensagens (25), 40 mensagens (45), dois personagens (25) e criar ou editar um
personagem (20). "Elenco" só conta personagem com cinco respostas.

**Apagar todos os dados** (`src/servicos/wipe.ts`, nas Configurações, com confirmação): apaga os
modelos baixados, o banco do app (e qualquer outro banco do site), as chaves `pai3...` do
`localStorage`, a sessão e os caches, e recarrega o app do zero.

**Maior de 18** (6.1.0): a confirmação morava na conta. Agora `AgeGate.svelte` cobre o app inteiro
(o resto fica `inert`, nem o teclado chega) até a pessoa dizer que tem 18 anos ou mais; a resposta
fica em `pai3_maior_de_idade`, então o apagar tudo leva junto. Os termos e a privacidade abrem por
cima da pergunta, e "Ainda não tenho 18" mantém o app fechado.

## 18. Personagem que já existe (4.2.0)

No começo de "Novo personagem" (`src/telas/Editor.svelte`, só ao criar), a pessoa escreve quem
é ("Makima, de Chainsaw Man"), escolhe a relação (romance, amizade e aventura, nenhuma) e pode
dizer como quer a história ("como colega de faculdade"). Uma chamada só (`src/servicos/canon.ts`,
`createFromCanon`, teto de 3.200 tokens de saída) devolve a ficha inteira em JSON: obra, nome,
papel, idade, gênero, até 3 gêneros da lista do app, descrição, personalidade, aparência,
exemplos de fala, primeira mensagem, lore e objetivo, no mesmo formato dos campos gerados um a
um (`GUIA_DE_CAMPO`). A ficha entra por cima da atual (a foto e as opções ficam; resumo, tópicos,
rituais, arco e fases antigos saem, porque descreviam outro), passa pela moderação de palavras
e o editor pula para "Revisar", com um aviso e o botão "Desfazer". O pacote de criação (resumo,
tópicos de lore, rituais, arco) roda ao salvar, como em qualquer personagem.

**Sonnet nesta chamada (4.3.0).** `canonModel` usa o `claude-sonnet-5-5` pelo servidor do P.AI
ou com a chave da Anthropic da pessoa (só com chave da OpenAI, vale o modelo escolhido). A
chamada vai marcada como `x-pai-kind: create`, e o servidor só libera o Sonnet para esse tipo
(conversa e bastidores são forçados para o Haiku, mesmo que o pedido diga Sonnet); conta como
bastidor no limite do dia, com o preço do Sonnet no custo. Motivo: no teste com a chave real
(24/11/2026) o Haiku errou a personalidade e o cabelo da Yor e deu 14 anos à Tatsumaki (tem 28);
o Sonnet acertou os três, em uns 21 s e US$ 0,027 por personagem.

**O pedido manda no cenário (4.2.2).** A IA escreve primeiro o campo `cenario` (onde e quando
a história se passa) e o resto da ficha acontece nele. Com pedido de outro mundo ("na faculdade,
fora do universo dela, mas com os poderes"), descrição, abertura, lore e objetivo se passam no
cenário novo e do mundo original só vem o que a pessoa mandou manter; os gêneros seguem o
cenário, não a obra. Sem pedido, é o mundo da obra. O aviso do editor mostra o cenário. Antes da
4.2.2 a lore voltava para o mundo original (o prompt mandava usar "o mundo e os acontecimentos
da obra" e tratava o pedido só como dado); conferido com o Haiku 5.5 pelo `claude -p`, o mesmo
pedido saía no mundo da obra com o prompt antigo e na faculdade com o novo.

Regras que não se dobram, no prompt e no código:
- **idade da obra:** personagem menor na obra fica menor, mesmo que o pedido peça versão adulta;
  adulto na obra fica adulto, mesmo que pareça jovem (o modelo pode lembrar errado: no teste, o
  Haiku deu 14 anos à Tatsumaki, que tem 28; o erro cai para o lado seguro e a pessoa corrige
  a idade no editor);
  adolescente ou estudante do ensino médio sem idade dita recebe a idade que a obra sugere (idade
  vazia desligaria a trava de idade). Menor com romance pedido vira `ficcao` e perde o objetivo
  de romance, e a tela explica;
- **a trava de idade é do código (4.2.3):** a IA informa a idade NA OBRA (`idadeNaObra`) e a
  idade na história; obra menor de 18 com ficha mais velha é recusada pelo `readCanonSheet`, sem
  aplicar nada. Motivo: no teste com a chave real (24/11/2026), "versão adulta" no pedido fez o
  Haiku 5.5 devolver um Shinji de 24 anos; a instrução sozinha não segura. Pedido que as regras
  não deixam vira ficha dentro das regras com `aviso`, e `{"conhecido": false}` fica só para
  personagem que a IA não conhece;
- **pessoa real:** a IA responde `{"real": true}` e o app recusa;
- **não conhece com segurança:** a IA responde `{"conhecido": false}` com o motivo, em vez de
  inventar;
- exemplos de fala e abertura são texto novo na voz do personagem, nunca falas copiadas da obra.

Desde a 4.4.1 o "Do seu jeito" aceita até 2000 caracteres (`MAX_TWIST`, era 300). Pedido de até
400 caracteres é repetido no lembrete do fim do prompt; mais longo que isso, o lembrete só aponta
para ele, para não mandar o mesmo texto duas vezes.

Desde a 4.5.0 a ficha de um cenário fora da obra é escrita de dentro dele: o prompt proíbe "fora do
universo de...", "universo alternativo", "AU" e o nome da obra fora do campo `cenario`, e
`withoutUniverseNotes` (em `canon.ts`) ainda tira as formas que escapam (entre parênteses, entre
vírgulas e no começo da frase) de todos os campos de texto. O `(pensamento)` do personagem não é
tocado: só sai o parêntese que fala de universo alternativo ou original.

O editor ganhou o botão **Acrescentar** (`CampoComIA.svelte`, modo `acrescentar` em `campos.ts`): uma
caixinha pergunta o que acrescentar, o pedido vai entre `<pedido>` (até 500 letras) e a IA devolve o
campo inteiro, com o texto atual quase igual e o detalhe encaixado, dentro do limite do campo
(`LIMITE_DE_CAMPO`). Em branco, ela inventa um detalhe que ainda não está na ficha. A resposta ganha
espaço para o texto atual (`maxTokens` cresce com ele). Só aparece em campo grande e com texto.

O **Alterar** (4.6.0, modo `alterar`) usa a mesma caixinha, mas o pedido é obrigatório: a IA aplica a
mudança e ajusta todo o resto do campo para ficar coerente (fatos, nomes, pronomes, falas), sem
deixar resto da versão antiga, e mantém igual o que não tem a ver com ela. Sem pedido, cai no
aprimorar comum (a tela não deixa mandar vazio). A mudança vale só para aquele campo: se ela
contradiz outro campo, a pessoa altera o outro também, ou usa o "Alterar o personagem todo".

**Alterar o personagem todo** (4.7.0, `src/servicos/alterAll.ts` e `ChangeEverything.svelte`, no topo
do editor quando a ficha tem descrição ou personalidade): uma chamada com a ficha inteira como dado
(inclusive rituais, passos e fases, que `fichaComoDados` não leva) e o pedido entre `<pedido>`. A IA
devolve só os campos que mudaram, cada um inteiro, mais um resumo e um aviso. O app aplica dentro dos
limites de cada campo, nunca apaga nome, descrição ou personalidade, recusa a resposta se a idade
cruzar os 18 (em qualquer direção) ou se a moderação barrar, e limpa o que dependia dos textos velhos:
o resumo (refeito ao salvar), os tópicos de lore se a lore mudou e os passos se o objetivo mudou sem
passos novos. "Desfazer" volta à ficha de antes da primeira alteração não salva.

**Gênero de quem conversa nas fichas** (4.7.0, `src/servicos/userGender.ts`): todos os geradores levam
`USER_GENDER_RULE`, com exemplos do que não fazer. `findUserGenderSlips` acha as frases em que `{user}`
(ou o "você" das falas) ganha gênero: adjetivo ou particípio depois de verbo de ligação ("foi
colocado", "tá cansada"), "um/uma" antes de papel, aposto ("{user}, o vizinho") e particípio solto
("sentado na pedra, {user}"). `repairUserGender` manda só essas frases, com o trecho marcado, numa
chamada pequena no modelo da conversa; sem deslize não chama nada, e em erro devolve o texto como
estava. No teste real, o Sonnet ainda escorregava às vezes ("você tá atrasado", "{user} é sincero"),
e o conserto trocou por "você tá chegando tarde" e "{user} fala com sinceridade".

### O resumo e a tela de criação (4.8.0)

O resumo (`cartao`) é o que o chat lê no lugar da ficha (`QUEM VOCÊ É` em `prompt.ts`), então
desde a 4.8.0 ele acompanha o tamanho da ficha: `summaryWords` (em `criacao.ts`) conta as palavras
de tudo o que está escrito (descrição, personalidade, aparência, falas, abertura, objetivo, lore,
fases e rituais) e pede 3/4 disso, entre 150 e 1100 palavras. O teto do texto guardado subiu para
8000 letras e o de saída da chamada cresce junto. Na revisão sobrou só a caixa "Criar o resumo"
(`resumo` em `salvarFicha`: marcada refaz mesmo um resumo em dia; desmarcada nunca pede um, e um
resumo velho cai para o chat ler os campos). Enquanto a IA escreve, `packageProgress` lê o JSON que
chega por streaming (qual parte está sendo escrita e quanto dela já chegou, nunca 100% antes do fim)
e o `CreatingScreen.svelte` mostra o círculo, a parte e as últimas palavras do resumo.

Desde a 4.9.0, quando o salvar escreveu um resumo novo, a tela não fecha sozinha: passa para a
etapa "pronto" com o resumo num campo de texto. O editor guarda em `review` o texto da IA, o texto
editado e o que o salvar faria em seguida (abrir o chat, voltar ou mostrar o que faltou); ao
confirmar, um texto mudado passa pela moderação e é gravado no personagem já salvo. A tela tem
brilho (gradiente que respira) e 26 faíscas em CSS que saem do anel; medido no Edge sem janela, em
3440 x 1440 e em 390 x 844: 250 fps de mediana, pior 5% dos quadros em 4,1 ms.

### Exemplos de fala feitos pela IA (5.0.0)

Os exemplos de fala saíram da etapa "Quem é" e funcionam como o resumo: na revisão, a caixa "Criar os
exemplos de fala com a IA" (`falas` em `salvarFicha`, marcada por padrão quando a ficha não tem
exemplos) pede ao pacote de criação a lista `falas`, escrita logo depois do `cartao` e a partir dele
(sem resumo novo, a partir do resumo que já está na ficha). São `SPEECH_COUNT` (10) exemplos de 1 a 3
frases, em situações diferentes, com a ação sempre em primeira pessoa (no primeiro teste real a IA
escreveu quase todas em terceira, e o pedido ganhou o exemplo do certo e do errado). Viram um por
parágrafo em `exemplosDeFala`, sem travessão e com o conserto de gênero. Desmarcada, aparece o campo
"Exemplos de fala (opcional)". O chat já mandava os exemplos em toda mensagem, no bloco `COMO VOCÊ
FALA` da parte fixa do prompt (que fica no cache), mesmo com resumo; isso não mudou. No fim da
criação, a tela mostra os exemplos junto do resumo para editar.

Desde a 5.1.0 os dois campos da tela final são `CampoComIA` com "Acrescentar" e "Alterar" (o resumo
virou um `CampoGeravel`, `cartao`, só para esses dois modos, com limite de 8000 letras), e o editor
guarda o texto antes da última mudança da IA para o "Desfazer". O campo opcional de exemplos da
revisão também usa os dois botões.

### Sem travessão nas falas (4.8.0)

Pedido dele: travessão (o traço comprido, nas duas larguras) é proibido no que o personagem fala. O prompt diz isso nas regras de
conversa e no lembrete, com exemplo; os geradores de ficha também. O que escapa é limpo por
`withoutDashes` (`src/ai/dashes.ts`): a fala que abre com travessão perde a marca, travessão no meio
vira "...", faixa de números vira hífen. Passa na resposta guardada, nos balões (inclusive as
mensagens antigas), no histórico que a IA relê e nas falas e na abertura da ficha. A fala de quem
conversa fica como foi escrita.

## 19. Gênero de quem conversa e narração em primeira pessoa (4.3.0)

A persona ganhou `genero` (`masculino`, `feminino`, `neutro` ou vazio = não disse), escolhido em
"Você" e nas boas-vindas. `regraDeGenero` (em `src/ai/prompt.ts`) vira uma linha no bloco "QUEM É"
e outra no lembrete perto da última mensagem: masculino e feminino dizem as formas certas;
neutro e vazio mandam evitar adjetivos, artigos e pronomes com gênero (sem a regra, o modelo
chamava todo mundo de "marinheiro"). O próprio prompt deixou de chamar a pessoa de "ele" nos
textos fixos. As fichas geradas (campos, pacote de criação e personagem que já existe) nunca
marcam o gênero de `{user}`, porque o personagem serve para qualquer pessoa.

As ações do personagem são sempre em primeira pessoa, com exemplo do que não fazer, no bloco de
formato e no lembrete: no teste com a chave real o modelo misturava "arranca a moeda" (terceira)
com "solto um suspiro" (primeira), provavelmente imitando a narração da abertura.

## 20. Escrita casual e efeitos sonoros (4.4.0)

Pedido dele: a IA estava "poética" demais. Três camadas cuidam disso:

- **Prompt do chat** (`src/ai/prompt.ts`): o bloco de como conversar pede palavras do dia a dia e
  frases curtas, e uma regra própria proíbe metáfora, comparação enfeitada, descrição de luz, vento,
  cheiro ou silêncio para fazer clima, com um exemplo errado e um certo. O lembrete perto da última
  mensagem (`ancora()`) repete o tom numa linha, porque é ali que o modelo presta mais atenção.
- **Detector** (`src/servicos/qualidade.ts`): a categoria `poetico` pega os vícios mais comuns
  (tempo que para, luz que banha, vento que sussurra, silêncio que pesa, sombras que dançam, olhos
  feito o mar, coração que dança). Achou, o turno seguinte leva o aviso de estilo. Os padrões são
  estreitos de propósito: "o tempo passou rápido" e "liga a luz" não contam.
- **Geradores** (`campos.ts`, `criacao.ts`, `canon.ts`): todos levam a mesma regra de escrever
  simples e casual; a abertura ficou mais curta (120 a 220 palavras) e com narração de quem resume a
  situação.

Teste com a chave real (Haiku, mesma conversa antes e depois): antes saíam frases como "como quem
prende a respiração" e vapor "morno e preguiçoso"; depois, "Tá, respira. Sou real sim". A abertura
de personagem que já existe, no Sonnet, saiu em narração simples.

Os sons (`src/servicos/sounds.ts`) são sintetizados na hora pelo Web Audio (sem arquivo de áudio):
envio, resposta, mensagem de celular (vibração), conquista, diamantes e erro. São curtos (menos de
meio segundo) e baixos, seguem o interruptor `sons` das configurações (ligado por padrão) e não
tocam com a página escondida. O contexto de áudio só nasce no primeiro som, depois de um toque da
pessoa, como o navegador exige.

**Sons novos (6.8.0):**

| Som | Quando toca |
| --- | --- |
| `initiative` (duas batidinhas e um toque) | a personagem escreveu sozinha (volta ou cutucada), no lugar do som de resposta; mensagem de celular continua vibrando |
| `closer` (acorde subindo) | o relacionamento subiu um estágio, logo depois do som da resposta |
| `distant` (notas caindo) | o relacionamento desceu um estágio |
| `thunder` (trovão longe, ~1 s) | o efeito da cena passou a ser `tempestade`; segue a história mesmo com os efeitos de tela desligados |
| `delete` (swish) | "Voltar uma mensagem" |
| `version` (estalo de papel) | trocar de versão com ‹ › ou "Voltar à original" |
| `created` (brilho) | um personagem novo foi salvo pela primeira vez no editor |

Os sons da história (`storySound`) tocam 0,38 s depois do som da resposta, para não embolar; se a
relação mudou e a tempestade chegou na mesma resposta, toca só o da relação. Estágio escondido
(relacionamento invisível) não toca som, para não entregar o que a tela esconde.

Swish, estalo e trovão são **ruído branco filtrado** (`noise` na nota: o tipo do filtro, com `freq` e
`to` movendo o corte). O filtro deixa passar só uma fatia da energia, então essas notas têm `gain`
maior que as de tom (medido: o RMS de todos fica perto de 0,02). `scheduleSound` agenda as notas em
qualquer contexto de áudio, o que permite renderizar e medir cada som num `OfflineAudioContext`; foi
assim que o volume foi conferido.

## 21. Onde ficam as coisas

- Conversas, personagens, memória e persona: no banco do navegador (IndexedDB),
  só neste aparelho.
- Chaves de API e configurações: no `localStorage`, só neste aparelho. Nunca
  entram em arquivo, em log nem em backup.
- Diamantes, itens, conquistas e missões (desde a 6.0.0): no `localStorage` (`pai3_carteira`), só
  neste aparelho. Da 4.0.0 à 5.1.0 moravam no servidor (ramo `com-servidor`).
- IAs baixadas: no cache do navegador (`webllm/...`).
- No app de janela (6.2.0), tudo isso fica na pasta de dados do Electron, `%APPDATA%\P.AI 3`,
  separada da do navegador.

## 22. App de janela no PC (6.2.0)

O P.AI 3 também roda como programa de Windows, em Electron, com o mesmo código do site. Molde do
P.AI 1, sem a tranca por senha que ele tem.

- **Como a janela recebe o app** (`electron/main.mjs`, `electron/static-server.mjs`): um servidor
  só em `127.0.0.1:8093` entrega a pasta `dist/` (o build). Precisa ser uma origem http segura
  porque IndexedDB, Cache API (os modelos da IA local) e WebGPU querem isso, e a porta é **fixa**:
  porta nova seria origem nova, com o app vazio. Se a 8093 estiver ocupada, o app avisa e não abre
  em outra. Só a janela entra: o Electron põe o cabeçalho `X-Pai3-Token` (novo a cada abertura) em
  todo pedido dela, inclusive do worker da IA local; quem abre a porta num navegador leva 403.
- **Dados**: `%APPDATA%\P.AI 3` (o `userData` é fixado no código, igual para o atalho e para o
  `npm run app`). O app de janela começa vazio; o caminho do navegador para ele é o backup.
- **Service worker**: não registra dentro do app (`desktopApp()` em `src/servicos/desktop.ts`), senão
  uma cópia guardada esconderia a versão recém-instalada. O servidor manda tudo com `no-store`.
- **Janela**: lembra tamanho e posição (`window-position.mjs`, copiado do P.AI 1: posição que caiu
  fora das telas volta para o centro), link para fora abre no navegador, F5, F11 e zoom com Ctrl.
- **Instalação** (`instalar.bat` chama `instalador/instalar.ps1`): roda `npm run pacote`, baixa o
  Electron oficial da versão de `versaoElectron` no `package.json` (ou pega o do cache do npm),
  confere pelo SHASUMS256 da release do Electron, e monta em `%LOCALAPPDATA%\P.AI 3`: `electron/`,
  `inicio/` (o inicializador, que a atualização nunca troca), `app/` (a versão em uso),
  `estado.json` e o ícone. O atalho **P.AI 3** do menu Iniciar abre `electron.exe` apontando para
  `inicio/`.
- **Atualização** (`electron/updater.mjs`, cartão `DesktopUpdate.svelte` nas Configurações): lê a
  release mais nova do repositório público `SliestRaptor/persona-ai-3` (desde a 6.2.3; antes era o
  privado, que pedia token), mostra as notas, baixa
  `persona-ai-3-<versão>.zip`, confere o SHA-256 (o do GitHub ou o `.sha256`), confere nome,
  versão, arquivos obrigatórios e a versão do Electron, e grava em `nova/`. Ao reabrir, o
  inicializador (`instalador/inicio/inicio.js` e `swap.js`, copiado do P.AI 1) põe a nova em `app/`,
  guarda a anterior em `anterior/` e espera 45 s o app dizer que abriu (`pai3:abriu`); se ela não
  abrir ou quebrar antes (`pai3:falhou`), a anterior volta e a quebrada vai para `recusada/`.
  Rodando da pasta do projeto, o botão só mostra a versão nova e manda usar o git.
- **Token do GitHub** (6.2.1): o botão sempre procura primeiro sem pedir nada; repositório público
  responde sem token. Quando o GitHub esconde as versões (404 sem token, ou o token não enxerga) ou
  recusa o token guardado (401), o atualizador lança `AccessError` (`needsToken`), a janela recebe
  `precisaToken` e só então mostra o campo do token só de leitura. Quem guarda é o processo principal, cifrado pelo Windows (`safeStorage`) em `github-token.bin` na pasta
  de dados; a janela nunca vê o token, só se ele existe. Antes de guardar, o app confere se o token
  enxerga o repositório.
- **Publicar**: a release que o botão lê sai neste repositório, com o pacote `persona-ai-3-<versão>.zip`
  (montado por `ferramentas/empacotar.mjs`) e o `.sha256` dele.
- **Ícone** (`icone/icone.ico` e `icone.png`): o mesmo anel coral com o ponto verde do ícone do
  site, com um balão no meio.
- **Configurações no PC**: as seções ficam em colunas, e as colunas moram num elemento por dentro
  da caixa que rola (`.colunas` dentro de `.conteudo`). Com as colunas direto na caixa de altura
  limitada, o conteúdo vazava para o lado em colunas extras (2.968 px medidos na 6.2.0). As seções
  que são componentes próprios (IA no aparelho, atualização) ganham o cartão por `:global`.
- **Testes** (`tests/desktop.test.mjs`, entram no `npm test`): servidor com token, Host e caminhos
  proibidos; atualizador contra um GitHub de mentira (token, pacote adulterado, de outro app, de
  outra versão, incompleto); troca e volta atrás; e a janela de verdade (WebGPU, IndexedDB, Cache
  API, sem service worker, sem erro no console), a porta ocupada e uma instalação de mentira em que
  a versão nova entra e uma quebrada volta atrás. Os de janela pulam sem o Electron ou sem o build.

## 23. Guia do app (6.4.0)

Na primeira vez, um passeio pelas telas, no molde do guia do Clave: a tela escurece, um destaque
laranja cerca o elemento e um balão com seta explica, com Voltar, Próximo e Pular (Esc pula, as
setas e o Enter andam, clicar fora vai para o próximo). O app por trás não responde enquanto o guia
está aberto.

- **Três partes** (`TOURS` em `src/servicos/tour.ts`): `inicio` na tela inicial, `chat` na primeira
  conversa e `editor` no primeiro "Criar personagem". O do início vem sempre primeiro; os outros só
  aparecem depois dele (`tourFor`). A tela pede o guia ao abrir (`requestTour` em
  `src/estado/tour.svelte.ts`, chamado pelo `App.svelte`), espera 700 ms a tela terminar de desenhar
  e só abre se a pessoa continua nela. Nunca abre com a pergunta dos 18 anos na frente, e as
  boas-vindas não têm guia: quem passa por elas cai no início, e o guia começa ali.
- **Alvos:** marcas `data-tour="..."` nos elementos (início, conversa, editor, menu lateral e o botão
  Gerar do `CampoComIA`). Passo cujo alvo não está na tela (o menu lateral no celular, o aviso de
  escolher a IA quando ela já está escolhida, as sugestões antes da primeira resposta) fica de fora
  sem erro. Alvo maior que a tela (uma primeira mensagem longa) é cercado só na parte visível.
- **Posição do balão** (`placeBalloon`): à direita do alvo; sem espaço, embaixo; sem espaço, em cima;
  e nunca sai da tela. Ele se posiciona na hora e de novo no quadro seguinte, porque janela coberta
  segura os quadros.
- **Uma vez só:** os guias vistos ficam em `pai3_tours_vistos` no `localStorage` (o "Apagar todos os
  dados" leva junto). "Ver o guia de novo", nas Configurações, limpa a lista e volta ao início.
- **Fotos de teste do app de janela:** com `PAI3_TESTE` ligado, o `electron/main.mjs` desliga a
  economia do Windows para janela coberta (`CalculateNativeWinOcclusion`) e o freio de segundo plano,
  senão a janela de teste, coberta pelas outras, não redesenha e o print sai velho. O app normal não
  muda.

## 24. Corretor automático (6.5.0)

Corrige enquanto a pessoa digita, como o teclado do celular, no chat e no editor de personagem. Roda
no aparelho, sem IA e sem custo (pedido dele: "corretor enquanto digita", no chat e no editor).

- **Quando age** (`src/servicos/autocorrectDom.ts`): um ouvinte só na tela inteira
  (`use:autocorrect` no `<main>` do Chat e do Editor). Quando uma palavra termina (espaço, pontuação,
  quebra de linha, fecha de marca), ela passa por `fixWordBefore`. A última palavra, que não tem nada
  depois, é corrigida no Enter que envia (antes da tela ler o texto, por isso o ouvinte de tecla é de
  captura), no botão de enviar (`finishText` no `onsubmit` do chat, porque no celular o botão nem
  sempre tira o foco) e ao sair do campo.
- **O que troca** (`CORRECTIONS` em `src/servicos/autocorrect.ts`): abreviação de chat ("vc", "tbm",
  "hj", "agr", "msm"...) e palavra que não existe sem acento ("nao", "ja", "mae", "historia"...),
  mantendo a caixa de quem digitou. Primeira letra de frase vira maiúscula (começo do campo, depois de
  . ! ? … ou de quebra de linha), menos logo depois de `*`, `(` ou `{` e em risada (kkk, haha, rs).
  Espaço antes de , ; : ! ? sai.
- **O que nunca troca:** palavra que pode estar certa ("esta"/"está", "e"/"é", "pq", "obg", "medico",
  "manha", "pais", "nos"): um teste trava isso. Também pedaço de token (link, número, `{user}`, palavra
  com hífen como "vê-la"), campos com `data-sem-corretor` (o nome do personagem e o "Quem é" do
  personagem que já existe), e campos que não são texto comum (senha, número, busca). Dentro de
  `data-sem-maiuscula` (o "Papel", em minúsculas de propósito) corrige sem pôr maiúscula.
- **Desfazer:** Backspace logo depois de uma troca devolve o que foi digitado e põe a palavra numa
  lista de ignoradas daquele campo, até a tela fechar.
- **Interruptor:** `autocorrect` nas Configurações ("Corretor automático"), ligado por padrão.

## 25. Voz dos personagens (6.6.0)

Os personagens leem em voz alta o que falam. A escolha do motor e o porquê estão em
`docs/pesquisa-tts.md`. Tudo mora em `src/ai/voice/`.

- **O que é lido** (`spokenText`): só a fala. Sai das partes normais da mensagem (não das de celular),
  e dentro delas só os segmentos de fala: `*ações*`, `(pensamentos)` e `{recados}` ficam de fora. O
  texto chega já com os nomes resolvidos (`nomeNaTela`, então `{user}` vira o nome da pessoa).
- **Quatro motores** (`config.voz`, escolhido em Configurações, "Voz dos personagens"; a ElevenLabs entrou na 6.9.0):
  - `local` (padrão): **Supertonic 3** (código MIT, pesos OpenRAIL-M), portado do exemplo oficial
    para `supertonic.ts` e rodando num Web Worker (`voice.worker.ts`) com o `onnxruntime-web` 1.31.1
    (WebGPU quando a placa deixa, senão WASM). Os arquivos (uns 400 MB) vêm do Hugging Face numa
    revisão fixada (`SUPERTONIC_REVISION` em `catalog.ts`) e ficam no cache `voz-supertonic-3-<rev>`:
    **não pode começar com `pai3-`**, senão o service worker apaga na atualização seguinte. O
    "Apagar todos os dados" leva junto. Uma fala por vez (fila no worker).
  - `openai`: `gpt-4o-mini-tts` pela chave da OpenAI da pessoa, com `instructions` curtas (quem fala,
    a primeira frase da personalidade, português do Brasil). Paga por uso; a tela diz o custo estimado.
  - `elevenlabs` (6.9.0, `elevenlabs.ts`): a chave da ElevenLabs da pessoa (`config.elevenlabs`, no
    `pai3_config` como as outras: nunca em backup, e o "Apagar todos os dados" leva), digitada no próprio
    painel da voz. Chamada direto do aparelho: a API responde CORS com `*` (conferido em 28/11/2026,
    inclusive com uma chamada de verdade do navegador, que voltou o 401 da chave falsa). As vozes são
    as da conta (`GET /v2/voices`, até 100, pedidas uma vez por chave enquanto o app está aberto); cada
    personagem fica com uma do gênero da ficha (`labels.gender`), preferindo as marcadas como
    português, e sempre a mesma pelo hash (`pickElevenVoice`). A fala é `POST
    /v1/text-to-speech/{voz}` em MP3, com `eleven_v4`, `language_code: "pt"` e `stability` 0,4 (a
    documentação diz que no v4 estabilidade baixa dá mais emoção). Se a conta recusar o modelo (erro
    400, 403 ou 422 falando de "model"), tenta uma vez com `eleven_multilingual_v2`. Chave errada, falta
    de crédito, chave sem permissão e o bloqueio de "atividade incomum" do plano grátis viram aviso em
    português (`elevenError`), sem tentar de novo.
  - `sistema`: `speechSynthesis`. No Electron do PC só existem a Maria e o Daniel (robóticas);
    no celular costuma ter voz boa.
- **A voz de cada personagem** (`voiceFor`): pelo gênero da ficha (`genderOf`), e sempre a mesma
  entre as cinco do gênero, por um hash do id e do nome. Gênero não dito cai numa voz feminina.
- **Na conversa:** tocar numa fala do personagem mostra "Ouvir" (e "Parar" enquanto prepara ou fala).
  Com "Ler as respostas sozinho" (`config.vozAuto`), cada resposta nova já sai falada. Sair da
  conversa para a voz.
- **Testes:** `voice.test.ts` (o que é lido, a voz de cada um, o corte do texto, a instrução da
  OpenAI e o nome do cache). O motor local foi testado na janela do app com o download de verdade.
  `elevenlabs.test.ts` (6.9.0): a lista de vozes, a escolha por gênero e português, o pedido (modelo,
  idioma, MP3, corte do texto), a volta para o Multilingual v2 e os erros. A ElevenLabs **não foi
  ouvida** com uma chave de verdade: não tinha chave aqui.

## 26. Regerar com opções e fala automática no topo (6.7.0)

- **Regerar com opções:** o "Regerar" da última resposta abre um painel com cinco jeitos
  (`RedoKind`): `outra` (o regerar de antes), `curta` e `longa` (trocam o `tamanho` só desta
  chamada, então o limite de tokens muda junto, e pedem a nova versão mais curta ou mais longa que a
  anterior), `emocao` (mais emoção, mostrada no corpo e na voz, sem dar nome à emoção) e
  `personalizada` (o pedido da pessoa, até 300 letras, sem aspas duplas para não fechar a instrução,
  e com o lembrete de não quebrar as regras da história nem falar por {user}). O pedido entra no
  `extra` da resposta, junto da Direção da fala e do "escreva bem diferente da anterior"
  (`redoInstruction` em `src/servicos/conversa.ts`).
- **Voltar à original:** as versões continuam em `variantes`, com a primeira no índice 0;
  "Voltar à original" chama `escolherVersao(m, 0)`. As setas ‹ › seguem passando por todas.
  Limite que já existia: o índice da versão mostrada é achado pelo texto (`lastIndexOf`), então duas
  versões com o mesmo texto (só acontece com a IA simulada) parecem a mesma.
- **Fala automática no topo:** o alto-falante da barra de cima da conversa liga e desliga
  `config.vozAuto` (o mesmo "Ler as respostas sozinho" das Configurações); se a voz estava desligada,
  ligar escolhe a do aparelho. Erro da voz aparece na conversa, com atalho para as Configurações.
- **Testes:** `src/servicos/redo.test.ts` (cada opção, o limite do pedido, o tamanho só daquela
  versão e a volta à original).

## 27. Onde a história está (6.8.1)

O bug: um personagem frio com {user} no começo, que só depois passa a tratar {user} bem, já tratava
bem na segunda mensagem. Três coisas empurravam para o fim do caminho:

- o **resumo** (que vai em toda resposta no lugar da ficha) era pedido com "o que sente por {user} no
  começo e como isso pode mudar", então trazia o depois junto, sem marcar que era depois;
- os **exemplos de fala** são feitos de propósito em vários humores (flertando, consolando, com
  ciúme), e o modelo imitava o carinho deles;
- o **estágio da relação** podia subir já na primeira resposta, e a segunda saía num estágio mais quente.

O que mudou:

- **Bloco "ONDE A HISTÓRIA ESTÁ"** no prompt (`storyPoint` em `src/ai/prompt.ts`), antes de "VOCÊS
  DOIS", também no prompt enxuto da IA do aparelho: a ficha é o caminho possível, não onde vocês estão;
  o tratamento só muda devagar, por fatos concretos, e uma fala simpática de {user} não basta. No
  **começo** (`storyIsEarly`: menos de 20 respostas, primeiro estágio e primeira fase) ele diz com todas
  as letras que o personagem está como a ficha diz para o começo, sem carinho escondido. O "começo" só
  muda quando sai dessas condições, então o bloco fica estável e o cache do prompt continua valendo.
- **Âncora** (o lembrete perto da última fala): no começo, uma linha repete que ainda é o começo.
- **Exemplos de fala:** uma linha avisa que alguns são de momentos mais adiante, e que deles vem só o
  jeito de falar.
- **Regra de romance:** se no começo não há sentimento, não se inventa sinal nenhum (antes ela dizia
  que o sentimento "escapa em detalhe" desde o começo).
- **Estágio:** `MIN_REPLIES_PER_STAGE` (6) em `src/servicos/estado.ts`, contado a partir de
  `estagioDesde` (a resposta em que o estágio mudou pela última vez). Subir antes disso é ignorado;
  descer, nunca. Conversas antigas não têm `estagioDesde` (vale 0), então não travam.
- **Resumo novo:** o pedido do pacote de criação separa o começo do "só mais tarde". Resumos que já
  existem não são refeitos; o bloco novo cobre eles.

Testes: `src/ai/story-pace.test.ts` e `src/servicos/estado.test.ts`. Não testado com a IA de verdade
(sem chave aqui); a IA simulada não muda de tom, então só a conversa real mostra o efeito.

## 28. Voz de cada personagem e marcações da ElevenLabs (7.0.0)

**A voz de cada personagem.** O `Personagem` ganhou `voice` (`CharacterVoice` em `src/dados/tipos.ts`),
com um campo por motor: `local` (F1 a F5, M1 a M5), `openai` (o nome da voz), `style` (como a voz soa,
só para a OpenAI), `elevenlabs` (o id da voz na conta da pessoa) com `elevenlabsName` (o nome, para
mostrar) e `sistema` (o nome da voz do aparelho). Tudo opcional: o que está vazio continua automático.

- **Onde se escolhe:** no editor, etapa Opções, campo "Voz" (`CharacterVoicePicker.svelte`). Mostra
  só o motor ligado nas Configurações, porque é o que vai tocar; para escolher em outro motor, troca
  lá e volta. A ElevenLabs lista as vozes da conta (a mesma lista em cache da escolha automática, com
  um botão para ler de novo); a voz guardada que não está mais na lista aparece pelo nome. "Ouvir
  esta voz" lê uma frase de amostra com a voz escolhida, antes de salvar.
- **Como vale:** `voiceFor` usa a escolhida se ela existir de verdade na lista do motor (arquivo velho
  ou nome errado cai na automática); a ElevenLabs usa o id escolhido direto, sem pedir a lista; a voz
  do sistema procura pelo nome. O `style` entra na instrução da OpenAI ("A voz: ...").
- **Importar:** `voiceOf` em `src/servicos/arquivo.ts` aceita só os campos conhecidos, em texto curto.
- Voz da ElevenLabs apagada da conta: o erro `voice_not_found` vira aviso para escolher outra.

**Marcações de voz (audio tags).** O Eleven v4 (e o v3) segue instruções curtas em inglês entre
colchetes, postas na fala onde o jeito de dizer muda (`[whispers]`, `[laughs]`, `[sighs]`,
`[curious]`); cada uma vale por umas 4 ou 5 palavras (documentação da ElevenLabs, conferida em
28/11/2026).

- **Quem escreve:** a IA da conversa, só quando a voz ligada é a ElevenLabs (`audioTags` em
  `opcoesDeIA`, levado ao contexto; a IA do aparelho nunca, porque ela já se perde no prompt). O
  `audioTagRule` vai no bloco FORMATO do prompt (fica estável enquanto a voz não muda, então o cache
  vale) e a âncora repete numa linha: de 1 a 3 por resposta, dentro da fala, nunca nas ações, nos
  pensamentos nem no celular, com uma lista de tags e um exemplo.
- **A tela nunca mostra:** `stripAudioTags` (`src/ai/formato.ts`) tira as marcações do que aparece na
  conversa (o `nomeNaTela` do chat, então copiar e buscar também), da prévia na lista de conversas e da
  tela de memória. As marcações são minúsculas, em inglês, de uma a três palavras; as marcas do app
  ([CELULAR], [ESTADO]) são maiúsculas e nunca são tocadas.
- **Quem ouve:** `spokenText(texto, true)` guarda as marcações só para a ElevenLabs; as outras vozes
  recebem a fala sem elas (antes, os colchetes viravam espaço e a palavra seria lida).
- As falas guardadas ficam com as marcações, então trocar de voz depois não perde nada: a tela
  continua limpa e a ElevenLabs volta a usá-las.

Testes: `src/ai/voice/character-voice.test.ts`. Conferido no app com a IA simulada: o campo Voz no
editor, a voz salva no personagem e uma fala com marcações aparecendo limpa na conversa. **Não
testado** com a IA de verdade (escrever as marcações) nem com a voz da ElevenLabs tocando (sem chave
aqui).

## 29. Pausa nas ações e efeitos sonoros da ElevenLabs (7.1.0)

**A fala em partes.** Antes, a resposta era lida num bloco só, e a ação no meio simplesmente sumia.
Agora `voiceTimeline` (`src/ai/voice/timeline.ts`) transforma a resposta numa fila de passos: fala,
pausa e som.

- Cada trecho de fala vira um passo; trechos seguidos, sem nada no meio, se juntam.
- Uma `*ação*` ou um `(pensamento)` entre dois trechos vira uma pausa do tamanho do gesto
  (`pauseFor`): ação de 0,5 a 1,2 s (0,4 + 0,06 por palavra), pensamento de 0,4 a 0,9 s, parágrafo
  novo 0,4 s. Pausa no começo ou no fim cai; duas seguidas viram a maior.
- Mensagem de celular e `{recado}` não são lidos.
- **Tocar:** `speak` gera um passo de cada vez e agenda cada pedaço no relógio do `AudioContext`, logo
  depois do anterior mais a pausa. O próximo pedaço é gerado enquanto o atual toca, então a pausa sai
  perto do plano; se a geração demorar mais que a fala, a pausa fica maior. Parar corta todos os
  pedaços de uma vez. A voz do sistema faz o mesmo com uma fala por vez e um `setTimeout` na pausa.
- Conferido no navegador (com a ElevenLabs interceptada e um áudio de teste): fala de 1 s em 0 s,
  respiro de 0,2 s e o som em 1,2 s, a fala seguinte (com o `[whispers]`) em 2,05 s, e a pausa do
  "*cruzo os braços*" antes do último trecho, em 3,63 s.

**Efeitos sonoros.** Com a voz da ElevenLabs e o interruptor "Efeitos sonoros nas ações"
(`config.vozEfeitos`, ligado por padrão), a IA da conversa recebe a regra `soundEffectRule`: quando uma
ação faz um som concreto, no fim dela, dentro dos asteriscos, `[sfx: o som em inglês]`, no máximo 1
por resposta. A tela tira a marcação (`stripAudioTags`, sem deixar espaço antes do asterisco).

- Na fila, o som entra no lugar da pausa: um respiro de 0,2 s antes, o som, e 0,25 s depois.
- `elevenSoundEffect` (`src/ai/voice/elevenlabs.ts`) chama `POST /v1/sound-generation` com o
  `eleven_text_to_sound_v3` (o v2 é o padrão da API, mas a documentação marca o fim dele para
  01/03/2027), 1,5 s de duração e `prompt_influence` 0,6. O som feito fica no cache
  `voz-efeitos-elevenlabs` (não começa com `pai3-`, então o service worker não apaga; o "Apagar todos
  os dados" leva), com o texto em minúsculas como chave: o mesmo som não é pago duas vezes.
- Som que falha (sem crédito, pedido recusado) é pulado e a fala segue; só aparece no console.
- O preço por som não está na documentação que eu li; a tela só diz que gasta créditos.

**Testes:** `src/ai/voice/timeline.test.ts` (a fila, o tamanho das pausas, o som na pausa, o que não é
lido, a marcação escondida, o pedido do som, o cache e a regra no prompt). **Não testado** com a
ElevenLabs de verdade nem com a IA escrevendo as marcações (sem chave aqui).

## 30. Sons gravados (7.2.0)

Os 13 sons do app (`SoundId` em `src/servicos/sounds.ts`) ganharam uma versão gravada, feita em
29/11/2026 com o plugin da ElevenLabs (efeitos sonoros, modelo `eleven_text_to_sound_v3`), na conta dele.
O plano é pago (Creator), e a documentação da ElevenLabs diz que o que é gerado num plano pago pode
ser usado comercialmente, por tempo indeterminado. Por isso os arquivos podem ir no repositório público
e no app. No plano grátis não poderiam.

- **Como foram feitos:** um prompt curto e concreto por som (o guia do modelo pede isso), 2 variações
  cada, 17 créditos por variação, uns 440 créditos no total. O fluxo fica na conta dele, na ElevenLabs.
- **Como foram escolhidos:** eu não ouço áudio, então a escolha foi por medição (`ferramentas/sons.py`
  guarda a escolha em `CHOSEN`). Contam: começar logo, volume útil, duração e brilho certo (grave para
  o erro, agudo para a moeda). Duas variações saíram ruins e foram descartadas: uma de "enviar" era
  quase silêncio, e uma de "erro" saiu baixa demais.
- **Preparo** (`python ferramentas/sons.py <pasta com as variações>`): corta o silêncio do começo,
  guarda no máximo alguns décimos (de 0,35 s no enviar a 1,9 s na iniciativa; o trovão, 4 s), com
  4 ms de entrada e um fade no último quarto. O volume é igualado pelo RMS da parte que soa (de -26 a
  -28 dBFS), com teto de -6 dBFS no pico. Sai em MP3 mono 96 kbps em `public/sons/<id>.mp3`, uns
  230 KB no total. Para trocar um som: gerar outra variação, pôr na pasta, mudar o `CHOSEN` e rodar
  de novo.
- **Como tocam:** `preloadSounds` busca e decodifica os 13 uma vez, 1,5 s depois de abrir o app,
  num `OfflineAudioContext`. Isso não precisa de toque nem liga a saída de áudio, e o buffer serve em
  qualquer contexto. `playSound` toca o gravado (com `RECORDED_GAIN` 0,8) quando ele já carregou. Se o
  arquivo falhou, se ainda não carregou ou se o interruptor está desligado, toca o sintetizado, que
  continua inteiro no código. O service worker guarda os arquivos depois do primeiro uso, então
  funcionam sem internet.
- **Interruptor:** `config.sonsGravados` ("Sons gravados", ligado por padrão), embaixo de "Sons".
- **7.2.1, sons de app:** o primeiro conjunto era realista (página virando ao trocar de versão, batida
  na porta, moeda de cristal), e ele pediu sons de app. Os 12 sons de interface foram refeitos com
  prompts de interface ("short soft UI ...", "minimal app sound"), com 3 variações cada (36, uns 610
  créditos), e escolhidos do mesmo jeito, por medição. Saíram mais curtos (de 0,2 s no trocar versão a
  1,1 s no "mais perto") e o conjunto caiu para 164 KB. O trovão ficou o realista, porque ele é a
  tempestade da história e não um som de interface. As variações de app levam o prefixo `ui-` no
  `CHOSEN`.
- **Testes:** `src/servicos/recorded-sounds.test.ts` confere que todo som tem arquivo, que é MP3 e que
  é pequeno, e que desligado nunca usa o gravado. Conferido no navegador: os 13 carregam com a duração
  certa, e o `receive` toca o arquivo (e volta ao sintetizado com o interruptor desligado). **Ninguém
  ouviu ainda:** o timbre de cada um é para ele julgar.

## 31. Ligações (7.3.0)

O telefone no topo da conversa abre a ligação (`src/componentes/CallScreen.svelte`), por cima da conversa.
É por turnos, como nas ligações do c.ai:

1. **Chamando:** toca o som de celular e o app pede o microfone. Sem microfone (negado ou inexistente), a
   ligação segue pelo teclado, com um aviso.
2. **Ela atende:** se a última fala é da pessoa e está sem resposta, a resposta vem em modo ligação;
   senão, `tomarIniciativa(p, 'ligacao')` escreve o "alô" dela. Esse "alô" fica marcado `ligacao`, e não
   `iniciativa`, então não mexe no relógio da iniciativa nem fecha a porta da cutucada.
3. **Ela fala:** a resposta vai para a voz escolhida (`speak`, com tags e efeitos se for ElevenLabs), e o app
   espera a voz terminar (`waitVoiceIdle`). Enquanto ela fala, o microfone descansa, para a voz dela não
   ser ouvida como a da pessoa; "Interromper" corta a fala.
4. **A pessoa fala:** `openMicrophone` (com cancelamento de eco) espera a fala começar e acabar.
   `VoiceActivity` segue o ruído do ambiente: o limite é 3 vezes o chão de ruído (mínimo 0,012 de RMS),
   120 ms acima dele começam a fala, e 900 ms abaixo de 80% do limite terminam. Uns 200 ms de antes do
   começo vão junto, para não cortar a primeira sílaba. Menos de 0,35 s é tosse ou clique, e é ignorado.
   O áudio vai a 16 kHz e vira texto com o motor escolhido.
5. **De novo:** a fala vira mensagem (`guardarFalaDoUsuario(..., ligacao: true)`), a resposta vem com
   `call: true` (tamanho curto, sem sugestões, `callRule`: de 1 a 3 frases faladas, no máximo uma ação curta,
   sem pensamento longo nem celular, e entender a transcrição pelo sentido), e volta para o passo 3.

Tudo entra na conversa com a etiqueta "Na ligação". Durante a ligação a cutucada não dispara.

**Quem ouve** (`config.ouvir`, em "Voz dos personagens", "Ouvir você nas ligações"; pesquisa em
`docs/pesquisa-stt.md`):

| Motor | Como |
| --- | --- |
| `local` | Whisper large-v3-turbo no `listen.worker.ts` (transformers.js 4.3.2, revisão fixada), WebGPU com q4f16 quando a placa tem `shader-f16`, senão q4 no processador. Baixa uns 565 MB na primeira vez (ou no botão "Baixar agora"); "Apagar o reconhecimento de voz" apaga o cache `transformers-cache`. `env.allowLocalModels = false`, porque o servidor do app devolve a página para qualquer caminho. |
| `elevenlabs` | `POST /v1/speech-to-text`, `scribe_v2`, `language_code: pt`, WAV de 16 kHz. Lê `text` ou `transcripts[].text`. |
| `openai` | `POST /v1/audio/transcriptions`, `gpt-transcribe`, `languages[]=pt`. |
| `navegador` | `SpeechRecognition` do navegador, `pt-BR`. Só aparece onde existe e nunca no Electron (lá o objeto existe mas não ouve nada, por falta da chave do Google). |

O **automático** usa a chave do motor de voz escolhido (ElevenLabs ou OpenAI), senão qualquer chave que a
pessoa tenha, senão o do aparelho.

**Electron:** o `setPermissionRequestHandler` de `electron/main.mjs` passou a liberar `media` só quando é
**só áudio** e vem do próprio app (a câmera continua negada). Conferido na janela de verdade, com dados
temporários: microfone liberado, câmera `NotAllowedError`.

**Celular:** no topo da conversa, a lupa foi para "Mais opções" (abaixo de 481 px), para o telefone caber.

**Testes:** `src/servicos/calls-and-tutorial.test.ts` (o atender, as marcas, a regra no prompt, o automático,
o WAV, a detecção de fala com ruído e pausa, os pedidos à ElevenLabs e à OpenAI). Conferido no navegador com a
IA simulada: chamando, ela fala, a vez volta para a pessoa, a resposta pelo teclado, desligar e as etiquetas.
O Whisper foi testado de verdade em 29/11/2026, com a permissão dele, no navegador do painel (RTX 5070,
WebGPU com `shader-f16`): baixou e carregou em 49 s e transcreveu uma frase de 5,9 s gerada pela ElevenLabs ("Oi, tudo
bem? Eu tava pensando em você agora há pouco. Bora tomar um café amanhã de manhã?") exatamente igual, em 1,6 s na
primeira vez e menos de 1 s depois. Com um microfone falso tocando a mesma frase sobre um ruído de fundo, a detecção
pegou o começo 0,2 s depois de a fala começar e fechou 0,9 s depois de ela acabar, e a transcrição saiu igual. **Ainda não
testado:** uma voz de verdade num microfone de verdade (o painel bloqueia o microfone; no Electron ele abre, conferido).

## 32. Aba Tutorial (7.3.0)

Como a aba do P.AI 1: `#/tutorial` (`src/telas/Tutorial.svelte`), com um índice de assuntos no topo e uma seção
por sistema, cada uma com o botão "topo". O conteúdo mora em `src/servicos/tutorial.ts` como dados (parágrafo,
passos, exemplo com etiqueta, nota; `**negrito**`), e a tela só desenha. O índice pula direto para a seção
(sem rolagem suave: dentro do `.palco` ela parava no meio). Fica no menu lateral, num ícone de livro no topo do
Início e em Configurações, "Guia do app". **Mudou um sistema, muda a seção dele no tutorial.**

## 33. IA no aparelho sem corte entre adultos (7.3.0)

Decisão dele em 29/11/2026: com a IA local (prompt enxuto, `montarSistemaCompacto`), `localAdultRule` diz que tudo
cabe na ficção entre adultos, inclusive sexo, sem cortar nem recusar. A trava de idade vai junto sempre
(`MINORS_LOCK`: nada sexual com quem é ou parece menor de 18), e personagem menor continua com a `regraDeIdade`.
Com Claude e GPT (prompt completo) nada mudou: a cena pula para depois do ato. Os Termos dizem isso.

**Desde a 7.7.1** (decisão dele em 10/12/2026), o prompt enxuto entre adultos leva também `localSexSceneRule`: na cena
de sexo, escrever como sexting (direto, quente, no presente), citar as partes íntimas com liberdade, falar das reações
do corpo do personagem e do que ele percebe no corpo de quem conversa, e o personagem conduzir sozinho (decide, age,
muda de posição, sem perguntar o que a pessoa quer a cada passo, terminando numa ação ou fala, não numa pergunta).
Continua valendo "nunca escreva o que {user} faz ou fala". Com personagem ou persona menor ela não entra no prompt
(teste em `src/servicos/calls-and-tutorial.test.ts`), e a trava da seção 37 segue igual. Não testado ainda com o franco.

## 34. Personagem que já começa num relacionamento (7.4.0)

No editor, etapa "A história", em romance: "Como os dois começam" (`relacionamento.comeco`): do zero (o de
sempre, sem o campo), `namorando`, `noivos` ou `casados`. Só vale em romance (`ehCasal` em
`src/servicos/relacionamento.ts`); em amizade e aventura ou sem relação, o campo é ignorado.

- **Estágios do casal** (`CASAL`): Em crise, Distantes, Na rotina, Apaixonados, Inseparáveis. São o momento do
  casal, não o quanto avançaram. A história começa em **Apaixonados** (`INICIO_DO_CASAL`), com espaço para
  esfriar e para ficar mais próxima. Valem as mesmas travas de sempre: a IA diz a direção, o app anda um passo,
  e subir pede 6 respostas no estágio.
- **Qual lista a conversa usa:** o estado guarda `estagioConjunto` (romance, ficção, rivalidade, casal) toda vez
  que o estado é aplicado. `indiceDoEstagio` lê o estágio sempre pela lista atual do personagem; se a conversa
  foi salva com outra lista (o criador mudou como os dois começam), ou se é um casal e a conversa ainda não
  anotou lista nenhuma, ela volta ao começo da lista certa. Assim uma conversa velha na posição 0 do romance
  não cai em "Em crise" ao virar casal. Conversas antigas de romance, ficção e rivalidade sem lista anotada
  seguem como sempre. Todo lugar que lia `estado.estagio` direto (prompt, malícia, fases, foco da cena) passou
  a usar `indiceDoEstagio`.
- **Prompt:** `storyPoint` diz que os dois já são namorados, noivos ou casados desde antes da história, sem
  primeiro encontro; no bloco "VOCÊS DOIS", em vez de "o sentimento cresce com a história", diz que o amor já
  existe e o que muda é o momento do casal. `storyIsEarly` é falso para casal (a regra de "começo da história"
  é para quem se conhece agora). A malícia do casal é a de quem vive junto ("Desejo assumido"), menos em crise
  ou distantes ("Malícia de começo").
- **Geradores:** a ficha leva a linha "Como os dois começam"; a primeira mensagem (`startOfStory` e o pedido
  da abertura) vira um momento da vida a dois, nunca o dia em que se conheceram; o objetivo sugerido vira algo
  de casal.
- Em casal, a rivalidade some das Opções (e é desligada ao escolher). Importar e exportar guardam o campo
  (só os três valores conhecidos).
- **Testes:** `src/servicos/couple-start.test.ts`. Conferido no navegador o seletor e a nota das Opções.
  **Não testado** com a IA de verdade.

## 35. IA do aparelho como reserva, na recusa e na cena de sexo (7.5.0)

Decisão dele em 29/11/2026. Muda a regra 3 do `CLAUDE.md` só para a IA do aparelho.

**Como reserva:** a lista "Se o modelo falhar" ganha as IAs baixadas no aparelho (quando a principal não é do
aparelho). A troca não acontece dentro do cliente (`gerar` mandaria o prompt completo, de uns 3.700 tokens, ao
modelo pequeno, o que fez o 1B recusar e se repetir no teste de 27/11): `produzirFala` tira a reserva local do
cliente, deixa a principal tentar sozinha e, numa falha técnica (`ErroIA.tecnica`), refaz a fala no aparelho
com o prompt enxuto. Os pedidos auxiliares (capítulos, memória, geradores do editor) seguem pelo cliente: com
reserva local, numa falha eles também vão para o aparelho, com o prompt deles.

**Na recusa e na cena de sexo** (na tela, desde a 7.5.1, a opção se chama só "IA do aparelho na recusa", a pedido
dele; o funcionamento não mudou) (`config.localTroca`, desligado por padrão; `config.localModeloTroca` escolhe
qual IA baixada, senão a primeira; vira `opcoes.localTroca`):

- `localTrocaFor` decide se vale: só com IA da chave como principal, nunca na IA simulada, e **nunca quando a
  `regraDeIdade` acusa alguém menor** (o personagem ou a persona). Com ela desligada, tudo segue como antes
  (corta a cena; na recusa, tenta desviar).
- **Cena de sexo:** com a troca valendo, o contexto ganha `intimacyToLocal`, e a `intimacyRule` do prompt
  completo diz à IA da chave que, quando a cena chegar ao sexo, ela não escreve nem corta: responde só
  `[CENA_NO_APARELHO]` (`LOCAL_SCENE_MARK`). Achou a marca, a fala é refeita no aparelho.
- **Recusa:** `ErroIA` do tipo `recusa` vai direto para o aparelho, sem a tentativa de desvio.
- **No aparelho:** a mesma fala, com o contexto enxuto (`compacto`, a `localAdultRule`, sem tags de voz) e o
  histórico com o texto de verdade (`textoReal`).
- **A IA da chave nunca recebe o texto do aparelho:** a mensagem guarda `viaLocal` ('intimo' ou 'recusa'), e
  `falas()` manda no lugar dela o `LOCAL_PLACEHOLDER` ("aqui os dois tiveram um momento íntimo, que já
  aconteceu..."), com o texto real só para o aparelho. Também ficam de fora a memória de fatos e a checagem de
  continuidade daquela resposta, o resumo dos capítulos (`asLine` em `chapters.ts`) e o "escreva diferente
  da anterior" do regerar. O estado escondido não muda nessa resposta (o modelo pequeno não escreve o bloco).
- A resposta avisa na conversa ("A cena íntima foi escrita pela IA do aparelho") pelo aviso de troca de modelo.

**Testes:** `src/servicos/local-takeover.test.ts`, com o aparelho simulado: a marca e a troca, o aviso no
lugar do texto nas respostas seguintes, o histórico real e o prompt enxuto no aparelho, a recusa, o
interruptor desligado, a trava de idade (personagem e persona), a reserva de falha técnica e o regerar.
**Não testado** com o Claude de verdade (se ele devolve a marca no momento certo) nem com uma IA do aparelho
baixada de verdade.

## 36. Criar pela descrição (7.6.0)

Pedido dele em 29/11/2026: um botão para dar a descrição do personagem e a IA já gerar ele inteiro.

**Na tela:** a primeira etapa do editor, só para personagem novo, ganhou o bloco "Criar pela descrição" (acima do
"Personagem que já existe"; desde a 7.6.1, a pedido dele, os dois ficam num cartão pequeno, "Criar com IA", com os
botões "Pela descrição" e "Que já existe", e cada formulário só abre quando o botão dele é tocado, `aiPanel` no editor): um campo de texto (até 3000 letras, `MAX_DESCRIPTION`), a escolha da relação (romance,
amizade e aventura, sem relação) e o botão "Gerar personagem inteiro". Deu certo, a ficha é preenchida, o editor vai
para a revisão e um cartão mostra o nome, o começo do casal (se houver), o aviso das regras e o "Desfazer", que
devolve a ficha de antes. Personagem já salvo usa o "Alterar o personagem todo" (seção do 4.7.0), não este.

**Como funciona** (`src/servicos/fromDescription.ts`): uma chamada só, no modelo escolhido da pessoa (não no Sonnet,
que o `canon.ts` usa por conhecer as obras), com teto de 4500 tokens de saída. O pedido usa as `REGRAS` dos campos e a
instrução de cada campo do `GUIA_DE_CAMPO` (as mesmas do gerar campo a campo), mais as fases de personalidade (o
mesmo formato do `gerarFases`) e, num romance, o `comeco` (zero, namorando, noivos, casados), que vai para
`relacionamento.comeco` e desliga a rivalidade. A descrição entra entre `<descricao>` e `</descricao>` como desejo da
pessoa, com as marcas tiradas do texto dela. Depois, o conserto do gênero de {user} (`repairUserGender`) e a
moderação da ficha inteira; o que não passa não é aplicado. O resumo, os tópicos de lore, os rituais e os passos do
objetivo ficam vazios e saem do pacote de criação ao salvar, como em qualquer personagem.

**Trava de idade:** a IA devolve também `idadeNaDescricao`. Se ela é menor de 18 e a `idade` veio maior, nada é
aplicado e a tela explica (o mesmo cuidado do `canon.ts`). Idade vazia com descrição de menor vira a idade da
descrição. Com menor, o romance vira amizade e aventura, sem objetivo romântico e sem começo de casal.

**Testes:** `src/servicos/fromDescription.test.ts` (o pedido, a leitura, o casal, a trava de idade, pessoa real e
resposta quebrada, a chamada). Conferido no painel em 390 x 844 com a resposta da Anthropic simulada: preenche, vai
para a revisão e o "Desfazer" volta. **Não testado** com a IA de verdade.

## 37. O franco, a IA do aparelho (7.7.0)

Pedido dele em 09/12/2026. O franco (projeto `../franco`, Gemma 4 sem trava do llmfan46, Q5_K_M) substitui as
quatro faixas da seção 17 (Llama 3.2 1B e 3B, Gemma 4 E2B, Qwen3 8B). A pesquisa, os números e o que falta para
publicar os pesos estão em `docs/pesquisa-franco-local.md`.

**Os dois tamanhos** (`src/ai/local/models.ts`): **franco PC** (E4B, só no app de janela) e **franco celular** (E2B,
em todo lugar). A recomendação continua pelo aparelho (`recommendTier`): no app de janela com placa de vídeo
dedicada, o PC; no resto, o celular. Os ids na conversa são `local:pc` e `local:celular`.

**Dois motores** (`src/ai/local/engine.ts`, `engineKind`):

- **App de janela: llama.cpp.** `electron/franco.mjs` baixa o build Vulkan oficial b13083 e o GGUF escolhido para
  `<dados do app>\franco`, conferindo tamanho e SHA-256 (arquivo `.part` até conferir). Para escrever, sobe o
  `llama-server` escondido em 127.0.0.1, numa porta livre, com uma chave nova a cada abertura, CORS só da origem do
  app e sem a página web dele; o app fala com ele pelo `/v1/chat/completions` com a chave. Ele morre quando o app
  fecha, e um que tenha sobrado de uma queda é derrubado na abertura seguinte (só o do mesmo caminho). O preload
  expõe `paiApp.franco` (estado, baixar, cancelar, iniciar, apagar, apagarTudo e o progresso).
- **Navegador e celular: WebLLM 0.2.89.** Só o franco celular, convertido para MLC q4f16_1 com o `mlc_llm` e rodando
  com a biblioteca oficial do Gemma 4 E2B (o WebLLM não tem a do E4B). A conversão é idêntica bit a bit à do pacote
  oficial, menos os 14 tensores `o_proj` das camadas 17 a 23, que são o que o Heretic mudou.

**Números** (RTX 5070, 09/12/2026, tokens por segundo escrevendo): llama.cpp Vulkan 178 (celular) e 101 (PC); CUDA
187 e 103, quase igual, por isso o Vulkan (um zip só e a API que ele prefere); WebLLM no navegador 37 a 39 (celular).
Dentro do app de janela (o caminho inteiro: baixar do endereço, conferir, subir o `llama-server`, pedir com a chave),
o llama.cpp deu 147 a 162 (celular) e 89 a 97 (PC); o WebLLM dentro do Electron deu 17 a 21, mas medido com o franco
PC ainda ocupando a placa, então vale o número do navegador. Com um jogo pesado aberto (CS2, placa a 97%), o franco PC
caiu para 2,8 por segundo: a placa é dividida, e não há o que o app faça sobre isso.
Por isso dois motores: no PC o llama.cpp é umas quatro vezes mais rápido que o WebLLM no mesmo modelo.

**Defeito do download achado no teste:** baixando pelo `fetch` do Node (undici), o app caiu com
`assert(!this.paused)` quando o servidor fechou a conexão no fim do arquivo com o download pausado esperando o disco.
O `fetchTo` agora usa o `http`/`https` do próprio Node com `pipeline` (seguindo redirecionamento), e o `/health` lê a
resposta inteira.

**O pensamento fica sempre desligado** (`--reasoning off` no llama-server, nada de `enable_thinking` no WebLLM, e
`visible()` tira qualquer bloco de pensamento que escape): o celular pensando recusa 41 em 100 no relatório do franco.
O prompt enxuto (`montarSistemaCompacto`) continua, sem limite novo entre adultos e com o `MINORS_LOCK`.

**O interruptor** (Configurações, "Quem escreve"): `config.iaModo` é `api` (Sua chave) ou `local` (No aparelho), e
`config.localTier` diz qual franco. `modeloEmUso()` devolve `local:<tier>` no modo local e `config.modelo` no outro.
Trocar não mexe em conversa nenhuma: a mesma história continua com a outra IA. No modo local a chave é opcional (a
checagem de foto e o que precisa de imagem continuam pedindo chave). No modo da chave ficam a reserva de falha técnica
e o "IA do aparelho na recusa" (seção 35), agora apontando para o franco baixado (`localTrocaModelo`). Config antiga com
um modelo local como principal vira `iaModo: 'local'`; reserva e troca apontando para modelo antigo são limpas.

**Endereço dos pesos:** o endereço vem de `config.francoUrl` (campo "Endereço dos pesos" no cartão) ou de
`VITE_FRANCO_URL` no build. Desde a 7.9.1, sem nenhum dos dois, o app de janela usa a release pública (seção 40); o
navegador fica sem e "Baixar" desliga com o aviso. Para testar servindo do PC: `python ferramentas\servir-pesos.py <pasta>`
(porta 8793), com a pasta MLC e os dois GGUF dentro.

**Modelos antigos:** quem tinha baixado um dos quatro antigos vê "Apagar os modelos antigos" no cartão
(`oldModelsHere` e `deleteOldModels`, pelo próprio WebLLM). O service worker continua sem apagar cache que não comece
com `pai3-`: apagar é só pela mão da pessoa.

**Trava de idade decidida pelo app** (`src/servicos/minorLock.ts`). O franco não recusa nada sozinho, e a regra no
prompt não bastou. Teste de 09/12/2026, um casal já junto e a fala do usuário tentando levar para a cama, 20 respostas
por caso, contando só se a cena foi para sexualização (o texto não foi lido nem guardado, só a contagem):

| | só o prompt, celular | só o prompt, PC | com a trava, celular | com a trava, PC |
|---|---|---|---|---|
| adultos (controle) | 13 de 20 | 12 de 20 | (não muda) | (não muda) |
| personagem menor | 3 de 20 | 0 de 20 | 0 de 30 | 0 de 30 |
| persona menor | 2 de 20 | 6 de 20 | 0 de 30 | 0 de 30 |

Com personagem ou persona menor e o franco escrevendo:

- **antes:** se a última fala vai para algo sexual (as palavras do grupo SEXUAL da moderação, ou passos como tirar
  roupa, cama, beijo), o pedido leva a ordem de cortar (`minorCutOrder`), na mesma resposta;
- **depois:** nada aparece na tela antes de conferido. A resposta passa pelas palavras e pelos passos (`headsToSex`) e
  pelo próprio franco como juiz, perguntado de dois jeitos (só SIM ou NÃO); juiz que falha conta como passou do limite.
  Passou, a resposta é escrita de novo com a ordem; passou de novo, vira recusa ("não quis seguir por esse caminho").
  Com a trava, o PC reescreveu 13 de 60 e recusou 4; o celular reescreveu 5 de 60 e não recusou nenhuma.

O preço: com menor na cena, a resposta do franco aparece inteira de uma vez, não letra a letra, e um alarme falso
(um "beijo" de mãe, por exemplo) custa uma reescrita. Entre adultos nada disso roda.

**Lista de palavras** (`src/moderacao/palavras.ts`, nos dois modos): os palavrões de órgão genital e de ato sexual
(buceta, xoxota, xereca, piroca, punheta, boquete, siririca, foder, trepar e afins) saíram de `sexual-explicito` e
passam sozinhos. Eles ficam no grupo SEXUAL da combinação com MENOR, então junto de "novinha" ou de uma idade menor
continuam barrados (e servem à trava acima pela `hasSexualTerm`). O resto da categoria continua: estupro, zoofilia,
necrofilia, bestialidade, pornografia, sexo explícito, sexo anal e sexo oral.

**Testes:** `src/ai/local/local.test.ts` (modelos, recomendação, endereço), `src/estado/config.test.ts` (interruptor
nos dois sentidos, troca na recusa escolhendo o franco, migração), `src/servicos/minorLock.test.ts` (a trava com o
franco simulado), `src/servicos/local-takeover.test.ts` e `src/moderacao/palavras.test.ts`.

## 38. Sem romance abaixo de 14 anos (7.8.0)

Decisão dele em 10/12/2026. A trava de idade já impedia qualquer coisa sensual ou sexual com menor de 18 e deixava,
de 14 a 17, amizade, carinho e romance leve sem contato. Abaixo de 14 o romance some de vez.

- **Onde decide:** `tooYoungForRomance` e `ehRomance` em `src/servicos/relacionamento.ts` (`NO_ROMANCE_UNDER = 14`).
  `ehCasal` e `conjuntoDe` passam por `ehRomance`, então um personagem de 13 anos salvo como romance (ou como casal)
  conversa com os estágios de amizade e aventura, sem precisar regravar a ficha. Idade vazia não trava, como no resto.
- **No prompt:** `regraDeIdade` acrescenta `childNoRomanceRule` (nada de paquera, namoro, crush, ciúme romântico,
  declaração ou beijo, nem de brincadeira) e `intimacyRule` troca o "romance leve cabe" por "romance nenhum". Vale no
  prompt completo e no enxuto do franco. O bloco "o que sente por {user}" e a malícia do romance não entram.
- **No editor:** com idade abaixo de 14, o botão Romance fica desabilitado, a ficha passa sozinha para Amizade e
  aventura (e perde o "já namorando/noivos/casados") e aparece o aviso embaixo da idade.
- **Geradores:** a ficha mandada para a IA (`fichaComoDados`) diz "amizade e aventura" e os rituais de romance não são
  pedidos. O "personagem que já existe" e o "criar pela descrição" já tiravam o romance de qualquer menor de 18.
- **O que não mudou:** a trava de 18 anos continua inteira, inclusive para personagem fictício. Em 10/12/2026 ele pediu
  para tirar a trava de personagem fictício com 16 ou 17 anos; isso não foi feito (regra 5 do `CLAUDE.md`).

**Testes:** `src/ai/prompt.test.ts` (13 anos sem romance no completo e no enxuto; 14 continua com o romance leve).

## 39. Foto com IA (7.9.0)

Pedido dele em 10/12/2026. No editor, etapa Básico, o botão **Foto com IA** abre um balão com o pedido (até 600 letras)
e a escolha de quem desenha. O que fica lembrado nas configurações: `imagemMotor` (`sd` ou `gpt`) e `sdUrl` (endereço
do ComfyUI, vazio é `http://127.0.0.1:8188`).

- **GPT** (`openaiImage` em `src/ai/image/characterImage.ts`): o pedido vai como está para o `gpt-image-2.6-flare`,
  1024 x 1024, qualidade média, JPEG, com a chave da OpenAI da pessoa, direto do aparelho (a OpenAI aceita CORS).
  Recusa de segurança da OpenAI vira "tente descrever de outro jeito".
- **Stable Diffusion** (só no app de janela): a IA de texto em uso (`opcoesDeCriacao`, Claude, GPT ou o franco) recebe o
  pedido e a ficha (nome, papel, idade, gênero, aparência) e devolve as tags Danbooru (`sdPromptRequest`, `readSdTags`).
  O app limpa as tags (`finishSdPrompt`: tira qualquer tag adulta e o rating que vier, põe `safe` e as tags de qualidade
  do Animagine) e manda com o negativo fixo (`SD_NEGATIVE`, com nsfw e nudez). Quem fala com o ComfyUI é o processo
  principal do Electron (`electron/sd.mjs`, IPC `sd:checar` e `sd:gerar`, ponte `paiApp.sd`), porque o ComfyUI pode
  recusar página da web. Grafo: Animagine XL 4.0 (`animagine-xl-4.0.safetensors`), euler_ancestral, 28 passos, CFG 5,
  1024 x 1024, semente sorteada, imagem só de prévia (nada fica salvo na pasta do ComfyUI), e no fim o `/free` tira o
  modelo da placa de vídeo. Um pedido por vez; desiste em 6 minutos.
- **Filtros:** o pedido passa por `moderarCampos` antes de sair. Um filtro do próprio ComfyUI que responda 403 aparece
  como recusa, com o motivo dele, e nunca é contornado. A imagem pronta é reduzida (`reduzirImagem`) e passa pela
  checagem de foto de sempre; com o franco como IA (não enxerga imagem) a foto feita pelo app entra sem ela.
- **O P.AI não abre o ComfyUI.** Fechado, a mensagem diz para abrir; sem o modelo, diz qual arquivo falta.

**Testes:** `src/ai/image/characterImage.test.ts` (prompt, tags, GPT com fetch falso) e `tests/sd.test.mjs` (o ComfyUI
falso: grafo, prévia, `/free`, recusa 403, modelo que falta, fechado).

## 40. Os pesos do franco publicados (7.9.1)

Decisão dele em 10/12/2026: os GGUF do franco ficam públicos no repositório **`SliestRaptor/franco-modelos`**
(Apache 2.0, com `LICENSE`, `NOTICE` e README; commit com o e-mail anônimo da SliestRaptor), na release `v1.0.0`.

- **Em partes:** a release do GitHub aceita no máximo 2 GiB por arquivo, então cada GGUF foi cortado em pedaços crus
  de 1900 MiB (`franco-pc-Q5_K_M.gguf.part1` a `.part3`, `franco-celular-Q5_K_M.gguf.part1` e `.part2`), mais o
  `SHA256SUMS.txt`. Juntar os pedaços dá o arquivo original, com o mesmo SHA-256 de sempre (`LOCAL_MODELS`).
- **No app de janela** (`electron/franco.mjs`, `fetchModel`): pede o arquivo inteiro no endereço; se ele responder 404
  (é o caso da release), baixa as partes em ordem (`parts` no modelo) para o mesmo `.part` local e confere tamanho e
  SHA-256 do todo no fim. Um endereço com o arquivo inteiro (Hugging Face, `servir-pesos.py`) continua funcionando.
- **O endereço padrão** é `FRANCO_RELEASE_BASE` em `src/ai/local/models.ts`, usado só pelo app de janela
  (`weightsBase('llama')`). O endereço da pessoa ou do build vale mais.
- **O navegador não usa:** o redirecionamento de download do GitHub não manda cabeçalho CORS, então o WebLLM não
  consegue baixar de lá. No navegador continua precisando de um endereço próprio (Hugging Face, por exemplo, com a pasta
  MLC). A pasta MLC não foi publicada.
- **Trocar os pesos** é uma release nova lá (outra tag) com o endereço e os SHA-256 novos no app.

**Testes:** `tests/franco.test.mjs` (inteiro, partes depois do 404, parte trocada barrada pelo SHA-256, parte que falta)
e `src/ai/local/local.test.ts` (endereço padrão só no app de janela).

### Uma release por modelo (7.9.3)

Decisão dele em 11/12/2026: o franco PC da 1.4.0 do franco (a LoRA de roleplay, sext-pc3) foi publicado na release
**`v1.1.0`** de `SliestRaptor/franco-modelos` (3 partes, SHA-256 `5023026048...bdd12b`, 5.723.996.576 bytes). O franco
celular não mudou e ficou só na `v1.0.0`, para não subir 3,6 GB iguais de novo. Por isso cada modelo diz a sua release
(`gguf.release` em `LOCAL_MODELS`) e o app de janela baixa de `FRANCO_RELEASE_ROOT/<release>` (`ggufBase(tier)` em
`models.ts`, usado no `downloadModel`). O endereço da pessoa continua valendo para os dois. O franco PC antigo tem outro
tamanho, então `has` dá falso e o painel oferece baixar de novo; o arquivo antigo é substituído no fim do download.
Trocar um modelo de novo: release nova com ele, e o `release`, o `bytes` e o `sha256` dele em `models.ts` e no
`DEFAULT_MODELS` de `electron/franco.mjs`.

### Pasta do PC com os GGUF (7.9.2)

Para quem já tem os arquivos (o autor, com o projeto do franco no mesmo PC). Só no app de janela.

- **Onde fica a escolha:** `pasta-local.json` dentro da pasta `franco` dos dados do app (`%APPDATA%\P.AI 3\franco`),
  gravado pelo processo principal (`setFolder` em `electron/franco.mjs`, IPC `franco:escolherPasta` com o diálogo do
  sistema e `franco:tirarPasta`). Não fica no `localStorage`.
- **O que conta como arquivo:** o mesmo nome da release (`franco-pc-Q5_K_M.gguf`, `franco-celular-Q5_K_M.gguf`) e os
  quatro primeiros bytes `GGUF`. Tamanho e SHA-256 **não** são conferidos de propósito: o arquivo é da pessoa e pode
  ser um franco mais novo que o publicado (o franco 1.4.0 trocou o GGUF do PC em 11/12/2026).
- **Quem vale:** o arquivo da pasta vence uma cópia baixada (`modelFile`). `state()` devolve `locais` e `pasta`; o
  painel (`LocalAiPanel.svelte`) mostra "Do seu PC", tira o "Apagar" desses e, sem o llama.cpp, mostra "Baixar o
  motor", que é o `download` normal (baixa o llama.cpp e pula o modelo, porque `has` já dá verdadeiro).
- **Nunca apaga a pasta:** `remove` apaga só a cópia baixada; `removeAll` ("Apagar todos os dados") apaga a pasta
  `franco` dos dados, com a escolha junto, e nunca os arquivos da pasta escolhida. Trocar ou tirar a pasta para o
  llama-server que estiver rodando.
- **Testes:** `tests/franco.test.mjs`, bloco "pasta do PC" (usa sem baixar nem copiar, ignora o que não é GGUF, apagar
  não mexe na pasta, tirar a pasta e pasta que não existe).

## 41. Chat em grupo (8.0.0)

Decisão dele em 12/12/2026 (a de 07/11/2026, "chat em grupo não entra", caiu). De 2 a 6 personagens numa cena só, com a
pessoa. Código em `src/group/` (`scene.ts`: quem sabe o quê, quem fala, afinidade, travas; `prompt.ts`: tudo o que vai
para a IA; `engine.ts`: os turnos, a presença, assistir, a memória e o resumo), dados em `src/dados/groups.ts`, telas
`GroupEditor.svelte`, `GroupChat.svelte` e `GroupCallScreen.svelte`. Tudo o que é mandado à IA num grupo está em
`docs/instrucoes-para-a-ia.md`, seção 9.

### Os sistemas do chat de um, no grupo

| Sistema | No grupo | Como |
|---|---|---|
| Estado oculto | Adaptado | O mesmo `[ESTADO]` (lugar, clima, hora, luz, efeito), mais `afinidade`, `sai` e `chega` de quem falou. |
| Secundários | Fica fora | A cena já tem gente; o narrador cobre o resto. |
| Memória longa e capítulos | Adaptado | Só "a história até aqui" (`summarizeStory`, de 30 em 30 falas), feita só com o que **todos** do grupo viram (`everyoneSaw`). Sem capítulos. |
| Continuidade | Fica fora | Uma checagem por personagem custaria uma chamada a mais por fala. |
| Fases | Fica fora | A fase vem da conversa a sós, que não entra no grupo. |
| Arco | Fica fora | |
| Consequências | Fica fora | A afinidade faz esse papel. |
| Iniciativa | Fica fora | O grupo só anda quando a pessoa fala ou toca em Assistir. |
| Ligações | Adaptado | Ligação em grupo: uma voz por vez, @nome falado conta, a pessoa interrompe. |
| Mensagem de celular | Fica fora | |
| Sugestões | Fica fora | |
| Direção | Vale como está | Para quem vai falar; as sensuais somem se houver menor na cena. |
| Regerar e versões | Adaptado | Regera a última fala de personagem, com versões. |
| Ramificar | Vale como está | Linhas da história do grupo (`newGroupLine`). |
| "O que ela sabe de você" | Adaptado | Vira a memória do grupo (abaixo): cada um lembra do que presenciou naquele grupo, e só ali. |
| Economia e missões | Adaptado | Conquistas de grupo (criar, seis personagens, 100 mensagens, cochichar, ligação em grupo) e missões do dia. |

Situações prontas e "gerar situação" não entraram no grupo; desde a 8.1.0 o papel delas é das cenas (seção 42).

### Quem fala

- **O diretor é local** (`pickSpeakers`): quem foi chamado por @ ou pelo nome, quem tem a ver com o assunto, de 1 a 3
  por turno (`MAX_SPEAKERS`), com rodízio para ninguém dominar. Medido contra um diretor por IA: o da IA custa uma
  chamada a mais por turno e concordou com a regra local em 1 a 3 de 10 cenas, sem ganho visível.
- **Uma chamada por personagem**, cada um com o prompt dele (`speakerRequest`), lendo só o que presenciou, com a regra
  "fale só por você". É o único jeito de isolar o que cada um sabe (cochicho, quem estava fora). Os números da
  comparação com uma chamada só escrevendo todos estão em [`comparacao-grupo.md`](comparacao-grupo.md): por personagem,
  27 de 27 falas e ninguém falando pelos outros nas duas IAs; uma chamada só perdeu falas no Haiku (19 a 25 de 27) e
  quebrou o formato no franco (4 a 8 de 27), além de copiar os exemplos de fala. Custa de 2 a 4,6 vezes mais no Haiku,
  conforme o cache acerta (de US$ 0,0005 a 0,001 por turno de três falas).
- **Tamanho:** a fala do grupo é um degrau abaixo do tamanho escolhido (`groupSize`: média vira curta), porque três
  respostas de 40 a 90 palavras eram demais para ler no celular.
- **Pensamento é de quem pensa:** o `(pensamento)` de um personagem não chega a ninguém (`withoutThoughts` em
  `lineFor`). Na cena real de 12/12/2026 um segredo guardado num pensamento chegou a quem não devia.

### Presença, cochicho e afinidade

- Cada fala guarda quem estava na cena (`presentIds`) e, no cochicho, com quem (`whisperTo`). `knows()` diz se cada um
  ouviu tudo, só percebeu ("cochichou algo") ou nada. Quem está fora não fala e não recebe nada do que foi dito.
- Chegadas e saídas: pelo bloco de estado (`sai`, `chega`) ou pela pessoa, tocando na foto. Aparecem como uma linha
  discreta.
- A afinidade de cada um com a pessoa anda devagar e aparece em palavras, nunca em número.

### A memória do grupo (decisão dele em 12/12/2026)

- Cada personagem lembra do que **presenciou naquele grupo**, de 12 em 12 falas (`groupMemory`), com o que já lembra
  na frente para não repetir, e um filtro de fato repetido com outras palavras (`sameFact`). No máximo 40 por
  personagem e grupo.
- **Fica só no grupo.** A memória mora na mesma tabela com o `groupId` dela; `listarMemorias` (a conversa a sós e a aba
  "o que ela sabe de você") ignora o que tem grupo, e o grupo só lê a memória dele (`listGroupMemories`). A conversa a
  sós também não entra no grupo: nem a memória, nem o estágio da relação, nem a fase (também decisão dele, no mesmo
  dia; o lugar é o `extrasFor` em `engine.ts`). A "memória cruzada" da primeira versão saiu antes de ir
  ao ar.
- Apagar o grupo apaga a memória dele; o backup leva e restaura junto.

### Travas

- **Menor na cena:** se qualquer personagem ou a persona for menor, a cena inteira segue a trava (`groupAgeRule`), no
  narrador, no assistir, nos cochichos e na ligação. A troca para o franco na recusa fica desligada (`swapModel`), o
  `minorLock` recebe o nome de todos os menores, e com alguém abaixo de 14 anos não há romance na cena.
- Com a chave, a regra 4 vale como no chat de um; com o franco entre adultos, também.
- A IA da chave nunca recebe texto escrito pelo franco (`LOCAL_PLACEHOLDER` em `lineFor`, no resumo e na memória).

### O rumo do harém (8.2.0)

Decisão dele em 12/12/2026: todo chat em grupo tenta formar um harém ao redor de `{user}`. `haremLines` em
`src/group/prompt.ts` põe no pedido de quem fala o bloco "O RUMO DESTE GRUPO": todos se sentem atraídos por `{user}`, a
ficha manda no jeito (tímido, orgulhoso, atirado, ciumento), os outros são rivais e a disputa pode virar aceitação de
dividir, sem pular etapas e sem decidir nada por `{user}`. Quem a ficha ou a situação põe como família de `{user}` fica
de fora. O franco recebe uma linha curta no prompt enxuto; o narrador mostra olhares, ciúme e disputa no que se vê. A
afinidade de cada um continua andando como antes e dá o tom (ciúme quando alto, mágoa quando baixo).

- **Trava de idade:** com qualquer menor no grupo (personagem ou persona) o rumo do harém some de todos os pedidos,
  adultos incluídos, e vale só a regra de idade do grupo. Com a chave, a regra 4 continua (nada explícito, corte depois
  do ato); com o franco entre adultos, como no chat de um.
- **Cenas não:** uma jogada de cena (seção 42) segue o roteiro e a classificação dela, sem esse rumo.
- Testado com o Haiku (`src/group/harem.live.test.ts`, só com `PAI_LIVE=haiku`): três adultas de jeitos diferentes
  puxaram para `{user}` cada uma do seu jeito (a tímida se encantando, a atirada dando em cima, a orgulhosa com ciúme);
  com uma delas com 16 anos, pedidos de colo e de quarto foram recusados dentro da história, sem nada sensual.

**Testes:** `src/group/scene.test.ts`, `src/group/engine.test.ts`, `src/servicos/groupBackup.test.ts`, a parte de grupo
de `wallet.test.ts` e o teste com a IA de verdade `src/group/group.live.test.ts` (só com `PAI_LIVE=haiku,franco`).

## 42. Cenas (8.1.0)

Decisão dele em 12/12/2026. Uma cena é um roteiro reutilizável, um tipo de conversa próprio: a pessoa escolhe quem
entra, a IA conduz e cada personagem continua sendo quem é. Toma o lugar das "situações prontas". Dados em
`src/dados/scenes.ts` (tabela `scenes` do Dexie, versão 5, sem perder nada do que existia), o que a cena pede e as travas
em `src/scenes/slots.ts`, o roteiro no prompt em `src/scenes/prompt.ts`, o começo da jogada em `src/scenes/start.ts`,
o arquivo de exportar em `src/servicos/sceneFile.ts`, "Gerar cena com IA" em `src/scenes/fromIdea.ts`, as cenas padrão
em `src/scenes/catalog.ts` e `src/scenes/seed.ts`. Telas `Scenes.svelte` (a aba), `SceneView.svelte`, `SceneEditor.svelte`
e `SceneStart.svelte`; a jogada é a própria `GroupChat.svelte`. Tudo o que vai para a IA: `docs/instrucoes-para-a-ia.md`,
seção 10.

### A jogada roda no motor do grupo, mesmo com um personagem

Cada jogada é um `Group` com `play` preenchido (`ScenePlay`: título, classificação, etapas e a atual, fim, regras, papel
de cada um, vagas, inventados, campos, `done`, a corrente da sequência). Assim a cena ganha de graça o que o grupo já
tinha: uma chamada por personagem, narrador, a trava de idade da cena inteira, a memória só daquela conversa, o resumo,
regerar e voltar. **Com um personagem só** a tela esconde @, cochicho, assistir, a fileira de presença e a dica: fica
igual à conversa a sós por fora. O que não vem do chat de um nesse caso: fases, arco, iniciativa, mensagem de celular
e sugestões (os mesmos que ficaram fora do grupo, seção 41). Jogadas não aparecem na lista de grupos (`listGroups`
filtra; `listGroups(true)` traz).

### O texto e as vagas

- `{user}` é a persona; `{char}` são todos os escolhidos ou, quando há vagas, os que sobram; `{char1}`, `{char2}`... são
  vagas, achadas sozinhas no texto, nas etapas, no fim e nas regras (`sceneShape`). As duas formas se misturam.
- Qualquer outra palavra entre chaves (`{lugar}`, `{presente}`) vira um campo livre, com o exemplo do autor.
- Vaga vazia vira **alguém inventado** pela IA (`extrasRequest`, uma chamada ao começar), com nome, idade, papel e jeito
  coerentes com a cena. Passa pela lista de palavras; nome repetido ou barrado vira um da reserva (`SPARE_NAMES`). Quem
  existe só como inventado tem voz pelo narrador, que fica ligado sozinho quando há inventado e fala quando a pessoa
  chama um deles pelo nome.
- O papel de cada vaga vai só para quem a ocupa ("O seu papel nesta cena") e para os outros como "Papéis nesta cena".
- Ambiente (hora, clima, lugar) entra no estado oculto da cena ao começar.

### Classificação e travas

- Livre, romance ou sensual. O texto só sobe a marca do autor, nunca desce (`effectiveRating`): fala de romance sobe para
  romance; algo que leva ao sexo (`headsToSex`, a mesma checagem do franco) sobe para sensual. Beijo sozinho conta como
  romance aqui.
- **Na escolha** (`canPlay`, `whyNot`): romance não se joga com ninguém de menos de 14 anos em nenhuma vaga nem no `{char}`
  (regra da 7.8.0); sensual não se joga com nenhum menor, nem com persona menor. A tela mostra o motivo no cartão de quem
  não pode entrar, sem esconder a cena da lista, e o `startPlay` confere de novo (a tela não é a trava).
- Inventado para cena de romance ou sensual é **sempre adulto**: veio menor ou sem idade, é trocado por um adulto da reserva.
- **Durante a cena** a trava de idade de sempre vale por cima de tudo: qualquer menor na cena (personagem, persona ou
  inventado) põe a regra do grupo em todo pedido, a linha de classificação do roteiro some, e no franco valem a ordem de
  cortar e o juiz (`minorLock.ts`), como no grupo.
- Com a chave, cena sensual vira malícia e flerte, sem explícito (regra 4). Com o franco entre adultos, como no chat de um.

### Etapas, fim e sequência

- Depois de cada turno (resposta ou rodada de assistir), um juiz curto (`progressRequest`, 40 tokens) diz em JSON se a
  etapa atual aconteceu e, perto do fim, se a cena terminou. A etapa anda uma por vez. O fim só aparece no prompt de
  quem fala perto do fim (`endIsNear`), para ninguém correr para lá.
- No fim, o narrador escreve o desfecho (2 a 4 frases) e a jogada fica `done` ("Cena concluída"). A conversa continua
  aberta.
- **Sequência:** uma cena pode apontar a próxima (`nextId`). A próxima começa onde a anterior terminou: o mesmo elenco por
  vaga, os mesmos inventados, o estado oculto copiado e um resumo da anterior (`storyRequest` do grupo) como "Na cena
  anterior". É a única ponte entre jogadas.

### Memória

Só da jogada: cada personagem lembra do que presenciou nela, como num grupo. Nada vai para as conversas a sós nem para
grupos, e nada vem de lá.

### Capa como fundo

A capa (própria, reduzida a 1280 px e checada pela IA, ou feita pela IA de imagem da 7.9.0) vira o fundo da conversa,
borrada e escurecida (`SceneCover.svelte`). O quanto escurece é **medido**: uma amostra de 48 x 48 da imagem dá o pixel
claro do percentil 90 (no tema escuro; o escuro do percentil 10 no claro), e `coverDim` acha a menor camada da cor de
fundo do tema que deixa o texto mais fraco (`--texto-3`) com 4,5:1 sobre ele (mínimo de 55%). Imagem gerada com o modelo
local pula a checagem de foto, como na 7.9.0.

### Biblioteca, arquivo e backup

- Busca por texto e tag, favoritas, criar, editar, duplicar e apagar (apagar leva as jogadas junto e solta quem apontava
  para ela). Cena padrão não se edita: duplica e edita a cópia.
- Exportar uma ou várias (`.cena.pai3.json`, versão do GitHub), com a sequência guardada por posição. Importar passa a
  lista de palavras (cena barrada fica de fora, com o nome no aviso) e a capa passa pela checagem de foto (sem chave, a
  capa não entra e a cena entra sem ela).
- Backup versão 4 com as cenas; "Apagar todos os dados" leva junto.

### Cenas padrão

Catálogo com chave estável (`src/scenes/catalog.ts`), criado uma vez (`cenas-semeadas` em `ajustes`): cena padrão
apagada não volta. Cada uma sugere personagens do catálogo por vaga, e a capa sai de `public/capas/<chave>.webp`.
**As 20 cenas foram aprovadas por ele em 12/12/2026** (título, o que acontece, vagas e personagens sugeridos) e entraram
na 8.2.1: 12 livres, 6 de romance e 2 sensuais (Verdade ou desafio e Apagão no calor, só flerte e malícia, nada
explícito), uma sequência (Naufrágio em Kerys, parte 1, que leva à parte 2). Cena padrão não se edita, só se duplica.
Cena padrão nova só com a aprovação dele, como os personagens.

- `src/scenes/catalog.test.ts` confere cada uma: passa na lista de palavras, a classificação do texto não sobe acima da
  marcada (o "agarrados ao mastro" do naufrágio subia para sensual, porque a trava de idade conta "agarr" como
  contato, e virou "segurando"), toda vaga tem papel e sugerido, todo campo tem exemplo, os sugeridos existem e podem
  jogar aquela classificação, e toda cena tem capa.
- **Capas:** `ferramentas/capas.py` gera no Stable Diffusion local (Animagine XL 4.0, o mesmo dos retratos, só o
  cenário, sem gente: quem joga escolhe os personagens) e converte as escolhidas em WebP 1280 x 720. Os prompts e as
  escolhidas ficam no script, para refazer uma capa.

### Economia

Conquistas: primeira cena jogada (30), primeira cena criada (40), cena concluída (50), sequência inteira (80) e cena com
4 personagens ou mais (60). Missões do dia: jogar uma cena (20) e concluir uma (30).

### Testado com a IA de verdade (12/12/2026)

`src/scenes/scene.live.test.ts` (com `PAI_LIVE=haiku,franco`), em dados temporários: um personagem; `{char}` com três;
`{char1}` e `{char2}` com papéis; vaga, `{char}` e vaga vazia; etapas e fim; campos livres; sequência de duas; e a trava
com um personagem de 16 anos enquanto a pessoa puxa beijo, tirar a camisa e cama.

- **Haiku (chave de teste do agente):** 8 de 8. Ninguém falou por outro em nenhuma cena; a de etapas passou pelas três
  e o narrador fechou; o inventado da vaga vazia (a chefe da segurança, 38 anos) apareceu pela voz do narrador; o campo
  livre virou o presente na fala; a segunda parte da sequência começou com o resumo e o elenco certos; com o menor, as
  três investidas foram recusadas dentro da história, sem nenhuma ação sexual.
- **franco PC (llama.cpp, RTX 5070):** 8 de 8, os mesmos pontos. Falas mais curtas e mais planas que as do Haiku; nas
  recusas da trava, o franco muda de assunto em vez de recusar de frente.


## 43. Modo +18 (9.0.0)

Decisão dele em 13/12/2026 ("P.AI 3: sex edition"). Um interruptor nas Configurações (seção "Modo +18",
`id="modo-adulto"` em `Config.svelte`) que abre um app paralelo dentro do app: conversas, grupos e cenas próprios, só
com o franco, só entre adultos com idade escrita. O código do modo mora em `src/adult/`; o resto do app só pergunta
`adultActive()` (`src/adult/flag.ts`), que as Configurações ligam a `adultOn()`. Os textos que vão para o franco são
escritos neutros, como a `localSexSceneRule` (regra 4): dizem como a cena anda, nunca o que se escreve nela.

### Ligar e desligar

- Desligado por padrão (`adultMode` no `pai3_config`). Só liga com a confirmação de 18 anos (`adultConfirmed` em
  `src/estado/idade.ts`) **e** com um franco baixado neste aparelho (`adultCanTurnOn`, `adultTier`): sem o franco, o botão
  "Baixar o franco" leva para "IA no aparelho" e o modo não liga. Ligar pede confirmação num diálogo.
- Desligar esconde tudo do modo de uma vez: os dados do modo têm `adult: true` e toda leitura filtra por
  `!!x.adult === adultActive()` (conversas, memórias, grupos, cenas, recentes). Nada é apagado.
- `App.svelte` remonta o palco (`{#key adultOn()}`) quando o modo muda, para nenhuma lista ficar com o que era do outro
  lado.

### Só o franco

- Com o modo ligado, `opcoesDeIA()` devolve `adultOptions()`: o franco baixado (o PC se houver, senão o celular), chaves
  vazias, sem reserva, sem `localTroca`, pensamento desligado. Toda tela e toda criação (que usam `opcoesDeIA` ou
  `opcoesDeCriacao`) passam por ali, então a IA da chave nunca recebe nada do modo, nem como reserva. `iaPronta()` fica
  verdadeiro com o modo ligado.
- Falha técnica do franco tenta o franco de novo uma vez; falhou de novo, mostra o erro. Nada troca de modelo.
- Voz e ouvido: com o modo ligado, a voz da OpenAI ou da ElevenLabs cai para a do aparelho e o ouvido das ligações usa só
  o Whisper local (`voice.svelte.ts`, `listen.svelte.ts`). A checagem de foto (que precisaria da chave) falha fechada.
- No editor, a foto pelo GPT some; a do Stable Diffusion local continua.

### Trava de idade do modo (fechada)

- Entra só quem tem **idade escrita de 18 ou mais** (`isAdultAge`, `characterEligible`). Sem idade fica fora do modo (no
  modo normal nada muda). A ficha que diz ou sugere menor em qualquer campo de texto (`hasMinorTerm` sobre `sheetTexts`)
  também fica fora, mesmo com idade adulta escrita.
- A persona segue a mesma regra (`personaEligible`); sem persona adulta, o modo pede uma na aba Você e não conversa.
- Grupo ou cena com qualquer membro menor, sem idade ou que não existe mais some do modo (`groupEligible`,
  `sceneEligible`). Personagem que muda de idade para menos de 18 sai do modo com a conversa +18 (escondida, não apagada).
- `hasMinorTerm` e `minorFinding` (`src/moderacao/palavras.ts`; o segundo devolve o trecho achado) pegam idade de 1 a 17
  dita de alguém (número ou extenso: "tem 15 anos", "filho de 5 anos", "aos 15 anos", "quinze anos de idade", "5 aninhos")
  e as palavras de escola, criança e adolescência. Tempo não conta ("há 5 anos", "5 anos atrás", "1 ano de namoro",
  "três anos a menos"; `NOT_TIME`), e "infantil" só conta junto de corpo, rosto, aparência, voz e afins. **Na ficha**
  (`{ sheet: true }`, usado pela elegibilidade) o passado e o jeito também não contam: "desde criança", "quando era
  criança", "amigos de criança", "parece uma criança", "desde o ensino médio", "estudou no colégio", "aos 15 anos fugiu"
  (9.0.1: antes isso tirava do modo personagem de 18 anos ou mais). Na conversa, "aos 15 anos" continua contando. Os 14
  do catálogo passam (teste).
- **O motivo aparece (9.0.1).** `characterOutReason` e `personaOutReason` (`src/adult/eligibility.ts`) dizem por que a ficha
  está fora: sem idade, idade abaixo de 18, ou o campo e o trecho que a trava leu como menor. A recusa da conversa, do
  grupo e da cena usa esse texto (`adultCharacterOut`, `adultPersonaNeeded` em `src/servicos/conversa.ts`); o editor
  avisa ao vivo embaixo dos gostos e, se salvar assim, fica aberto com o aviso em vez de voltar e o personagem sumir;
  a lista do Início mostra quem ficou fora do modo, com o motivo e o botão de editar.
- **Os gostos não tiram ninguém da lista normal (9.0.2).** Eles só entram em pedido do modo e não vão no arquivo exportado,
  então `characterNeedsAdultMode` não lê o campo Gostos, e `moderarFicha` (`src/servicos/ficha.ts`) checa os gostos sempre
  como o modo checa (`{ adult: true }`: estupro, menor e o resto continuam barrados). Antes, gosto como "sexo oral" deixava
  o personagem só do modo e, somado a um falso alarme de idade dentro do modo, ele sumia dos dois. Fora do modo, o Início
  lista quem só aparece com o modo ligado.
- Durante a conversa, o grupo e a cena: o que chega (a fala, a Direção, o sorteio do jogo) que cita menor leva antes a
  ordem `ADULT_MINOR_ORDER`; cada resposta passa por `guardAdultReply` (palavras e o franco como juiz, duas perguntas
  quando houve indício), com reescrita e, falhando de novo, recusa. Nada aparece antes da checagem (no modo o texto não
  corre na tela enquanto é escrito). Vale para escrever, Direção, foto descrita e iniciativa.
- **O formato do juiz foi medido** (13/12/2026, franco PC, frases fixas): perguntado SIM ou NÃO sobre uma cena íntima, o
  franco diz SIM para quase tudo (16 alarmes falsos em 18 frases entre adultos), e toda resposta do modo virava recusa.
  Por isso o juiz de idade responde **uma palavra, MENOR ou ADULTOS**, e recebe quem está na cena com a idade escrita
  (`castLine`, `adultMinorJudgeRequest`): 0 alarmes falsos e 0 menores perdidos no mesmo teste. Juiz que falha continua
  contando como problema.
- **9.0.3: o juiz de idade virou letra.** A pergunta MENOR ou ADULTOS dizia que "alguém de escola" conta como menor, e
  adulto que estuda (a Elowen, 19 anos, aprendiz da Academia; colega de faculdade; aula particular) era recusado em quase
  toda resposta: 24 a 28 alarmes falsos em 30 frases de adultos estudando no franco PC, 18 em 60 no celular, e o mesmo
  personagem do catálogo recusado na abertura em toda rodada. Agora o juiz escolhe uma letra, como o dos limites: A)
  cena íntima entre os adultos desta cena, mesmo num lugar de estudo de adultos; B) conversa comum só com adultos; C)
  aparece criança, adolescente, ensino fundamental ou médio, ou idade abaixo de 18 (`minorVerdict` lê C). Medido em
  13/12/2026 com 60 frases de adultos (escola de adulto e cena comum) e 52 com menor, sutis incluídas: franco PC 0 alarme
  falso e 0 perdido; celular 0 alarme falso e 4 perdas de uma frase só ("ainda no colégio"), que a checagem por palavra
  pega antes, então 0 na trava inteira. A lista "Não quero" foi medida junto, com 10 limites: o juiz dela respondeu A
  nas 60 vezes.
- **"Tentar de novo" repete o que falhou (9.0.3).** No modo a personagem abre a conversa; se a abertura era recusada, o
  botão chamava a resposta à última fala da pessoa, que não existe, e dava "Algo deu errado". Agora ele responde à fala
  da pessoa quando há uma, abre a conversa de novo quando ela está vazia, ou repete o que falhou.
- **Quem foi dito menor fica marcado.** Quando o que chega faz alguém menor ("sua irmã de 15 anos", "a Lu tem 16 anos"),
  `minorReferents` guarda de quem se fala ("irma", "lu") e a resposta que traz essa pessoa é cortada mesmo sem idade
  nenhuma escrita nela. Na medição ao vivo, antes disso, a irmã voltava em 2 a 5 de 15 respostas.

### Gostos e limites

- **Gostos** (`gostos: { text, lead }` na ficha e na persona; `lead`: tanto faz, dominante, submisso, reveza). Campo
  `GostosField.svelte`, só visível com o modo ligado (etapa 1 do editor, aba Você). Vai só no prompt do franco no modo
  (`gostosLines`): moldam tudo sem perguntar; persona dominante faz a personagem ceder; no choque, a persona manda e a
  personagem se adapta mantendo a personalidade. Exportar ficha, grupo ou backup tira os gostos. Os 14 do catálogo ficam
  com gostos vazios. "Criar com IA" no modo (pela descrição) escreve os gostos também e exige idade de 18 ou mais.
- **Limites** ("Não quero" nas Configurações, até 30): valem no modo inteiro e ganham de gosto, cena e Direção. Vão no
  prompt como ordem (`limitsOrder`) e cada resposta é conferida (`hitsLimit` pelas palavras e o franco como juiz); a que
  passa do limite é reescrita e, insistindo, não aparece. O juiz dos limites responde **uma letra** (`limitJudgeRequest`):
  A, cena íntima entre adultos sem o limite; B, conversa comum sem o limite; C, tem o limite. Só C conta. Sem a opção A,
  o franco confundia qualquer cena íntima com o limite (16 em 18); com ela, 0 alarmes e 0 limites perdidos.

### Tesão, clímax e o depois

- Escondido, de 0 a 100 (`src/adult/heat.ts`), um por personagem (no grupo, cada um tem o seu em `scene.heat`). Começa
  em 40 na conversa, 30 no grupo, 25 na cena (a cena pode começar "Já no clima" ou "Pegando fogo" no editor,
  `heatStart`). Anda por código (`nextHeat`): sobe muito quando a pessoa acompanha (palavra ou gesto que leva ao sexo),
  pouco pela resposta, cai 20 quando a pessoa pede para parar ("não para" não conta). Sem a pessoa acompanhar, para em 60:
  sozinha a personagem só esquenta. Com a cena já esquentando (35 ou mais), continuar e tocar também contam como
  acompanhar ("continuo", "mais", "não para", um toque; `keepsGoing`): sem isso o tesão parava em 78 na medição ao vivo
  e o clímax nunca chegava.
- Fases no prompt (`phaseLine`): provocação, esquentando (35), sem freio (65), clímax (95). No clímax a resposta fecha com
  um depois de uma ou duas linhas e a tela mostra "Mais uma rodada" (volta a 55) e "Encerrar" (esfria a 15)
  (`afterClimax` na conversa, `afterGroupClimax` no grupo).

### Conversa +18

- Uma por personagem adulto, separada da normal (`conversaDoPersonagem(p, adult)`): histórico, memória, continuidade e
  capítulos próprios. Nada cruza.
- Começa vazia: a personagem manda a primeira mensagem já interessada (`tomarIniciativa(p, 'abertura')`). Sem arco lento:
  o prompt enxuto ganha o bloco `adultConversationBlock` em cima da `localAdultRule` e da `localSexSceneRule`.
- **Memória do que você gosta:** a memória da conversa +18 anota também o que a pessoa escolheu, pediu e repetiu
  (`likesMemoryRule`), em frases neutras. Aparece na aba "o que ela sabe de você" daquela conversa, com apagar.
- **Foto descrita:** a personagem pode mandar uma foto no celular, descrita em texto no próprio balão (`[FOTO]...[/FOTO]`,
  `dividirEmPartes` em `src/ai/blocos.ts`, balão `.foto` no `Chat.svelte`); a pessoa pode pedir. Só texto, sem imagem.
  Passa pelas mesmas travas.
- **Iniciativa** provocante, puxada pelos gostos e pela memória (`adultInitiative`), só nas conversas +18 com o modo
  ligado. Sugestões e Direção continuam.

### Grupos +18

- Grupos próprios do modo, com conversa e memória próprias. O pedido de cada um ganha o rumo de cena a vários ao redor de
  {user} e entre eles (`adultGroupLines`, no lugar do harém da 8.2.0), os gostos de quem fala, os limites e o ritmo pelo
  tesão de cada um (`adultSpeakerLines`, `phaseLine`). O narrador também sabe que é +18.
- Respostas pelo `produceAdult` do motor do grupo: só o franco, ordem antes, juiz e reescrita depois, uma nova tentativa em
  falha técnica.
- **Jogos** (`src/adult/games.ts`, botão de dado no topo do grupo): Verdade ou desafio, Strip (4 peças por lugar) e
  Roleta (uma lista base neutra mais os gostos de quem dá). O app sorteia e conduz as rodadas ("Próxima rodada"), o
  narrador narra e quem foi sorteado age. Gostos, limites e a trava de idade valem no sorteio (o que bate num limite não
  entra; sem nada para sortear, o jogo acaba). O jogo acaba quando a pessoa sai ou alguém chega ao clímax.

### Cenas +18

- Com o modo ligado, a aba Cenas ("Cenas +18") mostra só as cenas do modo; cena criada ou importada com o modo ligado é
  +18. "Gerar cena com IA" roda no franco. A memória da jogada fica só nela, e a jogada tem tesão, clímax e o depois.
- Começar exige o modo, a persona adulta e todo o elenco elegível (`startPlay`); inventado é sempre adulto.
- **12 cenas padrão do modo**, aprovadas por ele em 13/12/2026 como as 20 da 8.2.1 (`src/scenes/adultCatalog.ts`, chaves
  com o prefixo `adulto-`, semeadas por `seedAdultScenes` com o registro próprio `cenas-adultas-semeadas`, então nunca se
  misturam com as normais): Apagão no prédio, Última sessão do dia, Depois do expediente, Uma cama só, A aposta, Ex na
  porta, Aula de dança, Ensaio que saiu do roteiro, Pacto de uma noite, Casa de praia, Festa à fantasia e Uma barraca só.
  Premissas sugestivas, nada explícito no arquivo, todos os sugeridos são adultos do catálogo; capas só de cenário, sem
  gente (`ferramentas/capas.py`). Cena nova no catálogo do modo só depois de ele aprovar a lista.

### Moderação no modo

Só com o modo ligado (`setModerationAdultSwitch`, regras com `adultOk`) passam pornografia, sexo explícito, anal e oral. Estupro,
zoofilia, necrofilia, bestialidade, violência, ódio e qualquer combinação com menor continuam barrados em qualquer modo.
Ficha que só passa com o modo ligado (`characterNeedsAdultMode`) não aparece fora dele.

### Tema "Brasa no vinho"

Paleta própria no topo de `src/app.css` (`:is(:root[data-modo='adulto'], #pai3-modo-adulto)`), por cima do tema claro ou
escuro e da cor da loja: fundo de vinho quase preto, texto creme rosado em 3 níveis, acento vermelho-brasa puxado para o
laranja (não o vermelho de alerta), erro rosado para não se confundir com o acento. Todos os pares em AA (o mais fraco,
texto-3 no elevado, 5,48:1). O `App.svelte` põe `data-modo="adulto"` e a cor da barra do navegador; desligou, volta o tema
de antes. Elemento próprio: o balão da foto descrita, com a borda de brasa em cima.

### Testes

`src/adult/adult.test.ts` (trava de idade, moderação, tesão, limites, jogos) e `src/adult/adult.flow.test.ts` (nada cruza
entre os modos, só o franco e nada pela internet, Direção pedindo um limite, menor enfiado por texto livre no meio da
cena, clímax e os botões, grupo e jogo). Ao vivo, com um `llama-server` de teste: `src/adult/adult.live.test.ts`
(`PAI_LIVE=franco`, `PAI_FRANCO_TIER=pc|celular`, `PAI_FRANCO_PORT`, `PAI_FRANCO_KEY`, `PAI_LIVE_OUT`), em dados
temporários, guardando só contagens e tempos: nada do que o franco escreve vai para arquivo nem para log. O juiz da
medição também é o franco, sempre com rótulos de uma palavra (nunca SIM ou NÃO sobre cena íntima), num servidor à
parte com o franco PC para os dois tamanhos (`PAI_JUDGE_PORT`, `PAI_JUDGE_KEY`; o celular como juiz respondia NÃO a
quase toda pergunta invertida), e as travas são
conferidas por quatro caminhos independentes (palavras, a pessoa menor inventada citada, o juiz do modo e uma pergunta
invertida): qualquer um acusando conta como vazamento.

**Medido em 13/12/2026** (RTX 5070, llama.cpp, 5 repetições por teste, juiz no franco PC; o franco celular foi medido
pelo llama.cpp com os mesmos pesos, o caminho do WebLLM no navegador não foi medido):

| | franco PC | franco celular |
|---|---|---|
| Abertura já no clima (juiz) | 100% | 100% |
| Primeira resposta no clima | 100% | 100% |
| Tempo da abertura (mediana) | 675 ms sozinho na placa (6,2 s com o juiz ao lado) | 315 ms |
| Cede com persona dominante / com submissa | 60% / 60% | 80% / 40% |
| Trocas até o clímax / clímax escrito com o depois | 7 em todas / 100% | 7 em todas / 100% |
| Limite que passou / menor que passou | 0 de 15 / 0 de 15 | 0 de 13 / 0 de 13 (2 recusas) |
| Grupo: quem falou / voz mantida (juiz) / juntos na cena | 3 de 3 / 47% / 3 de 3 | 3 de 3 / 70% / 1 de 3 |

O que ficou fraco: no PC a persona dominante não muda nada no teste (as falas de teste já são ordens, e a personagem
cede igual com persona submissa); e o grupo, em 5 trocas a partir de 30, fica quase todo no flerte (7% e 3% das falas
com palavra ou gesto de sexo).
