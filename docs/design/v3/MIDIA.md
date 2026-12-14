# Âmbar Café — V3 “Galeria Sensorial” · mídia

Versão: 12/12/2026 (capas da home, de reservas e de eventos refeitas em 14/12/2026 — rodada R3). Manifesto do que cada página mostra, de onde veio, quem autorizou e como foi editado.
Design system: [`DESIGN-SYSTEM.md`](DESIGN-SYSTEM.md). Onde a página escolhe a mídia: [`src/data/galeria.ts`](../../../src/data/galeria.ts).

## Regras

- **Só mídia real do Âmbar**: fotos e vídeos do acervo da casa (Instagram @ambarbrunch e da antiga Roll, fotos de celular
  dos ambientes, fotos profissionais do jardim e do salão, material bruto de reels). Nada gerado por IA, nada retocado
  além de recorte, redimensionamento e — onde dito — um ajuste global de gama.
- **Autorização manda**: tudo que mostra uma pessoa reconhecível, ou vem de material de terceiros, só entra no **build de
  revisão** até a autorização ser registrada. O build de produção nunca referencia esses arquivos.
- **Produção × revisão**: cada vaga tem uma versão liberada (produção) e, quando existe, uma versão de revisão com
  material pendente. `peca(id)` em `data/galeria.ts` decide: revisão → produção → foto de reserva.
- **Fora do Git**: o acervo, os mestres e os derivados de revisão (`public/media/revisao/`, `src/assets/media/revisao/`).
  No repositório entram só os derivados liberados que alguma página usa.
- A página `/design-system/v3/` (só no build de revisão) lista, a cada build, o que está em revisão.

## De onde vem até a página

| Etapa | Onde | O que faz |
|---|---|---|
| Curadoria | `Desktop/AMBAR_V3_12-12/midia/` (fora do repositório) | escolhe, recorta e documenta: `fotos/selecionadas/`, `video/producao/`, `video/revisao/`, manifestos `.csv` |
| Edição de vídeo | `midia/video/gerar-video-v3.mjs` (fora do repositório) | monta cada composição a partir dos originais, com ffmpeg |
| Importar vídeos | `node scripts/video-v3.mjs --limpar 1` | copia os `.web.mp4` como estão e converte a capa (1º quadro) em WebP |
| Importar fotos | `node scripts/midia-v3.mjs` | WebP de até 1600 px, sem ampliar; a lista do script é exatamente o que as páginas usam |
| Página | `src/data/galeria.ts`, `data/criadores.ts`, `data/bio.ts`, `data/ambientes.ts`, `data/delivery.ts` | vaga → arquivo, texto alternativo e ponto focal |

| Destino | Produção | Revisão |
|---|---|---|
| vídeo de página | `public/media/video/v3-<nome>.web.mp4` | `public/media/revisao/v3/<nome>.web.mp4` |
| capa do vídeo | `src/assets/media/v3/video/<nome>.webp` | `src/assets/media/revisao/v3/<nome>.webp` |
| vídeo do carrossel | `public/media/video/<nome>.web.mp4` + `.vtt` | `public/media/revisao/v3/provas/<nome>.web.mp4` |
| foto | `src/assets/media/v3/<pasta>/<nome>.webp` | — (nenhuma foto de revisão nesta versão) |

## Por que os vídeos antigos “travavam”

Medido nos arquivos (ffprobe, decodificação completa, diferença quadro a quadro, SSIM entre quadros). O travado tinha
três causas no **arquivo**, nesta ordem, e uma quarta nas fotos animadas:

1. **Cadência.** Os reels gravados a 24 fps chegam do Instagram em contêineres de 25–30 fps com quadros repetidos; o
   pipeline antigo ainda forçava 30 fps por cima. Resultado: 7–19 % de quadros repetidos nos trechos com movimento.
2. **Emenda do loop.** O arquivo era 0,35 s mais longo que o ciclo: a cada volta o vídeo recuava ~0,33 s e repetia 10
   quadros.
3. **Planos curtos sob fusões longas.** Planos de 1,2–2,5 s com fusões de 0,35 s: boa parte do loop era imagem dupla.
4. **Foto animada com `zoompan`.** Zoom de 7 % em 2 s, arredondado para pixel inteiro a cada quadro: parecia foto parada
   e andava em passos desiguais (variação de 12,6 % de um quadro para o seguinte).

