# Medição, publicidade e consentimento — GA4, Microsoft Clarity e Meta Pixel

> 2026-12-03. Substitui, em [`SEO-LOCAL-GA4.md`](SEO-LOCAL-GA4.md), as partes “Quando o GA4 liga”, a recusa
> “Não medir minhas visitas” e o passo 6 (base legal decidida: **consentimento**). O resto daquele guia — Search
> Console, criação da propriedade GA4, dimensões, links com UTM, Perfil da Empresa — continua valendo.

## Como liga

Cada ferramenta só entra no HTML com **as duas coisas** (`src/lib/medicao/config.ts`):

1. o ID na Vercel (Production): `PUBLIC_GA4_ID`, `PUBLIC_CLARITY_ID`, `PUBLIC_META_PIXEL_ID` (vazio = desligada;
   ID com formato errado derruba o build, e o site no ar continua o anterior);
2. `medicao.aprovada: true` em `src/data/privacidade.ts` — o responsável aprovou o texto da seção
   “Cookies, medição e publicidade” (versão **2026-12-v2**, aprovada em 07/12/2026).

Sem as duas: nenhum script, nenhum aviso de cookies, nenhum botão de preferências — o site fica exatamente como hoje.
Nunca no `astro dev` nem no build de revisão (lá a política aparece como rascunho, com as três ferramentas).

E mesmo ligada, **nenhuma ferramenta carrega antes do “Aceitar”** da pessoa.

## Estado em produção (07/12/2026) — LIGADO

- Site `8fdce5a` na Vercel com os três IDs: GA4 `G-1WXHVQT08F`, Clarity `zo4e5jmn60`, Meta Pixel
  `1493865532724280`. Política 2026-12-v2 aprovada (site e backend). Voltar: promover o deployment anterior
  `dpl_6fV37n3Jg33dTJ9G37tu8HNPiWBb` ou apagar os três IDs na Vercel e refazer o deploy.
- Ferramentas só em `/`, `/cardapio`, `/eventos`, `/privacidade`, `/reservar` e `/reserva-confirmada`; nada em `/clube`,
  `/ponto` e `/admin`.
- Painéis conferidos e ajustados em 07/12:
  - **GA4:** dimensões e métricas personalizadas criadas; filtro de dados **“Testes e depuracao”** (tráfego do
    desenvolvedor) **ativo**. Os eventos-chave ainda **não** estão marcados: a lista de eventos do Administrador só
    mostra o evento em até 24 h. Marcar com a estrela os da lista abaixo assim que aparecerem.
  - **Clarity:** mascaramento **Rígido** (todo texto mascarado); cookies ligados (o site só carrega o Clarity depois
    do aceite e informa o consentimento por `consentv2`); detecção de bot ligada.
  - **Meta:** correspondência avançada automática **desligada**; eventos automáticos **desligados**; “Incluir
    automaticamente informações mais detalhadas de páginas e produtos” **desligado** (07/12). Domínio `ambarbrunch.com`
    **ainda não verificado** no portfólio Âmbar Café (nenhum domínio cadastrado): necessário só antes de anúncio
    otimizado para conversão.
- Validado em produção, no navegador (07/12):
  - nada carrega antes da escolha; “Aceitar” → 1 `page_view` (GA4, `gcs=G101`, `npa=1`, só `utm_*` na URL), 1 `PageView`
    (Meta, sem dados de cliente) e o Clarity;
  - revogar publicidade para a Meta e mantém o GA4; “Recusar” → `ga-disable` e nenhum pedido a terceiros ao recarregar;
  - cada clique gera um único evento (`click_reserve`, `click_whatsapp`, `click_event_whatsapp`, `click_roll_whatsapp`,
    `click_directions`, `click_menu`);
  - reserva **confirmada** (resposta da API simulada no navegador, sem reserva no banco e sem aviso à equipe): 1
    `reservation_confirmed` no GA4 e 1 chamada `Schedule` (`situacao: confirmada`), que **não** foi enviada à Meta no
    teste. Recarregar a página de confirmação não mede de novo;
  - reserva **pendente**, também simulada: só `reservation_pending` no GA4 e **nada** à Meta; a tela diz “Pedido
    recebido”;
  - o `POST /reservas` leva a `atribuicao` com os `utm_*`. É o primeiro acesso da aba, por isso o teste gravaria a
    campanha da 1ª visita daquela aba;
  - nome, telefone, e-mail e observações ficam dentro de `data-clarity-mask` na etapa de contato e na revisão.
- Ficaram no GA4, com origem `teste / validacao`, os eventos desses testes. Há 1 `reservation_confirmed` de teste,
  registrado antes de o evento virar evento-chave, por isso não conta como conversão. Em análises de 07/12, exclua a
  origem `teste`.
