// /avaliar/ — endereço curto das placas NFC e dos QR codes de avaliação (13/12/2026). ÚNICO lugar com o destino: a placa
// impressa aponta para ambarbrunch.com/avaliar/ e nunca muda; trocar o destino aqui e publicar basta.
// Redirecionamento HTTP imediato (astro.config.mjs → `redirects`; na Vercel vira regra de rota, 302): sem página
// intermediária, sem pergunta “foi boa a experiência?” e sem desconto ou brinde em troca de avaliação (regras do Google).
// 302 (temporário) de propósito: o navegador não guarda o destino para sempre, então a troca vale na hora.
// Fora do sitemap (pages/sitemap.xml.ts) e sem página para indexar.
//
// PENDENTE: o link próprio de avaliação do Perfil da Empresa no Google
// (https://search.google.com/local/writereview?placeid=<PLACE_ID>) não existe no repositório e o Place ID NÃO pode ser
// inventado. Até o dono informar o Place ID (Perfil da Empresa → “Pedir avaliações” mostra o link), o destino é o mesmo
// link oficial do Google Maps que o site usa em “Como chegar” (data/visita.ts). Com o Place ID, trocar `destino` por
// `https://search.google.com/local/writereview?placeid=${PLACE_ID}`.
import { visita } from './visita';

/** Place ID do Perfil da Empresa no Google — vazio até o dono informar (nunca inventar). */
export const PLACE_ID = '';

export const avaliacao = {
  caminho: '/avaliar',
  destino: PLACE_ID ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(PLACE_ID)}` : visita.mapaUrl,
  status: 302 as const,
};
