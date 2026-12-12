# Âmbar Café — V3 “Galeria Sensorial” · design system

Versão: 12/12/2026. Guia vivo (só no build de revisão): `/design-system/v3/`.
Fonte única dos valores: [`src/styles/v3/tokens.css`](../../../src/styles/v3/tokens.css).

## O que é

A V3 troca a **camada de apresentação** das páginas públicas (`/`, `/delivery/`, `/reservar/`, `/eventos/`, `/bio/`,
`/cardapio/`, `/privacidade/`, `/reserva-confirmada/`). A arquitetura funcional é a de antes: reserva pela ilha
`ReservaFlow`, cardápio pelo catálogo da API, medição com consentimento, links de pedido para o Rapidex.

Princípio: **a mídia real do Âmbar é a protagonista**. Uma capa forte, um título curto, uma ação clara por bloco.
Sem carimbo, papel picotado, grão, faísca ou tipografia condensada — isso ficou no sistema anterior.

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| Layout das páginas V3 (head, fontes, cabeçalho com a ação da página, menu, rodapé) | `src/layouts/BaseV3.astro` |
| Estilos (um arquivo por componente, em camadas) | `src/styles/v3/` — entrada `index.css` |
| Componentes | `src/components/v3/` (`Cabecalho`, `MenuFolha`, `Capa`, `Midia`, `Icone`) |
| Seções compartilhadas | `src/sections/v3/` (`Rodape`, `Reserva`, `Vitrine`) |
| Scripts | `src/scripts/v3/` (`site.js`, `acao.js`, `video.js`, `vitrine.js`) |
| Vagas de mídia (vídeo + capa + foto de reserva) | `src/data/galeria.ts` |
| Fontes locais | `src/assets/fontes/v3/` (geradas por `scripts/fontes-v3.mjs`) |
| Fotos e capas | `src/assets/media/v3/` (importadas por `scripts/midia-v3.mjs`) |

O sistema anterior (`layouts/Base.astro`, `styles/index.css`, `styles/tokens/`) continua servindo o Clube, o ponto e
o `/design-system/` antigo. **Os dois não se misturam**: os tokens da V3 têm nomes em português (`--creme`, `--vinho`,
`--e-16`, `--raio-img`) justamente para nunca se confundirem com os antigos (`--wine`, `--s-12`, `--radius-m`).

## Decisões e por quê

### Tipografia — Newsreader 500 + DM Sans

Quatro candidatas foram montadas na mesma capa, com a logo e a mídia reais, e comparadas em 390 px e no desktop
(seção “Comparativo tipográfico” do guia vivo; capturas em `Desktop/AMBAR_V3_12-12/capturas/prototipo/`):

| Candidata | Resultado |
|---|---|
| **B · Newsreader 500 + DM Sans** | **Escolhida.** Contraste moderado, larguras generosas, lê bem em 360 px e conversa com o pincel da logo sem competir. |
| A · DM Sans 600 em tudo | Genérica; nos títulos grandes as palavras quase se tocam. |
| Playfair Display 500 + DM Sans | Contraste alto, mais perto da didone que o projeto deixou para trás. |
| Source Serif 4 600 + DM Sans | Correta, sem personalidade no tamanho de capa. |

- Títulos: Newsreader 500 (instância estática, eixo óptico 72). Texto e interface: DM Sans 400, 500 e 600.
- Licença OFL-1.1. Arquivos locais, recortados para o português (12–23 KB cada). Nenhuma fonte externa.
- Instâncias **estáticas** (um peso por arquivo): a fonte variável desenhava diferente no WebKit do Windows.
- Fontes de reserva (Georgia e Arial) com métricas ajustadas e medidas no navegador (`BaseV3.astro`): a troca de fonte
  não empurra o layout.

### Capa (hero)

- Celular: mídia de borda a borda (~58% da altura), título sobre um degradê **só na base** da mídia, ações logo
  abaixo, no creme. Marca, contexto e ação principal aparecem sem rolar em 360×800.
