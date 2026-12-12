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
  homeCapa: {
    nome: 'home-capa', formato: 'retrato', producao: true, revisao: true,
    alt: 'Espresso sendo extraído, sanduíche cortado, croissant caprese, cinnamon roll de red velvet, o salão e o jardim do Âmbar',
    takes: ['Df2151GC2pm (extração)', 'DgktlWWxh6d 14,35–15,8 s (sanduíche cortado)', 'DgIRisPRmLj 6,0–7,8 s (croissant)', 'Dgf9cgZi65L 0–1,35 s (red velvet)',
      'DgSROPcxVUD 4,0–5,8 s (salão)', 'IMG_7611 (jardim, foto de 27/11 com aproximação lenta)', 'revisão: DgYTrpRiTU5/IMG_9393 22,9 s (cliente com café) e 27,6 s (jardim) — criadora, aguarda autorização'],
  },
  gastronomia: {
    nome: 'gastronomia', formato: 'retrato', producao: true,
    alt: 'Sanduíche de steak no prato, brie e blueberry, cinnamon rolls sendo puxados, croissant à mesa e o ragù',
    takes: ['DgktlWWxh6d 16,75 s (prato)', 'DgNYKBExkr_ 5,0 s (brie)', 'DgxeriRxKuN 8,2 s (rolls)', 'DgIRisPRmLj (croissant à mesa)', 'DgDh66QiYVZ (ragù)'],
  },
  experiencia: {
    nome: 'experiencia', formato: 'retrato', producao: true, revisao: true,
    alt: 'O jardim de dia, o lounge, a sala com o piano e o salão do Âmbar',
    takes: ['IMG_7611 jardim · IMG_7614 lounge · IMG_7621 piano · IMG_7617 salão (foto de 27/11 com aproximação lenta)', 'DgSROPcxVUD 4,0 s (salão)',
      'revisão: IMG_9393 (entrada, cliente com café, lounge, jardim) + DggP2Duu-S0 (@_magall no lounge) — aguardam autorização'],
  },
  reservarCapa: {
    nome: 'reservar-capa', formato: 'paisagem', producao: true,
    alt: 'Os ambientes do Âmbar: o salão com a mesa longa, o jardim, o lounge e a sala com o piano',
    takes: ['IMG_7611 · IMG_7614 · IMG_7617 · IMG_7621 (foto de 27/11 com aproximação lenta)', 'DgSROPcxVUD 2,05 s (lounge)'],
  },
  reservarCapaRetrato: {
    nome: 'reservar-capa-retrato', formato: 'retrato', producao: true, revisao: true,
    alt: 'Os ambientes do Âmbar: o salão com a mesa longa, o jardim, o lounge e a sala com o piano',
    takes: ['os mesmos de reservar-capa, em 4:5', 'revisão: IMG_9393 jardim, lounge e salão de dia — criadora, aguarda autorização'],
  },
  eventosCapa: {
    nome: 'eventos-capa', formato: 'retrato', producao: true, revisao: true,
    alt: 'O salão com a mesa longa, a sala com o piano, o café servido e o jardim do Âmbar',
    takes: ['IMG_7617 · IMG_7619 · IMG_7611 (foto de 27/11 com aproximação lenta)', 'Df2151GC2pm (café servido)', 'DgSROPcxVUD 4,0 s (salão)', 'revisão: IMG_9393 (salão, jardim, cliente) — aguarda autorização'],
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
