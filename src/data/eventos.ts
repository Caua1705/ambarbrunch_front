// Seção “Eventos e celebrações” (2026-12-02, pedido do responsável). Sem preço, sem capacidade e sem promessa de
// exclusividade: o pedido segue pelo WhatsApp, onde o pré-atendimento pergunta data, pessoas e tipo e passa para a equipe
// (data/whatsapp.ts, contexto "evento"). Capacidades e regras de cada espaço continuam fora do site.
// 2026-12-03: coffee breaks confirmados pelo responsável — sempre sob orçamento personalizado, como os demais.
export const eventos = {
  tipos: ['Aniversários', 'Confraternizações', 'Chás de bebê', 'Reuniões', 'Coffee breaks', 'Eventos particulares'],
  texto: 'Menus fechados e propostas personalizadas para reunir quem você gosta.',
  como: 'Conte a data, o número de convidados e o tipo de celebração: a equipe monta a proposta com você.',
  carimbo: 'sob medida',
  cta: 'Solicitar orçamento pelo WhatsApp',
  /** link da seção da home para a página própria */
  mais: 'Ver como funcionam os eventos',
};

// Página /eventos/ (2026-12-03, SEO local + orçamentos): para quem procura onde comemorar ou reunir um grupo em Fortaleza
// (aniversário, confraternização, chá de bebê, reunião). Mesmo princípio da seção da home: só o que é verdade hoje —
// os tipos de encontro, os quatro ambientes que existem e como o pedido anda. Sem preço, capacidade, cardápio de evento
// ou exclusividade de espaço: isso a equipe combina caso a caso pelo WhatsApp.
export const paginaEventos = {
  titulo: 'Eventos e confraternizações — Âmbar Café, café e brunch no Meireles, Fortaleza',
  descricao: 'Aniversários, confraternizações, reuniões e coffee breaks no Âmbar Café & Brunch, no Meireles, em Fortaleza. Orçamento personalizado pelo WhatsApp.',
  abertura: 'Do café da manhã de aniversário à confraternização da equipe, passando pelo coffee break da reunião: menus fechados e propostas personalizadas no Âmbar, cafeteria e brunch no Meireles, em Fortaleza.',
  espacos: {
    titulo: 'Os espaços',
    texto: 'Jardim, salão principal, lounge e a sala privativa do andar de cima. A equipe indica o espaço que combina com o tamanho e o clima do seu encontro.',
  },
  passos: {
    titulo: 'Como funciona',
    itens: [
      'Conte pelo WhatsApp a data, o número de convidados e o tipo de celebração.',
      'A equipe do Âmbar monta a proposta com você: menu fechado ou sob medida.',
      'Tudo combinado, é só chegar e celebrar.',
    ],
  },
  mesa: 'Só quer uma mesa, sem evento?',
};
