// /eventos/ — landing comercial de eventos e confraternizações (2026-12-11). Ação principal: solicitar orçamento pelo
// WhatsApp (contexto "evento", data/whatsapp.ts), nunca “reservar mesa”. Só o que é verdade hoje: as ocasiões que a casa
// atende, os quatro ambientes que existem e o menu especial aprovado pelo dono em 13/12/2026 (`menuConfraternizacao`).
// Capacidade por ambiente: data/ambientes.ts (confirmada em 14/12/2026). Sem serviço incluso, taxa ou mínimo de convidados —
// isso a equipe combina caso a caso no WhatsApp.

export const eventos = {
  titulo: 'Eventos e confraternizações — Âmbar Café, café e brunch no Meireles, Fortaleza',
  descricao: 'Confraternizações, aniversários, reuniões e coffee breaks no Âmbar Café, no Meireles, em Fortaleza. Ambientes que acolhem e menus preparados para a ocasião. Orçamento pelo WhatsApp.',
  // 2026-12-12 (refinamento): textos curtos — a página mostra o lugar; a conversa sobre data, convidados e menu é no WhatsApp
  // 14/12/2026 (refinamento final): chamada direta; as ocasiões viram uma linha de etiquetas logo abaixo da capa
  capa: {
    titulo: 'Faça seu evento\nno Âmbar.',
    sub: 'Confraternizações, aniversários e encontros no Âmbar.',
    cta: 'Solicitar orçamento',
  },
  ocasioes: {
    titulo: 'Para reunir quem importa.',
    itens: [
      { nome: 'Confraternizações' },
      { nome: 'Aniversários' },
      { nome: 'Encontros especiais' },
      { nome: 'Experiências em grupo' },
      { nome: 'Reuniões e coffee breaks' },
    ],
  },
  espacos: {
    rotulo: 'Espaços para o seu evento',
    titulo: 'Escolha o clima do encontro.',
  },
  final: {
    titulo: 'Conte sua ideia.',
    texto: 'Data, número de convidados e o tipo de encontro. A equipe monta a proposta com você.',
  },
  cta: 'Solicitar orçamento',
  mesa: 'Só quer uma mesa?',
};

/**
 * Menu especial de confraternizações (aprovado pelo dono em 13/12/2026): R$ 60 por pessoa = um prato + uma bebida + um
 * mini cinnamon roll de cortesia. Só a composição e o preço aprovados — nenhum mínimo de convidados, taxa ou condição
 * (a equipe combina data e número de pessoas no WhatsApp, contexto "menu60"). Os menus antigos (Essencial R$ 39, Âmbar
 * R$ 49, Signature R$ 65) e a intenção “a partir de R$ 50” de 11/12 não valem mais.
 * Visual (14/12/2026): a arte ilustrada oficial do menu (`arte`), com o mesmo conteúdo em HTML ao lado — sem foto de
 * prato (o acervo não tem foto real de todos os itens).
 */
export const menuConfraternizacao = {
  rotulo: 'Menu especial',
  titulo: 'Menu de confraternizações',
  /** cardápio ilustrado oficial enviado pelo dono (11/12/2026): a peça visual; o conteúdo segue em HTML logo ao lado */
  arte: { src: 'v3/eventos/menu-confraternizacao.webp', alt: 'Cardápio ilustrado do Âmbar Café: escolha sua opção entre Croissant Caprese, Toast Brie & Blueberry e Avocado Toast; escolha sua bebida entre suco de laranja, cappuccino, iced latte e espresso; mini roll de brinde; R$ 60 por pessoa' },
  preco: 'R$ 60 por pessoa',
  grupos: [
    { titulo: 'Escolha um prato', itens: ['Croissant Caprese', 'Toast Brie & Blueberry', 'Avocado Toast — abacate e ovos mexidos'] },
    { titulo: 'Escolha uma bebida', itens: ['Suco de laranja', 'Cappuccino', 'Iced Latte', 'Espresso'] },
    { titulo: 'Cortesia', itens: ['Mini cinnamon roll'] },
  ],
  inclui: 'O valor inclui um prato, uma bebida e um mini roll por pessoa.',
  cta: 'Consultar disponibilidade',
};