GOP, bitrate e faststart estavam corretos — não eram a causa.

### Como os novos são feitos

- Saída a **24 fps constantes** (a cadência predominante das fontes). Cada plano é normalizado antes de entrar: quadros
  repetidos removidos por análise e replantados a 24 fps; fontes limpas de 30 fps conformadas quadro a quadro (0,8×, sem
  interpolação); o plano de 60 fps reduzido à metade.
- **Corte seco** entre planos de 1,5 s ou mais (um plano tem 1,25 s: é tudo o que a tomada oferece). Sem fusão.
- **Ciclo fechado**: o arquivo tem exatamente a duração do ciclo e a emenda é um corte seco.
- **Foto em movimento** só com deslocamento subpixel (janela em frações de 1/512 px sobre tela 2×, redução lanczos): 1,1 a
  1,5 px por quadro, variação de 0,1 % entre quadros. No máximo uma foto por composição de comida.
- H.264 High, `yuv420p`, bt709, sem áudio, `moov` antes do `mdat`, GOP de até 2 s. Capas (9:16, 720×1280) até 1,5 MB;
  loops de bloco (4:5, 720×900) até 0,9 MB. Decodificação sem erro e 0 quadro repetido em todas as peças.
- A capa de cada vídeo é o **primeiro quadro** dele: a troca da imagem pelo vídeo não “pula”.

### Como a página toca (resumo; detalhe no design system)

Capa visível na hora; o vídeo só baixa perto da tela e só aparece quando já consegue tocar até o fim; pausa fora da tela e
com a aba oculta; com “reduzir movimento”, economia de dados, rede lenta ou autoplay recusado fica a capa com o botão
“Reproduzir vídeo”. Conferido por tempo real com `node scripts/reproducao-v3.mjs` (ciclos, emenda, pausa, rolagem, aba
oculta, movimento reduzido, autoplay recusado, economia de dados, rede lenta e o carrossel).

## Vídeos de página — plano a plano

Origem: nome do arquivo no acervo (`Desktop/AMBAR_ACERVO_COMPLETO`). Reels `AAAA-MM-DD_<id>.mp4` são do Instagram da casa;
`IMG_9393.MOV` é o material bruto do reel de 30/11/2026 (com uma cliente — **pendente de autorização**); `IMG_76xx.jpg`
são as fotos de celular dos ambientes de 27/11/2026; `_MG_2083.jpg` é da pasta de fotos profissionais do jardim e do salão.

**`producao/home-capa.web.mp4`** — / · capa · 720×1280, 24 fps, 8,75 s, 1292 KB (antes 1342 KB) · refeita em 14/12 (R3)

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/5 bandeja de cinnamon rolls red velvet com cobertura, de cima — **1º quadro e pôster** | `2026-12-10_DgxeriRxKuN.mp4` | 2.64–5.43 (2,08 s) | liberado |
| 2/5 espresso caindo na leiteira de inox, sob a máquina (preparo; sem o copo de marca, que só entra depois de 8,42 s) | `2026-12-11_Dgz_vsLRAyJ.mp4` | 6.96–8.42 | liberado |
| 3/5 steak & herbs: metades empilhadas, a luva ergue a de cima (recheio à vista) | `2026-12-05_DgktlWWxh6d.mp4` | 17.31–18.84 | liberado |
| 4/5 croissant caprese inteiro no prato, à mesa (reenquadre 1,12×, ancorado na base) | `2026-11-24_DgIRisPRmLj.mp4` | 8.33–11.20 (1,83 s) | liberado |
| 5/5 salão vermelho com luminárias, uma cliente ao fundo com o notebook (de longe, sem rosto legível) | `2026-11-28_DgSROPcxVUD.mp4` | 3.96–5.97 (1,83 s) | liberado |

