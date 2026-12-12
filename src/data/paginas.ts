// Textos das páginas públicas (2026-12-11; enxugados no refinamento de 2026-12-12: um título curto, uma frase quando
// precisa, a foto ou o vídeo e uma ação). Só o que é verdade hoje: nada de preço, capacidade, prato ou condição que não
// tenha sido confirmado. Números e mensagens do WhatsApp: data/whatsapp.ts; destinos: data/canais.ts; ambientes:
// data/ambientes.ts; eventos: data/eventos.ts; delivery: data/delivery.ts.

export const home = {
  capa: {
    titulo: 'Bons momentos começam à mesa.',
    cta: 'Reservar mesa',
    secundario: 'Ver cardápio',
  },
  gastronomia: {
    id: 'gastronomia',
    titulo: 'Do primeiro café à última mordida.',
    // cada destaque leva a uma categoria do cardápio (âncoras de /cardapio/, data/cardapio.ts)
    destaques: [
      { nome: 'Cafés', ancora: 'cafes', foto: 'gastronomia/espresso-extracao.webp', alt: 'Espresso caindo na xícara, na máquina do Âmbar' },
      { nome: 'Croissants', ancora: 'croissants', foto: 'gastronomia/croissant-caprese.webp', alt: 'Croissant caprese com tomate, pesto e muçarela de búfala' },
      { nome: 'Sanduíches', ancora: 'sanduiches', foto: 'gastronomia/sanduiche-brie.webp', alt: 'Sanduíche de brie e blueberry tostado, sendo cortado' },
      { nome: 'Cinnamon rolls', ancora: 'rolls', foto: 'gastronomia/rolls-red-velvet.webp', alt: 'Cinnamon roll de red velvet com cobertura e chocolate branco' },
    ],
    cta: 'Ver cardápio',
    secundario: 'Pedir delivery',
  },
  experiencia: {
    id: 'experiencia',
    titulo: 'Um lugar para ficar.',
    texto: 'Jardim, salão, lounge e uma sala só sua.',
    cta: 'Conheça nossos ambientes',
  },
  provas: {
    id: 'reacoes',
    titulo: 'Quem prova, entende.',
    cta: 'Ver as reações',
  },
};

export const reservar = {
  capa: {
    titulo: 'Seu próximo encontro começa aqui.',
    cta: 'Reservar agora',
  },
  ambientes: {
    id: 'ambientes',
    titulo: 'Escolha seu lugar.',
  },
  ajuda: 'Dúvida sobre a reserva?',
  ajudaCta: 'Fale com a equipe',
};

export const delivery = {
  capa: {
    titulo: 'O Âmbar, onde você estiver.',
    sub: 'Seus favoritos, em casa ou para retirada.',
    cta: 'Fazer meu pedido',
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
  ajuda: 'Dúvida sobre um pedido?',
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
