// Composições cinematográficas do site (2026-12-11), geradas por scripts/composicoes-video.mjs a partir dos reels do
// @ambarbrunch (acervo de 11/12/2026). Sem áudio, em loop, com capa (poster) do 1º quadro.
//  - arquivo autorizado: public/media/video/<nome>.web.mp4 + capa src/assets/media/video/<nome>.webp (versionados);
//  - versão de revisão (criadores ou pessoas sem autorização registrada): public/media/revisao/video/<nome>.web.mp4 +
//    src/assets/media/revisao/video/<nome>.webp — fora do Git, só aparece no build de revisão (lib/conteudo.ts REVISAO).
// `takes`: a relação dos trechos usados (arquivo do acervo e tempos), para a aprovação e para refazer a edição.

export interface Composicao {
  nome: string;
  formato: 'retrato' | 'paisagem';
  alt: string;
  /** existe versão autorizada para produção */
  producao: boolean;
  /** existe versão só de revisão (substitui a de produção na prévia) */
  revisao?: boolean;
  takes: string[];
}

// 2026-12-12 (refinamento): fotos atuais do espaço (27/11, celular do responsável) entram com aproximação lenta — é o
// único registro do piano e do jardim de dia; takes de comida mais longos e com intenção (preparo → produto → espaço).
export const composicoes = {
  // 2026-12-14 (R3, pedido do dono): os arquivos V3 (public/media/video/v3-<nome>.web.mp4, 24 fps, cortes secos) saem do
  // gerador da curadoria (gerar-video-v3.mjs, fora do repositório); plano a plano em docs/design/v3/MIDIA.md.
  homeCapa: {
    nome: 'home-capa', formato: 'retrato', producao: true, revisao: true,
    alt: 'Uma bandeja de cinnamon rolls red velvet, o espresso caindo na leiteira, o sanduíche de steak aberto, o croissant caprese e o salão do Âmbar',
    takes: ['DgxeriRxKuN 2,64–5,43 s, 2,1 s (bandeja de rolls red velvet — 1º quadro/pôster)', 'Dgz_vsLRAyJ 6,96–8,42 s (espresso na leiteira, sob a máquina)',
      'DgktlWWxh6d 17,31–18,84 s (steak & herbs: metades empilhadas)', 'DgIRisPRmLj 8,33–11,2 s (croissant caprese no prato)',
      'DgSROPcxVUD 3,96–5,97 s (salão com uma cliente ao fundo)', 'sem versão de revisão'],
  },
  gastronomia: {
    nome: 'gastronomia', formato: 'retrato', producao: true,
    alt: 'Sanduíche de steak no prato, brie e blueberry, cinnamon rolls sendo puxados, croissant à mesa e o ragù',
    takes: ['DgktlWWxh6d 16,75 s (prato)', 'DgNYKBExkr_ 5,0 s (brie)', 'DgxeriRxKuN 8,2 s (rolls)', 'DgIRisPRmLj (croissant à mesa)', 'DgDh66QiYVZ (ragù)'],
  },
  experiencia: {
    nome: 'experiencia', formato: 'retrato', producao: true, revisao: true,
    alt: 'O jardim de dia, o lounge, a sala privativa com o piano e o salão do Âmbar',
    takes: ['_MG_2083 (jardim, foto profissional, movimento lento — 1º quadro/pôster)', 'DgSROPcxVUD 1,98–3,96 s, 1,7 s (lounge)', 'IMG_7619 (sala privativa: sofá e piano, foto 27/11)',
      'DgSROPcxVUD 3,96–5,97 s, 1,7 s (salão, lado das janelas, sem ninguém)', 'revisão: IMG_9393 29,43 s (jardim sob o pergolado), 11,51 s (lounge), IMG_7619, IMG_9393 19,51 s (salão) — material de 30/11, aguarda autorização'],
  },
  reservarCapa: {
    nome: 'reservar-capa', formato: 'paisagem', producao: true,
    alt: 'Os ambientes do Âmbar: o jardim, o salão principal, a sala privativa com o piano e o lounge',
    takes: ['_MG_2083 (jardim, foto profissional — 1º quadro/pôster)', 'DgSROPcxVUD 3,96–5,97 s (salão)', 'IMG_7619 (sala privativa)', 'DgSROPcxVUD 1,98–3,96 s (lounge)',
      'revisão: IMG_9393 29,43 s (jardim), 19,51 s (salão), 5,52 s (sala clara), 11,51 s (lounge) + IMG_7619 — aguarda autorização'],
  },
  reservarCapaRetrato: {
    nome: 'reservar-capa-retrato', formato: 'retrato', producao: true, revisao: true,
    alt: 'Os ambientes do Âmbar: o salão com a mesa longa, o jardim, o lounge e a sala com o piano',
    // (R3) sem arquivo V3: a página /reservar/ usa só reservar-capa (9:16); esta entrada é do sistema anterior
    takes: ['os mesmos de reservar-capa, em 4:5', 'revisão: IMG_9393 jardim, lounge e salão de dia — criadora, aguarda autorização'],
  },
  eventosCapa: {
    nome: 'eventos-capa', formato: 'retrato', producao: true, revisao: true,
    alt: 'A mesa longa de madeira à espera do grupo, o salão do Âmbar, a mesa longa do salão e um prato chegando à mesa',
    takes: ['_MG_2088 (mesa longa de madeira, foto profissional — 1º quadro/pôster)', 'DgSROPcxVUD 3,96–5,97 s (salão)', 'IMG_7617 (mesa longa do salão, foto 27/11)',
      'DgktlWWxh6d 19,42–20,87 s (prato servido, de cima)', 'revisão: casa cheia 30/11 3,0–4,43 s (grupo à mesa longa) + IMG_9393 25,46 s (mesa posta) e 19,51 s (salão) — aguardam autorização'],
  },
  deliveryCapa: {
    nome: 'delivery-capa', formato: 'retrato', producao: true,
    alt: 'Sanduíche sendo cortado, cinnamon roll de red velvet, as metades do sanduíche, rolls sendo puxados e o corte do brie',
    takes: ['DgktlWWxh6d 14,35 s (corte)', 'Dgf9cgZi65L 0 s (red velvet)', 'DgktlWWxh6d 18,0 s (metades)', 'DgxeriRxKuN 8,2 s (rolls)', 'DgNYKBExkr_ 5,0 s (brie)'],
  },
  dlvSanduiches: {
    nome: 'dlv-sanduiches', formato: 'retrato', producao: true,
    alt: 'Sanduíches do Âmbar: steak no prato, as metades com o recheio e o brie sendo cortado',
    takes: ['DgktlWWxh6d 16,75 s', 'DgktlWWxh6d 18,0 s', 'DgNYKBExkr_ 5,0 s'],
  },
  dlvRolls: {
    nome: 'dlv-rolls', formato: 'retrato', producao: true,
    alt: 'Cinnamon rolls: o red velvet de perto, um roll sendo puxado e a bandeja recém-saída do forno',
    takes: ['Dgf9cgZi65L 0 s', 'DgxeriRxKuN 8,2 s', 'DgxeriRxKuN (bandeja)'],
  },
} satisfies Record<string, Composicao>;

export type IdComposicao = keyof typeof composicoes;