Por que abre nos rolls: é o produto-assinatura, tem cor e fartura e lê de longe no celular; a imagem é nítida, clara e
estável (fonte vertical nativa, sem ampliação). O croissant ao sol, que abria antes, saiu da abertura a pedido do dono.
Ritmo: produto → preparo do café → sanduíche → croissant → gente no salão, e volta à bandeja. Sem versão de revisão.
Limite: "pessoas vivendo a experiência" em produção é só a cliente ao fundo do salão — o acervo liberado não tem outra
cena com gente (ver Pendências).

**`producao/home-gastronomia.web.mp4`** — / · gastronomia (azulejo “Sanduíches”) · 720×900, 24 fps, 5,00 s, 878 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/3 steak & herbs: a faca corta o sanduíche ao meio na tábua, recheio à vista | `2026-12-05_DgktlWWxh6d.mp4` | 14.30–15.80 | liberado |
| 2/3 brie & blueberry: metades com mel, de cima | `2026-11-26_DgNYKBExkr_.mp4` | 8.07–9.60 | liberado |
| 3/3 mãos mostram o ragù do sanduíche mordido (sem rosto) | `2026-11-22_DgDh66QiYVZ.mp4` | 8.50–10.47 | liberado |

Refeito na 2ª rodada: abria no gratinado em close, que sozinho não lia como sanduíche. Agora o primeiro quadro (e a foto
de reserva) é o sanduíche inteiro sendo cortado.

**`producao/home-experiencia.web.mp4`** — / · "Um lugar para ficar." · 720×900, 24 fps, 7,96 s, 945 KB (antes 807 KB) · refeita em 14/12 (R3)

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/4 jardim de dia: mesa de madeira posta entre bananeiras e trepadeiras (foto profissional, movimento subpixel) — **1º quadro e pôster** | `fotos_profissionais_jardim_e_salao_2026-08/_MG_2083.jpg` | foto, 2,42 s | liberado |
| 2/4 lounge: sofá verde, mesa redonda e janelas (gama 1,3) | `2026-11-28_DgSROPcxVUD.mp4` | 1.98–3.96 (1,67 s) | liberado |
| 3/4 sala privativa: sofá, quadros e o piano, de dia (foto 27/11, movimento subpixel) | `fotos_celular_interiores/IMG_7619.jpg` | foto, 2,21 s | liberado |
| 4/4 salão vermelho: luminárias, poltronas e janelas para o jardim (lado esquerdo do plano, sem ninguém) | `2026-11-28_DgSROPcxVUD.mp4` | 3.96–5.97 (1,67 s) | liberado |

**`revisao/home-experiencia.web.mp4`** — / · "Um lugar para ficar." · 720×900, 24 fps, 8,58 s, 987 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/4 jardim sob o pergolado, sol filtrado | `IMG_9393.MOV` | 29.43–31.40 | pendente |
| 2/4 lounge de dia, plano aberto | `IMG_9393.MOV` | 11.51–13.52 | pendente |
| 3/4 sala privativa: sofá e piano (foto 27/11, movimento subpixel) | `IMG_7619.jpg` | foto | liberado |
| 4/4 salão vermelho, luminárias e janela para o jardim (sem ninguém) | `IMG_9393.MOV` | 19.51–21.52 | pendente |

O 1º plano é sempre o jardim (pedido do dono). As miniaturas ao lado da seção não devem repetir estes quadros: o jardim
do vídeo é a mesma foto de `ambientes/jardim-mesas.webp` (`_MG_2083`) e a sala privativa é a de `v3/ambientes/privativa.webp`
(`IMG_7619`).

**`producao/delivery-capa.web.mp4`** — /delivery/ · capa · 720×1280, 24 fps, 6,21 s, 908 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/3 mãos abrindo um roll (massa e recheio), reenquadrado 1,15× | `2026-12-10_DgxeriRxKuN.mp4` | 8.15–10.68 | liberado |
| 2/3 croissant caprese inteiro no prato: muçarela, pesto e tomate à vista (recheio claro) | `2026-11-24_DgIRisPRmLj.mp4` | 8.33–11.20 | liberado |
| 3/3 brie & blueberry: recheio em macro | `2026-11-26_DgNYKBExkr_.mp4` | 5.47–6.80 | liberado |

Refeito na 2ª rodada: abria no roll red velvet de muito perto (plano fraco, sem leitura). Agora abre no gesto — as mãos
abrindo o roll — e o red velvet de perto saiu.

