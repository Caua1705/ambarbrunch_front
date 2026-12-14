// Material da antiga Roll, hoje usado só no guia interno (/design-system/). Desde 13/12/2026 não existe marca Roll
// pública: cinnamon rolls são uma categoria do Âmbar Café, e o WhatsApp é o número comercial único (data/whatsapp.ts).
import { NUMERO } from './whatsapp';

export const roll = {
  instagram: { handle: '@roll.ofc', url: 'https://www.instagram.com/roll.ofc/' },
  /** o WhatsApp comercial único do Âmbar Café (data/whatsapp.ts) */
  whatsapp: { numero: NUMERO.numero, url: `https://wa.me/${NUMERO.e164}` },
  /** Pedido direto (delivery e retirada) no Rapidex, sem passar pelo WhatsApp (finalização 08/12/2026: links diretos). */
  pedido: { url: 'https://pederapidex.com/roll' },
  /** copy editorial — só ingredientes do cardápio da Roll (fermentação lenta, manteiga, açúcar mascavo, canela e glacê) */
  lead: 'Fermentação lenta, manteiga, açúcar mascavo e canela. Glacê por cima e direto pra sua mesa.',
  /** Processo da própria Roll: vídeos reexportados sem áudio (npm run media:video), autorizados em 2026-10-17.
   *  Vídeos de criadores ficam em data/criadores.ts (seção “Reações reais”). */
  videos: [
    { id: 'IV-06', arquivo: 'roll-do-forno', poster: 'roll/poster-do-forno.webp', tag: 'do forno', descricao: 'carrinho de forno com fornadas de cinnamon rolls', autor: '@roll.ofc', tipo: 'roll', autorizado: true },
    // 2º trecho do IV-06 (sem texto na imagem): o IV-09 tinha “Outubro” gravado e ficaria datado
    { id: 'IV-06b', arquivo: 'roll-sabores-do-mes', poster: 'roll/poster-sabores-do-mes.webp', tag: 'saindo do rack', descricao: 'fornada de cinnamon rolls de Nutella saindo do rack', autor: '@roll.ofc', tipo: 'roll', autorizado: true },
    { id: 'IV-08', arquivo: 'roll-bandeja', poster: 'roll/poster-bandeja.webp', tag: 'bandeja pronta', descricao: 'bandeja de cinnamon rolls com cobertura de chocolate', autor: '@roll.ofc', tipo: 'roll', autorizado: true },
  ] as { id: string; arquivo: string; poster: string; tag: string; descricao: string; autor: string; tipo: 'roll'; autorizado: boolean }[],
  /** Abertura de “Direto da fornada”: espiral de creme, caramelo e canela — vídeo ABSTRATO criado por IA (Veo 3, enviado
   *  pelo responsável do projeto em 2026-10-17). Decorativo, nunca apresentado como produto servido nem como processo real.
   *  O 1º e o último quadro não se emendam: a volta ao início é um esmaecimento curto sobre a capa (scripts/espiral.js).
   *  Sem áudio, sob demanda, só enquanto visível; movimento reduzido = só a capa. */
  espiral: {
    arquivo: 'roll-espiral-caramelo',                 // public/media/video/<arquivo>.web.mp4 — 450×800, 8 s, ~950 KB
    capa: 'roll/espiral-caramelo-poster.webp',        // capa estática (fallback e ponte da volta ao início)
    inicio: 'roll/espiral-caramelo-inicio.webp',      // 1º quadro: o vídeo entra por baixo da capa sem salto
    alt: 'Espiral de creme e caramelo polvilhada de canela, em movimento',
  },
  /** Fotos da Roll do kit complementar v2 (02_GASTRONOMIA_REAL_ROLL), autorizadas pelo responsável do projeto. */
  fotos: {
    /** capa do hero: close do roll Kinder Bueno (roll-individual-kinder do kit, recorte sem as anotações da arte) —
     *  substitui a espiral da bandeja de estreia, pálida demais na primeira tela */
    hero: { foto: 'roll/roll-kinder-macro.webp', alt: 'Close de um cinnamon roll da Roll com glacê de Kinder Bueno, fios de Nutella e um pedaço de Kinder', id: 'KIT-ROLL-KINDER', autorizado: true },
    /** roll inteiro, finalizado (arte da Roll sem as anotações): o protagonista logo abaixo do vídeo */
    anatomia: { foto: 'roll/roll-nutella-inteiro.webp', alt: 'Cinnamon roll da Roll finalizado com Nutella cremosa e castanhas', id: 'KIT-ROLL-NUTELLA', autorizado: true },
  },
  /** notas manuscritas em volta do roll — do próprio material da Roll. 2026-12-02: sem nome de sabor (os sabores mudam
   *  todo mês; os de agora vêm do catálogo, em “Direto da fornada”) */
  notas: ['massa fofinha', 'cobertura generosa', 'direto da fornada'],
};
