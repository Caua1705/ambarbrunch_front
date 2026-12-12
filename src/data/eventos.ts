// /eventos/ — landing comercial de eventos e confraternizações (2026-12-11). Ação principal: solicitar orçamento pelo
// WhatsApp (contexto "evento", data/whatsapp.ts), nunca “reservar mesa”. Só o que é verdade hoje: as ocasiões que a casa
// atende, os quatro ambientes que existem e como o pedido anda. Sem preço, capacidade, prato, serviço incluso ou mínimo de
// convidados — isso a equipe combina caso a caso até as condições do novo menu serem confirmadas (`menuConfraternizacao`).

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
  menus: {
    titulo: 'Menus para a ocasião.',
    texto: 'Salgados, doces, cafés e bebidas da nossa cozinha, montados para a sua data.',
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
 * Novo menu comercial de confraternizações (a partir de R$ 50 por pessoa, intenção do dono em 2026-12-11). NÃO é
 * publicado até a composição, as condições e a disponibilidade serem confirmadas: com `confirmado: false`, a seção só
 * aparece no build de revisão, marcada como pendente. Os menus antigos (Essencial R$ 39, Âmbar R$ 49, Signature R$ 65,
 * mínimo de 10 pessoas — artes de IA em 07_EVENTOS_E_CONFRATERNIZACOES) ficam só como referência interna.
 */
export const menuConfraternizacao = {
  confirmado: false,
  nome: 'Menu de confraternização',
  preco: 'a partir de R$ 50 por pessoa',
  falta: ['composição do menu (o que entra)', 'condições: mínimo de convidados, dias e horários', 'disponibilidade de datas e ambientes'],
};
