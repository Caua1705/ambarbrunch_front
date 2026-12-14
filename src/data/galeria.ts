// Mídia das páginas da V3 “Galeria Sensorial” (2026-12-12): cada VAGA da página tem um vídeo editado (quando existe),
// a capa dele e uma foto real de reserva. Quem decide o que aparece é `peca()`:
//  1. build de revisão (lib/conteudo.ts REVISAO): a versão com material que ainda aguarda autorização, se os arquivos
//     existirem nesta máquina (public/media/revisao/v3/ e src/assets/media/revisao/v3/ — fora do Git);
//  2. produção: o vídeo autorizado (public/media/video/v3-<nome>.web.mp4) e a capa (src/assets/media/v3/video/<nome>.webp);
//  3. sem vídeo disponível: a foto de reserva, sozinha.
// Vaga só de FOTO (sem `video`): a foto de reserva é a que vale, na prévia e em produção.
// `revisao: true` na peça = o que se vê ali é material pendente: a página marca a mídia com “Só na prévia”.
// Origem, tempos de corte e autorização de cada peça: docs/design/v3/MIDIA.md (manifesto).
import { REVISAO } from '../lib/conteudo';
import { imagem, video } from '../lib/media';

interface Vaga {
  /** nome do vídeo (sem pasta nem extensão) */
  video?: string;
  /** descrição do que o vídeo mostra (texto alternativo da capa) */
  alt?: string;
  /** idem, para a versão de revisão, quando ela mostra outra coisa (ex.: uma cliente que ainda não autorizou) */
  altRevisao?: string;
  /** foto real usada quando não há vídeo para este build */
  reserva: { foto: string; alt: string };
  /** ponto focal (object-position) */
  ponto?: string;
}

