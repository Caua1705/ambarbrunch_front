// /avaliar/ — endereço curto das placas NFC, dos QR codes e do botão do template de avaliação (13/12/2026). ÚNICO lugar com
// o destino: a placa impressa e o template apontam para ambarbrunch.com/avaliar/ e nunca mudam; trocar o destino aqui e
// publicar basta.
// Redirecionamento HTTP imediato (astro.config.mjs → `redirects`; na Vercel vira regra de rota, 302, com e sem barra
// final): sem página intermediária, sem pergunta “foi boa a experiência?” e sem desconto ou brinde em troca de avaliação
// (regras do Google). 302 (temporário) de propósito: o navegador não guarda o destino para sempre, então a troca vale na hora.
// Fora do sitemap (pages/sitemap.xml.ts) e sem página para indexar.
//
// 14/12/2026: destino = o link oficial do formulário de avaliação, copiado pelo dono da tela “Pedir avaliações” do Perfil
// da Empresa no Google (abre direto a caixa de avaliação, não a ficha genérica do Maps). Não precisa de Place ID.

/** Link “Pedir avaliações” do Perfil da Empresa no Google (Âmbar Café). */
export const LINK_AVALIACAO_GOOGLE = 'https://g.page/r/CSjTYUeOk2w-ECE/review';

export const avaliacao = {
  caminho: '/avaliar',
  destino: LINK_AVALIACAO_GOOGLE,
  status: 302 as const,
};