**`producao/dlv-sanduiches.web.mp4`** — /delivery/ · sanduíches · 720×900, 24 fps, 763 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/3 steak & herbs: metades empilhadas, luva ergue a de cima | `2026-12-05_DgktlWWxh6d.mp4` | 17.31–18.84 | liberado |
| 2/3 provolone derretido em close | `2026-12-05_DgktlWWxh6d.mp4` | 6.71–8.24 | liberado |
| 3/3 molho de ervas na colher | `2026-12-05_DgktlWWxh6d.mp4` | 8.24–9.74 | liberado |

**`producao/dlv-rolls.web.mp4`** — /delivery/ · cinnamon rolls · 720×900, 24 fps, 801 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/2 bandeja de rolls red velvet | `2026-12-10_DgxeriRxKuN.mp4` | 2.64–5.43 | liberado |
| 2/2 bandejas de rolls, mais perto | `2026-12-10_DgxeriRxKuN.mp4` | 5.43–8.15 | liberado |

**`revisao/dlv-rolls.web.mp4`** — /delivery/ · cinnamon rolls · 720×900, 24 fps, 824 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/3 cobertura em close, de cima | `2026-08-25_Dcew--3gAyo_video.mp4` | 9.57–11.50 | pendente |
| 2/3 cobertura espalhada com espátula (rolls clássicos) | `2026-08-25_Dcew--3gAyo_video.mp4` | 5.83–7.50 | pendente |
| 3/3 luvas abrindo um roll clássico | `2026-08-25_Dcew--3gAyo_video.mp4` | 17.33–18.97 | pendente |

**`producao/reservar-capa.web.mp4`** — /reservar/ · capa · 720×1280, 24 fps, 9,00 s, 1441 KB (antes 1418 KB) · refeita em 14/12 (R3)

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/4 jardim de dia: mesa de madeira posta entre bananeiras e trepadeiras (foto profissional, movimento subpixel) — **1º quadro e pôster** | `_MG_2083.jpg` | foto, 2,58 s | liberado |
| 2/4 salão vermelho: janelas abertas para o jardim e poltronas (sem ninguém; gama 1,38) | `2026-11-28_DgSROPcxVUD.mp4` | 3.96–5.97 | liberado |
| 3/4 sala privativa: sofá, quadros e o piano, de dia (foto 27/11, janela mais aberta, movimento subpixel) | `IMG_7619.jpg` | foto, 2,50 s | liberado |
| 4/4 lounge: janelas, sofá verde e mesa redonda (gama 1,36) | `2026-11-28_DgSROPcxVUD.mp4` | 1.98–3.96 | liberado |

Mais luz e mais espaço: a foto profissional do jardim no lugar da de celular, a sala privativa em plano aberto (antes, o
piano de perto) e os dois planos de sala do reel clareados. Limite: os dois planos de vídeo vêm de um reel em paisagem
de 718 p — em 9:16 são uma faixa de 404 px ampliada 1,78×, mais macia que as fotos. É todo o vídeo de sala liberado; o
tour de celular de 17/11 (`03_VIDEOS_DOS_AMBIENTES/tour_celular_2026-11-17`) foi visto quadro a quadro e ficou de fora
(tremido, borrado e com o tampo "Âmbar × Roll" em quadro). A versão `reservar-capa-retrato` não existe na V3: a página usa
só esta.

**`producao/eventos-capa.web.mp4`** — /eventos/ · capa · 720×1280, 24 fps, 8,33 s, 1416 KB (antes 1329 KB) · refeita em 14/12 (R3)

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/4 mesa longa de madeira com luminária de latão, à espera do grupo (foto profissional, movimento subpixel) — **1º quadro e pôster** | `fotos_profissionais_jardim_e_salao_2026-08/_MG_2088.jpg` | foto, 2,50 s | liberado |
| 2/4 salão vermelho com luminárias, uma cliente ao fundo (de longe) | `2026-11-28_DgSROPcxVUD.mp4` | 3.96–5.97 (1,83 s) | liberado |
| 3/4 salão principal: a mesa longa com o banco e a janela aberta para o jardim (foto 27/11, movimento subpixel) | `IMG_7617.jpg` | foto, 2,42 s | liberado |
| 4/4 mesa servida: a mão pousa o prato do steak & herbs na mesa, visto de cima (sem rosto) | `2026-12-05_DgktlWWxh6d.mp4` | 19.42–20.87 | liberado |

