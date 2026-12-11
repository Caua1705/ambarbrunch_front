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

export const composicoes = {
  homeCapa: {
    nome: 'home-capa', formato: 'retrato', producao: true,
    alt: 'Croissant, espresso sendo extraído, sanduíche, cinnamon rolls e o lounge do Âmbar',
    takes: ['DgIRisPRmLj 3,0–5,5 s (croissant caprese)', 'Df2151GC2pm 10,05–12,0 s (extração)',
      'DgktlWWxh6d 7,3–9,8 s (sanduíche, pesto)', 'DgxeriRxKuN 2,6–5,3 s (cinnamon rolls)', 'DgSROPcxVUD 2,05–3,9 s (lounge)'],
  },
  gastronomia: {
    nome: 'gastronomia', formato: 'retrato', producao: true,
    alt: 'Sanduíche de brie e blueberry, croissant à mesa, grãos de café no moedor e sanduíche montado',
    takes: ['DgNYKBExkr_ 5,5–6,8 s (brie e blueberry)', 'DgIRisPRmLj 6,0–7,9 s (croissant)', 'Df2151GC2pm 4,1–5,95 s (moagem)',
      'DgktlWWxh6d 17,35–18,8 s (sanduíche montado)'],
  },
  reservarCapa: {
    nome: 'reservar-capa', formato: 'paisagem', producao: true,
    alt: 'Os ambientes do Âmbar: lounge, salão de luz baixa, escada para a sala do andar de cima e tabuleiro de xadrez',
    takes: ['DgSROPcxVUD 2,05–3,9 s (lounge)', 'DgSROPcxVUD 4,0–5,9 s (salão)', 'DgSROPcxVUD 8,1–10,0 s (escada)', 'DgSROPcxVUD 18,1–19,95 s (xadrez)'],
  },
  reservarCapaRetrato: {
    nome: 'reservar-capa-retrato', formato: 'retrato', producao: true,
    alt: 'Os ambientes do Âmbar: lounge, salão de luz baixa, escada e tabuleiro de xadrez',
    takes: ['os mesmos de reservar-capa, enquadrados em 4:5 para o celular'],
  },
  eventosCapa: {
    nome: 'eventos-capa', formato: 'retrato', producao: true, revisao: true,
    alt: 'O salão, o lounge, o tabuleiro de xadrez e o café servido no Âmbar',
    takes: ['produção: DgSROPcxVUD 18,1 · 4,0 · 20,1 · 2,05 s', 'revisão: + DgYTrpRiTU5 11,6–13,45 s (salão) · 27,6–30,2 s (jardim) · 15,6–17,45 s (mesas) — criador, aguarda autorização'],
  },
  deliveryCapa: {
    nome: 'delivery-capa', formato: 'retrato', producao: true,
    alt: 'Sanduíches do Âmbar sendo montados e cortados, e cinnamon rolls de red velvet recém-saídos do forno',
    takes: ['DgktlWWxh6d 14,4–15,75 s (sanduíche cortado; é a capa)', 'Dgf9cgZi65L 0–1,4 s (red velvet)', 'DgktlWWxh6d 8,4–10,5 s (molho de ervas)', 'DgxeriRxKuN 2,6–5,3 s (bandeja de rolls)', 'DgDh66QiYVZ 3,05–4,4 s (ragù)', 'DgNYKBExkr_ 5,5–6,8 s (brie e blueberry)'],
  },
  experiencia: {
    nome: 'experiencia', formato: 'retrato', producao: false, revisao: true,
    alt: 'Clientes no lounge e no salão do Âmbar, com café e croissant',
    takes: ['DggP2Duu-S0 6,0 · 9,0 · 24,6 s (@_magall)', 'DgsYvA0iGv7 4,2 · 8,15 s (fim de tarde)', '— só revisão: aguarda autorização de uso comercial'],
  },
} satisfies Record<string, Composicao>;

export type IdComposicao = keyof typeof composicoes;
