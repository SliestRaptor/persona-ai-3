# Pesquisa: o franco como IA do aparelho do P.AI 3
Data: 2026-12-09 · Projeto: persona-ai-3

## Pergunta
Como rodar o franco (Gemma 4 E4B e E2B sem trava, do llmfan46) no lugar das quatro faixas do WebLLM, no navegador,
no celular e no app de janela, e o que falta para publicar os pesos.

## Recomendação
Dois motores. No **app de janela** (Electron), o **llama.cpp** (build Vulkan oficial, b13083) roda os dois GGUF
Q5_K_M que já existem em `franco/modelos`: é 4,6 vezes mais rápido que o WebLLM no franco celular e é o único jeito
de rodar o franco PC. No **navegador e no celular**, o **WebLLM 0.2.89** roda só o franco celular, convertido para o
formato MLC (q4f16_1) com a biblioteca de GPU oficial do Gemma 4 E2B, que o WebLLM já traz. O franco PC (E4B) não
existe no navegador: o WebLLM não tem a biblioteca do E4B e compilar uma no Windows não é viável.

## Candidatos avaliados

**WebLLM 0.2.89 (o que o app já usa).** A lista pronta tem só o Gemma 4 E2B (`gemma-4-E2B-it-q4f16_1-MLC` e
`q4f32_1`), com a biblioteca `gemma-4-E2B-it-q4f16_1_cs512-webgpu.wasm` (pasta `v0_2_87` do `binary-mlc-llm-libs`).
Não lê GGUF. Aceita um modelo próprio com um `appConfig` que aponta os pesos para outro endereço e reaproveita a
biblioteca oficial, desde que a arquitetura seja a mesma: é o caso do franco celular (o Heretic só mexe nos pesos).
Para o E4B faltaria compilar a biblioteca WebGPU com o emscripten e o fork do TVM que o WebLLM usa; as rodas do
mlc-llm para Windows estão paradas numa versão antiga. Escolhido para o navegador e o celular, só com o E2B.

**llama.cpp (llama-server).** Lê os GGUF direto, roda os dois tamanhos, tem API no formato da OpenAI e é o que o
app do franco usa. Só existe fora do navegador. O build Vulkan oficial tem uns 37 MB zipado e 106 MB aberto e roda
em NVIDIA, AMD e Intel; o build CUDA tem 809 MB e mediu quase igual. Escolhido para o app de janela, Vulkan.

**Converter com o `mlc_llm convert_weight`.** O pedido original. A roda do mlc-llm para Windows não tem o Gemma 4
(o código novo está no repositório, mas não nas rodas). Em vez disso escrevi a conversão em Python seguindo o
carregador do mlc-llm (`gemma4_loader.py`) e a quantização dele (`group_quantization.py`), e conferi bit a bit
contra o pacote oficial: ver "O que eu testei".

## O que eu testei

- **Conversão do franco celular para MLC** (`C:\franco-trabalho\mlc\converter_franco_celular.py`, a partir dos
  safetensors do Heretic): 84 partes, 2,6 GB. Comparado com o pacote oficial `gemma-4-E2B-it-q4f16_1-MLC`
  convertido do Gemma original: 767 tensores de texto idênticos, 14 diferentes (o `o_proj` das camadas 17 a 23,
  exatamente onde o Heretic mexeu), 901 tensores de áudio copiados do oficial. O tokenizador só difere no campo
  de preenchimento, que não muda nada.
- **WebLLM no navegador** (painel do Claude, Chromium, RTX 5070, pesos servidos do PC por
  `ferramentas/servir-pesos.py`): carregou em 13,8 s do cache; escrita de **37 a 39 tokens/s**, leitura do
  prompt de 660 a 754 tokens/s; a primeira resposta depois de abrir leva uns 20 s a mais (o navegador compila os
  shaders). No app, com o prompt enxuto: primeira palavra em 4,1 s e resposta inteira em 6,7 s.
