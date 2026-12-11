// /eventos/ — landing comercial de eventos e confraternizações (2026-12-11). Ação principal: solicitar orçamento pelo
// WhatsApp (contexto "evento", data/whatsapp.ts), nunca “reservar mesa”. Só o que é verdade hoje: as ocasiões que a casa
// atende, os quatro ambientes que existem e como o pedido anda. Sem preço, capacidade, prato, serviço incluso ou mínimo de
// convidados — isso a equipe combina caso a caso até as condições do novo menu serem confirmadas (`menuConfraternizacao`).

export const eventos = {
  titulo: 'Eventos e confraternizações — Âmbar Café, café e brunch no Meireles, Fortaleza',
  descricao: 'Confraternizações, aniversários, reuniões e coffee breaks no Âmbar Café, no Meireles, em Fortaleza. Ambientes que acolhem e menus preparados para a ocasião. Orçamento pelo WhatsApp.',
  capa: {
    titulo: 'Celebre à mesa.',
    sub: 'Encontros especiais, menus preparados para a ocasião e ambientes que acolhem.',
    cta: 'Solicitar orçamento',
  },
  ocasioes: {
    rotulo: 'Ocasiões',
    titulo: 'Para reunir quem importa.',
    itens: [
      { nome: 'Confraternizações', texto: 'Fim de ano, equipe, turma.' },
      { nome: 'Aniversários', texto: 'Do café da manhã ao fim de tarde.' },
      { nome: 'Reuniões', texto: 'Um lugar calmo para conversar.' },
      { nome: 'Coffee breaks', texto: 'Café e brunch para o intervalo.' },
      { nome: 'Eventos particulares', texto: 'Do seu jeito, combinado com a equipe.' },
    ],
  },
  menus: {
    rotulo: 'Menus',
    titulo: 'Preparados para a ocasião.',
    texto: 'Menus fechados ou montados sob medida a partir do que sai da nossa cozinha: salgados, doces, cafés e bebidas. A equipe apresenta as opções e a proposta para a data e o número de convidados.',
  },
  espacos: {
    rotulo: 'Ambientes',
    titulo: 'Quatro espaços, climas diferentes.',
    texto: 'Jardim ao ar livre, salão principal, lounge e a sala privativa do andar de cima. A equipe indica o espaço que combina com o tamanho e o clima do seu encontro.',
  },
  passos: {
    rotulo: 'Como funciona',
    itens: [
      'Conte pelo WhatsApp a data, o número de convidados e o tipo de celebração.',
      'A equipe do Âmbar monta a proposta com você.',
      'Tudo combinado, é só chegar e celebrar.',
    ],
  },
  cta: 'Solicitar orçamento pelo WhatsApp',
  mesa: 'Só quer uma mesa, sem evento?',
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