Abre na mesa (não mais num sanduíche). O conceito "Cocktail Bar"/noturno de ago/2026 (`noite_conceito_cocktail_bar`,
`conceito_cocktail_bar_2026-08`) e as artes dos carrosséis "espaços para celebrar" (IA) ficaram de fora. **Em produção
não há grupo reunido**: a única confraternização real do acervo (casa cheia de 30/11) tem pessoas identificáveis sem
autorização — está só na revisão.

**`revisao/reservar-capa.web.mp4`** — /reservar/ · capa · 720×1280, 24 fps, 10,54 s, 1421 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/5 jardim sob o pergolado, sol filtrado | `IMG_9393.MOV` | 29.43–31.40 | pendente |
| 2/5 salão vermelho, luminárias e janela para o jardim | `IMG_9393.MOV` | 19.51–21.52 | pendente |
| 3/5 sala clara com mesa redonda | `IMG_9393.MOV` | 5.52–7.45 | pendente |
| 4/5 lounge de dia, plano aberto | `IMG_9393.MOV` | 11.51–13.52 | pendente |
| 5/5 sala privativa: sofá, quadros e o piano (foto 27/11, movimento subpixel) | `IMG_7619.jpg` | foto | liberado |

**`revisao/eventos-capa.web.mp4`** — /eventos/ · capa · 720×1280, 24 fps, 9,92 s, 1308 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/5 casa cheia: grupo reunido à mesa longa do salão vermelho (celular) | `casa_cheia_2026-11-30/WhatsApp Video 2026-11-30 at 21.43.21.mp4` | 3.00–4.43 | pendente (pessoas identificáveis) |
| 2/5 mesa posta: rolls e xícara | `IMG_9393.MOV` | 25.46–27.44 | pendente |
| 3/5 mesa longa de madeira com luminária de latão (foto profissional, movimento subpixel) | `_MG_2088.jpg` | foto | liberado |
| 4/5 salão vermelho, luminárias e janela para o jardim | `IMG_9393.MOV` | 19.51–21.52 | pendente |
| 5/5 mesa servida: a mão pousa o prato do steak & herbs, visto de cima | `2026-12-05_DgktlWWxh6d.mp4` | 19.42–20.87 | liberado |

**`revisao/provas/prova-magall-0312.web.mp4`** — /delivery/ · Quem prova, entende. · 720×1280, 30 fps, 3000 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/1 @_magall prova o ragù e o brie & blueberry | `2026-12-03_DggP2Duu-S0.mp4` | 24.53–37.90 | pendente |

**`revisao/provas/prova-ragu.web.mp4`** — /delivery/ · Quem prova, entende. · 720×1280, 24 fps, 1322 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/1 ragù: close, cliente morde, mãos mostram o recheio | `2026-11-22_DgDh66QiYVZ.mp4` | 2.97–10.47 | pendente |

**`revisao/provas/prova-steak.web.mp4`** — /delivery/ · Quem prova, entende. · 720×1280, 24 fps, 1732 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/1 steak & herbs: prato pronto e cliente mordendo | `2026-12-05_DgktlWWxh6d.mp4` | 17.31–25.40 | pendente |

**`revisao/provas/prova-croissant.web.mp4`** — /delivery/ · Quem prova, entende. · 720×1280, 24 fps, 1419 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/1 fim de tarde: café gelado e mordida no croissant | `2026-12-08_DgsYvA0iGv7.mp4` | 4.04–12.25 | pendente |

**`revisao/provas/prova-mirtilo.web.mp4`** — /delivery/ · Quem prova, entende. · 720×1280, 30 fps, 3172 KB

| plano | origem no acervo | trecho (s) | autorização |
|---|---|---|---|
| 1/1 @larizgomes prova o roll de mirtilo (trecho novo do reel de 04/09) | `2026-09-04_Dc4TZTRtHO9_video.mp4` | 76.99–94.00 | pendente |