- Pendências separadas: [`PENDENCIAS-MEDICAO.md`](PENDENCIAS-MEDICAO.md).

## Consentimento (LGPD)

- Aviso pequeno no pé da tela (`src/components/Consentimento.astro`, `src/styles/components/consent.css`): aparece no
  1º gesto (rolar, tocar, teclar) ou depois de 4 s, para a abertura do site chegar inteira. Nunca é modal; no celular
  fica **acima** do “Reservar mesa” fixo; some enquanto a pessoa digita num campo (teclado aberto na reserva).
- Três botões do mesmo tamanho: **Recusar**, **Escolher**, **Aceitar**. “Escolher” mostra duas caixas desmarcadas:
  **Medição** (GA4 + Clarity) e **Publicidade** (Meta Pixel).
- A escolha fica no navegador (`localStorage` `ambar:consentimento`) por 12 meses. Reabre pelo rodapé
  (“Preferências de cookies”) e por `/privacidade/` (“Alterar minhas escolhas de cookies”, com o estado atual).
- Retirar o consentimento desliga na hora (GA4 `ga-disable`, Clarity `consent(false)`, Meta `consent revoke`) e apaga
  os cookies `_ga*`, `_clck`/`_clsk`, `_fbp`/`_fbc` do domínio.
- **Global Privacy Control** = recusa de tudo, sem aviso. A recusa antiga (`ambar:medicao` = `recusada`) continua valendo.
- Páginas não medidas: `/clube/*`, `/admin/*`, `/design-system/`.

## O que cada ferramenta recebe

| | GA4 | Clarity | Meta Pixel |
| --- | --- | --- | --- |
| Categoria | Medição | Medição | Publicidade |
| Consent Mode | `analytics_storage` concedido; `ad_storage`, `ad_user_data`, `ad_personalization` **negados**; Google Signals e personalização de anúncios desligados | `consentv2`: analytics concedido, ads negado | `autoConfig` **desligado** (não lê botões nem formulários sozinho) |
| URL | sem query string, só `utm_*` | — | — |
| Dados pessoais | nunca | nome, telefone, e-mail e observações **mascarados** (`data-clarity-mask` na comanda e na revisão) | nunca |
| Cookies | `_ga`, `_ga_*` (13 meses) | `_clck`, `_clsk` | `_fbp` |

Desempenho: os scripts só baixam depois do `load`, no tempo ocioso (nada disso entra no LCP).

## Eventos

Uma única central (`window.ambarMedir`, em `Medicao.astro`) distribui cada evento: GA4 recebe todos; Clarity recebe os
de ação como “eventos personalizados” (filtros de gravação); Meta recebe só os de intenção, já traduzidos. Um clique =
um evento. Todo clique leva `secao` (onde estava o botão): `abertura`, `reacoes`, `para_sua_mesa`, `fornada`,
`ambientes`, `reserva`, `eventos`, `eventos_pagina`, `menu`, `botao_fixo`, `rodape`.
Na V3 (12/12/2026) não existe mais botão flutuante: a ação da página fica no cabeçalho e o clique nela chega como
`secao: cabecalho` — `botao_fixo` deixa de aparecer nas páginas públicas (segue só onde o layout antigo é usado).

| GA4 | Quando | Parâmetros | Meta Pixel | Clarity |
| --- | --- | --- | --- | --- |
| `reservation_confirmed` | **a API respondeu 201 com a reserva CONFIRMADA** — a página só troca depois do envio (≤ 0,9 s) | `situacao` (sempre `confirmada`), `ambiente`, `pessoas`, `dia_semana`, `hora`, `antecedencia_dias`, `secao` | `Schedule` (padrão) | evento + gravação priorizada |
| `reservation_pending` | a API respondeu 201 com a reserva **pendente** de aprovação da equipe (2026-12-07; antes contava como confirmada) — **não é conversão** | os mesmos, `situacao: pendente` | — (nada) | evento + gravação priorizada |
| `click_event_whatsapp` | “Solicitar orçamento” (home e `/eventos/`) | `secao`, `contexto: evento`, `marca` | `Contact` com `content_category: orcamento_evento` | evento + gravação priorizada |
| `click_order` | “Fazer pedido” (Direto da fornada) → `https://pederapidex.com/roll` (desde 08/12/2026) | `secao`, `destino: rapidex` | — (a compra só o Rapidex sabe) | evento |
| `click_roll_whatsapp` | link com `data-marca="roll"` (contexto `roll`); **sem uso na home desde 08/12/2026** — o pedido foi para `click_order` | `secao`, `marca: roll` | `Contact` com `content_category: roll` | evento + gravação priorizada |
| `click_whatsapp` | links do WhatsApp — desde 08/12/2026 todos no número único da Roll Café, (85) 95855-1280; `marca: ambar` segue como rótulo do contexto do site (não do número), para não quebrar a série | `secao`, `contexto`, `marca: ambar` | `Contact` com `content_category` = contexto (`geral`, `reserva`) | evento |
| `click_directions` | “Como chegar” | `secao` | `FindLocation` (padrão) | evento |
| `click_reserve` | qualquer “Reservar mesa” | `secao` | — (clique não é reserva) | evento |
| `click_menu` | links para o cardápio | `secao`, `destino` | — | evento |
| `begin_reservation` | 1º toque na comanda | `secao`, `ambiente` | `BeginReservation` (personalizado) | evento |
| `select_environment` | ambiente escolhido | `secao`, `ambiente` | — | evento |
| `select_date` | data escolhida | `ambiente`, `pessoas`, `dia_semana`, `antecedencia_dias` | — | evento |
| `select_datetime` | horário escolhido | + `hora` | — | evento |
| `reservation_error` | qualquer erro/indisponibilidade visto na comanda | `tipo_erro`, `etapa`, `codigo`, `campos` (só nomes) | — | evento + gravação priorizada |
| `view_section` | seção entrou nos 60 % de cima da tela (uma vez por página) | `secao` | `ViewContent` só para `eventos` | — |
| `scroll_depth` | 25, 50, 75 e 90 % da página | `percent` | — | — |
| `adicionar_agenda`, `abrir_instagram` | confirmação / Instagram | —, `secao` + `perfil` | — | evento |
| (página) | abrir `/cardapio/` | — | `ViewContent` `cardapio` | — |

