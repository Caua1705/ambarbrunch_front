// /eventos/ — landing comercial de eventos e confraternizações (2026-12-11). Ação principal: solicitar orçamento pelo
// WhatsApp (contexto "evento", data/whatsapp.ts), nunca “reservar mesa”. Só o que é verdade hoje: as ocasiões que a casa
// atende, os quatro ambientes que existem e o menu especial aprovado pelo dono em 13/12/2026 (`menuConfraternizacao`).
// Sem capacidade, serviço incluso, taxa ou mínimo de convidados — isso a equipe combina caso a caso no WhatsApp.

export const eventos = {
  titulo: 'Eventos e confraternizações — Âmbar Café, café e brunch no Meireles, Fortaleza',
  descricao: 'Confraternizações, aniversários, reuniões e coffee breaks no Âmbar Café, no Meireles, em Fortaleza. Ambientes que acolhem e menus preparados para a ocasião. Orçamento pelo WhatsApp.',
  // 2026-12-12 (refinamento): textos curtos — a página mostra o lugar; a conversa sobre data, convidados e menu é no WhatsApp
  capa: {
    titulo: 'Celebre à mesa.',
    sub: 'Encontros especiais, do seu jeito.',
    cta: 'Solicitar orçamento',
  },
  ocasioes: {
    titulo: 'Para reunir quem importa.',
    itens: [
      { nome: 'Confraternizações' },
      { nome: 'Aniversários' },
      { nome: 'Reuniões' },
      { nome: 'Coffee breaks' },
      { nome: 'Eventos particulares' },
    ],
  },
  espacos: {
    titulo: 'Quatro ambientes, climas diferentes.',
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
 * Foto: só foto REAL do próprio item. A da seção (data/galeria.ts, vaga `eventosMenus`) é o Croissant Caprese do reel de
 * 24/11; os outros itens não têm foto real no acervo (o “Toast” Brie & Blueberry não é o sanduíche das fotos) e aparecem
 * só com o nome.
 */
export const menuConfraternizacao = {
  titulo: 'Menu especial de confraternizações',
  preco: 'R$ 60 por pessoa',
  grupos: [
    { titulo: 'Escolha um prato', itens: ['Croissant Caprese', 'Toast Brie & Blueberry', 'Avocado Toast — abacate e ovos mexidos'] },
    { titulo: 'Escolha uma bebida', itens: ['Suco de laranja', 'Cappuccino', 'Iced Latte', 'Espresso'] },
    { titulo: 'Cortesia', itens: ['Mini cinnamon roll'] },
  ],
  inclui: 'O valor inclui um prato, uma bebida e um mini roll por pessoa.',
  cta: 'Consultar disponibilidade',
};