Tomadas que se repetem **entre páginas** (nunca na mesma página): a foto do jardim `_MG_2083` (experiência da home e
capa de reservas), `IMG_7619` (experiência da home e capa de reservas), o plano do salão de `DgSROPcxVUD` 3,96–5,97 s
(em recortes diferentes: capa e experiência da home, reservas, eventos), o prato do steak visto de cima (eventos), a
bandeja de rolls (capa da home e `dlv-rolls`), as metades do steak (capa da home e `dlv-sanduiches`). Na mesma página, a
home usa o salão de `DgSROPcxVUD` duas vezes: na capa (lado da cliente) e na experiência (lado das janelas, sem ninguém).

## Carrossel “Quem prova, entende.” (/delivery/)

Vídeos de criadores e clientes provando. O card não mostra @, nome nem avaliação: o vídeo fala. Os cinco de produção são
os autorizados em 17/10/2026, mantidos como estão (sem recodificar). Configuração em `src/data/criadores.ts`.

| ordem de produção | vídeo | o que é | voz | legenda (.vtt) |
|---|---|---|---|---|
| 1 | `criador-elevador-abrindo` | criadora abrindo a caixa no elevador (story gravado da tela, 510×782) | sim | sim |
| 2 — abre no celular | `criador-magall-viciado` | @_magall falando para a câmera ao lado da caixa (540×960) | sim | sim |
| 3 — abre em tela larga | `roll-criadora-larizgomes` | @larizgomes provando o roll de pistache (540×960) | sim | sim |
| 4 | `criadora-dailysocass-pistache` | @dailysocass em casa (story gravado da tela, 398×654) | sim | sim |
| 5 | `criadores-grupo-expectativa` | quatro amigos abrindo a caixa (horizontal, 478×266) | sim | sim |

Regras da ordem: quem abre tem fala e legenda nas duas larguras (2º card no celular, 3º em tela larga); o do elevador e
o do pistache (mesmas criadoras) nunca ficam lado a lado, nem na volta do laço — `tests/e2e/provas.spec.ts` confere.

**Só na prévia** (cinco cortes novos, aguardam autorização de cada pessoa): `prova-ragu`, `prova-steak`, `prova-croissant`
e `prova-magall-0312` vieram **sem faixa de voz** (o Instagram entrega o reel mudo quando a música é de catálogo) — ficam
mudos, sem botão de som e sem fala inventada; `prova-mirtilo` (@larizgomes, trecho novo do reel de 04/09) tem a voz dela,
mas a criadora autorizou outro trecho e a fala ainda não foi transcrita: **sem legenda**, não pode ir a público assim.
Ordem da prévia (10): ragù · magall · larizgomes · steak · pistache · magall 03/12 · mirtilo · croissant · elevador · grupo
— nenhum mudo abre nem encosta em outro mudo; dois cortes do mesmo criador ficam afastados.

Legendas: `.vtt` ao lado do vídeo, revisadas a partir de três transcrições automáticas. A faixa carrega escondida e o texto
da fala aparece no próprio card, com e sem som (cada navegador desenha legenda de um jeito e por cima dos botões).
Os vídeos são da época da Roll: a marca antiga aparece nas caixas e nos textos que os próprios criadores gravaram.

## Fotos