**Clique não é lead (2026-12-03):** abrir o WhatsApp é `Contact` — a pessoa iniciou a conversa, nada mais. O site **não
manda `Lead`**: um lead de verdade é o pedido de orçamento que chegou à equipe, e isso só o atendimento sabe. Quando
fizer sentido, o `Lead` sairia do backend (Conversions API, quando o pré-atendimento reconhecer um pedido de evento) —
não nesta etapa.

Nenhum evento leva valor em R$ (não há preço real por reserva). Nunca vão: nome, telefone, e-mail, observações, código
da reserva — testado.

## Configuração nas ferramentas (depois de criar as contas)

### GA4 (https://analytics.google.com)

- Siga os passos 4 e 5 de `SEO-LOCAL-GA4.md`, com estas mudanças:
  - **Medição otimizada** (2026-12-07, contra duplicidade): deixe ligadas só **Visualizações de página** e **Pesquisa no
    site**. Desligue **Rolagens** (o site manda `scroll_depth` 25/50/75/90), **Cliques de saída** (WhatsApp, Maps e
    Instagram já são `click_*`/`abrir_instagram`; o automático contaria o mesmo toque outra vez como `click`),
    **Interações com formulários** (a comanda já tem `begin_reservation`/`reservation_*`; o `form_submit` automático
    contaria o “Continuar” como envio), **Mudanças de página com base em eventos do histórico** (o site não é SPA) e
    **Engajamento com vídeo/Downloads de arquivos** (sem uso).
  - Dimensões personalizadas novas (escopo Evento): `Marca do WhatsApp` → `marca`; `Profundidade da rolagem` → `percent`.
    (`secao` já cobre `view_section`.)
  - **Eventos-chave:** `reservation_confirmed` (principal), `click_event_whatsapp`, `click_roll_whatsapp`, `click_whatsapp`,
    `click_directions`. (São intenções, não vendas: nos relatórios, leia `click_*` como “abriu o WhatsApp”.)
    **`reservation_pending` NÃO é evento-chave** (pedido ainda não aprovado). A pendente que a equipe aprova depois só
    aparece como confirmada no Marketing do painel (backend, status atual da reserva) — o navegador não fica sabendo.
- **Associar ao Search Console:** Administrador → Links de produtos → Search Console.

### Microsoft Clarity (https://clarity.microsoft.com)

1. **New project** → nome `Âmbar — site`, URL `https://ambarbrunch.com`.
2. **Settings → Overview → Project ID** (letras minúsculas e números) → `PUBLIC_CLARITY_ID`.
3. **Settings → Masking:** modo **Strict / Rígido** (em uso desde 07/12/2026: mascara todo texto da página). O código
   ainda mascara os dados da reserva por cima disso, caso o modo volte a Balanced.
4. **Settings → Setup → Cookie consent:** **ligado** (o site informa o consentimento pela API `consentv2`).
5. (Opcional) **Settings → Setup → Google Analytics integration** para cruzar sessões com o GA4.
6. Comparar celular × computador: em **Heatmaps** e **Recordings**, filtro **Device**. Cliques mortos e de raiva:
   **Dashboard → Dead clicks / Rage clicks**. Dificuldade no formulário: Recordings com filtro **Custom event** =
   `reservation_error`.

