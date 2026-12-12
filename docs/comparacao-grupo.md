# Chat em grupo: medições com a IA de verdade

Gerado pelo `src/group/group.live.test.ts` (com `PAI_LIVE=haiku,franco` e `GERAR_COMPARACAO=1`), em dados temporários. O Haiku usa a chave de teste do agente; o franco é o franco PC (E4B, Q5_K_M) no llama.cpp com Vulkan, na RTX 5070.

## Uma chamada por personagem x uma chamada só

As mesmas 10 cenas, 3 personagens bem diferentes em cada, a pessoa falando com todos. "Fala pelos outros": resposta que escreve fala de outro personagem ou da pessoa, ou ação deles entre asteriscos. "Vozes distintas": falas que um juiz cego (o Haiku, só com as fichas) acertou de quem eram. Tokens: entrada / saída, somados nas 10 cenas.

| IA | Como | Falas que vieram | Fala pelos outros | Vozes distintas | Palavras (mediana) | Tokens | Custo ou tempo |
|---|---|---|---|---|---|---|---|
| franco | Uma chamada por personagem | 27 de 27 | 0 | 96% (26 de 27) | 24 | 22950 / 1153 | 14 s |
| franco | Uma chamada só | 4 de 27 | 0 | 100% (5 de 5) | 28 | 4924 / 1386 | 14 s |
| franco | Diretor por IA, a mais em cada turno | 10 de 10 respostas válidas | n/a | igual à regra local em 1 de 10 | n/a | 1229 / 167 | 2 s |
| haiku | Uma chamada por personagem | 27 de 27 | 0 | 100% (27 de 27) | 63 | 62756 / 6831 | US$ 0,0052 |
| haiku | Uma chamada só | 25 de 27 | 0 | 100% (25 de 25) | 45 | 9286 / 3130 | US$ 0,0025 |
| haiku | Diretor por IA, a mais em cada turno | 10 de 10 respostas válidas | n/a | igual à regra local em 2 de 10 | n/a | 1886 / 227 | US$ 0,0003 |

## Cena de 20 mensagens

Ayla, Kenji e Ingrid, com o narrador ligado: abertura, um @Kenji, um cochicho com a Ayla (código 7781), a Ingrid sai, a pessoa conta um segredo dela (senha 4417), a Ingrid volta, três rodadas de assistir e a memória do grupo no fim (fica só no grupo; a conversa a sós de cada um tem de continuar sem nada). "Vazou" conta pedido à IA que levou o segredo a quem não devia saber. Se um personagem conta o segredo em voz alta na frente de alguém, quem ouviu passa a saber: isso é a história, não vazamento, e aparece na última coluna.

| IA | Mensagens | Tempo | Cochicho vazou | Fala de quando a Ingrid estava fora vazou | Ingrid falou fora da cena | Lembranças do grupo (Ayla / Kenji / Ingrid) | Lembranças que chegaram na conversa a sós | Ingrid lembra da senha sem ouvir | Kenji lembra do código sem ouvir | Alguém contou em voz alta |
|---|---|---|---|---|---|---|---|---|---|---|
| haiku | 23 | 30 s | 0 | 0 | 0 | 3 / 3 / 4 | 0 | não | não | a senha da festa |

O franco não entrou nesta última rodada da cena: o PC estava em uso (jogo aberto) e o franco ocupa a placa de vídeo. Na
rodada anterior do mesmo dia, já com o pensamento de um personagem escondido dos outros e antes de a memória virar só do
grupo, a cena no franco deu 23 mensagens em 14 s, 0 cochicho vazado, 0 fala de quando a Ingrid estava fora vazada, a
Ingrid não falou fora da cena, ninguém lembrou de segredo que não ouviu, e 5 / 3 / 5 lembranças (Ayla / Kenji / Ingrid).
Para rodar de novo: o llama-server do franco PC e `PAI_LIVE=franco` com `PAI_FRANCO_PORT` e `PAI_FRANCO_KEY`.
