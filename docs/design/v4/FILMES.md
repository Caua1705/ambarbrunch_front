# V4 “A luz da casa” — filmes e fotos

## Aberturas em tela cheia (28/12/2026)
Cinco filmes do Blender (Cycles, 24 q/s, 3,5–4,3 s), cada um em pé (720 × 1280) e deitado (1440 × 810). O filme ocupa a
tela inteira antes da página e **o último quadro dele é o fundo da capa**: nada é trocado, só o conteúdo chega por cima.

| Página | Filme | História |
|---|---|---|
| `/` | `home` | grãos caindo → espresso na xícara → croissant com mel → o fio de mel escreve ÂMBAR |
| `/reservar/` | `reservas` | calçada e letreiro → portão de ripas → estante → jardim → mesa para dois |
| `/delivery/` | `delivery` | sanduíche se monta na caixa → selo → café e tampa → sacola fecha e é lacrada |
| `/eventos/` | `eventos` | rente à mesa, o linho corre e a louça pousa → a câmera sobe até a vista de cima |
| `/cardapio/` | `cardapio` | a cobertura escorre no cinnamon roll → o bowl se monta → a calda cobre o cheesecake → a mesa inteira vista de cima |

- Componente e regras: `components/v4/Abertura.astro` (script em linha, decide antes da 1ª pintura); estilo e transição:
  `styles/v4/abertura.css`; prazos e textos alternativos: `data/v4.ts` (`aberturas`); testes: `tests/e2e/abertura.spec.ts`.
- Uma vez por sessão e por página (`sessionStorage` `ambar:aberturas`, só os nomes das páginas vistas). `?abertura=1`
  mostra de novo. “Pular abertura”, toque, rolagem ou tecla encerram.
- Sem filme (página pronta): âncora na URL, movimento reduzido, economia de dados, 2G, autoplay recusado, erro, filme que
  não começa no prazo ou trava por 0,7 s.
- Arquivos: `public/media/video/abertura-<filme>-<retrato|paisagem>.web.{mp4,webm}` (sem o `.web` o .gitignore
  deixa o vídeo fora do deploy) e
  `src/assets/media/v4/filmes/<filme>-<lado>-fim.webp` (último quadro, renderizado maior). Apple recebe MP4: diz tocar
  WebM, mas não toca.

`/cardapio/` é renderizada no servidor: os vídeos dela não aparecem em nenhum HTML do build, e por isso
`astro.config.mjs` (`VIDEOS_DO_SERVIDOR`) os poupa da limpeza de arquivos não citados. Pelo mesmo motivo, os tamanhos do quadro final ficam prontos
em `src/assets/quadros/`: ao trocar o quadro, rodar `node scripts/media/quadros-prontos.mjs cardapio`.

## Fontes
Cenas, scripts e quadros ficam **fora do repositório**: `AMBAR_V5_28-12/` (aberturas; `blender/README.md`) e
`AMBAR_V4_27-12/` (a primeira versão dos filmes), na Área de Trabalho do responsável.

## Fotos
`src/assets/media/v4/fotos/`: acervo real da casa (Drive “CONTEÚDOS ÂMBAR”), convertidas de HEIC para WebP. Em
`croissant-luz` e `tostado`, a palavra impressa da antiga parceira no papel da bandeja foi coberta com o próprio
papel; a fachada foi enquadrada acima do cavalete da calçada. Nenhuma outra alteração.

## O que continua na V3
`/bio/` (página de links) segue em `layouts/BaseV3.astro` + `styles/v3/index.css`, sem mudança. A V4 parte desse
mesmo CSS funcional (formulário, cardápio, cookies) e redefine o desenho em `styles/v4/`.
