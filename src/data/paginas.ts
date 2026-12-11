// Textos das páginas públicas (2026-12-11, nova experiência digital do Âmbar Café). Só o que é verdade hoje: nada de
// preço, capacidade, prato ou condição que não tenha sido confirmado. Números e mensagens do WhatsApp: data/whatsapp.ts;
// destinos: data/canais.ts; ambientes: data/ambientes.ts; eventos: data/eventos.ts.

export const home = {
  capa: {
    titulo: 'Bons momentos começam à mesa.',
    sub: 'Café, brunch e encontros no coração do Meireles.',
    cta: 'Reservar mesa',
    secundario: 'Ver cardápio',
  },
  gastronomia: {
    id: 'gastronomia',
    rotulo: 'Gastronomia',
    titulo: 'Do primeiro café à última mordida.',
    texto: 'Espresso tirado na hora, cafés gelados, croissants, brunchs, sanduíches e cinnamon rolls. Do café da manhã ao fim de tarde.',
    // cada destaque leva a uma categoria do cardápio (âncoras de /cardapio/, data/cardapio.ts)
    destaques: [
      { nome: 'Cafés', ancora: 'cafes', foto: 'gastronomia/espresso-extracao.webp', alt: 'Espresso caindo na xícara, na máquina do Âmbar' },
      { nome: 'Croissants', ancora: 'croissants', foto: 'gastronomia/croissant-prato-azul.webp', alt: 'Croissant em prato azul' },
      { nome: 'Brunchs', ancora: 'brunchs', foto: 'gastronomia/bruschetta-brunch.webp', alt: 'Torrada coberta vista de cima, com xícara de café ao lado' },
      { nome: 'Cinnamon rolls', ancora: 'rolls', foto: 'delivery/rolls-red-velvet.webp', alt: 'Cinnamon rolls de red velvet' },
    ],
    cta: 'Conhecer nosso cardápio',
    secundario: 'Pedir delivery',
  },
  experiencia: {
    id: 'experiencia',
    rotulo: 'Experiência Âmbar',
    titulo: 'Um lugar para ficar.',
    texto: 'Para encontrar quem você gosta, trabalhar com calma, conversar sem pressa ou só aproveitar o fim de tarde. Jardim, salão, lounge e uma sala reservada no andar de cima.',
    cta: 'Conhecer os ambientes e reservar',
  },
  visite: {
    id: 'visite',
    rotulo: 'Visite o Âmbar',
    titulo: 'Rua Tavares Coutinho, 1580.',
    texto: 'No Meireles, em Fortaleza.',
    cta: 'Como chegar',
    secundario: 'Fale com nossa equipe',
  },
};

export const reservar = {
  capa: {
    titulo: 'Seu próximo encontro começa aqui.',
    sub: 'Escolha o ambiente, o dia e o horário em poucos passos.',
    cta: 'Reservar agora',
  },
  ambientes: {
    id: 'ambientes',
    rotulo: 'Ambientes',
    titulo: 'Escolha seu lugar.',
    dica: 'Toque num ambiente e ele já vem escolhido na reserva.',
  },
  ajuda: 'Ficou com alguma dúvida sobre a reserva?',
  ajudaCta: 'Fale com a equipe no WhatsApp',
};

export const delivery = {
  capa: {
    titulo: 'O Âmbar, onde você estiver.',
    /** vem depois das categorias (data/delivery.ts → “Sanduíches e cinnamon rolls”) */
    sub: 'para receber em casa ou retirar. O pedido, o pagamento e o acompanhamento são feitos no Rapidex.',
    cta: 'Fazer meu pedido',
  },
  /** Categorias e destaques vêm de data/delivery.ts; aqui só o texto do bloco. */
  categorias: {
    rotulo: 'No delivery',
    titulo: 'O que você pode pedir.',
    texto: 'Os itens, os preços e a disponibilidade do momento estão no catálogo do pedido.',
    acao: 'Ver no pedido',
  },
  passos: {
    rotulo: 'Como pedir',
    titulo: 'Do catálogo à sua porta.',
    itens: [
      { titulo: 'Escolha', texto: 'Abra o catálogo e veja os itens e as opções disponíveis no momento.' },
      { titulo: 'Entrega ou retirada', texto: 'Receba em casa ou escolha a retirada. Taxas e horários de entrega aparecem no próprio pedido.' },
      { titulo: 'Acompanhe', texto: 'Pagamento e acompanhamento do pedido acontecem no Rapidex.' },
    ],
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
