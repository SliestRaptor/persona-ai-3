# Pesquisa: como o app ouve a pessoa nas ligações (fala para texto)
Data: 2026-11-29 · Projeto: persona-ai-3

## Pergunta
Nas ligações com o personagem (7.3.0), a pessoa pode falar. Como transformar a fala em texto no PC
(Electron) e no celular (PWA), de graça por padrão, em português do Brasil?

## Recomendação
Quatro jeitos, escolhidos em "Voz dos personagens", com o automático escolhendo o melhor que a
pessoa tem:
- **No aparelho (padrão, grátis):** Whisper large-v3-turbo pelo transformers.js 4.3.2, na placa de
  vídeo (WebGPU), num worker. Uns 565 MB baixados uma vez, versão fixada.
- **ElevenLabs Scribe v2** com a chave da ElevenLabs (quem já usa a voz de lá).
- **OpenAI `gpt-transcribe`** com a chave da OpenAI.
- **Do navegador** (Web Speech API): o leve para celular. Não existe no Electron.

## Candidatos avaliados
**Web Speech API (`SpeechRecognition`).** Grátis e leve, mas no Chrome manda o áudio para o Google e
precisa de uma chave do Google que o Electron não traz: no app de janela não funciona. No Chrome do
Android e no Safari do iPhone funciona. Entra como opção "do navegador", só quando existe.

**Whisper no aparelho (transformers.js).** `@huggingface/transformers` 4.3.2 (27/10/2026, a última
estável; a 4.4 está em "next"). Pipeline `automatic-speech-recognition`, recebe `Float32Array` a
16 kHz, `language: 'portuguese'`. Arquivos do `onnx-community/whisper-large-v3-turbo` (revisão
`360ebcde2559d60bb474678be3c1de9ef347d01a`): encoder q4f16 370 MB + decoder q4f16 193 MB. O
whisper-small seria uns 300 MB e erra mais em português; o base, menor ainda e pior. Modelo da OpenAI,
licença MIT. Traz o próprio onnxruntime-web (versão de desenvolvimento 1.31.0-dev), separado do 1.31.1
que a voz do aparelho usa: dois runtimes, cada um carregado só quando é usado.

**ElevenLabs Speech to Text.** `POST /v1/speech-to-text`, multipart com `file` e `model_id`
(`scribe_v2`), cabeçalho `xi-api-key`. A resposta traz `text` (ou `transcripts[].text` em áudio de
vários canais). CORS liberado (conferido na voz, mesmo domínio).

**OpenAI transcrição.** `POST /v1/audio/transcriptions`, multipart com `file` e `model`. O recomendado
hoje é `gpt-transcribe` (US$ 0,0045 por minuto na página de preços; o `gpt-4o-mini-transcribe` sai
US$ 0,003), com `languages[]` no lugar de `language`. Aceita wav, webm, mp3 e outros, até 25 MB.

## O que eu testei
Na hora da pesquisa: os tamanhos dos arquivos no Hugging Face (API de árvore do repositório) e a
versão publicada do transformers.js (`npm view`). O funcionamento de cada caminho está nos testes e na
conferência do app (`docs/como-funciona.md`, seção 31).

## Riscos e o que pode dar errado
- Whisper de 565 MB numa placa sem `shader-f16` (placa antiga ou celular) não roda em meia precisão: aí
  o app cai para o processador, bem mais lento. No PC dele (RTX 5070) roda na placa.
- O áudio do alto-falante pode voltar pelo microfone. Por isso o microfone fica desligado enquanto o
  personagem fala (não dá para interromper falando; tem o botão).
- Custos com chave: os dois serviços cobram por minuto de áudio; a ligação só manda o trecho em que a
  pessoa fala.

## Confirmado / inferência / incerto
Confirmado: endpoints, campos e modelos acima (documentação via Context7), tamanhos dos arquivos,
versão do pacote.
Inferência: a qualidade em português do turbo é melhor que a do small (é o que o modelo maior
costuma dar; não medi aqui).
Incerto: o preço exato do Scribe por minuto no plano dele (não achei na documentação lida).

## Fontes
- elevenlabs.io/docs/api-reference/speech-to-text/convert
- developers.openai.com/api/reference (audio transcriptions) e developers.openai.com/api/docs/pricing
- github.com/huggingface/transformers.js (pipeline de ASR, `WhisperGenerationConfig`)
- huggingface.co/onnx-community/whisper-large-v3-turbo
