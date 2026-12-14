// Textos das páginas públicas (2026-12-11; enxugados no refinamento de 2026-12-12: um título curto, uma frase quando
// precisa, a foto ou o vídeo e uma ação). Só o que é verdade hoje: nada de preço, capacidade, prato ou condição que não
// tenha sido confirmado. Números e mensagens do WhatsApp: data/whatsapp.ts; destinos: data/canais.ts; ambientes:
// data/ambientes.ts; eventos: data/eventos.ts; delivery: data/delivery.ts.
import type { IdVaga } from './galeria';

export const home = {
  capa: {
    rotulo: 'Café & Brunch · Meireles',
    // '\n' = quebra de linha intencional (components/v3/Capa.astro)
    titulo: 'Bom café,\nboa companhia.',
    sub: 'Café, brunch e bons encontros no Meireles.',
    cta: 'Reservar mesa',
    secundario: 'Ver cardápio',
    delivery: 'Pedir delivery',
  },
  gastronomia: {
    id: 'gastronomia',
    rotulo: 'Da nossa cozinha',
    titulo: 'Do primeiro café à última mordida.',
    // cada destaque leva a uma categoria do cardápio (âncoras de /cardapio/, data/cardapio.ts)
    // V3 (2026-12-12): três mídias fortes, só imagens reais da casa (curadoria em docs/design/v3/MIDIA.md). A 1ª é a
    // grande e tem vaga de vídeo (data/galeria.ts → `homeGastronomia`); sem vídeo no build, fica a foto daqui.
    // O vídeo do 1º azulejo mostra só sanduíches (o croissant é da capa): o nome e a âncora acompanham o que se vê.
    destaques: [
      { nome: 'Sanduíches', ancora: 'sanduiches', vaga: 'homeGastronomia', foto: 'v3/gastronomia/sanduiche-steak-corte.webp', alt: 'Sanduíche tostado de steak com ervas sendo cortado ao meio numa tábua de madeira' },
      { nome: 'Cinnamon rolls', ancora: 'rolls', foto: 'v3/delivery/rolls-bandeja.webp', alt: 'Bandeja de cinnamon rolls cobertos com creme, geleia vermelha e farofa crocante' },
      // 14/12/2026 (dono): o cheesecake de Biscoff — foto real do post de 09/12/2026 (DgvOAZRETJ6_01), não ilustração
      { nome: 'Cheesecakes', ancora: 'cheesecakes', foto: 'v3/gastronomia/cheesecake-biscoff.webp', alt: 'Fatia de cheesecake de Biscoff com doce de leite, farofa de biscoito e um biscoito Lotus por cima, em prato branco' },
    ] as { nome: string; ancora: string; foto: string; alt: string; vaga?: IdVaga }[],
    cta: 'Ver cardápio',
    secundario: 'Pedir delivery',
  },
  experiencia: {
    id: 'experiencia',
    rotulo: 'Nossos ambientes',
    titulo: 'Um lugar para ficar.',
    texto: 'Jardim, salão, lounge e uma sala só sua.',
    cta: 'Conheça os ambientes',
  },
  provas: {
    id: 'reacoes',
    titulo: 'Quem prova, entende.',
    cta: 'Ver as reações',
  },
};

export const reservar = {
  capa: {
    rotulo: 'Reservas',
    titulo: 'Seu próximo encontro\ncomeça aqui.',
    cta: 'Reservar agora',
  },
  ambientes: {
    id: 'ambientes',
    rotulo: 'Quatro ambientes',
    titulo: 'Escolha seu lugar.',
    sub: 'Toque num ambiente para começar a reserva por ele.',
  },
  ajuda: 'Dúvida sobre a reserva?',
  ajudaCta: 'Fale com a equipe',
};

export const delivery = {
  capa: {
    rotulo: 'Delivery · Entrega e retirada',
    titulo: 'O Âmbar,\nonde você estiver.',
    sub: 'Seus favoritos, em casa ou para retirada.',
    // o mesmo rótulo da ação do cabeçalho (data/canais.ts): um destino, um nome
    cta: 'Fazer pedido',
  },
  /** Categorias e destaques vêm de data/delivery.ts; aqui só o texto do bloco. */
  categorias: {
    titulo: 'Escolha seu favorito.',
    acao: 'Pedir',
  },
  provas: {
    id: 'provas',
    titulo: 'Quem prova, entende.',
    sub: 'Reações reais, na primeira mordida.',
  },
  final: {
    titulo: 'Bateu vontade?',
    cta: 'Quero experimentar',
  },
  /** Caminho secundário: o catálogo online do Rapidex (o pedido principal é pelo WhatsApp). */
  catalogo: 'Ver catálogo online',
  catalogoAjuda: 'Prefere escolher pelo site?',
};

export const cardapio = {
  sub: 'Do brunch ao café gelado. Preços do salão.',
  ctaDelivery: 'Pedir delivery',
  notaDelivery: 'Os preços desta página são os do salão. O delivery tem cardápio e preços próprios no Rapidex.',
};

export const bio = {
  frase: 'Café, brunch e bons encontros no Meireles.',
  conheca: 'Conheça o Âmbar',
};