export const vagas = {
  // a capa da home é a mesma na prévia e em produção (sem versão de revisão): o que o dono aprova é o que vai ao ar
  homeCapa: {
    video: 'home-capa',
    alt: 'Cenas do Âmbar Café: uma bandeja de cinnamon rolls red velvet, o espresso caindo na leiteira, o sanduíche de steak aberto, o croissant caprese e o salão',
    reserva: { foto: 'v3/gastronomia/croissant.webp', alt: 'Croissant dourado recheado com queijo branco, tomate assado e pesto, em prato claro' },
    ponto: '50% 40%',
  },
  // azulejo “Sanduíches” do mosaico: só sanduíches (o croissant caprese já está na capa) e abre no que se lê como
  // sanduíche de longe — a faca cortando o steak & herbs na tábua. A foto de reserva é esse mesmo quadro. O azulejo é
  // 4:5 no celular (o vídeo inteiro) e quase quadrado em tela larga: o ponto focal sobe o recorte para o pão.
  homeGastronomia: {
    video: 'gastronomia',
    alt: 'Sanduíches do Âmbar de perto: o steak com ervas sendo cortado ao meio na tábua, o brie com blueberry e mel e o ragù aberto nas mãos',
    reserva: { foto: 'v3/gastronomia/sanduiche-steak-corte.webp', alt: 'Sanduíche tostado de steak com ervas sendo cortado ao meio numa tábua de madeira' },
    ponto: '50% 30%',
  },
  homeExperiencia: {
    video: 'experiencia',
    alt: 'Os ambientes do Âmbar Café de dia: o jardim com a mesa de madeira entre as plantas, o lounge, a sala privativa com o piano e o salão',
    altRevisao: 'Os ambientes do Âmbar Café de dia: o jardim sob o pergolado, o lounge, a sala privativa com o piano e o salão com as luminárias',
    reserva: { foto: 'ambientes/jardim-mesas.webp', alt: 'Mesas e cadeiras de madeira no jardim, entre bananeiras e trepadeiras, com sol filtrado pelas folhas' },
  },
  deliveryCapa: {
    video: 'delivery-capa',
    alt: 'Um cinnamon roll sendo aberto com as mãos, um croissant caprese e um sanduíche de brie com blueberry, de perto',
    reserva: { foto: 'v3/delivery/sanduiche-ragu.webp', alt: 'Sanduíche de ragu cortado ao meio, com queijo maçaricado, num prato sobre a mesa com a marca Âmbar ao fundo' },
    ponto: '50% 70%',
  },
  dlvSanduiches: {
    video: 'dlv-sanduiches',
    alt: 'Sanduíches do Âmbar: tostados, cortados ao meio, com o recheio à vista',
    reserva: { foto: 'v3/delivery/sanduiches.webp', alt: 'Duas metades de sanduíche tostado empilhadas, com carne rosada, queijo e folhas verdes à vista' },
  },
  dlvRolls: {
    video: 'dlv-rolls',
    alt: 'Bandejas de cinnamon rolls red velvet do Âmbar, de perto',
    altRevisao: 'Cinnamon rolls do Âmbar: a cobertura espalhada com a espátula e um roll sendo aberto, de perto',
    reserva: { foto: 'v3/gastronomia/rolls-close.webp', alt: 'Dois cinnamon rolls em close: um com creme e fios de chocolate, outro com creme, geleia vermelha e farofa' },
  },
  reservarCapa: {
    video: 'reservar-capa',
    alt: 'Os ambientes do Âmbar Café: o jardim com a mesa de madeira entre as plantas, o salão principal, a sala privativa com o piano e o lounge',
    altRevisao: 'Os ambientes do Âmbar Café: o jardim sob o pergolado, o salão principal, a sala clara, o lounge e a sala privativa com o piano',
    reserva: { foto: 'ambientes/jardim-mesas.webp', alt: 'Mesas e cadeiras de madeira no jardim, entre bananeiras e trepadeiras, com sol filtrado pelas folhas' },
  },
  eventosCapa: {
    video: 'eventos-capa',
    alt: 'Uma mesa longa de madeira à espera do grupo, o salão do Âmbar Café, a mesa longa do salão e um prato chegando à mesa',
    altRevisao: 'O salão cheio numa confraternização, uma mesa posta com cinnamon rolls, a mesa longa de madeira, o salão e um prato chegando à mesa',
    reserva: { foto: 'v3/ambientes/salao.webp', alt: 'Salão de paredes terracota com mesa longa de madeira e bancos, sofá, poltronas e duas janelas abertas para o jardim' },
  },
  // /eventos/ · “Para reunir quem importa.” — no celular a vaga é 3:2 (o ponto focal escolhe a faixa da foto 4:5); no
  // desktop, 4:5 inteira. O acervo não tem foto de mesa de confraternização: fica um prato servido numa mesa da casa.
  // (A mesa posta com três rolls, do material bruto de 30/11, saiu da prévia: repetia a cena que abre a capa — R2-02.)
  eventosReunir: {
    reserva: { foto: 'v3/eventos/reunir.webp', alt: 'Sanduíche de ragù gratinado, cortado ao meio, servido no prato sobre o papel da casa' },
    ponto: '50% 86%',
  },
  // /eventos/ · “Menu especial de confraternizações” (13/12/2026): o Croissant Caprese, um dos pratos do menu — foto real
  // (capa do reel de 24/11, a mesma reserva da capa da home). Sai a fatia de cheesecake, que não está no menu.
  eventosMenus: {
    reserva: { foto: 'v3/gastronomia/croissant.webp', alt: 'Croissant Caprese do Âmbar: croissant dourado recheado com muçarela, pesto e tomate assado' },
    ponto: '50% 45%',
  },
} satisfies Record<string, Vaga>;

export type IdVaga = keyof typeof vagas;
export interface Peca { foto: string; alt: string; video?: string; ponto?: string; revisao: boolean }

/** A mídia de uma vaga para ESTE build (revisão → produção → foto de reserva). */
export function peca(id: IdVaga): Peca {
  const v: Vaga = vagas[id];
  if (v.video) {
    const alt = v.alt ?? v.reserva.alt;
    const revisao = { foto: `revisao/v3/${v.video}.webp`, url: video(`revisao/v3/${v.video}`) };
    if (REVISAO && revisao.url && imagem(revisao.foto)) return { foto: revisao.foto, alt: v.altRevisao ?? alt, video: revisao.url, ponto: v.ponto, revisao: true };
    const producao = { foto: `v3/video/${v.video}.webp`, url: video(`v3-${v.video}`) };
    if (producao.url && imagem(producao.foto)) return { foto: producao.foto, alt, video: producao.url, ponto: v.ponto, revisao: false };
  }
  return { foto: v.reserva.foto, alt: v.reserva.alt, ponto: v.ponto, revisao: false };
}