- **llama.cpp, `llama-bench`** (`-ngl 99 -fa 1`, prompt de 512 e 128 tokens escritos):

  | Build | franco celular, escrita | franco celular, leitura | franco PC, escrita | franco PC, leitura |
  |---|---|---|---|---|
  | Vulkan b13083 | 177,96 tok/s | 23.265 tok/s | 101,30 tok/s | 9.050 tok/s |
  | CUDA (do franco) | 186,89 tok/s | 19.110 tok/s | 102,61 tok/s | 8.740 tok/s |

- **App de janela, caminho inteiro** (baixar do endereço servido pelo PC, conferir o SHA-256, subir o `llama-server`
  com chave, pedir de dentro da janela; 400 tokens escritos, três rodadas): franco celular **147, 157 e 162 tokens/s**;
  franco PC **97 e 89** (uma terceira rodada deu 30, já com o CS2 aberto). WebLLM dentro do Electron, franco celular:
  17 a 21, medido com o franco PC ainda na placa, então não vale como número limpo. Numa conversa de verdade no app
  com o CS2 aberto (placa a 97%), o franco PC escreveu a 2,8 tokens/s.
- **Trava de idade com o franco**: ver `docs/como-funciona.md`, seção 37.

## Celular e iPhone (estimativa, não testado)

Não tenho iPhone para medir. O que dá para dizer: o franco celular no WebLLM pede uns 3,4 GB de memória de vídeo
(o mesmo do Gemma 4 E2B oficial) e o recurso `shader-f16` no WebGPU do Safari (não conferi num iPhone se ele
oferece; sem ele o app avisa que não dá). No iPhone a memória é
dividida com o sistema: com 8 GB (iPhone 15 Pro, 16 e 17) deve caber; com 6 GB é provável que o Safari derrube a
aba; com 4 GB não cabe. O relatório do franco mediu o GGUF no PocketPal com resultado parecido (8 GB confortável,
6 GB com contexto de 4k). Velocidade: um chip A17 Pro ou A18 tem de um quinto a um décimo da força de uma RTX 5070
no WebGPU, então o palpite é **de 5 a 10 tokens/s** no Safari. É palpite, não medida.

## Riscos e o que pode dar errado

- **Biblioteca oficial trocada:** se o WebLLM mudar a biblioteca do Gemma 4 E2B, o franco celular para de carregar
  no navegador. O WebLLM está fixado na 0.2.89 por isso; atualizar pede converter de novo e conferir.
- **llama.cpp baixado do GitHub:** o app baixa o zip da release b13083 e confere o SHA-256. Se a release sumir, o
  franco do app de janela não instala até trocar a versão no código (`electron/franco.mjs`).
- **Pesos no GitHub (desde a 7.9.1):** o app de janela baixa os GGUF das releases (franco PC na `v1.1.0` desde a 7.9.3, franco celular na `v1.0.0`) de
  `SliestRaptor/franco-modelos`. Se a release sumir, ele volta a precisar de endereço. O navegador continua sem
  endereço padrão (ver a seção seguinte).
- **O franco erra número:** o relatório dele mostra erro de dose e de conta. O app não vende o franco para isso e
  diz na tela que ele é só para ficção.
- **Trocar depois:** o motor fica atrás de `engine.ts`; voltar para modelos prontos do WebLLM é trocar o catálogo.

## Publicação dos pesos

**Feito em 10/12/2026 (7.9.1, decisão dele; o franco PC novo na `v1.1.0` em 11/12/2026):** os dois GGUF estão nas releases do repositório público
`SliestRaptor/franco-modelos` (README, `LICENSE` Apache 2.0, `NOTICE` e `SHA256SUMS.txt`). Como a release aceita
no máximo 2 GiB por arquivo, cada GGUF foi cortado em partes de 1900 MiB (`.part1`, `.part2`...), que juntas dão o
arquivo original byte a byte; o app de janela baixa as partes em sequência num arquivo só e confere o tamanho e o
SHA-256 do todo. Conferido baixando o franco celular da release com o próprio `electron/franco.mjs`.

