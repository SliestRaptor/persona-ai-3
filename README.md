# P.AI 3

App de chat com personagens de ficção e romance, feito para o celular.
**Sem repositório no GitHub por enquanto** (apagado em 04/11/2026; só local até
segunda ordem). A IA
puxa assunto e conduz a conversa, então serve também para quem não sabe por
onde começar.

**Estado:** versão 1.2.0. Dá para criar, editar, importar e exportar
personagens (com filtros de conteúdo), conversar com a IA (com sugestões de
resposta, mensagens de celular, memória, relacionamento que evolui e
personagem que puxa assunto), ter vários perfis seus e instalar o app no
celular. A história tem mundo próprio: lore, fases de personalidade, arco,
pessoas ao redor, clima que atrapalha e o botão "Direção" para empurrar a cena.
Vem com 8 personagens prontos (romance e ficção, de fantasia ao dia a dia).
Como a conversa funciona por dentro: [`docs/como-funciona.md`](docs/como-funciona.md).

## Como funciona

- É grátis, sem conta e sem anúncio. A IA vem de dois jeitos: a **sua própria chave de
  API** (Anthropic, e opcionalmente OpenAI) ou uma **IA grátis que roda no aparelho**,
  baixada nas Configurações (precisa de um navegador com WebGPU, como o Chrome ou o Edge).
- Tudo fica só no seu aparelho: conversas, personagens, diamantes. Dá para apagar tudo
  nas Configurações.
- O modelo padrão é o Claude Haiku 5.5.
- Não tem conteúdo explícito.

## Rodar

Precisa do Node 20 ou mais novo.

```
npm install
npm run dev
```

Abre em `http://127.0.0.1:5181`. Para abrir no celular pela rede de casa:
`npm run dev:rede`.

Outros comandos: `npm run build`, `npm run check` e `npm test`.

### App de janela no PC (6.2.0)

O mesmo app também abre como programa próprio no Windows (Electron), sem navegador:

- `instalar.bat` monta o app com o código da pasta, instala em `%LOCALAPPDATA%\P.AI 3` e cria o
  atalho **P.AI 3** no menu Iniciar. Rodar de novo atualiza a instalação; os dados ficam.
- `npm run app` abre direto da pasta do projeto (monta o build antes).
- Os dados do app de janela (conversas, personagens, IAs baixadas) ficam em `%APPDATA%\P.AI 3`,
  separados dos do navegador. Para levar o que está no navegador: baixar o backup lá e restaurar no app.
- Nas Configurações do app aparece **Atualização do app**: procura a versão nova nas releases do
  GitHub, baixa, confere o SHA-256 e reabre já atualizado; se a versão nova não abrir, a anterior
  volta sozinha. O repositório é privado, então o botão pede uma vez um token de leitura do GitHub
  (fine-grained, só este repositório, "Contents: Read"), que fica cifrado pelo Windows.
- Publicar uma versão para o botão enxergar: `ferramentas\publicar-versao.ps1` (depois do commit e
  do push).

## Licença

MIT. Veja [`LICENSE`](LICENSE).

## Publicar

A pasta `dist/` do `npm run build` é um site estático que qualquer hospedagem serve. Para
instalar no celular, e para a IA no aparelho funcionar, a hospedagem precisa ser **https**.