- O degradê é preso ao **bloco de texto**, não a uma fração da foto (`--veu-capa`, `--veu-capa-fuga`): cobre o rótulo
  e o título, tenham duas ou três linhas, e some 112 px acima deles. Rótulo com 4,5:1 mesmo sobre parede branca.
- Entrelinha do título de capa: 1,15 (`--lh-capa`). Par de ações secundárias sempre numa linha, também em 320 px.
- Ordem do HTML: texto, ações e, por último, a mídia com o controle do vídeo — é a ordem de leitura e de Tab; o lugar
  de cada peça na tela vem da grade.
- Tablet (720–959 px): a capa fica quase quadrada (altura limitada à largura da tela). A mídia é vertical, de 720 px
  de largura: num quadro mais alto que isso ela seria ampliada e cortada até virar só textura.
- Desktop: duas colunas — texto à esquerda, mídia vertical à direita. Mídia vertical nunca é esticada.
- A variação com as ações **sobre** a mídia (referência 02) foi descartada: os botões cobrem a comida e o contraste
  passa a depender de cada foto.

### Cor

| Token | Valor | Uso |
|---|---|---|
| `--creme` | `#F6EDE1` | fundo das páginas |
| `--superficie` | `#FFFBF5` | cartões, campos, menu |
| `--areia-clara` | `#EDE0CE` | faixas de apoio, rodapé |
| `--areia` | `#DCC7AD` | bordas, mídia antes de carregar |
| `--vinho` | `#6F0D23` | ação principal |
| `--vinho-fundo` | `#590A1C` | ação sob o cursor |
| `--espresso` | `#3A2317` | blocos escuros |
| `--tinta` | `#231916` | texto |
| `--tinta-2` | `#66534B` | texto de apoio |
| `--ambar` | `#C6863E` | acento decorativo — nunca texto sobre creme (2,6:1) |
| `--sobre-vinho` | `#FFF9F0` | texto sobre vinho, espresso e foto |
| `--erro` / `--ok` | `#A3162E` / `#2F5D3A` | erro (sempre com texto) / passo concluído |

Contrastes (WCAG 2.2): tinta/creme 14,6:1 · tinta-2/creme 6,2:1 · vinho/creme 10,3:1 · sobre-vinho/vinho 11,5:1 ·
sobre-vinho/espresso 13,6:1.

### Forma, espaço e movimento

- Espaço: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 (`--e-*`). Margem lateral 20 / 32 / 48 px. Conteúdo até 1200 px.
- Raio: 14 px na mídia, 12 px em botões e campos, 8 px em miniaturas. Pílula só em controles redondos.
- Botão: 52 px de altura (48 no compacto), DM Sans 600 16 px. Alvo de toque mínimo de 48 px.
- Movimento: 120 / 180 / 240 ms, uma curva, baixa amplitude. Com “reduzir movimento”, transições e autoplay desligam.

## Componentes