O que continua de fora: o GitHub manda o download por um redirecionamento sem cabeçalho de CORS, então o
navegador (WebLLM) não consegue baixar de lá. A pasta MLC do franco celular não foi publicada. Para o navegador e o
celular terem o franco sem endereço, o caminho ainda é o Hugging Face, descrito abaixo.

### Hugging Face (ainda não feito, decisão dele)

**Onde:** um repositório de modelo no Hugging Face (público, porque o app baixa sem login), por exemplo
`<conta>/franco`, com:

- a pasta `franco-celular-q4f16_1-MLC/` (de `C:\franco-trabalho\mlc\`), com o `README.md`, o `LICENSE` e o
  `mlc-build-info.json` que já estão nela;
- `franco-pc-Q5_K_M.gguf` e `franco-celular-Q5_K_M.gguf` (de `franco/modelos`);
- na raiz, o `LICENSE` (Apache 2.0) e um `NOTICE` dizendo que é uma modificação do Gemma 4 do Google feita a partir
  do Heretic do llmfan46, convertida e quantizada, sem garantia.

Depois, o endereço base é `https://huggingface.co/<conta>/franco/resolve/main` (com o `/resolve/main` no fim): vai no
`VITE_FRANCO_URL` do build (arquivo `.env` na pasta, uma linha) ou cada pessoa cola nas Configurações. O Hugging Face
manda os arquivos com CORS aberto, que é o que o navegador precisa. O GitHub serve o app de janela (em partes, ver
acima), mas não o navegador.

**Licenças (conferidas em 09/12/2026):**

- **Gemma 4:** a página de licença do Gemma 4 (ai.google.dev/gemma/docs/gemma_4_license) é a **Apache 2.0**. Não
  é mais a "Gemma Terms of Use" com a lista de usos proibidos das versões antigas.
- **Heretic do llmfan46 (E2B e E4B):** o cartão dos dois modelos diz `license: apache-2.0`, com o link para a
  licença do Gemma 4 e o `base_model` no Gemma 4 E2B-it e E4B-it do Google.
- A Apache 2.0 deixa redistribuir e modificar, inclusive em uso comercial, desde que vá junto a cópia da licença,
  um aviso de que os arquivos foram modificados e os avisos de autoria que já existiam (o `NOTICE`, se houver).
- O que a licença não resolve: o Hugging Face tem política de conteúdo própria, e modelo sem trava costuma sair
  marcado como "Not-For-All-Audiences" e às vezes com acesso por confirmação. Se o repositório ganhar o portão de
  aceite ("gated"), o download sem login para de funcionar e o app teria de pedir um token.

## Confirmado / inferência / incerto

Confirmado: a lista do WebLLM 0.2.89 (lida no pacote instalado), a conversão bit a bit, as medidas de velocidade
acima, as licenças nas páginas citadas, o tamanho dos builds do llama.cpp.
Inferência: o franco celular roda no Safari do iPhone de 8 GB (mesmos requisitos do Gemma 4 E2B oficial).
Incerto: a velocidade no iPhone (palpite de 5 a 10 tokens/s) e como o Hugging Face vai tratar um modelo sem trava.

## Fontes

- Pacote `@mlc-ai/web-llm` 0.2.89 instalado (`prebuiltAppConfig`): a lista de modelos e a biblioteca do E2B.
- github.com/mlc-ai/mlc-llm, `python/mlc_llm/model/gemma4/`: o carregador e o formato dos pesos.
- github.com/ggml-org/llama.cpp, release b13083: o build Vulkan e o SHA-256 do zip.
- ai.google.dev/gemma/docs/gemma_4_license: a licença do Gemma 4.
- huggingface.co/llmfan46 (cartões do Gemma 4 E2B e E4B Heretic): licença e modelo base.
- `franco/RELATORIO.md`: memória, velocidade no PC e no PocketPal, recusa com o pensamento ligado, erro de dose.
