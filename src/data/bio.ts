// /bio/ — central de links do Instagram (2026-12-11). Configuração ÚNICA: ordem, visibilidade, título, subtítulo, destino e
// destaque de cada botão. Sem CMS nem tabela: para mudar, editar esta lista (a ordem do array é a ordem na página).
//
// Campanha sazonal: `campanha` destaca temporariamente UM link aprovado no topo (ex.: confraternizações em dezembro).
// Fora da validade (`ate`, inclusive, no fuso do café), a página volta sozinha à ordem normal no próximo build.
//
// `destino`: caminho do site, URL externa ou `whatsapp:<contexto>` (data/whatsapp.ts). `foto`: miniatura real
// (src/assets/media), só nos três primeiros — os outros são botões de texto, para a página caber sem rolar muito.
import { destinos } from './canais';

export interface LinkBio {
  id: string;
  titulo: string;
  subtitulo?: string;
  destino: string;
  visivel: boolean;
  /** destaque visual (botão cheio, vinho) */
  destaque?: boolean;
  foto?: { src: string; alt: string };
}

export const linksBio: LinkBio[] = [
  { id: 'reservar', titulo: 'Reservar mesa', subtitulo: 'Jardim, salão, lounge ou sala privativa', destino: destinos.reservar, visivel: true, destaque: true,
    foto: { src: 'ambientes/jardim-mesas.webp', alt: 'Jardim do Âmbar' } },
  // 13/12/2026: pedido direto pelo WhatsApp (mensagem de pedido); o catálogo online fica só na /delivery/, como link secundário
  { id: 'delivery', titulo: 'Pedir delivery', subtitulo: 'Em casa ou para retirada', destino: 'whatsapp:delivery', visivel: true,
    foto: { src: 'v3/bio/delivery.webp', alt: 'Sanduíche tostado do Âmbar cortado ao meio' } },
  { id: 'eventos', titulo: 'Eventos e confraternizações', subtitulo: 'Peça um orçamento', destino: destinos.eventos, visivel: true,
    foto: { src: 'v3/bio/eventos.webp', alt: 'Salão do Âmbar de dia, com mesa redonda junto à janela' } },
  { id: 'cardapio', titulo: 'Ver cardápio', destino: destinos.cardapio, visivel: true },
  { id: 'whatsapp', titulo: 'Fale com a equipe', destino: 'whatsapp:geral', visivel: true },
  { id: 'mapa', titulo: 'Como chegar', destino: destinos.mapa, visivel: true },
];

/** Campanha em destaque: `null` fora de campanha. Ex.: { id: 'eventos', selo: 'Dezembro', ate: '2026-12-31' }. */
export const campanha: { id: string; selo: string; ate: string } | null = null;

/** Links na ordem da página, com a campanha (se vigente) no topo e destacada. */
export function linksDaBio(hoje = new Date()): (LinkBio & { selo?: string })[] {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(hoje);
  const vigente = campanha && dia <= campanha.ate ? campanha : null;
  const visiveis = linksBio.filter((l) => l.visivel);
  if (!vigente) return visiveis;
  const alvo = visiveis.find((l) => l.id === vigente.id);
  if (!alvo) return visiveis;
  return [{ ...alvo, destaque: true, selo: vigente.selo }, ...visiveis.filter((l) => l !== alvo).map((l) => ({ ...l, destaque: false }))];
}