| arquivo em `src/assets/media/` | onde aparece | origem no acervo | data | autorização |
|---|---|---|---|---|
| `v3/ambientes/salao.webp` (4:5) · `salao-3x2.webp` | cartão “Salão principal” (reservas, eventos, tira da home); reserva da capa de eventos; guia | `fotos_celular_interiores/IMG_7617.jpg` | 27/11/2026 | liberado, sem pessoa |
| `v3/ambientes/privativa.webp` | cartão “Sala privativa” | `fotos_celular_interiores/IMG_7619.jpg` | 27/11/2026 | liberado |
| `v3/ambientes/piano.webp` | tira “Um lugar para ficar” da home | `fotos_celular_interiores/IMG_7621.jpg` | 27/11/2026 | liberado |
| `v3/gastronomia/croissant.webp` | reserva da capa da home | capa do reel `2026-11-24_DgIRisPRmLj` | 24/11/2026 | liberado |
| `v3/gastronomia/sanduiche-steak-corte.webp` | reserva do azulejo “Sanduíches” (mesmo quadro que abre o vídeo) e 1º destaque do cardápio | reel `2026-12-05_DgktlWWxh6d`, quadro em 14,30 s; recorte 720×900 a partir de y=304; gama 1,08 | 05/12/2026 | liberado, sem rosto |
| `v3/delivery/rolls-bandeja.webp` | azulejo “Cinnamon rolls” da home | `instagram_roll_fotos/2026-10-02_DeAT31Yg8Un` | 02/10/2026 | liberado |
| `v3/gastronomia/cheesecake.webp` | azulejo “Cheesecakes” da home; guia | `2026-11-23_DgFgpIhESOa_01.jpg` | 23/11/2026 | liberado |
| `v3/gastronomia/rolls-close.webp` | reserva do cartão “Cinnamon rolls” do delivery | `2026-11-26_DgOC-O_kkU3_04.jpg` | 26/11/2026 | liberado |
| `v3/delivery/sanduiches.webp` | cartão “Sanduíches” do delivery (reserva do vídeo) | capa do reel `2026-12-05_DgktlWWxh6d` | 05/12/2026 | liberado |
| `v3/delivery/rolls.webp` | cartão “Cinnamon rolls” do delivery | `2026-11-26_DgOC-O_kkU3_03.jpg` (recorte sem o logotipo da tampa) | 26/11/2026 | liberado |
| `v3/delivery/sanduiche-ragu.webp` | reserva da capa do delivery | `fotos_reais_whatsapp_2026-11-07/…08.20.25` | 07/11/2026 | liberado |
| `v3/eventos/reunir.webp` | /eventos/ “Para reunir quem importa.” (prévia e produção) | a mesma foto de 07/11, recorte 1200×1500 | 07/11/2026 | liberado, sem pessoa |
| `v3/eventos/menus.webp` | /eventos/ “Menus para a ocasião.” | post `2026-12-09_DgvOAZRETJ6_01.jpg` (uma fatia inteira), recorte 1170×1462 a partir de (0, 40) | 09/12/2026 | liberado, sem pessoa |
| `v3/bio/delivery.webp` | /bio/, miniatura de “Pedir delivery” | reel `2026-12-05_DgktlWWxh6d`, quadro em 17,42 s | 05/12/2026 | liberado |
| `v3/bio/eventos.webp` | /bio/, miniatura de “Eventos” | `fotos_celular_interiores/IMG_7627.jpg` | 27/11/2026 | liberado |
| `ambientes/jardim-mesas.webp`, `ambientes/sala-01-lounge.webp` | cartões “Jardim” e “Lounge”, miniatura “Reservar mesa” da bio, reserva das capas de reservas e da experiência | fotos do sistema anterior, ainda atuais | — | liberado |

As duas fotos de seção de /eventos/ são 4:5 no arquivo. “Para reunir” aparece em paisagem (3:2) no celular e 4:5 em tela
larga; “Menus” é quadrada (1:1) em todas as larguras, para a fatia caber inteira. O ponto focal de `data/galeria.ts`
escolhe a faixa que aparece. Não há foto de revisão nesta versão: a que existia (mesa com rolls, do material de 30/11)
saiu na 2ª rodada, porque repetia a mesa da capa logo acima.

## Prévia × produção

Na prévia, toda mídia que **não** vai a público como está leva a etiqueta tracejada **“Só na prévia”** no canto
(`Midia.astro`, prop `previa`; cartões do carrossel em `Vitrine.astro`). O build de produção não tem a etiqueta nem os
arquivos.

| Página | Só na prévia | O que vai a público no lugar |
|---|---|---|
| / | vídeo “Um lugar para ficar” (`revisao/home-experiencia`) | `producao/home-experiencia` (jardim, lounge, sala privativa e salão, sem cliente) |
| /reservar/ | capa (`revisao/reservar-capa`) | `producao/reservar-capa` (jardim, salão, sala privativa e lounge, sem ninguém) |
| /eventos/ | capa (`revisao/eventos-capa`, com a casa cheia de 30/11) | `producao/eventos-capa` (mesa longa, salão, mesa do salão e prato servido) |
| /eventos/ | capacidades dos ambientes e “a partir de R$ 50” (aviso tracejado) | sem números até a confirmação |
| /delivery/ | vídeo do cartão “Cinnamon rolls” (`revisao/dlv-rolls`) | `producao/dlv-rolls` (bandejas de red velvet) |
| /delivery/ | cinco cartões do carrossel (`prova-*`) | carrossel só com os cinco vídeos autorizados em 17/10 |