### Meta Pixel (https://business.facebook.com/events_manager)

1. **Conectar fontes de dados → Web → Meta Pixel** → nome `Âmbar — site` → o ID numérico → `PUBLIC_META_PIXEL_ID`.
   Não use a instalação por parceiro nem o “Configuração de eventos sem código” (o site já manda os eventos).
2. **Configurações do conjunto de dados:**
   - **Correspondência avançada automática: DESLIGADA** (ela leria nome/telefone dos formulários).
   - **Configuração automática de eventos (autoConfig):** já desligada no código; deixe desligada também no painel.
3. **Verificação de domínio** (Configurações do negócio → Segurança da marca → Domínios): `ambarbrunch.com` por TXT na
   Cloudflare — necessária para anúncios otimizados para conversão.
4. **Conversões personalizadas** (opcional): “Reserva no site” = evento `Schedule`; “Contato para orçamento de evento” =
   `Contact` com `content_category` igual a `orcamento_evento`; “Contato com a Roll” = `Contact` com `content_category`
   igual a `roll`. Não crie nenhuma conversão com `Lead` por enquanto (o site não envia).

### Conversions API (avaliação — nada foi feito no backend)

Hoje: só o Pixel no navegador, após consentimento. A CAPI seria um envio servidor → Meta do `Schedule` quando a API
cria a reserva (com o mesmo `event_id` do navegador para deduplicar). Vale a pena **se** os anúncios virarem canal
relevante de reservas — bloqueadores e iOS perdem parte dos eventos do Pixel. Exigiria, no backend: o token da CAPI
(segredo, só no servidor), o consentimento de publicidade enviado junto com a reserva (o site já sabe dele), e **não**
mandar telefone/e-mail com hash sem uma base legal revista na política. Recomendação: esperar 1–2 meses de dados do
Pixel antes de decidir.

## Validar depois do deploy

1. Abra `https://ambarbrunch.com/?utm_source=teste&utm_medium=manual` numa janela anônima → o aviso aparece ao rolar.
   Antes de escolher, DevTools → Rede: **nenhum** pedido a `googletagmanager`, `clarity.ms` ou `facebook`.
2. **Aceitar** → os três carregam. GA4 → **Relatórios → Tempo real** (origem `teste`) e **Administrador → DebugView**
   (com a extensão Tag Assistant). Clarity → **Recordings** (aparece em ~2 h). Meta → **Gerenciador de Eventos →
   Testar eventos** (ou a extensão Meta Pixel Helper): `PageView`.
3. Toque em “Reservar mesa”, WhatsApp, “Como chegar”, “Solicitar orçamento” e “Pedir pelo WhatsApp da Roll” → `click_*`
   com `secao` no DebugView; `Contact` (com `content_category` `geral`, `orcamento_evento` e `roll`) e `FindLocation` no
   Testar eventos. “Reservar mesa” **não** gera nada na Meta, e nada gera `Lead`.
4. Reserva de teste **real** só com o OK do responsável (marcar e cancelar pelo painel): `reservation_confirmed` no GA4
   e `Schedule` na Meta, sem nome nem telefone.
5. “Preferências de cookies” no rodapé → desmarcar tudo → recarregar → nenhum pedido às ferramentas.

## Testes

`npm run build:reservas-api` → `npx playwright test -c playwright.reservas.config.ts --workers=1
tests-reservas/medicao.spec.ts tests-reservas/seo-e-medicao.spec.ts`. As bibliotecas do Google, da Microsoft e da Meta
são trocadas por gravadores locais (nada sai da máquina) e a API de reservas é falsa (nada é reservado).

## Origem da reserva para o backend (2026-12-05)

Separado das ferramentas: `lib/medicao/utm.ts` (`registrarOrigem`, chamado em toda página por `scripts/site.js`) guarda
na sessão do navegador a 1ª origem da visita — `utm_*`, `utm_id`/`campaign_id`/`adset_id`/`ad_id` (parâmetros dinâmicos
dos anúncios), ids de clique, o **caminho** da página de entrada e o **domínio** de quem indicou (o próprio site não conta).
A comanda manda isso no `POST /reservas` como `atribuicao` (backend 0047, `reservas_atribuicao`) — nunca ao GA4,
Clarity ou Meta. Ids de clique (gclid, fbclid, gbraid, wbraid, msclkid) só vão com o consentimento de **publicidade**; o
backend os descarta sem ele. Sem dado, nada é inventado (a reserva fica “sem_dado” no painel de Marketing).

`reservation_confirmed` / `Schedule`: uma vez por reserva — o código devolvido pelo backend fica numa lista da sessão
(`ambar:conversoes`), e a mesma reserva devolvida de novo (repetição com a mesma chave) não mede outra vez.