| Componente | Classe / arquivo | Notas |
|---|---|---|
| Cabeçalho | `.cab` · `Cabecalho.astro` | Fixo, opaco, 64/72 px. Logo, navegação em linha ≥ 960 px, menu no celular e a ação da página (abaixo). |
| Ação da página | `.cab__acao` · `[data-acao-pagina]` · `acao.js` | Uma por página (`data/canais.ts → ctaFixo`), **sempre no cabeçalho** — não existe botão flutuante na base da tela. Desktop: sempre à vista. Celular e tablet: só aparece quando não há na tela outro botão com o mesmo destino, nem o formulário de reserva, nem um campo em foco. Rótulo curto abaixo de 480 px (`curto`). |
| Menu | `dialog.sheet` · `MenuFolha.astro` | Folha com as rotas, Reservar mesa e Pedir delivery, endereço e horário. O Tab dá a volta dentro da folha (`scripts/nav-sheet.js`); Esc fecha e devolve o foco ao botão. |
| Capa | `.capa` · `Capa.astro` | `curta` para páginas em que o conteúdo vem logo depois (reservas). |
| Mídia | `.midia` · `Midia.astro` | Proporção reservada; vídeo opcional com capa (ver abaixo). |
| Etiqueta “Só na prévia” | `.etq-previa` · `Midia.astro` (prop `previa`) e `Vitrine.astro` | Só no build de revisão: marca, no canto da própria mídia, o que aguarda autorização e não vai a público como está. Tracejada, não clicável; nunca aparece em produção (a lista está em `MIDIA.md`, “Prévia × produção”). |
| Botões | `.bt`, `--contorno`, `--claro`, `--contorno-claro`, `--bloco`, `--compacto` | Estados: cursor, foco, pressionado, desabilitado, `aria-busy`. |
| Link | `.lk` | Sublinhado discreto, alvo de 48 px. |
| Cartões | `.atalho`, `.ambiente`, `.ficha`, `.mosaico` | Atalho (bio), ambiente (reservas/eventos), ficha (categorias do delivery), mosaico (home). |
| Vitrine de vídeos | `.vitrine` · `Vitrine.astro` + `vitrine.js` | Um vídeo por vez, central em destaque, setas + teclado + arraste, som em um toque. Só o card central é parada de Tab (foco nunca troca de vídeo); legenda da fala no próprio card quando há `.vtt`. |
| Formulário | `.ticket`, `.chips`, `.stepper`, `.cal`, `.field`, `.check` | Classes da ilha de reserva (inalteradas); aparência em `reserva.css`. |
| Aviso de cookies | `.consent` | Marcação e lógica de `Consentimento.astro` inalteradas. |
| Rodapé | `.rodape#contato` · `Rodape.astro` | Endereço, horário do salão, faixa legal. |

### Vídeo com capa (`Midia` + `scripts/v3/video.js`)

1. A **capa** (imagem) é o que se vê e o que conta como maior elemento da 1ª tela.
2. O vídeo só começa a baixar perto da tela, depois do carregamento da página e com o navegador ocioso.
3. Só aparece por cima da capa quando já consegue tocar até o fim sem parar; a URL nunca é trocada.
4. Toca com pelo menos metade do bloco à vista (uma tira no pé da tela não toca junto com a capa). Pausa fora da tela
   e com a aba oculta; retoma sozinho, a não ser que a pessoa tenha pausado.
5. Autoplay recusado, “reduzir movimento”, economia de dados ou rede lenta: fica a capa, com o botão “Reproduzir vídeo”.
6. Três esperas por dados em 12 s: volta para a capa em modo manual. Só conta a espera que dura (≥ 250 ms); a emenda
   do loop (~30 ms) não é espera. Erro: só a capa.

Causa dos “travamentos” dos vídeos antigos e o que mudou na edição: ver [`MIDIA.md`](MIDIA.md).

## Medição: o que não pode mudar

`components/Medicao.astro` lê seletores e atributos do HTML. A V3 mantém todos:
`.cab`, `.sheet`, `footer#contato`, `main section[id]`, `body[data-pagina]`, `data-origem`, `data-posicao`, `data-wa`,
`data-marca`, `data-ambiente`, `data-cta-trigger`, `data-reserva`,
`data-abrir-consentimento`, `data-menu-open` / `data-menu-close`, `data-cabecalho`.
A ação da página é um link dentro de `.cab`: o clique chega como seção `cabecalho` (a origem `botao_fixo` do sistema
anterior não existe na V3).
Ids de seção medidos: `gastronomia`, `experiencia`, `ambientes`, `reservar`, `provas`, `ocasioes`, `menus`, `espacos`, `orcamento`.

## Regras do contrato (tests/tokens.spec.ts)

Valem para `src/styles/v3/` como valiam para o sistema anterior: nenhuma cor HEX/`rgb()`, nenhum `font-size` em px/rem
e nenhuma duração literal fora de `v3/tokens.css`; todo token declarado precisa ser usado.