Bio e cardápio são iguais na prévia e na produção.

## O que ficou de fora, e por quê

- As três fotos do post de 25/11 (`DgKuo_9kRQK`): suspeita de imagem gerada por IA. `Dgc8PH5R7xk`: marca-d’água “Meta AI”.
- A pasta `conceito_cocktail_bar_2026-08` e as artes de menus de eventos: não são retrato da casa.
- O copo “Âmbar Café × Roll”: o impresso cai sempre na zona do título da capa.
- Tomadas com adesivos de texto do reel (“SABOROSO”, “MASSA MACIA”…): cortadas do `dlv-rolls`.
- Reel de @_magall de 03/12 como cena de mesa: legenda queimada, copo de marca e rosto.

## Pendências

1. **Sessão de fotos e vídeo.** O acervo não tem nenhuma cena de encontro: mesa longa posta para grupo de dia, coffee break
   montado, grupo à mesa e brinde (com autorização assinada), mãos servindo, café à mesa em luz natural, salão e jardim com
   clientes. Até lá, a capa de eventos em produção é “mesa + salão + prato servido”, sem grupo em quadro; e a capa da
   home só tem gente na cliente ao fundo do salão. Também falta vídeo vertical, claro e estável de cada ambiente (o que
   existe liberado é um reel em paisagem de 718 p e um tour de celular tremido).
2. **Autorização do material de 30/11** (`IMG_9393.MOV`, uma cliente — os planos usados agora são só de ambiente, sem
   ela) e da **casa cheia de 30/11** (pessoas identificáveis): sustentam três vídeos de revisão (experiência da home, capa
   de reservas e capa de eventos). Sem elas, a produção usa as versões liberadas. Os planos de ambiente do bruto de 30/11
   (jardim sob o pergolado, salão, sala clara, lounge) são o melhor vídeo de sala do acervo: com a autorização de quem
   gravou, as versões de revisão podem ir a público como estão.
3. **Autorização do reel de 25/08** (`Dcew--3gAyo`, cobertura e luvas abrindo o roll): sustenta o vídeo de revisão do
   cartão “Cinnamon rolls” do delivery.
4. **Autorização dos cinco cortes novos do carrossel** e transcrição da fala do `prova-mirtilo`.
5. **“ROLL” miúdo no papel de forrar**: aparece nos planos de sanduíche e croissant (é o papel em que a casa serve).
6. **Fotos de doces e de mesa servida**: a fatia de cheesecake dos menus de eventos é foto de celular com flash. Serve,
   mas vale trocar quando houver foto melhor.

## Refazer

```
# fora do repositório — lista as composições e refaz uma (ffmpeg; uma por vez)
node C:/Users/<usuário>/Desktop/AMBAR_V3_12-12/midia/video/gerar-video-v3.mjs --lista
node C:/Users/<usuário>/Desktop/AMBAR_V3_12-12/midia/video/gerar-video-v3.mjs producao/home-gastronomia
# R3 (14/12): as capas da home, de reservas e de eventos foram geradas por uma cópia desse gerador com os planos novos
# (icedExtracao, rollsAbre, salaoGente, loungeClaro45/V, salaoClaro45/V, fJardimPro45/V, fPrivativa45/V, fMesaProV,
# fMesaLongaV, cc_mesaLonga e as fontes _MG_2088 e casa cheia). Os trechos e janelas estão nas tabelas acima; leve-os
# para o gerador antes de refazer estas peças, senão ele volta à versão R2.

# no repositório — traz os derivados
node scripts/video-v3.mjs --limpar 1
node scripts/midia-v3.mjs

# confere a reprodução por tempo real num build servido localmente
node scripts/reproducao-v3.mjs --base http://127.0.0.1:4420 --browser chromium --viewport 390x844
```
